import type { Metadata } from "next";
import Accordion from "@/components/accordion";
import type { AccordionItem } from "@/components/accordion";
import { JsonLd } from "@/components/json-ld";
import { breadcrumbJsonLd, faqPageJsonLd } from "@/lib/json-ld";
import { siteUrl } from "@/lib/urls";

export const metadata: Metadata = {
  title: "FAQs",
  description: "Find answers to common questions about orders, shipping, returns, and products at Style By Fiza.",
  alternates: {
    canonical: "/faqs",
  },
  openGraph: {
    title: "FAQs | Style By Fiza",
    description:
      "Find answers to common questions about orders, shipping, returns, and products at Style By Fiza.",
    url: "/faqs",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "Style By Fiza FAQs" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "FAQs | Style By Fiza",
    description:
      "Find answers to common questions about orders, shipping, returns, and products at Style By Fiza.",
    images: ["/opengraph-image"],
  },
};

const orders: AccordionItem[] = [
  {
    title: "How do I place an order?",
    content:
      "Browse our collection, select your preferred items and sizes, then click 'Add to Cart'. When you're ready, proceed to the cart page and click 'Place Order'. Fill in your shipping details, scan the UPI QR code or pay via your UPI app, and attach your Transaction ID / UTR or payment screenshot.",
  },
  {
    title: "What payment methods do you accept?",
    content:
      "We accept UPI payments via Google Pay, PhonePe, Paytm, Cred, BHIM, and any UPI-enabled banking app by scanning our checkout QR code or paying directly to our verified UPI ID.",
  },
];

const shipping: AccordionItem[] = [
  {
    title: "How long does shipping take?",
    content:
      "Orders are delivered within 5–7 business days across India once payment is verified. Metro cities typically receive orders within 3–5 business days.",
  },
  {
    title: "How do I track my order?",
    content:
      "You can track your order anytime by signing in to your account and visiting the 'My Orders' section.",
  },
];

const returns: AccordionItem[] = [
  {
    title: "What is your return policy?",
    content:
      "We offer a 7-day return window from the date of delivery. Items must be unworn, unwashed, and with all tags attached. To initiate a return, email us at styleby.fiza@gmail.com with your order ID. Refunds are processed within 5–7 business days after we inspect the returned item.",
  },
];

const products: AccordionItem[] = [
  {
    title: "How do I find my size?",
    content:
      "Refer to our detailed size chart available on every product page. For the best fit, measure your bust, waist, and hip using a measuring tape and compare with the chart. If you're between sizes, we recommend sizing up for a comfortable fit.",
  },
];

export default function FaqsPage() {
  const baseUrl = siteUrl();
  const allFaqs = [...orders, ...shipping, ...returns, ...products].map((item) => ({
    question: item.title,
    answer: typeof item.content === "string" ? item.content : "",
  }));

  return (
    <>
      <JsonLd data={faqPageJsonLd(allFaqs, `${baseUrl}/faqs`)} />
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Home", url: `${baseUrl}/` },
          { name: "FAQs", url: `${baseUrl}/faqs` },
        ])}
      />
      <div className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6 sm:py-24">
      <h1 className="text-3xl font-bold tracking-tight text-brand-primary sm:text-4xl">
        Frequently Asked Questions
      </h1>
      <p className="mt-3 text-base leading-relaxed text-brand-text/70">
        Find quick answers to common questions about our products and services.
      </p>

      <section className="mt-12">
        <h2 className="mb-4 text-xl font-semibold text-brand-primary">Orders</h2>
        <Accordion items={orders} />
      </section>

      <section className="mt-10">
        <h2 className="mb-4 text-xl font-semibold text-brand-primary">Shipping</h2>
        <Accordion items={shipping} />
      </section>

      <section className="mt-10">
        <h2 className="mb-4 text-xl font-semibold text-brand-primary">Returns</h2>
        <Accordion items={returns} />
      </section>

      <section className="mt-10">
        <h2 className="mb-4 text-xl font-semibold text-brand-primary">Products</h2>
        <Accordion items={products} />
      </section>
      </div>
    </>
  );
}
