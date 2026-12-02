import { prisma } from "@/lib/prisma";
import { withErrorHandler } from "@/lib/with-error-handler";
import { successResponse, errorResponse } from "@/lib/api-response";

export const POST = withErrorHandler(async (req: Request) => {
  const body = (await req.json()) as { email?: unknown };
  const email = body?.email;

  if (!email || typeof email !== "string") {
    return errorResponse("Email is required", 400);
  }

  const trimmed = email.trim().toLowerCase();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return errorResponse("Please enter a valid email address", 400);
  }

  const existing = await prisma.newsletterSubscriber.findUnique({
    where: { email: trimmed },
    select: { id: true },
  });

  if (existing) {
    return successResponse({ message: "You're already subscribed!" }, 200);
  }

  try {
    await prisma.newsletterSubscriber.create({
      data: { email: trimmed },
    });
  } catch (err) {
    if (
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code?: unknown }).code === "P2002"
    ) {
      return successResponse({ message: "You're already subscribed!" }, 200);
    }
    throw err;
  }

  return successResponse({ message: "Thanks for subscribing!" }, 201);
});
