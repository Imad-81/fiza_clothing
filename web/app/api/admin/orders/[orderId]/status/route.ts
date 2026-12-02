import type { NextRequest } from "next/server";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/api-require-admin";
import { withErrorHandler } from "@/lib/with-error-handler";
import { ApiError, NotFoundError } from "@/lib/api-errors";
import {
  successResponse,
  errorResponse,
} from "@/lib/api-response";
import {
  isWritableOrderStatus,
  isValidOrderTransition,
  statusLabel,
  statusBadgeColor,
} from "@/lib/order-status";
import {
  isEmailConfigured,
  sendOrderCancellationEmail,
  sendOrderStatusUpdateEmail,
  sendOrderConfirmationEmail,
} from "@/lib/email";

interface OrderStatusParamsCtx {
  params: Promise<{ orderId: string }>;
}

const updateOrderStatus = async (
  req: NextRequest,
  ctx: OrderStatusParamsCtx,
) => {
  const { orderId } = await ctx.params;

  const body = (await req.json()) as Record<string, unknown>;

  if (typeof body.status !== "string" || !isWritableOrderStatus(body.status)) {
    return errorResponse("Validation failed", 400, {
      status: [
        "Status must be one of: pending, confirmed, processing, shipped, out_for_delivery, delivered, cancelled",
      ],
    });
  }

  const newStatus = body.status;

  const txResult = await prisma.$transaction(async (tx) => {
    const existing = await tx.order.findUnique({
      where: { id: orderId },
      select: { id: true, status: true },
    });

    if (!existing) {
      throw new NotFoundError("Order not found");
    }

    if (newStatus === existing.status) {
      return { unchanged: true as const, order: existing, previousStatus: existing.status, affectedProductIds: [] as string[] };
    }

    if (!isValidOrderTransition(existing.status, newStatus)) {
      throw new ApiError(
        `Cannot transition order from "${existing.status}" to "${newStatus}"`,
        400,
      );
    }

    const claimed = await tx.order.updateMany({
      where: { id: orderId, status: existing.status },
      data: { status: newStatus },
    });

    if (claimed.count === 0) {
      throw new ApiError("Order status was modified concurrently. Please retry.", 409);
    }

    const items = await tx.orderItem.findMany({
      where: { orderId },
      select: { productId: true, quantity: true },
    });

    const qtyByProduct = new Map<string, number>();
    for (const item of items) {
      qtyByProduct.set(
        item.productId,
        (qtyByProduct.get(item.productId) ?? 0) + item.quantity,
      );
    }

    if (newStatus === "cancelled" && existing.status !== "cancelled") {
      for (const [productId, qty] of qtyByProduct.entries()) {
        await tx.product.updateMany({
          where: { id: productId },
          data: { stock: { increment: qty } },
        });
        await tx.product.updateMany({
          where: { id: productId, deletedAt: null },
          data: { inStock: true },
        });
      }
    } else if (existing.status === "cancelled" && newStatus !== "cancelled") {
      for (const [productId, qty] of qtyByProduct.entries()) {
        const decremented = await tx.product.updateMany({
          where: {
            id: productId,
            deletedAt: null,
            inStock: true,
            stock: { gte: qty },
          },
          data: { stock: { decrement: qty } },
        });
        if (decremented.count === 0) {
          throw new ApiError(
            "Cannot reopen cancelled order: insufficient stock for one or more items.",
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
    }

    const updated = await tx.order.findUniqueOrThrow({
      where: { id: orderId },
      include: {
        items: {
          select: {
            id: true,
            productId: true,
            size: true,
            quantity: true,
            price: true,
            product: {
              select: {
                id: true,
                name: true,
                slug: true,
                images: true,
              },
            },
          },
        },
        user: { select: { id: true, email: true, name: true } },
      },
    });

    return {
      unchanged: false as const,
      order: updated,
      previousStatus: existing.status,
      affectedProductIds: Array.from(qtyByProduct.keys()),
    };
  });

  if (txResult.unchanged) {
    return successResponse({
      id: txResult.order.id,
      status: txResult.order.status,
      statusLabel: statusLabel(txResult.order.status),
      badgeColor: statusBadgeColor(txResult.order.status),
      message: "No change — status already set",
    });
  }

  const { order, previousStatus, affectedProductIds } = txResult;

  try {
    revalidatePath("/shop/collection", "page");
    revalidatePath(`/status/${order.id}`, "page");
    for (const productId of affectedProductIds) {
      revalidatePath(`/product/${productId}`, "page");
    }
  } catch (err) {
    console.error("Cache revalidation error:", err);
  }

  after(async () => {
    if (!isEmailConfigured()) return;
    if (!order.user?.email) return;
    try {
      let result;
      if (newStatus === "cancelled") {
        result = await sendOrderCancellationEmail(order);
      } else if (newStatus === "confirmed" && previousStatus === "pending") {
        result = await sendOrderConfirmationEmail(order);
      } else {
        result = await sendOrderStatusUpdateEmail(order, newStatus);
      }

      if (result && !result.ok) {
        console.error("[email] order-status-update failed", {
          orderId: order.id,
          newStatus,
          error: result.error,
        });
      }
    } catch (e) {
      console.error("[email] order-status-update threw", {
        orderId: order.id,
        newStatus,
        error: e,
      });
    }
  });

  return successResponse({
    id: order.id,
    status: order.status,
    statusLabel: statusLabel(order.status),
    badgeColor: statusBadgeColor(order.status),
    updatedAt: order.updatedAt.toISOString(),
  });
};

export const PATCH = requireAdmin(withErrorHandler(updateOrderStatus));
