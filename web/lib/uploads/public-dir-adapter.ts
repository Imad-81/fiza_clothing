import { writeFile, mkdir, unlink, readFile } from "node:fs/promises";
import { join, extname, resolve, sep } from "node:path";
import {
  ALLOWED_TYPES,
  MAX_SIZE,
  getExtensionForContentType,
  isAllowedContentType,
  validateImageMagicBytes,
} from "./constants";
import type { UploadAdapter } from "./index";

const MIME_MAP: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".avif": "image/avif",
};

const PRIVATE_NAMESPACES = ["payment-proofs/", "customize/"] as const;

function isPrivateNamespace(pathOrKey: string): boolean {
  const clean = pathOrKey.replace(/^\/+/, "");
  return PRIVATE_NAMESPACES.some((prefix) => clean.startsWith(prefix));
}

function resolveContainedPath(baseDir: string, relativePath: string): string {
  if (!relativePath || relativePath.includes("\0")) {
    throw new Error("Invalid file path");
  }
  const resolvedBase = resolve(baseDir);
  const resolvedTarget = resolve(resolvedBase, relativePath);
  if (
    resolvedTarget !== resolvedBase &&
    !resolvedTarget.startsWith(resolvedBase + sep)
  ) {
    throw new Error("Path traversal detected");
  }
  return resolvedTarget;
}

export class PublicDirAdapter implements UploadAdapter {
  private baseDir: string;
  private privateDir: string;

  constructor(baseDir?: string) {
    this.baseDir = baseDir ?? join(process.cwd(), "public", "uploads");
    this.privateDir = join(process.cwd(), "storage", "uploads");
  }

  async save(
    file: File,
    fileName: string,
    namespace?: string,
  ): Promise<string> {
    if (!isAllowedContentType(file.type)) {
      throw new Error(
        `Invalid file type "${file.type}". Allowed: ${ALLOWED_TYPES.join(", ")}`,
      );
    }
    if (file.size <= 0 || file.size > MAX_SIZE) {
      throw new Error(
        `File size invalid (${(file.size / 1024 / 1024).toFixed(1)}MB). Max: 5MB`,
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (!validateImageMagicBytes(buffer, file.type)) {
      throw new Error("File contents do not match declared image type");
    }

    const ext = getExtensionForContentType(file.type);
    const stem = fileName
      .replace(/\.[^.]+$/, "")
      .replace(/[^a-zA-Z0-9._-]/g, "_")
      .slice(0, 64);
    const uniqueName = `${Date.now()}-${stem || "upload"}.${ext}`;

    const cleanNamespace = namespace
      ? namespace.replace(/^\/+|\/+$/g, "")
      : "";
    if (cleanNamespace.split(/[\\/]/).includes("..")) {
      throw new Error("Invalid namespace");
    }

    const isPrivate = cleanNamespace && isPrivateNamespace(`${cleanNamespace}/`);
    const rootDir = isPrivate ? this.privateDir : this.baseDir;
    const relativeKey = cleanNamespace
      ? `${cleanNamespace}/${uniqueName}`
      : uniqueName;

    const targetPath = resolveContainedPath(rootDir, relativeKey);
    await mkdir(resolve(targetPath, ".."), { recursive: true });
    await writeFile(targetPath, buffer);

    if (isPrivate) {
      return `/api/uploads/file?key=${encodeURIComponent(relativeKey)}`;
    }
    return `/uploads/${relativeKey}`;
  }

  async delete(pathOrKey: string): Promise<void> {
    const clean = pathOrKey.replace(/^\/+/, "").replace(/^uploads\//, "");
    if (!clean) return;
    const rootDir = isPrivateNamespace(clean) ? this.privateDir : this.baseDir;
    try {
      const fullPath = resolveContainedPath(rootDir, clean);
      await unlink(fullPath).catch(() => {});
    } catch {
      // Ignore invalid traversal paths on delete
    }
  }

  async getObject(key: string): Promise<{
    body: Uint8Array;
    contentType?: string;
    contentLength?: number;
    etag?: string;
    cacheControl?: string;
  }> {
    const cleanPath = key.replace(/^\/+/, "").replace(/^uploads\//, "");
    const rootDir = isPrivateNamespace(cleanPath)
      ? this.privateDir
      : this.baseDir;
    const fullPath = resolveContainedPath(rootDir, cleanPath);
    const buffer = await readFile(fullPath);
    const ext = extname(fullPath).toLowerCase();
    const contentType = MIME_MAP[ext] || "application/octet-stream";
    return {
      body: buffer,
      contentType,
      contentLength: buffer.length,
      cacheControl: isPrivateNamespace(cleanPath)
        ? "private, no-store"
        : "public, max-age=31536000, immutable",
    };
  }
}
