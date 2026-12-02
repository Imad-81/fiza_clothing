import { notFound } from "next/navigation";
import type { Metadata } from "next";
import {
  parseProductQuery,
  fetchProducts,
  fetchAllCategories,
  type CategorySelect,
  type ProductCardSelect,
} from "@/lib/queries/products";
import type { PaginationMeta } from "@/lib/types";
import ProductGridClient from "@/components/shop/product-grid-client";
import { JsonLd } from "@/components/json-ld";
import { breadcrumbJsonLd, collectionPageJsonLd } from "@/lib/json-ld";
import { absoluteUrl, siteUrl } from "@/lib/urls";

type SearchParams = Record<string, string | string[] | undefined>;

interface Props {
  params: Promise<{ subcategory: string }>;
  searchParams: Promise<SearchParams>;
}

function hasSubcategoryFilters(sp: SearchParams): boolean {
  const keys = ["q", "minPrice", "maxPrice", "inStock", "sort", "limit"];
  if (keys.some((k) => Boolean(sp[k]))) return true;
  const pageRaw = Array.isArray(sp.page) ? sp.page[0] : sp.page;
  return Boolean(pageRaw && Number(pageRaw) > 1);
}

export async function generateMetadata({
  params,
  searchParams,
}: Props): Promise<Metadata> {
  const { subcategory } = await params;
  const sp = await searchParams;
  const categories = await fetchAllCategories();
  const category = categories.find((c) => c.slug === subcategory);

  if (!category) {
    return {
      title: { absolute: "Category Not Found | Style By Fiza" },
      robots: { index: false, follow: false },
    };
  }

  const desc =
    category.description ||
    `Shop our curated ${category.name} ready-to-wear collection at Style By Fiza. Filter by price and availability.`;
  const ogImage = category.image ? absoluteUrl(category.image) : "/opengraph-image";
  const filtered = hasSubcategoryFilters(sp);

  return {
    title: category.name,
    description: desc,
    openGraph: {
      title: `${category.name} | Style By Fiza`,
      description: desc,
      url: `/shop/${subcategory}`,
      images: [{ url: ogImage, alt: category.name }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${category.name} | Style By Fiza`,
      description: desc,
      images: [ogImage],
    },
    alternates: {
      canonical: `/shop/${subcategory}`,
    },
    ...(filtered ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const baseUrl = siteUrl();
  const { subcategory } = await params;
  const categories = await fetchAllCategories();
  const category = categories.find((c) => c.slug === subcategory);

  if (!category) {
    notFound();
  }

  const sp = await searchParams;
  const queryParams = parseProductQuery(sp);

  const { products, pagination } = await fetchProducts(
    {
      ...queryParams,
      gender: undefined,
      category: undefined,
      page: 1,
      subCategory: [category.name],
    },
    categories,
  );

  const categoryUrl = `${baseUrl}/shop/${subcategory}`;
  const categoryDesc =
    category.description ||
    `Browse our ${category.name} ready-to-wear collection at Style By Fiza.`;

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Home", url: `${baseUrl}/` },
          { name: "Collection", url: `${baseUrl}/shop/collection` },
          { name: category.name, url: categoryUrl },
        ])}
      />
      <JsonLd
        data={collectionPageJsonLd({
          name: `${category.name} | Style By Fiza`,
          description: categoryDesc,
          url: categoryUrl,
          baseUrl,
          products: products.map((p) => ({ id: p.id, name: p.name })),
        })}
      />
      <ProductGridClient
        basePath={`/shop/${subcategory}`}
        title={category.name}
        description={category.description}
        initialProducts={products as ProductCardSelect[]}
        initialPagination={pagination as PaginationMeta}
        categories={categories as CategorySelect[]}
        fixedParams={{ subCategory: category.name }}
        isSubcategoryPage
      />
    </>
  );
}