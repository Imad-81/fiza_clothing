import type { Metadata } from "next";
import ContactClient from "./contact-client";
import { JsonLd } from "@/components/json-ld";
import { breadcrumbJsonLd, contactPageJsonLd } from "@/lib/json-ld";
import { siteUrl } from "@/lib/urls";

export const metadata: Metadata = {
  title: "Contact Us",
  description:
    "Get in touch with Style By Fiza. Call, email, or message us. We're here to help with any questions or orders.",
  alternates: {
    canonical: "/contact",
  },
  openGraph: {
    title: "Contact Us | Style By Fiza",
    description:
      "Get in touch with Style By Fiza. Call, email, or message us.",
    url: "/contact",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "Contact Style By Fiza" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Contact Us | Style By Fiza",
    description:
      "Get in touch with Style By Fiza. Call, email, or message us.",
    images: ["/opengraph-image"],
  },
};

export default function ContactPage() {
  const baseUrl = siteUrl();
  return (
    <>
      <JsonLd data={contactPageJsonLd(`${baseUrl}/contact`, baseUrl)} />
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Home", url: `${baseUrl}/` },
          { name: "Contact Us", url: `${baseUrl}/contact` },
        ])}
      />
      <ContactClient />
    </>
  );
}
