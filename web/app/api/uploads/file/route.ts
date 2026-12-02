import { NextResponse } from "next/server";
import { getUploadAdapter } from "@/lib/uploads";
import { isAdmin } from "@/lib/is-admin";

const PRIVATE_PREFIXES = ["payment-proofs/", "customize/"] as const;

function stripKeyPrefix(rawKey: string): string {
  const clean = rawKey.replace(/^\/+/, "");
  const prefix = (process.env.S3_KEY_PREFIX ?? "").replace(/^\/+|\/+$/g, "");
  if (prefix && clean.startsWith(`${prefix}/`)) {
    return clean.slice(prefix.length + 1);
  }
  return clean;
}

function getPrivatePrefix(
  logicalKey: string,
): (typeof PRIVATE_PREFIXES)[number] | null {
  for (const prefix of PRIVATE_PREFIXES) {
    if (logicalKey.startsWith(prefix)) {
      return prefix;
    }
  }
  return null;
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const key = searchParams.get("key");

  if (!key) {
    return new NextResponse("Key parameter is required", { status: 400 });
  }

  if (key.includes("\0") || key.split(/[\\/]/).includes("..")) {
    return new NextResponse("Invalid key", { status: 400 });
  }

  const cleanKey = key.replace(/^\/+/, "");
  const logicalKey = stripKeyPrefix(cleanKey);
  const privatePrefix = getPrivatePrefix(logicalKey);

  if (privatePrefix) {
    const { isAdmin: admin, session } = await isAdmin();
    if (!session?.user?.id) {
      return new NextResponse("Unauthorized", { status: 401 });
    }
    const ownerPrefix = `${privatePrefix}${session.user.id}/`;
    if (!admin && !logicalKey.startsWith(ownerPrefix)) {
      return new NextResponse("Forbidden", { status: 403 });
    }
  }

  const adapter = getUploadAdapter();

  if (adapter.getObject) {
    try {
      const obj = await adapter.getObject(cleanKey);
      const headers: Record<string, string> = {
        "Content-Type": obj.contentType || "application/octet-stream",
        "Cache-Control": privatePrefix
          ? "private, no-store"
          : obj.cacheControl || "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "sandbox",
      };

      if (obj.contentLength !== undefined) {
        headers["Content-Length"] = obj.contentLength.toString();
      }
      if (obj.etag) {
        headers["ETag"] = obj.etag;
      }

      return new NextResponse(Buffer.from(obj.body), {
        status: 200,
        headers,
      });
    } catch {
      return new NextResponse("File not found or access denied", {
        status: 404,
      });
    }
  }

  if (adapter.getPresignedGetUrl) {
    try {
      const signedUrl = await adapter.getPresignedGetUrl(cleanKey);
      return NextResponse.redirect(signedUrl, { status: 307 });
    } catch {
      return new NextResponse("File not found or access denied", {
        status: 404,
      });
    }
  }

  const fallbackKey = cleanKey.startsWith("uploads/")
    ? `/${cleanKey}`
    : `/uploads/${cleanKey}`;
  return NextResponse.redirect(new URL(fallbackKey, req.url), { status: 307 });
}
