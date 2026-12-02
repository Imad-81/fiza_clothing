import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/urls";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = siteUrl();
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/shop/", "/product/"],
        disallow: [
          "/admin",
          "/customize",
          "/sign-in",
          "/sign-up",
          "/orders",
          "/place-order",
          "/profile",
          "/status",
          "/wishlist",
          "/cart",
          "/api/",
        ],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
    host: baseUrl,
  };
}
