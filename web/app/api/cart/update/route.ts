import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/get-session";
import { requireAuth } from "@/lib/api-require-auth";
import { withErrorHandler } from "@/lib/with-error-handler";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
} from "@/lib/api-response";

export const POST = requireAuth(
  withErrorHandler(async (req: Request) => {
    const session = (await getSession())!;

    const { cartItemId, quantity: rawQty } = await req.json();

    if (!cartItemId || typeof cartItemId !== "string") {
      return errorResponse("cartItemId is required", 400);
    }

    const quantity = Number(rawQty);

    if (!Number.isInteger(quantity) || quantity < 1) {
      return errorResponse("quantity must be a positive integer", 400);
    }

    if (quantity > 10) {
      return errorResponse("quantity cannot exceed 10", 400);
    }

    const existing = await prisma.cartItem.findUnique({
      where: { id: cartItemId },
      include: {
        product: {
          select: { deletedAt: true, inStock: true, stock: true, name: true },
        },
      },
    });

    if (!existing) {
      return notFoundResponse("Cart item");
    }

    if (existing.userId !== session.user.id) {
      return errorResponse("Forbidden", 403);
    }

    if (!existing.product || existing.product.deletedAt !== null) {
      await prisma.cartItem.delete({ where: { id: cartItemId } });
      return errorResponse("This product is no longer available", 400);
    }

    if (!existing.product.inStock || existing.product.stock <= 0) {
      return errorResponse("This product is currently out of stock", 400);
    }

    if (quantity > existing.product.stock) {
      return errorResponse(
        `Only ${existing.product.stock} unit${existing.product.stock === 1 ? "" : "s"} available for ${existing.product.name}`,
        400,
      );
    }

    const updated = await prisma.cartItem.update({
      where: { id: cartItemId },
      data: { quantity },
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
          },
        },
      },
    });

    return successResponse(updated);
  }),
);
