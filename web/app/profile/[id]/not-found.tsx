import Link from "next/link";
import type { Metadata } from "next";

export default function ProfileNotFound() {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center px-4 py-20 text-center">
      <h1 className="text-4xl font-bold text-brand-primary">Profile Not Found</h1>
      <p className="mt-3 text-brand-text/60">
        This profile doesn&apos;t exist or you don&apos;t have access.
      </p>
      <Link
        href="/"
        className="mt-8 rounded-lg bg-brand-primary px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-brand-primary/90"
      >
        Go Home
      </Link>
    </div>
  );
}

export const metadata: Metadata = {
  title: { absolute: "Profile Not Found | Style By Fiza" },
  description: "This profile doesn't exist or you don't have access.",
  robots: { index: false, follow: false },
};