import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { slugify } from "@/lib/slugify";
import { requireAdmin } from "@/lib/api-require-admin";
import { withErrorHandler } from "@/lib/with-error-handler";
import { successResponse, errorResponse } from "@/lib/api-response";

function isFiniteNonNeg(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n) && n >= 0;
}

function isFinitePos(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n) && n > 0;
}

function isStringArray(val: unknown): val is string[] {
  return Array.isArray(val) && val.every((v) => typeof v === "string");
}

function validateProductBody(body: Record<string, unknown>, isUpdate = false) {
  const errors: Record<string, string[]> = {};

  if (!isUpdate) {
    if (!body.name || typeof body.name !== "string" || !body.name.trim()) {
      errors.name = ["Name is required"];
    }
    if (!body.description || typeof body.description !== "string" || !body.description.trim()) {
      errors.description = ["Description is required"];
    }
    if (!isFinitePos(body.price)) {
      errors.price = ["Price must be a positive number"];
    }
    if (!body.category || typeof body.category !== "string" || !body.category.trim()) {
      errors.category = ["Category is required"];
    }
  }

  if (body.slug !== undefined && typeof body.slug !== "string") {
    errors.slug = ["Slug must be a string"];
  }
  if (body.price !== undefined && !isFinitePos(body.price)) {
    errors.price = ["Price must be a positive number"];
  }
  if (
    body.compareAt !== undefined &&
    body.compareAt !== null &&
    !isFiniteNonNeg(body.compareAt)
  ) {
    errors.compareAt = ["Compare-at price must be a non-negative number"];
  }
  if (
    body.stock !== undefined &&
    (!isFiniteNonNeg(body.stock) || !Number.isInteger(body.stock))
  ) {
    errors.stock = ["Stock must be a non-negative integer"];
  }
  if (body.images !== undefined && !isStringArray(body.images)) {
    errors.images = ["Images must be an array of strings"];
  }
  if (body.sizes !== undefined && !isStringArray(body.sizes)) {
    errors.sizes = ["Sizes must be an array of strings"];
  }
  if (body.featured !== undefined && typeof body.featured !== "boolean") {
    errors.featured = ["Featured must be a boolean"];
  }
  if (body.subCategory !== undefined && typeof body.subCategory !== "string") {
    errors.subCategory = ["Subcategory must be a string"];
  }

  return Object.keys(errors).length > 0 ? errors : null;
}

const listProducts = async (req: Request) => {
  const url = new URL(req.url);
  const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
  const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit")) || 20));
  const skip = (page - 1) * limit;
  const search = url.searchParams.get("q")?.trim();
  const category = url.searchParams.get("category");
  const inStockParam = url.searchParams.get("inStock");

  const where: Record<string, unknown> = {
    deletedAt: null,
  };

  if (search && search.length >= 2) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { description: { contains: search, mode: "insensitive" } },
      { category: { contains: search, mode: "insensitive" } },
    ];
  }
  if (category) {
    where.category = category;
  }
  if (inStockParam === "true") {
    where.inStock = true;
  } else if (inStockParam === "false") {
    where.inStock = false;
  }

  const [total, products] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const totalPages = Math.ceil(total / limit);

  return successResponse({
    products,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
  });
};

const createProduct = async (req: Request) => {
  const body = (await req.json()) as Record<string, unknown>;

  const validationErrors = validateProductBody(body);
  if (validationErrors) {
    return errorResponse("Validation failed", 400, validationErrors);
  }

  const name = (body.name as string).trim();
  const description = (body.description as string).trim();
  const price = body.price as number;
  const compareAt =
    typeof body.compareAt === "number" ? body.compareAt : null;
  const images = (body.images as string[] | undefined) ?? [];
  const sizes = (body.sizes as string[] | undefined) ?? [];
  const stock = typeof body.stock === "number" ? body.stock : 0;
  const featured = typeof body.featured === "boolean" ? body.featured : false;

  const rawSlug = typeof body.slug === "string" ? body.slug.trim() : "";
  const slug = slugify(rawSlug || name);
  if (!slug) {
    return errorResponse("Invalid product slug", 400, {
      slug: ["Slug cannot be empty"],
    });
  }

  const categoryName = (body.category as string).trim();
  const subCategory =
    typeof body.subCategory === "string" && body.subCategory.trim()
      ? body.subCategory.trim()
      : categoryName;

  const existingCategory = await prisma.category.findFirst({
    where: { name: categoryName },
    select: { id: true },
  });
  if (!existingCategory) {
    const allCats = await prisma.category.findMany({ select: { name: true } });
    return errorResponse(
      `Category "${categoryName}" not found. Valid categories: ${allCats.map((c) => c.name).join(", ")}`,
      400,
    );
  }

  const existingSlug = await prisma.product.findUnique({
    where: { slug },
    select: { id: true },
  });
  if (existingSlug) {
    return errorResponse(`A product with slug "${slug}" already exists`, 400, {
      slug: ["Slug must be unique"],
    });
  }

  const autoInStock =
    typeof body.inStock === "boolean" ? body.inStock && stock > 0 : stock > 0;

  const product = await prisma.product.create({
    data: {
      name,
      slug,
      description,
      price,
      compareAt,
      images,
      category: categoryName,
      subCategory,
      sizes,
      stock,
      inStock: autoInStock,
      featured,
    },
  });

  try {
    revalidatePath("/", "page");
    revalidatePath("/shop", "page");
    revalidatePath("/shop/collection", "page");
    revalidatePath("/admin/products", "page");
    revalidatePath("/sitemap.xml");
  } catch (err) {
    console.error("Cache revalidation error:", err);
  }

  return successResponse(product, 201);
};

export const GET = requireAdmin(withErrorHandler(listProducts));
export const POST = requireAdmin(withErrorHandler(createProduct));
