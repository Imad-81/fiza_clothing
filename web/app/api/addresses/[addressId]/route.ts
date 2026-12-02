import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/get-session";
import { requireAuth } from "@/lib/api-require-auth";
import { withErrorHandler } from "@/lib/with-error-handler";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
} from "@/lib/api-response";
import { validateAddress } from "@/lib/checkout";

interface AddressRouteContext {
  params: Promise<{ addressId: string }>;
}

export const PUT = requireAuth(
  withErrorHandler(async (req: NextRequest, ctx: AddressRouteContext) => {
    const session = (await getSession())!;
    const { addressId } = await ctx.params;

    const body = (await req.json()) as {
      fullName?: unknown;
      phone?: unknown;
      line1?: unknown;
      city?: unknown;
      state?: unknown;
      pincode?: unknown;
      isDefault?: unknown;
    };

    const existing = await prisma.address.findUnique({
      where: { id: addressId },
      select: {
        id: true,
        userId: true,
        fullName: true,
        phone: true,
        line1: true,
        city: true,
        state: true,
        pincode: true,
      },
    });

    if (!existing) {
      return notFoundResponse("Address");
    }

    if (existing.userId !== session.user.id) {
      return errorResponse("Forbidden", 403);
    }

    const merged = {
      fullName:
        body.fullName !== undefined ? (body.fullName as string) : existing.fullName,
      phone: body.phone !== undefined ? (body.phone as string) : existing.phone,
      line1: body.line1 !== undefined ? (body.line1 as string) : existing.line1,
      city: body.city !== undefined ? (body.city as string) : existing.city,
      state: body.state !== undefined ? (body.state as string) : existing.state,
      pincode:
        body.pincode !== undefined ? (body.pincode as string) : existing.pincode,
    };

    if (
      body.fullName !== undefined ||
      body.phone !== undefined ||
      body.line1 !== undefined ||
      body.city !== undefined ||
      body.state !== undefined ||
      body.pincode !== undefined
    ) {
      const errors = validateAddress(merged);
      if (Object.keys(errors).length > 0) {
        const formatted: Record<string, string[]> = {};
        for (const [key, value] of Object.entries(errors)) {
          formatted[key] = [value];
        }
        return errorResponse("Invalid address", 400, formatted);
      }
    }

    const updateData: Record<string, string | boolean> = {};
    if (body.fullName !== undefined) updateData.fullName = merged.fullName.trim();
    if (body.phone !== undefined) updateData.phone = merged.phone.trim();
    if (body.line1 !== undefined) updateData.line1 = merged.line1.trim();
    if (body.city !== undefined) updateData.city = merged.city.trim();
    if (body.state !== undefined) updateData.state = merged.state.trim();
    if (body.pincode !== undefined) updateData.pincode = merged.pincode.trim();
    if (typeof body.isDefault === "boolean") updateData.isDefault = body.isDefault;

    const result = await prisma.$transaction(async (tx) => {
      if (updateData.isDefault === true) {
        await tx.address.updateMany({
          where: { userId: session.user.id, id: { not: addressId } },
          data: { isDefault: false },
        });
      }

      return tx.address.update({
        where: { id: addressId },
        data: updateData,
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
      });
    });

    return successResponse(result);
  }),
);

export const DELETE = requireAuth(
  withErrorHandler(async (_req: NextRequest, ctx: AddressRouteContext) => {
    const session = (await getSession())!;
    const { addressId } = await ctx.params;

    const existing = await prisma.address.findUnique({
      where: { id: addressId },
      select: { id: true, userId: true },
    });

    if (!existing) {
      return notFoundResponse("Address");
    }

    if (existing.userId !== session.user.id) {
      return errorResponse("Forbidden", 403);
    }

    await prisma.address.delete({ where: { id: addressId } });

    return successResponse({ deleted: addressId });
  }),
);
