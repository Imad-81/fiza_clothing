import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/get-session";
import { requireAuth } from "@/lib/api-require-auth";
import { withErrorHandler } from "@/lib/with-error-handler";
import { ApiError } from "@/lib/api-errors";
import { successResponse, errorResponse } from "@/lib/api-response";
import {
  calculateTotals,
  validateAddress,
  type AddressInput,
} from "@/lib/checkout";
import {
  isRazorpayConfigured,
  createRazorpayOrder,
} from "@/lib/checkout-server";

function isValidUserPaymentProof(proof: string, userId: string): boolean {
  try {
    const u = proof.startsWith("/")
      ? new URL(proof, "http://localhost")
      : new URL(proof);
    if (u.protocol !== "http:" && u.protocol !== "https:") return false;

    const rawKey = u.pathname === "/api/uploads/file"
      ? u.searchParams.get("key") ?? ""
      : u.pathname;
    const cleanKey = rawKey.replace(/^\/+/, "");
    if (cleanKey.includes("\0") || cleanKey.split(/[\\/]/).includes("..")) {
      return false;
    }
    const prefix = (process.env.S3_KEY_PREFIX ?? "").replace(/^\/+|\/+$/g, "");
    const logicalKey =
      prefix && cleanKey.startsWith(`${prefix}/`)
        ? cleanKey.slice(prefix.length + 1)
        : cleanKey;

    return logicalKey.startsWith(`payment-proofs/${userId}/`);
  } catch {
    return false;
  }
}

export const POST = requireAuth(
  withErrorHandler(async (req: Request) => {
    const session = (await getSession())!;

    const body = (await req.json()) as {
      address?: AddressInput;
      paymentMethod?: string;
      transactionId?: string;
      paymentProof?: string;
      saveAddress?: boolean;
    };

    if (!body || typeof body !== "object") {
      return errorResponse("Invalid request body", 400);
    }

    const paymentMethod = body.paymentMethod || "UPI_QR";
    if (paymentMethod !== "UPI_QR" && paymentMethod !== "RAZORPAY") {
      return errorResponse("Invalid payment method.", 400);
    }

    if (!body.address || typeof body.address !== "object") {
      return errorResponse("Shipping address is required", 400, {
        address: ["Shipping address is required"],
      });
    }

    const addressErrors = validateAddress(body.address);
    if (Object.keys(addressErrors).length > 0) {
      const formattedErrors: Record<string, string[]> = {};
      for (const [key, value] of Object.entries(addressErrors)) {
        formattedErrors[key] = [value];
      }
      return errorResponse("Invalid address", 400, formattedErrors);
    }

    const txId =
      typeof body.transactionId === "string" ? body.transactionId.trim() : "";
    const proof =
      typeof body.paymentProof === "string" ? body.paymentProof.trim() : "";

    if (paymentMethod === "UPI_QR") {
      if (!txId && !proof) {
        return errorResponse(
          "Please enter your UPI transaction ID or upload a payment screenshot.",
          400,
          {
            payment: [
              "Either transaction ID or payment screenshot is required.",
            ],
          },
        );
      }

      if (txId && (txId.length < 6 || txId.length > 64 || !/^[a-zA-Z0-9._-]+$/.test(txId))) {
        return errorResponse("Invalid UPI transaction ID format.", 400, {
          transactionId: ["Enter a valid UPI transaction ID (6–64 alphanumeric characters)."],
        });
      }

      if (proof && !isValidUserPaymentProof(proof, session.user.id)) {
        return errorResponse("Invalid payment proof reference.", 400, {
          paymentProof: ["Payment proof must be uploaded through checkout."],
        });
      }

      if (txId) {
        const duplicateTx = await prisma.order.findFirst({
          where: {
            paymentId: txId,
            status: { not: "cancelled" },
          },
          select: { id: true },
        });
        if (duplicateTx) {
          return errorResponse(
            "This UPI transaction ID has already been used for another order.",
            409,
            { transactionId: ["Transaction ID already used."] },
          );
        }
      }
    }

    const rawCartItems = await prisma.cartItem.findMany({
      where: { userId: session.user.id },
      select: {
        id: true,
        productId: true,
        size: true,
        quantity: true,
        product: {
          select: {
            id: true,
            name: true,
            slug: true,
            price: true,
            images: true,
            inStock: true,
            stock: true,
            deletedAt: true,
          },
        },
      },
    });

    if (rawCartItems.length === 0) {
      return errorResponse("Your cart is empty", 400);
    }

    const hasDeletedItems = rawCartItems.some(
      (item) => !item.product || item.product.deletedAt !== null,
    );

    if (hasDeletedItems) {
      const deletedProductIds = rawCartItems
        .filter((item) => !item.product || item.product.deletedAt !== null)
        .map((item) => item.productId);

      if (deletedProductIds.length > 0) {
        await prisma.cartItem.deleteMany({
          where: {
            userId: session.user.id,
            productId: { in: deletedProductIds },
          },
        });
      }

      return errorResponse(
        "One or more items in your cart are no longer available. Your cart has been updated. Please review before proceeding.",
        400,
      );
    }

    const cartItems = rawCartItems;

    // Aggregate quantities per productId so multiple sizes of the same product share stock accurately
    const qtyByProduct = new Map<
      string,
      { qty: number; name: string; stock: number; inStock: boolean }
    >();
    for (const item of cartItems) {
      const prev = qtyByProduct.get(item.productId);
      qtyByProduct.set(item.productId, {
        qty: (prev?.qty ?? 0) + item.quantity,
        name: item.product.name,
        stock: item.product.stock,
        inStock: item.product.inStock,
      });
    }

    for (const [productId, info] of qtyByProduct.entries()) {
      if (!info.inStock || info.stock < info.qty) {
        return errorResponse(
          `Insufficient stock for ${info.name}`,
          400,
          { productId: [productId] },
        );
      }
    }

    const { subtotal, deliveryFee, total } = calculateTotals(
      cartItems.map((item) => ({
        price: item.product.price,
        quantity: item.quantity,
      })),
    );

    const addressData = {
      fullName: body.address.fullName!.trim(),
      phone: body.address.phone!.trim(),
      line1: body.address.line1!.trim(),
      city: body.address.city!.trim(),
      state: body.address.state!.trim(),
      pincode: body.address.pincode!.trim(),
    };

    const orderItems = cartItems.map((item) => ({
      productId: item.productId,
      size: item.size,
      quantity: item.quantity,
      price: item.product.price,
    }));

    if (paymentMethod === "UPI_QR") {
      const order = await prisma.$transaction(async (tx) => {
        for (const [productId, info] of qtyByProduct.entries()) {
          const decremented = await tx.product.updateMany({
            where: {
              id: productId,
              deletedAt: null,
              inStock: true,
              stock: { gte: info.qty },
            },
            data: { stock: { decrement: info.qty } },
          });
          if (decremented.count === 0) {
            throw new ApiError(
              `Insufficient stock for ${info.name}`,
              400,
              { productId: [productId] },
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

        const created = await tx.order.create({
          data: {
            userId: session.user.id,
            total,
            status: "pending",
            address: addressData,
            paymentMethod: "UPI_QR",
            paymentId: txId || null,
            paymentProof: proof || null,
            items: { create: orderItems },
          },
          select: { id: true },
        });

        await tx.cartItem.deleteMany({ where: { userId: session.user.id } });

        if (body.saveAddress) {
          await tx.address.create({
            data: {
              userId: session.user.id,
              ...addressData,
            },
          });
        }

        return created;
      });

      return successResponse(
        {
          orderId: order.id,
          status: "pending",
          subtotal,
          deliveryFee,
          total,
        },
        201,
      );
    }

    // ——— Razorpay Online Payment Flow (Preserved / Dormant) ———
    if (!isRazorpayConfigured()) {
      return errorResponse(
        "Online payment is currently unavailable. Please try again later.",
        503,
      );
    }

    const razorpayOrder = await createRazorpayOrder(total);

    const pendingOrder = await prisma.$transaction(async (tx) => {
      const created = await tx.order.create({
        data: {
          userId: session.user.id,
          total,
          status: "pending",
          address: addressData,
          paymentMethod: "RAZORPAY",
          paymentId: razorpayOrder.id,
          items: { create: orderItems },
        },
        select: { id: true },
      });

      if (body.saveAddress) {
        await tx.address.create({
          data: {
            userId: session.user.id,
            ...addressData,
          },
        });
      }

      return created;
    });

    return successResponse(
      {
        orderId: pendingOrder.id,
        razorpayOrderId: razorpayOrder.id,
        amount: razorpayOrder.amount,
        currency: razorpayOrder.currency,
        keyId: process.env.RAZORPAY_KEY_ID,
        subtotal,
        deliveryFee,
        total,
      },
      201,
    );
  }),
);
