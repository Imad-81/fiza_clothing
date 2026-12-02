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
} from "@/lib/uploads/constants";
import type { PresignedUpload } from "@/lib/uploads/storage";

const handlePresign = async (req: Request) => {
  const body = (await req.json()) as {
    contentType?: string;
    fileSize?: number;
  };

  const { contentType, fileSize } = body;

  if (!contentType || typeof contentType !== "string") {
    return errorResponse("contentType is required", 400);
  }

  if (!isAllowedContentType(contentType)) {
    return errorResponse(
      `Invalid file type "${contentType}". Allowed: ${ALLOWED_TYPES.join(", ")}`,
      400,
    );
  }

  if (
    fileSize !== undefined &&
    (typeof fileSize !== "number" ||
      !Number.isFinite(fileSize) ||
      fileSize <= 0 ||
      fileSize > MAX_SIZE)
  ) {
    return errorResponse("File size must be between 1 byte and 5MB", 400);
  }

  const adapter = getUploadAdapter();

  if (!adapter.getPresignedPutUrl) {
    return errorResponse(
      "Presigned uploads require the S3 adapter. Set UPLOAD_ADAPTER=s3.",
      400,
    );
  }

  const session = await getSession();
  const sessionId = session?.user?.id;
  if (!sessionId) {
    return errorResponse("Session not found", 401);
  }

  const ext = getExtensionForContentType(contentType);
  const namespace = `customize/${sessionId}`;
  const result: PresignedUpload = await adapter.getPresignedPutUrl(
    contentType,
    namespace,
    `reference.${ext}`,
    fileSize,
  );

  return successResponse(result);
};

export const POST = requireAuth(withErrorHandler(handlePresign));
