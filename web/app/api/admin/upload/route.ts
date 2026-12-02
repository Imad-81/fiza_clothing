import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-require-admin";
import { withErrorHandler } from "@/lib/with-error-handler";
import { errorResponse } from "@/lib/api-response";
import { getUploadAdapter } from "@/lib/uploads";
import {
  ALLOWED_TYPES,
  MAX_SIZE,
  isAllowedContentType,
  validateImageMagicBytes,
} from "@/lib/uploads/constants";
import { extractKey, type PresignedUpload } from "@/lib/uploads/storage";

interface UploadFileEntry {
  contentType: string;
  fileName: string;
  fileSize?: number;
}

const handleUpload = async (req: Request) => {
  const contentType = req.headers.get("content-type") || "";

  if (contentType.includes("multipart/form-data")) {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    if (!file) {
      return errorResponse("No file provided", 400);
    }
    if (!isAllowedContentType(file.type)) {
      return errorResponse(
        `Invalid file type "${file.type}". Allowed: ${ALLOWED_TYPES.join(", ")}`,
        400,
      );
    }
    if (file.size <= 0 || file.size > MAX_SIZE) {
      return errorResponse("File size must be between 1 byte and 5MB", 400);
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!validateImageMagicBytes(bytes, file.type)) {
      return errorResponse("Invalid image file contents", 400);
    }

    const adapter = getUploadAdapter();
    const publicUrl = await adapter.save(file, file.name, "products");
    return NextResponse.json({
      success: true,
      data: {
        publicUrl,
        paths: [{ key: publicUrl, uploadUrl: "", publicUrl }],
      },
    });
  }

  const body = (await req.json()) as { files?: UploadFileEntry[] };

  if (!Array.isArray(body?.files) || body.files.length === 0) {
    return errorResponse("No files provided", 400);
  }

  const adapter = getUploadAdapter();
  if (!adapter.getPresignedPutUrl) {
    return errorResponse(
      "Presigned uploads require the S3 adapter. Use multipart/form-data for local storage.",
      400,
    );
  }

  const paths: Array<
    (PresignedUpload & { fileName: string; error?: string }) | {
      key: string;
      uploadUrl: string;
      publicUrl: string;
      fileName: string;
      error: string;
    }
  > = [];
  const errors: { name: string; error: string }[] = [];

  for (const entry of body.files) {
    try {
      const result = await adapter.getPresignedPutUrl(
        entry.contentType,
        "products",
        entry.fileName,
        entry.fileSize,
      );
      paths.push({ ...result, fileName: entry.fileName });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      errors.push({ name: entry.fileName, error: message });
      paths.push({
        key: "",
        uploadUrl: "",
        publicUrl: "",
        fileName: entry.fileName,
        error: message,
      });
    }
  }

  return NextResponse.json({
    success: true,
    data: { paths, errors },
  });
};

const handleDelete = async (req: Request) => {
  const body = (await req.json()) as { path?: unknown };
  if (!body?.path || typeof body.path !== "string") {
    return errorResponse("path is required", 400);
  }

  const adapter = getUploadAdapter();
  const key = extractKey(body.path) ?? body.path;
  await adapter.delete(key);

  return NextResponse.json({ success: true });
};

export const POST = requireAdmin(withErrorHandler(handleUpload));
export const DELETE = requireAdmin(withErrorHandler(handleDelete));
