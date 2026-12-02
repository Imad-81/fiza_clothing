import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/get-session";
import { requireAuth } from "@/lib/api-require-auth";
import { withErrorHandler } from "@/lib/with-error-handler";
import { successResponse, errorResponse } from "@/lib/api-response";

export const GET = requireAuth(
  withErrorHandler(async () => {
    const session = (await getSession())!;

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        name: true,
        email: true,
        emailVerified: true,
        image: true,
        phone: true,
        addresses: {
          select: {
            id: true,
            fullName: true,
            phone: true,
            line1: true,
            city: true,
            state: true,
            pincode: true,
            isDefault: true,
          },
          orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
        },
      },
    });

    if (!user) {
      return errorResponse("User not found", 404);
    }

    return successResponse(user);
  }),
);

export const PUT = requireAuth(
  withErrorHandler(async (req: Request) => {
    const session = (await getSession())!;

    const body = (await req.json()) as {
      name?: unknown;
      email?: unknown;
      phone?: unknown;
    };

    const data: Record<string, string | boolean | null> = {};

    if (body.name !== undefined) {
      if (typeof body.name !== "string" || body.name.trim().length < 2) {
        return errorResponse("Name must be at least 2 characters", 400, {
          name: ["Name must be at least 2 characters"],
        });
      }
      data.name = body.name.trim();
    }

    if (body.email !== undefined) {
      if (typeof body.email !== "string") {
        return errorResponse("Invalid email address", 400, {
          email: ["Invalid email address"],
        });
      }
      const normalizedEmail = body.email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        return errorResponse("Invalid email address", 400, {
          email: ["Invalid email address"],
        });
      }
      const existing = await prisma.user.findFirst({
        where: { email: { equals: normalizedEmail, mode: "insensitive" } },
        select: { id: true, email: true },
      });
      if (existing && existing.id !== session.user.id) {
        return errorResponse("Email already in use", 409, {
          email: ["Email already in use"],
        });
      }
      if (!existing || existing.email.toLowerCase() !== normalizedEmail) {
        data.email = normalizedEmail;
        data.emailVerified = false;
      } else if (existing.email !== normalizedEmail) {
        data.email = normalizedEmail;
      }
    }

    if (body.phone !== undefined) {
      if (body.phone === null || body.phone === "") {
        data.phone = null;
      } else if (typeof body.phone !== "string") {
        return errorResponse("Invalid phone number", 400, {
          phone: ["Invalid phone number"],
        });
      } else {
        const trimmedPhone = body.phone.trim();
        if (trimmedPhone.length === 0) {
          data.phone = null;
        } else if (!/^[6-9]\d{9}$/.test(trimmedPhone)) {
          return errorResponse("Invalid phone number", 400, {
            phone: ["Invalid phone number"],
          });
        } else {
          data.phone = trimmedPhone;
        }
      }
    }

    if (Object.keys(data).length === 0) {
      return errorResponse("Nothing to update", 400);
    }

    const updated = await prisma.user.update({
      where: { id: session.user.id },
      data,
      select: {
        id: true,
        name: true,
        email: true,
        emailVerified: true,
        phone: true,
      },
    });

    return successResponse(updated);
  }),
);
