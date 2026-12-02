import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import {
  ALLOWED_TYPES,
  MAX_SIZE,
  DEFAULT_CACHE_CONTROL,
  getExtensionForContentType,
  isAllowedContentType,
  validateImageMagicBytes,
} from "./constants";
import { getPublicUrl, buildS3Key, type PresignedUpload } from "./storage";
import type { UploadAdapter } from "./index";

let s3Client: S3Client | null = null;

function getS3Client(): S3Client {
  if (s3Client) return s3Client;
  s3Client = new S3Client({
    region: process.env.AWS_REGION ?? "us-east-1",
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID ?? "",
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY ?? "",
    },
  });
  return s3Client;
}

function validateContentType(contentType: string): void {
  if (!isAllowedContentType(contentType)) {
    throw new Error(
      `Invalid file type "${contentType}". Allowed: ${ALLOWED_TYPES.join(", ")}`,
    );
  }
}

function validateSize(file: File): void {
  if (file.size <= 0 || file.size > MAX_SIZE) {
    throw new Error(
      `File size invalid (${(file.size / 1024 / 1024).toFixed(1)}MB). Max: 5MB`,
    );
  }
}

function isPrivateNamespace(namespace: string): boolean {
  const clean = namespace.replace(/^\/+/, "");
  return (
    clean.startsWith("payment-proofs/") ||
    clean === "payment-proofs" ||
    clean.startsWith("customize/") ||
    clean === "customize"
  );
}

export class S3Adapter implements UploadAdapter {
  private get client() {
    return getS3Client();
  }
  private get bucket() {
    const bucket = process.env.S3_BUCKET_NAME;
    if (!bucket) {
      throw new Error(
        "S3_BUCKET_NAME environment variable is required when UPLOAD_ADAPTER=s3",
      );
    }
    return bucket;
  }

  async save(
    file: File,
    fileName: string,
    namespace = "products",
  ): Promise<string> {
    validateContentType(file.type);
    validateSize(file);

    const buffer = Buffer.from(await file.arrayBuffer());
    if (!validateImageMagicBytes(buffer, file.type)) {
      throw new Error("File contents do not match declared image type");
    }

    const ext = getExtensionForContentType(file.type);
    const key = buildS3Key({ namespace, fileName, ext });
    const isPrivate = isPrivateNamespace(namespace);

    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: buffer,
        ContentType: file.type,
        CacheControl: isPrivate ? "private, no-store" : DEFAULT_CACHE_CONTROL,
      }),
    );

    if (isPrivate) {
      return `/api/uploads/file?key=${encodeURIComponent(key)}`;
    }
    return getPublicUrl(key);
  }

  async delete(path: string): Promise<void> {
    const key = path.startsWith("http") || path.startsWith("/api/")
      ? this.extractKeyFromUrl(path)
      : path;
    if (!key) return;
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );
  }

  async getPresignedPutUrl(
    contentType: string,
    namespace: string,
    fileName: string,
    contentLength?: number,
  ): Promise<PresignedUpload> {
    validateContentType(contentType);
    if (
      contentLength !== undefined &&
      (typeof contentLength !== "number" ||
        !Number.isFinite(contentLength) ||
        contentLength <= 0 ||
        contentLength > MAX_SIZE)
    ) {
      throw new Error(`File size must be between 1 byte and ${MAX_SIZE / 1024 / 1024}MB`);
    }

    const ext = getExtensionForContentType(contentType);
    const key = buildS3Key({ namespace, fileName, ext });
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: contentType,
      ...(contentLength !== undefined ? { ContentLength: contentLength } : {}),
    });

    const ttl = Number(process.env.S3_PRESIGN_TTL_SECONDS) || 180;
    const uploadUrl = await getSignedUrl(this.client, command, {
      expiresIn: ttl,
    });

    const publicUrl = isPrivateNamespace(namespace)
      ? `/api/uploads/file?key=${encodeURIComponent(key)}`
      : getPublicUrl(key);
    return { key, uploadUrl, publicUrl };
  }

  async getPresignedGetUrl(key: string): Promise<string> {
    const cleanKey = this.extractKeyFromUrl(key);
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: cleanKey,
    });
    return getSignedUrl(this.client, command, { expiresIn: 3600 });
  }

  async getObject(key: string): Promise<{
    body: Uint8Array;
    contentType?: string;
    contentLength?: number;
    etag?: string;
    cacheControl?: string;
  }> {
    const cleanKey = this.extractKeyFromUrl(key);
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: cleanKey,
    });
    const response = await this.client.send(command);
    if (!response.Body) {
      throw new Error(`Empty body returned from S3 for key: ${cleanKey}`);
    }
    const body = await response.Body.transformToByteArray();
    return {
      body,
      contentType: response.ContentType,
      contentLength: response.ContentLength,
      etag: response.ETag,
      cacheControl:
        response.CacheControl ?? "public, max-age=31536000, immutable",
    };
  }

  async objectExists(key: string): Promise<boolean> {
    try {
      const cleanKey = this.extractKeyFromUrl(key);
      await this.client.send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: cleanKey }),
      );
      return true;
    } catch {
      return false;
    }
  }

  private extractKeyFromUrl(url: string): string {
    if (!url) return "";
    try {
      const u =
        url.startsWith("http://") || url.startsWith("https://")
          ? new URL(url)
          : new URL(url, "http://localhost");

      if (u.searchParams.has("key")) {
        const k = u.searchParams.get("key");
        return k ? k.replace(/^\/+/, "") : "";
      }
      return u.pathname.replace(/^\/+/, "");
    } catch {
      return url.replace(/^\/+/, "");
    }
  }
}
