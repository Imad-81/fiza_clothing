import type { OrderForEmail } from "@/lib/queries/orders";

export function isEmailConfigured(): boolean {
  return false;
}

export interface SendResult {
  ok: boolean;
  error?: string;
}

const DISABLED_RESULT: SendResult = {
  ok: false,
  error: "Email service disabled",
};

export async function sendOrderConfirmationEmail(
  order: OrderForEmail,
): Promise<SendResult> {
  void order;
  return DISABLED_RESULT;
}

export async function sendOrderStatusUpdateEmail(
  order: OrderForEmail,
  newStatus: string,
): Promise<SendResult> {
  void order;
  void newStatus;
  return DISABLED_RESULT;
}

export async function sendOrderCancellationEmail(
  order: OrderForEmail,
): Promise<SendResult> {
  void order;
  return DISABLED_RESULT;
}

export async function sendCustomizationConfirmationEmail(
  requestId: string,
  userEmail: string,
  garment: string,
): Promise<SendResult> {
  void requestId;
  void userEmail;
  void garment;
  return DISABLED_RESULT;
}

export async function sendCustomizationAdminNotifyEmail(
  requestId: string,
  garment: string,
  occasion: string | null,
  budgetTier: string | null,
  userEmail: string,
): Promise<SendResult> {
  void requestId;
  void garment;
  void occasion;
  void budgetTier;
  void userEmail;
  return DISABLED_RESULT;
}

export async function sendCustomizationStatusUpdateEmail(
  requestId: string,
  userEmail: string,
  garment: string,
  newStatus: string,
): Promise<SendResult> {
  void requestId;
  void userEmail;
  void garment;
  void newStatus;
  return DISABLED_RESULT;
}
