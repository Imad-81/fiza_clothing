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

export const POST = requireAuth(
  withErrorHandler(async (req: Request) => {
    const session = (await getSession())!;

    const { productId, size, quantity: rawQty } = await req.json();

    if (!productId || typeof productId !== "string") {
      return errorResponse("productId is required", 400);
    }

    if (!size || typeof size !== "string") {
      return errorResponse("size is required", 400);
    }

    const quantity = Number(rawQty);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
      return errorResponse("quantity must be an integer between 1 and 10", 400);
    }

    const product = await prisma.product.findFirst({
      where: { id: productId, deletedAt: null },
      select: { id: true, sizes: true, inStock: true, stock: true },
    });

    if (!product) {
      return notFoundResponse("Product");
    }

    if (!product.sizes.includes(size)) {
      return errorResponse(`Size "${size}" is not available for this product`, 400);
    }

    if (!product.inStock || product.stock <= 0) {
      return errorResponse("This product is currently out of stock", 400);
    }

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.cartItem.findUnique({
        where: {
          userId_productId_size: {
            userId: session.user.id,
            productId,
            size,
          },
        },
      });

      const newQty = existing ? existing.quantity + quantity : quantity;
      if (newQty > 10) {
        throw new ApiError("Maximum 10 units allowed per item", 400);
      }
      if (newQty > product.stock) {
        throw new ApiError(
          `Only ${product.stock} unit${product.stock === 1 ? "" : "s"} available. You already have ${existing ? existing.quantity : 0} in your cart.`,
          400,
        );
      }

      return tx.cartItem.upsert({
        where: {
          userId_productId_size: {
            userId: session.user.id,
            productId,
            size,
          },
        },
        update: { quantity: newQty },
        create: {
          userId: session.user.id,
          productId,
          size,
          quantity,
        },
      });
    });

    return successResponse({ cartItem: result }, 201);
  }),
);
