import { absoluteUrl } from "@/lib/urls";

export interface JsonLdBreadcrumbItem {
  name: string;
  url: string;
}

export interface JsonLdFaqItem {
  question: string;
  answer: string;
}

export function organizationJsonLd(baseUrl: string) {
  return {
    "@context": "https://schema.org",
    "@type": "ClothingStore",
    "@id": `${baseUrl}/#organization`,
    name: "Style By Fiza",
    url: baseUrl,
    logo: `${baseUrl}/icon.png`,
    image: `${baseUrl}/opengraph-image`,
    description:
      "Chic, contemporary ready-to-wear women's fashion boutique offering kurtis, kurti sets, dresses, and festive ensembles across India.",
    telephone: "+91 7032678048",
    email: "styleby.fiza@gmail.com",
    priceRange: "₹₹",
    currenciesAccepted: "INR",
    areaServed: {
      "@type": "Country",
      name: "India",
    },
    address: {
      "@type": "PostalAddress",
      addressLocality: "Hyderabad",
      addressRegion: "Telangana",
      addressCountry: "IN",
    },
    openingHoursSpecification: [
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: [
          "Monday",
          "Tuesday",
          "Wednesday",
          "Thursday",
          "Friday",
          "Saturday",
        ],
        opens: "10:00",
        closes: "19:00",
      },
    ],
    sameAs: ["https://www.instagram.com/styleby.fiza"],
    contactPoint: {
      "@type": "ContactPoint",
      telephone: "+91 7032678048",
      contactType: "customer service",
      availableLanguage: ["English", "Hindi"],
    },
  };
}

export function websiteJsonLd(baseUrl: string) {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${baseUrl}/#website`,
    name: "Style By Fiza",
    url: baseUrl,
    inLanguage: "en-IN",
    publisher: {
      "@id": `${baseUrl}/#organization`,
    },
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${baseUrl}/shop/collection?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

export function breadcrumbJsonLd(items: JsonLdBreadcrumbItem[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

export function productJsonLd(
  product: {
    id: string;
    name: string;
    description: string;
    price: number;
    compareAt?: number | null;
    images: string[];
    category?: string;
    subCategory?: string;
    inStock: boolean;
  },
  baseUrl: string,
) {
  const productUrl = `${baseUrl}/product/${product.id}`;
  const resolvedImages = product.images
    .filter(Boolean)
    .map((img) => (img.startsWith("http") ? img : absoluteUrl(img)));
  const priceValidUntil = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${productUrl}#product`,
    name: product.name,
    description: product.description,
    url: productUrl,
    sku: product.id,
    brand: {
      "@type": "Brand",
      name: "Style By Fiza",
    },
    category: product.subCategory || product.category || "Ready to Wear",
    image: resolvedImages.length > 0 ? resolvedImages : [`${baseUrl}/opengraph-image`],
    offers: {
      "@type": "Offer",
      url: productUrl,
      price: product.price,
      priceCurrency: "INR",
      itemCondition: "https://schema.org/NewCondition",
      priceValidUntil,
      availability: product.inStock
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
      seller: {
        "@type": "Organization",
        "@id": `${baseUrl}/#organization`,
        name: "Style By Fiza",
      },
      shippingDetails: {
        "@type": "OfferShippingDetails",
        shippingRate: {
          "@type": "MonetaryAmount",
          value: 50,
          currency: "INR",
        },
        shippingDestination: {
          "@type": "DefinedRegion",
          addressCountry: "IN",
        },
        deliveryTime: {
          "@type": "ShippingDeliveryTime",
          handlingTime: {
            "@type": "QuantitativeValue",
            minValue: 1,
            maxValue: 2,
            unitCode: "DAY",
          },
          transitTime: {
            "@type": "QuantitativeValue",
            minValue: 3,
            maxValue: 7,
            unitCode: "DAY",
          },
        },
      },
      hasMerchantReturnPolicy: {
        "@type": "MerchantReturnPolicy",
        applicableCountry: "IN",
        returnPolicyCategory:
          "https://schema.org/MerchantReturnFiniteReturnWindow",
        merchantReturnDays: 7,
        returnMethod: "https://schema.org/ReturnByMail",
        returnFees: "https://schema.org/ReturnShippingFees",
      },
    },
  };
}

export function collectionPageJsonLd(opts: {
  name: string;
  description: string;
  url: string;
  baseUrl: string;
  products: { id: string; name: string }[];
}) {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${opts.url}#webpage`,
    name: opts.name,
    description: opts.description,
    url: opts.url,
    isPartOf: {
      "@id": `${opts.baseUrl}/#website`,
    },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: opts.products.length,
      itemListElement: opts.products.map((p, i) => ({
        "@type": "ListItem",
        position: i + 1,
        url: `${opts.baseUrl}/product/${p.id}`,
        name: p.name,
      })),
    },
  };
}

export function faqPageJsonLd(items: JsonLdFaqItem[], url: string) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "@id": `${url}#faq`,
    url,
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}

export function aboutPageJsonLd(url: string, baseUrl: string) {
  return {
    "@context": "https://schema.org",
    "@type": "AboutPage",
    "@id": `${url}#webpage`,
    name: "About Style By Fiza",
    url,
    isPartOf: { "@id": `${baseUrl}/#website` },
    about: { "@id": `${baseUrl}/#organization` },
  };
}

export function contactPageJsonLd(url: string, baseUrl: string) {
  return {
    "@context": "https://schema.org",
    "@type": "ContactPage",
    "@id": `${url}#webpage`,
    name: "Contact Style By Fiza",
    url,
    isPartOf: { "@id": `${baseUrl}/#website` },
    mainEntity: { "@id": `${baseUrl}/#organization` },
  };
}

export function bespokeServiceJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    name: "Bespoke Wear Customization",
    provider: {
      "@type": "ClothingStore",
      name: "Style By Fiza",
    },
    description:
      "Commission custom, made-to-order clothing — choose your garment, neckline, sleeves, fabric, and styling.",
    serviceType: "Bespoke Tailoring & Customization",
    areaServed: {
      "@type": "Country",
      name: "India",
    },
    availableChannel: {
      "@type": "ServiceChannel",
      serviceUrl: "/shop/collection",
    },
  };
}
