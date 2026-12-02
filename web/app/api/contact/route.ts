import { prisma } from "@/lib/prisma";
import { withErrorHandler } from "@/lib/with-error-handler";
import { successResponse, errorResponse } from "@/lib/api-response";

export const POST = withErrorHandler(async (req: Request) => {
  const body = (await req.json()) as {
    name?: unknown;
    email?: unknown;
    subject?: unknown;
    message?: unknown;
  };

  const errors: Record<string, string[]> = {};

  if (typeof body?.name !== "string" || body.name.trim().length < 2) {
    errors.name = ["Name must be at least 2 characters"];
  }
  if (
    typeof body?.email !== "string" ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())
  ) {
    errors.email = ["Invalid email address"];
  }
  if (typeof body?.subject !== "string" || body.subject.trim().length < 3) {
    errors.subject = ["Subject must be at least 3 characters"];
  }
  if (typeof body?.message !== "string" || body.message.trim().length < 10) {
    errors.message = ["Message must be at least 10 characters"];
  }

  if (Object.keys(errors).length > 0) {
    return errorResponse("Invalid form data", 400, errors);
  }

  await prisma.contactMessage.create({
    data: {
      name: (body.name as string).trim(),
      email: (body.email as string).trim(),
      subject: (body.subject as string).trim(),
      message: (body.message as string).trim(),
    },
  });

  return successResponse(
    { message: "Thank you! We'll get back to you soon." },
    201,
  );
});
