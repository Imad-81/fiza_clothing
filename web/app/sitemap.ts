import type { MetadataRoute } from "next";
import { prisma } from "@/lib/prisma";
import { fetchAllCategories } from "@/lib/queries/products";
import { absoluteUrl, siteUrl } from "@/lib/urls";

export const dynamic = "force-dynamic";

const STATIC_POLICY_DATE = new Date("2026-07-01T00:00:00.000Z");

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = siteUrl();
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: baseUrl, lastModified: now, changeFrequency: "daily", priority: 1.0 },
    { url: `${baseUrl}/shop/collection`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${baseUrl}/about`, lastModified: STATIC_POLICY_DATE, changeFrequency: "monthly", priority: 0.5 },
    { url: `${baseUrl}/contact`, lastModified: STATIC_POLICY_DATE, changeFrequency: "monthly", priority: 0.5 },
    { url: `${baseUrl}/faqs`, lastModified: STATIC_POLICY_DATE, changeFrequency: "monthly", priority: 0.5 },
    { url: `${baseUrl}/support`, lastModified: STATIC_POLICY_DATE, changeFrequency: "monthly", priority: 0.4 },
    { url: `${baseUrl}/privacypolicy`, lastModified: STATIC_POLICY_DATE, changeFrequency: "yearly", priority: 0.3 },
    { url: `${baseUrl}/shippingpolicy`, lastModified: STATIC_POLICY_DATE, changeFrequency: "yearly", priority: 0.3 },
    { url: `${baseUrl}/refundpolicy`, lastModified: STATIC_POLICY_DATE, changeFrequency: "yearly", priority: 0.3 },
    { url: `${baseUrl}/termsconditions`, lastModified: STATIC_POLICY_DATE, changeFrequency: "yearly", priority: 0.3 },
  ];

  const products = await prisma.product.findMany({
    where: { deletedAt: null },
    select: { id: true, updatedAt: true, images: true },
    orderBy: { updatedAt: "desc" },
  });

  const productRoutes: MetadataRoute.Sitemap = products.map((p) => {
    const imgs = p.images.filter(Boolean).slice(0, 4).map(absoluteUrl);
    return {
      url: `${baseUrl}/product/${p.id}`,
      lastModified: p.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.8,
      ...(imgs.length > 0 ? { images: imgs } : {}),
    };
  });

  const categories = await fetchAllCategories();
  const categoryRoutes: MetadataRoute.Sitemap = categories.map((c) => ({
    url: `${baseUrl}/shop/${c.slug}`,
    lastModified: now,
    changeFrequency: "weekly" as const,
    priority: 0.7,
    ...(c.image ? { images: [absoluteUrl(c.image)] } : {}),
  }));

  return [...staticRoutes, ...productRoutes, ...categoryRoutes];
}
