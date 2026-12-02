import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleApiError } from "@/lib/api-errors";
import { successResponse, notFoundResponse } from "@/lib/api-response";

export const GET = async (
  _req: NextRequest,
  ctx: { params: Promise<{ productId: string }> },
) => {
  try {
    const { productId } = await ctx.params;

    const product = await prisma.product.findFirst({
      where: { id: productId, deletedAt: null },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        price: true,
        compareAt: true,
        images: true,
        category: true,
        subCategory: true,
        sizes: true,
        inStock: true,
        stock: true,
        createdAt: true,
      },
    });

    if (!product) {
      return notFoundResponse("Product");
    }

    return successResponse(product);
  } catch (error) {
    return handleApiError(error);
  }
};
