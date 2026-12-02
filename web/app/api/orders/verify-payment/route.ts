import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/get-session";
import { requireAuth } from "@/lib/api-require-auth";
import { withErrorHandler } from "@/lib/with-error-handler";
import { ApiError } from "@/lib/api-errors";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
} from "@/lib/api-response";
import { verifyRazorpaySignature } from "@/lib/checkout-server";
import { fetchOrderForEmail } from "@/lib/queries/orders";
import { isEmailConfigured, sendOrderConfirmationEmail } from "@/lib/email";

function sendOrderConfirmationAfter(orderId: string) {
  after(async () => {
    if (!isEmailConfigured()) return;
    try {
      const order = await fetchOrderForEmail(orderId);
      if (!order?.user?.email) return;
      await sendOrderConfirmationEmail(order);
    } catch (e) {
      console.error("[email] order-confirmation (post-verify)", {
        orderId,
        error: e,
      });
    }
  });
}

export const POST = requireAuth(
  withErrorHandler(async (req: Request) => {
    const session = (await getSession())!;

    const body = (await req.json()) as {
      orderId: string;
      razorpayOrderId: string;
      razorpayPaymentId: string;
      razorpaySignature: string;
    };

    if (
      !body.orderId ||
      !body.razorpayOrderId ||
      !body.razorpayPaymentId ||
      !body.razorpaySignature
    ) {
      return errorResponse("Missing payment verification details", 400);
    }

    const order = await prisma.order.findUnique({
      where: { id: body.orderId },
      select: {
        id: true,
        userId: true,
        status: true,
        total: true,
        paymentId: true,
      },
    });

    if (!order) {
      return notFoundResponse("Order");
    }

    if (order.userId !== session.user.id) {
      return errorResponse("Forbidden", 403);
    }

    if (order.status !== "pending") {
      return errorResponse("Order is not awaiting payment verification", 400);
    }

    if (order.paymentId !== body.razorpayOrderId) {
      return errorResponse("Razorpay order ID mismatch", 400);
    }

    const isValid = verifyRazorpaySignature({
      razorpayOrderId: body.razorpayOrderId,
      razorpayPaymentId: body.razorpayPaymentId,
      razorpaySignature: body.razorpaySignature,
    });

    if (!isValid) {
      await prisma.order.updateMany({
        where: { id: order.id, status: "pending" },
        data: { status: "cancelled" },
      });
      return errorResponse("Payment verification failed", 400);
    }

    await prisma.$transaction(async (tx) => {
      const claimed = await tx.order.updateMany({
        where: {
          id: order.id,
          status: "pending",
          paymentId: body.razorpayOrderId,
        },
        data: {
          status: "confirmed",
          paymentId: body.razorpayPaymentId,
        },
      });

      if (claimed.count === 0) {
        throw new ApiError("Order is not awaiting payment verification", 409);
      }

      const items = await tx.orderItem.findMany({
        where: { orderId: order.id },
        select: { productId: true, quantity: true },
      });

      const qtyByProduct = new Map<string, number>();
      for (const item of items) {
        qtyByProduct.set(
          item.productId,
          (qtyByProduct.get(item.productId) ?? 0) + item.quantity,
        );
      }

      for (const [productId, totalQty] of qtyByProduct.entries()) {
        const updated = await tx.product.updateMany({
          where: {
            id: productId,
            deletedAt: null,
            inStock: true,
            stock: { gte: totalQty },
          },
          data: { stock: { decrement: totalQty } },
        });
        if (updated.count === 0) {
          throw new ApiError(
            "One or more items are out of stock and cannot be fulfilled",
            409,
          );
        }
      }

      await tx.product.updateMany({
        where: {
          id: { in: Array.from(qtyByProduct.keys()) },
          stock: { lte: 0 },
        },
        data: { inStock: false },
      });

      await tx.cartItem.deleteMany({ where: { userId: session.user.id } });
    });

    sendOrderConfirmationAfter(order.id);

    return successResponse({ orderId: order.id, status: "confirmed" });
  }),
);
