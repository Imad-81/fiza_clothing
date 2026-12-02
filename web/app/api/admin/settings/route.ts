import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/api-require-admin";
import { withErrorHandler } from "@/lib/with-error-handler";
import { successResponse, errorResponse } from "@/lib/api-response";
import { getPaymentSettings, setSetting } from "@/lib/settings";

const getSettings = async () => {
  const payment = await getPaymentSettings();
  return successResponse({
    payment,
  });
};

const updateSettings = async (req: Request) => {
  const body = (await req.json()) as {
    payment_qr_url?: unknown;
    payment_upi_id?: unknown;
    payment_account_name?: unknown;
    payment_instructions?: unknown;
  };

  const fields: Array<[string, unknown]> = [
    ["payment_qr_url", body.payment_qr_url],
    ["payment_upi_id", body.payment_upi_id],
    ["payment_account_name", body.payment_account_name],
    ["payment_instructions", body.payment_instructions],
  ];

  for (const [key, val] of fields) {
    if (val !== undefined && typeof val !== "string") {
      return errorResponse(`${key} must be a string`, 400);
    }
  }

  for (const [key, val] of fields) {
    if (typeof val === "string") {
      await setSetting(key, val.trim());
    }
  }

  try {
    revalidatePath("/place-order");
    revalidatePath("/admin/settings");
  } catch {
    /* non-fatal */
  }

  const payment = await getPaymentSettings();
  return successResponse({
    payment,
    message: "Settings updated successfully",
  });
};

export const GET = requireAdmin(withErrorHandler(getSettings));
export const PUT = requireAdmin(withErrorHandler(updateSettings));
