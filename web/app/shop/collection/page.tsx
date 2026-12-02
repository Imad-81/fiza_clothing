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
import { siteUrl } from "@/lib/urls";

type SearchParams = Record<string, string | string[] | undefined>;

function hasActiveFilters(sp: SearchParams): boolean {
  const keys = [
    "q",
    "gender",
    "category",
    "subCategory",
    "minPrice",
    "maxPrice",
    "inStock",
    "sort",
    "limit",
  ];
  if (keys.some((k) => Boolean(sp[k]))) return true;
  const pageRaw = Array.isArray(sp.page) ? sp.page[0] : sp.page;
  return Boolean(pageRaw && Number(pageRaw) > 1);
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}): Promise<Metadata> {
  const sp = await searchParams;
  const parsed = parseProductQuery(sp);
  const filtered = hasActiveFilters(sp);

  const title = parsed.q
    ? `Search: ${parsed.q}`
    : "Ready-to-Wear Collection";
  const description = parsed.q
    ? `Explore ready-to-wear results for "${parsed.q}" at Style By Fiza.`
    : "Explore the complete collection of chic ready-to-wear fashion at Style By Fiza — kurtis, kurti sets, dresses, and festive styles.";

  return {
    title,
    description,
    alternates: {
      canonical: "/shop/collection",
    },
    openGraph: {
      title: `${title} | Style By Fiza`,
      description,
      url: "/shop/collection",
      images: [
        {
          url: "/opengraph-image",
          width: 1200,
          height: 630,
          alt: "Style By Fiza — Ready-to-Wear Collection",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} | Style By Fiza`,
      description,
      images: ["/opengraph-image"],
    },
    ...(filtered ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function CollectionPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const baseUrl = siteUrl();
  const sp = await searchParams;
  const params = parseProductQuery(sp);
  const categories = await fetchAllCategories();
  const { products, pagination } = await fetchProducts(
    { ...params, page: 1 },
    categories,
  );

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Home", url: `${baseUrl}/` },
          { name: "Collection", url: `${baseUrl}/shop/collection` },
        ])}
      />
      <JsonLd
        data={collectionPageJsonLd({
          name: "Ready-to-Wear Collection | Style By Fiza",
          description:
            "Explore the complete collection of chic ready-to-wear fashion at Style By Fiza.",
          url: `${baseUrl}/shop/collection`,
          baseUrl,
          products: products.map((p) => ({ id: p.id, name: p.name })),
        })}
      />
      <ProductGridClient
        basePath="/shop/collection"
        title="Collection"
        initialProducts={products as ProductCardSelect[]}
        initialPagination={pagination as PaginationMeta}
        categories={categories as CategorySelect[]}
      />
    </>
  );
}