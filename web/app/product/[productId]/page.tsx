import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import {
  fetchProductById,
  fetchRelatedProducts,
  fetchAllCategories,
  type ProductCardSelect,
} from "@/lib/queries/products";
import ProductCard from "@/components/product-card";
import ProductGallery from "@/components/product-gallery";
import ProductActions from "@/components/product-actions";
import RecentlyViewedTracker from "@/components/recently-viewed-tracker";
import RecentlyViewed from "@/components/recently-viewed";
import { JsonLd } from "@/components/json-ld";
import { productJsonLd, breadcrumbJsonLd } from "@/lib/json-ld";
import { absoluteUrl, siteUrl } from "@/lib/urls";

interface Props {
  params: Promise<{ productId: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { productId } = await params;
  const product = await fetchProductById(productId);

  if (!product) {
    return {
      title: { absolute: "Product Not Found | Style By Fiza" },
      robots: { index: false, follow: false },
    };
  }

  const primaryImg =
    product.images.length > 0 && product.images[0]
      ? absoluteUrl(product.images[0])
      : "/opengraph-image";
  const priceText = `₹${product.price.toLocaleString("en-IN")}`;
  const description = `${product.name} — ${priceText}. ${product.description}`.slice(0, 160);

  return {
    title: product.name,
    description,
    openGraph: {
      title: `${product.name} | Style By Fiza`,
      description,
      url: `/product/${productId}`,
      images: [{ url: primaryImg, alt: product.name }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${product.name} | Style By Fiza`,
      description: `${product.name} — ${priceText} at Style By Fiza.`,
      images: [primaryImg],
    },
    alternates: {
      canonical: `/product/${productId}`,
    },
  };
}

export default async function ProductPage({ params }: Props) {
  const baseUrl = siteUrl();
  const { productId } = await params;
  const product = await fetchProductById(productId);

  if (!product) {
    notFound();
  }

  const slim = {
    id: product.id,
    name: product.name,
    slug: product.slug,
    price: product.price,
    compareAt: product.compareAt,
    images: product.images,
    sizes: product.sizes,
    inStock: product.inStock,
  };

  const related = await fetchRelatedProducts(
    product.subCategory,
    product.id,
  );

  const allCategories = await fetchAllCategories();
  const subCategoryMatch = allCategories.find((c) => c.name === product.subCategory);

  return (
    <>
      <JsonLd data={productJsonLd(product, baseUrl)} />
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Home", url: `${baseUrl}/` },
          { name: "Collection", url: `${baseUrl}/shop/collection` },
          ...(subCategoryMatch
            ? [{ name: product.subCategory, url: `${baseUrl}/shop/${subCategoryMatch.slug}` }]
            : []),
          { name: product.name, url: `${baseUrl}/product/${product.id}` },
        ])}
      />
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-brand-text/55">
        <Link href="/" className="transition-colors hover:text-brand-primary">
          Home
        </Link>
        <span aria-hidden="true">/</span>
        <Link href="/shop/collection" className="transition-colors hover:text-brand-primary">
          Collection
        </Link>
        {subCategoryMatch && (
          <>
            <span aria-hidden="true">/</span>
            <Link
              href={`/shop/${subCategoryMatch.slug}`}
              className="transition-colors hover:text-brand-primary"
            >
              {product.subCategory}
            </Link>
          </>
        )}
        <span aria-hidden="true">/</span>
        <span className="truncate text-brand-primary" aria-current="page">
          {product.name}
        </span>
      </nav>
      <RecentlyViewedTracker product={slim} />

      <div className="flex flex-col gap-10 lg:flex-row">
        <ProductGallery images={product.images} name={product.name} />

        <div className="flex-1 space-y-5">
          <div>
            <h1 className="font-display text-3xl font-bold text-brand-primary sm:text-4xl">
              {product.name}
            </h1>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <span className="text-2xl font-bold text-brand-primary">
                &#8377;{product.price.toLocaleString("en-IN")}
              </span>
              {product.compareAt && product.compareAt > product.price && (
                <span className="text-base text-brand-text/50 line-through">
                  &#8377;{product.compareAt.toLocaleString("en-IN")}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <span className="inline-block rounded-full bg-brand-bg px-3 py-1 text-xs font-medium capitalize text-brand-text/70">
              {product.category}
            </span>
            {product.subCategory !== product.category && (
              <span className="inline-block rounded-full bg-brand-bg px-3 py-1 text-xs font-medium capitalize text-brand-text/70">
                {product.subCategory}
              </span>
            )}
          </div>

          <p className="text-sm leading-relaxed text-brand-text/70">
            {product.description}
          </p>

          <ProductActions
            productId={product.id}
            product={{
              id: product.id,
              name: product.name,
              slug: product.slug,
              price: product.price,
              images: product.images,
            }}
            sizes={product.sizes}
            inStock={product.inStock}
            stock={product.stock}
          />
        </div>
      </div>

      {related.length > 0 && (
        <section className="mt-16">
          <div className="mb-8 text-center">
            <h2 className="font-display text-2xl font-bold text-brand-primary sm:text-3xl">
              You May Also Like
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((p: ProductCardSelect) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
    <RecentlyViewed excludeId={product.id} />
    </>);
}
