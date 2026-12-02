import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/get-session";
import { requireAuth } from "@/lib/api-require-auth";
import { withErrorHandler } from "@/lib/with-error-handler";
import { successResponse, errorResponse } from "@/lib/api-response";

interface ValidMergeItem {
  productId: string;
  size: string;
  quantity: number;
}

export const POST = requireAuth(
  withErrorHandler(async (req: Request) => {
    const session = (await getSession())!;

    const body = (await req.json()) as { items?: unknown };

    if (!Array.isArray(body?.items)) {
      return errorResponse("items must be an array", 400);
    }

    if (body.items.length === 0) {
      return successResponse({ merged: 0 });
    }

    const validItems: ValidMergeItem[] = [];
    for (const raw of body.items.slice(0, 50)) {
      if (!raw || typeof raw !== "object") continue;
      const candidate = raw as Record<string, unknown>;
      const productId = candidate.productId;
      const size = candidate.size;
      const quantity = Number(candidate.quantity);
      if (
        typeof productId === "string" &&
        productId.trim().length > 0 &&
        typeof size === "string" &&
        size.trim().length > 0 &&
        Number.isInteger(quantity) &&
        quantity >= 1
      ) {
        validItems.push({
          productId: productId.trim(),
          size: size.trim(),
          quantity: Math.min(quantity, 10),
        });
      }
    }

    if (validItems.length === 0) {
      return successResponse({ merged: 0 });
    }

    const productIds = Array.from(new Set(validItems.map((i) => i.productId)));

    const products = await prisma.product.findMany({
      where: {
        id: { in: productIds },
        deletedAt: null,
      },
      select: { id: true, sizes: true, inStock: true, stock: true },
    });

    const productMap = new Map(products.map((p) => [p.id, p]));

    const merged = await prisma.$transaction(async (tx) => {
      let count = 0;

      for (const item of validItems) {
        const product = productMap.get(item.productId);
        if (!product) continue;
        if (!product.sizes.includes(item.size)) continue;
        if (!product.inStock || product.stock <= 0) continue;

        const maxAllowed = Math.min(10, product.stock);
        const existing = await tx.cartItem.findUnique({
          where: {
            userId_productId_size: {
              userId: session.user.id,
              productId: item.productId,
              size: item.size,
            },
          },
        });

        const newQty = existing
          ? Math.min(existing.quantity + item.quantity, maxAllowed)
          : Math.min(item.quantity, maxAllowed);

        if (newQty < 1) continue;

        await tx.cartItem.upsert({
          where: {
            userId_productId_size: {
              userId: session.user.id,
              productId: item.productId,
              size: item.size,
            },
          },
          update: { quantity: newQty },
          create: {
            userId: session.user.id,
            productId: item.productId,
            size: item.size,
            quantity: newQty,
          },
        });

        count++;
      }

      return count;
    });

    return successResponse({ merged });
  }),
);
