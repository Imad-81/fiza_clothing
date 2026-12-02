import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Inter, Cormorant_Garamond, IBM_Plex_Mono } from "next/font/google";
import Navbar from "@/components/navbar";
import Footer from "@/components/footer";
import Preloader from "@/components/preloader";
import ScrollProgress from "@/components/scroll-progress";
import { ScrollToTop } from "@/components/scroll-to-top";
import "./globals.css";

const canela = localFont({
  src: "../public/fonts/canela/Canela-Bold.woff2",
  weight: "700",
  style: "normal",
  variable: "--font-canela",
});

const canelaDeck = localFont({
  src: [
    {
      path: "../public/fonts/canela/CanelaDeck-Regular.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "../public/fonts/canela/CanelaDeck-Bold.woff2",
      weight: "700",
      style: "normal",
    },
  ],
  variable: "--font-canela-deck",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const cormorantGaramond = Cormorant_Garamond({
  variable: "--font-serif",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const ibmPlexMono = IBM_Plex_Mono({
  variable: "--font-ibm-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500", "700"],
});

import { siteUrl } from "@/lib/urls";

const baseUrl = siteUrl();

export const metadata: Metadata = {
  metadataBase: new URL(baseUrl),
  title: {
    template: "%s | Style By Fiza",
    default: "Style By Fiza | Online Ready to Wear",
  },
  description:
    "Discover chic, contemporary ready-to-wear clothing at Style By Fiza. Shop kurtis, kurti sets, dresses, and boutique fashion across India.",
  applicationName: "Style By Fiza",
  category: "fashion",
  referrer: "origin-when-cross-origin",
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon.png", type: "image/png", sizes: "512x512" },
    ],
    shortcut: "/favicon.ico",
    apple: [
      { url: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  keywords: [
    "ready to wear",
    "women fashion India",
    "kurtis",
    "kurti sets",
    "anarkalis",
    "ethnic wear online",
    "Style By Fiza",
    "boutique fashion",
    "online ready to wear",
  ],
  openGraph: {
    type: "website",
    siteName: "Style By Fiza",
    locale: "en_IN",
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
    images: ["/opengraph-image"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${canela.variable} ${canelaDeck.variable} ${inter.variable} ${cormorantGaramond.variable} ${ibmPlexMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <Preloader />
        <ScrollProgress />
        <ScrollToTop />
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-[100] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-brand-primary focus:shadow-lg"
        >
          Skip to content
        </a>
        <Navbar />
        <main id="main-content" className="flex-1">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
