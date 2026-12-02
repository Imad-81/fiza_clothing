import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Style By Fiza — Online Ready to Wear",
    short_name: "Style By Fiza",
    description:
      "Discover chic, contemporary ready-to-wear women's fashion at Style By Fiza. Shop kurtis, kurti sets, dresses, and boutique ensembles.",
    start_url: "/",
    display: "standalone",
    background_color: "#FAF5F4",
    theme_color: "#1F191B",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
