/* eslint-disable @typescript-eslint/no-require-imports */
import type { PresignedUpload } from "./storage";

export interface UploadAdapter {
  save(file: File, fileName: string, namespace?: string): Promise<string>;
  delete(path: string): Promise<void>;
  getPresignedPutUrl?(
    contentType: string,
    namespace: string,
    fileName: string,
    contentLength?: number,
  ): Promise<PresignedUpload>;
  getPresignedGetUrl?(key: string): Promise<string>;
  getObject?(key: string): Promise<{
    body: Uint8Array;
    contentType?: string;
    contentLength?: number;
    etag?: string;
    cacheControl?: string;
  }>;
  objectExists?(key: string): Promise<boolean>;
}

export type UploadAdapterType = "public" | "s3";

const adapterCache = new Map<UploadAdapterType, UploadAdapter>();

export function getUploadAdapter(type?: UploadAdapterType): UploadAdapter {
  const envType = process.env.UPLOAD_ADAPTER === "s3" ? "s3" : "public";
  const resolved: UploadAdapterType = type ?? envType;

  const existing = adapterCache.get(resolved);
  if (existing) return existing;

  let adapter: UploadAdapter;
  if (resolved === "s3") {
    const { S3Adapter } = require("./s3-adapter") as {
      S3Adapter: new () => UploadAdapter;
    };
    adapter = new S3Adapter();
  } else {
    const { PublicDirAdapter } = require("./public-dir-adapter") as {
      PublicDirAdapter: new (baseDir?: string) => UploadAdapter;
    };
    adapter = new PublicDirAdapter();
  }

  adapterCache.set(resolved, adapter);
  return adapter;
}
