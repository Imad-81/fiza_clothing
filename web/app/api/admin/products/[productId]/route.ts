import type { NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { slugify } from "@/lib/slugify";
import { requireAdmin } from "@/lib/api-require-admin";
import { withErrorHandler } from "@/lib/with-error-handler";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
} from "@/lib/api-response";

interface AdminProductRouteContext {
  params: Promise<{ productId: string }>;
}

const getProduct = async (
  _req: NextRequest,
  ctx: AdminProductRouteContext,
) => {
  const { productId } = await ctx.params;

  const product = await prisma.product.findFirst({
    where: { id: productId, deletedAt: null },
  });

  if (!product) {
    return notFoundResponse("Product");
  }

  return successResponse(product);
};

const updateProduct = async (
  req: NextRequest,
  ctx: AdminProductRouteContext,
) => {
  const { productId } = await ctx.params;

  const existing = await prisma.product.findFirst({
    where: { id: productId, deletedAt: null },
    select: { id: true, stock: true },
  });

  if (!existing) {
    return notFoundResponse("Product");
  }

  const body = (await req.json()) as Record<string, unknown>;
  const errors: Record<string, string[]> = {};

  if (body.name !== undefined && (typeof body.name !== "string" || !body.name.trim())) {
    errors.name = ["Name must be a non-empty string"];
  }
  if (
    body.description !== undefined &&
    (typeof body.description !== "string" || !body.description.trim())
  ) {
    errors.description = ["Description must be a non-empty string"];
  }
  if (
    body.price !== undefined &&
    (typeof body.price !== "number" || !Number.isFinite(body.price) || body.price <= 0)
  ) {
    errors.price = ["Price must be a positive number"];
  }
  if (
    body.compareAt !== undefined &&
    body.compareAt !== null &&
    (typeof body.compareAt !== "number" ||
      !Number.isFinite(body.compareAt) ||
      body.compareAt < 0)
  ) {
    errors.compareAt = ["Compare-at price must be a non-negative number"];
  }
  if (
    body.stock !== undefined &&
    (typeof body.stock !== "number" ||
      !Number.isFinite(body.stock) ||
      body.stock < 0 ||
      !Number.isInteger(body.stock))
  ) {
    errors.stock = ["Stock must be a non-negative integer"];
  }
  if (
    body.images !== undefined &&
    (!Array.isArray(body.images) || !body.images.every((i) => typeof i === "string"))
  ) {
    errors.images = ["Images must be an array of strings"];
  }
  if (
    body.sizes !== undefined &&
    (!Array.isArray(body.sizes) || !body.sizes.every((s) => typeof s === "string"))
  ) {
    errors.sizes = ["Sizes must be an array of strings"];
  }
  if (body.category !== undefined && typeof body.category !== "string") {
    errors.category = ["Category must be a string"];
  }
  if (body.subCategory !== undefined && typeof body.subCategory !== "string") {
    errors.subCategory = ["Subcategory must be a string"];
  }
  if (body.featured !== undefined && typeof body.featured !== "boolean") {
    errors.featured = ["Featured must be a boolean"];
  }
  if (body.inStock !== undefined && typeof body.inStock !== "boolean") {
    errors.inStock = ["inStock must be a boolean"];
  }
  if (body.slug !== undefined && typeof body.slug !== "string") {
    errors.slug = ["Slug must be a string"];
  }

  let normalizedSlug: string | undefined;
  if (body.slug !== undefined && typeof body.slug === "string") {
    normalizedSlug = slugify(body.slug);
    if (!normalizedSlug) {
      errors.slug = ["Slug cannot be empty"];
    }
  }

  if (Object.keys(errors).length > 0) {
    return errorResponse("Validation failed", 400, errors);
  }

  if (normalizedSlug) {
    const slugProduct = await prisma.product.findFirst({
      where: { slug: normalizedSlug, deletedAt: null },
      select: { id: true },
    });
    if (slugProduct && slugProduct.id !== productId) {
      return errorResponse("Slug must be unique", 400, {
        slug: [`Slug "${normalizedSlug}" is already taken`],
      });
    }
  }

  if (body.category) {
    const catName = (body.category as string).trim();
    const catExists = await prisma.category.findFirst({
      where: { name: catName },
      select: { id: true },
    });
    if (!catExists) {
      return errorResponse(`Category "${catName}" not found`, 400, {
        category: ["Category does not exist"],
      });
    }
  }

  const data: Record<string, unknown> = {};

  if (typeof body.name === "string") data.name = body.name.trim();
  if (typeof body.description === "string") data.description = body.description.trim();
  if (body.price !== undefined) data.price = body.price;
  if (body.compareAt !== undefined) data.compareAt = body.compareAt;
  if (body.images !== undefined) data.images = body.images;
  if (body.sizes !== undefined) data.sizes = body.sizes;
  if (body.featured !== undefined) data.featured = body.featured;
  if (typeof body.category === "string") {
    const cat = body.category.trim();
    data.category = cat;
    if (!body.subCategory) {
      data.subCategory = cat;
    }
  }
  if (typeof body.subCategory === "string" && body.subCategory.trim()) {
    data.subCategory = body.subCategory.trim();
  }

  if (normalizedSlug !== undefined) {
    data.slug = normalizedSlug;
  }

  if (body.stock !== undefined) {
    data.stock = body.stock;
    data.inStock = (body.stock as number) > 0;
  } else if (typeof body.inStock === "boolean") {
    data.inStock = body.inStock && existing.stock > 0;
  }

  const product = await prisma.product.update({
    where: { id: productId },
    data,
  });

  try {
    revalidatePath("/", "page");
    revalidatePath("/shop", "page");
    revalidatePath("/shop/collection", "page");
    revalidatePath(`/product/${productId}`, "page");
    revalidatePath("/admin/products", "page");
    revalidatePath("/sitemap.xml");
  } catch (err) {
    console.error("Cache revalidation error:", err);
  }

  return successResponse(product);
};

const deleteProduct = async (
  _req: NextRequest,
  ctx: AdminProductRouteContext,
) => {
  const { productId } = await ctx.params;

  const existing = await prisma.product.findFirst({
    where: { id: productId, deletedAt: null },
    select: { id: true, slug: true },
  });

  if (!existing) {
    return notFoundResponse("Product");
  }

  const product = await prisma.$transaction(async (tx) => {
    const updated = await tx.product.update({
      where: { id: productId },
      data: {
        deletedAt: new Date(),
        slug: `${existing.slug}-deleted-${Date.now()}`,
        featured: false,
        inStock: false,
        stock: 0,
      },
    });

    await tx.cartItem.deleteMany({
      where: { productId },
    });

    await tx.wishlistItem.deleteMany({
      where: { productId },
    });

    return updated;
  });

  try {
    revalidatePath("/", "page");
    revalidatePath("/shop", "page");
    revalidatePath("/shop/collection", "page");
    revalidatePath("/shop/[subcategory]", "page");
    revalidatePath(`/product/${productId}`, "page");
    revalidatePath("/admin/products", "page");
    revalidatePath("/sitemap.xml");
  } catch (err) {
    console.error("Cache revalidation error:", err);
  }

  return successResponse(product);
};

export const GET = requireAdmin(withErrorHandler(getProduct));
export const PATCH = requireAdmin(withErrorHandler(updateProduct));
export const DELETE = requireAdmin(withErrorHandler(deleteProduct));
