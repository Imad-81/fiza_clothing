import { requireAuth } from "@/lib/api-require-auth";
import { withErrorHandler } from "@/lib/with-error-handler";
import { errorResponse, successResponse } from "@/lib/api-response";
import { getSession } from "@/lib/get-session";
import { getUploadAdapter } from "@/lib/uploads";
import {
  ALLOWED_TYPES,
  MAX_SIZE,
  getExtensionForContentType,
  isAllowedContentType,
  validateImageMagicBytes,
} from "@/lib/uploads/constants";

export const POST = requireAuth(
  withErrorHandler(async (req: Request) => {
    const session = await getSession();
    const userId = session?.user?.id;
    if (!userId) {
      return errorResponse("Unauthorized", 401);
    }

    const contentType = req.headers.get("content-type") || "";

    if (contentType.includes("application/json")) {
      const body = (await req.json()) as {
        contentType?: string;
        fileName?: string;
        fileSize?: number;
      };

      if (!body.contentType || typeof body.contentType !== "string") {
        return errorResponse("contentType is required", 400);
      }

      if (!isAllowedContentType(body.contentType)) {
        return errorResponse(
          `Invalid file type "${body.contentType}". Allowed: ${ALLOWED_TYPES.join(", ")}`,
          400,
        );
      }

      if (
        body.fileSize !== undefined &&
        (typeof body.fileSize !== "number" ||
          !Number.isFinite(body.fileSize) ||
          body.fileSize <= 0 ||
          body.fileSize > MAX_SIZE)
      ) {
        return errorResponse("File size must be between 1 byte and 5MB", 400);
      }

      const adapter = getUploadAdapter();
      if (!adapter.getPresignedPutUrl) {
        return errorResponse(
          "Presigned upload is unavailable in local storage mode; use multipart/form-data.",
          400,
        );
      }

      const ext = getExtensionForContentType(body.contentType);
      const fileName = body.fileName || `proof-${Date.now()}.${ext}`;
      const presigned = await adapter.getPresignedPutUrl(
        body.contentType,
        `payment-proofs/${userId}`,
        fileName,
        body.fileSize,
      );
      return successResponse(presigned);
    }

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
        return errorResponse("File size exceeds 5MB limit", 400);
      }

      const bytes = new Uint8Array(await file.arrayBuffer());
      if (!validateImageMagicBytes(bytes, file.type)) {
        return errorResponse("Invalid image file contents", 400);
      }

      const adapter = getUploadAdapter();
      const fileName = `proof-${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      const publicUrl = await adapter.save(
        file,
        fileName,
        `payment-proofs/${userId}`,
      );

      return successResponse({ publicUrl });
    }

    return errorResponse("Unsupported upload format", 400);
  }),
);
