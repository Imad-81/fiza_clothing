import type { Metadata } from "next";
import Hero from "@/components/hero";
import Marquee from "@/components/marquee";
import SmoothScroll from "@/components/smooth-scroll";
import FeaturedProducts from "@/components/featured-products";
import CategoryCards from "@/components/category-cards";
import NewsletterSection from "@/components/newsletter-section";
import RecentlyViewed from "@/components/recently-viewed";
import { JsonLd } from "@/components/json-ld";
import { organizationJsonLd, websiteJsonLd } from "@/lib/json-ld";
import { siteUrl } from "@/lib/urls";

const homeDescription =
  "Discover chic ready-to-wear fashion at Style By Fiza. Shop contemporary kurtis, kurti sets, dresses, and boutique styles across India.";

export const metadata: Metadata = {
  title: "Style By Fiza | Online Ready to Wear",
  description: homeDescription,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "Style By Fiza | Online Ready to Wear",
    description: homeDescription,
    url: "/",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "Style By Fiza — Online Ready to Wear",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Style By Fiza | Online Ready to Wear",
    description: homeDescription,
    images: ["/opengraph-image"],
  },
};

export default function Home() {
  const baseUrl = siteUrl();
  return (
    <>
      <SmoothScroll />
      <Hero />
      <Marquee />
      <FeaturedProducts />
      <RecentlyViewed />
      <CategoryCards />
      <NewsletterSection />
      <JsonLd data={organizationJsonLd(baseUrl)} />
      <JsonLd data={websiteJsonLd(baseUrl)} />
    </>
  );
}
