"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { resetCart } from "@/lib/stores/cart";
import { DELIVERY_FEE, validateAddress } from "@/lib/checkout";
/*
 * Razorpay integration preserved for future reactivation:
 * import { loadRazorpayScript, openRazorpayCheckout } from "@/lib/razorpay-client";
 */

interface CartItem {
  id: string;
  productId: string;
  size: string;
  quantity: number;
  product: {
    id: string;
    name: string;
    slug: string;
    price: number;
    images: string[];
  };
}

interface SavedAddress {
  id: string;
  fullName: string;
  phone: string;
  line1: string;
  city: string;
  state: string;
  pincode: string;
}

interface AddressForm {
  fullName: string;
  phone: string;
  line1: string;
  city: string;
  state: string;
  pincode: string;
}

interface PaymentSettingsData {
  qrCodeUrl: string;
  upiId: string;
  accountName: string;
  instructions: string;
}

const EMPTY_ADDRESS: AddressForm = {
  fullName: "",
  phone: "",
  line1: "",
  city: "",
  state: "",
  pincode: "",
};

const formatMoney = (n: number) => `\u20B9${n.toLocaleString("en-IN")}`;

export default function PlaceOrderPage() {
  const router = useRouter();
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const loggedIn = !!session;

  const [items, setItems] = useState<CartItem[]>([]);
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const [address, setAddress] = useState<AddressForm>(EMPTY_ADDRESS);
  const [addressErrors, setAddressErrors] = useState<Record<string, string>>({});
  const [saveAddress, setSaveAddress] = useState(false);

  // Payment settings & manual UPI states
  const [paymentSettings, setPaymentSettings] =
    useState<PaymentSettingsData | null>(null);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [qrLoadError, setQrLoadError] = useState(false);
  const [transactionId, setTransactionId] = useState("");
  const [paymentProofFile, setPaymentProofFile] = useState<File | null>(null);
  const [paymentProofPreview, setPaymentProofPreview] = useState<string | null>(
    null,
  );
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [paymentError, setPaymentError] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!loggedIn) return;

    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setError(false);
      try {
        const [cartRes, addrRes, settingsRes] = await Promise.all([
          fetch("/api/cart"),
          fetch("/api/addresses"),
          fetch("/api/settings/payment"),
        ]);
        if (cancelled) return;
        if (cartRes.status === 401) {
          const callbackURL = encodeURIComponent("/place-order");
          router.push(`/sign-in?callbackURL=${callbackURL}`);
          return;
        }
        if (!cartRes.ok || !addrRes.ok) throw new Error("Failed to load");
        const cartJson = await cartRes.json();
        const addrJson = await addrRes.json();
        const settingsJson = settingsRes.ok ? await settingsRes.json() : null;

        if (!cancelled) {
          setItems(cartJson.data ?? []);
          setAddresses(addrJson.data ?? []);
          if (settingsJson?.success && settingsJson.data) {
            setPaymentSettings(settingsJson.data);
          }
          setSettingsLoaded(true);
        }
      } catch {
        if (!cancelled) {
          setSettingsLoaded(true);
          setError(true);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();

    return () => {
      cancelled = true;
    };
  }, [loggedIn, router]);

  const handleAddressSelect = (addr: SavedAddress) => {
    setAddress({
      fullName: addr.fullName,
      phone: addr.phone,
      line1: addr.line1,
      city: addr.city,
      state: addr.state,
      pincode: addr.pincode,
    });
    setAddressErrors({});
  };

  const handleFieldChange = (field: keyof AddressForm, value: string) => {
    setAddress((prev) => ({ ...prev, [field]: value }));
    if (addressErrors[field]) {
      setAddressErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const handleCopyUpi = useCallback(async () => {
    if (!paymentSettings?.upiId) return;
    try {
      await navigator.clipboard.writeText(paymentSettings.upiId);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      /* clipboard permission denied */
    }
  }, [paymentSettings]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      setPaymentError("Please upload a JPEG, PNG, or WebP image file.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setPaymentError("Screenshot file size must be less than 5MB.");
      return;
    }

    setPaymentError("");
    setPaymentProofFile(file);
    setPaymentProofPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
  };

  useEffect(() => {
    return () => {
      if (paymentProofPreview) {
        URL.revokeObjectURL(paymentProofPreview);
      }
    };
  }, [paymentProofPreview]);

  const handleRemoveProof = () => {
    setPaymentProofFile(null);
    if (paymentProofPreview) {
      URL.revokeObjectURL(paymentProofPreview);
      setPaymentProofPreview(null);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const subtotal = items.reduce(
    (sum, i) => sum + i.product.price * i.quantity,
    0,
  );
  const deliveryFee = items.length === 0 ? 0 : DELIVERY_FEE;
  const total = subtotal + deliveryFee;

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError("");
    setPaymentError("");

    const errors = validateAddress(address);
    if (Object.keys(errors).length > 0) {
      setAddressErrors(errors);
      setSubmitError("Please correct the address fields.");
      return;
    }

    if (items.length === 0) {
      setSubmitError("Your cart is empty.");
      return;
    }

    const trimmedTxId = transactionId.trim();
    if (!trimmedTxId && !paymentProofFile) {
      setPaymentError(
        "Please enter your UPI transaction ID or attach a payment screenshot.",
      );
      setSubmitError(
        "Please provide payment proof (transaction ID or screenshot).",
      );
      return;
    }

    setSubmitting(true);

    try {
      let uploadedProofUrl: string | undefined = undefined;

      // 1. Upload screenshot if selected
      if (paymentProofFile) {
        const formData = new FormData();
        formData.append("file", paymentProofFile);

        const uploadRes = await fetch("/api/uploads/payment-proof", {
          method: "POST",
          body: formData,
        });

        const uploadJson = await uploadRes.json();
        if (!uploadRes.ok || !uploadJson.success) {
          setSubmitError(
            uploadJson?.message || "Failed to upload payment screenshot.",
          );
          setSubmitting(false);
          return;
        }

        uploadedProofUrl = uploadJson.data.publicUrl;
      }

      // 2. Create the order
      const createRes = await fetch("/api/orders/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          address,
          paymentMethod: "UPI_QR",
          transactionId: trimmedTxId || undefined,
          paymentProof: uploadedProofUrl,
          saveAddress,
        }),
      });

      const createJson = await createRes.json();

      if (!createRes.ok) {
        const msg =
          createJson?.message ?? "Failed to place order. Please try again.";
        if (createJson?.errors && typeof createJson.errors === "object") {
          const flat: Record<string, string> = {};
          for (const [key, value] of Object.entries(
            createJson.errors as Record<string, string[]>,
          )) {
            flat[key] = Array.isArray(value) ? value[0] ?? "" : String(value);
          }
          setAddressErrors(flat);
          setSubmitError(msg);
        } else {
          setSubmitError(msg);
        }
        setSubmitting(false);
        return;
      }

      const data = createJson.data;

      // 3. Clear cart store & redirect to success page
      resetCart();
      router.push(`/place-order/success?orderId=${data.orderId}`);
    } catch {
      setSubmitting(false);
      setSubmitError("Something went wrong. Please try again.");
    }
  };

  if (sessionPending || (loggedIn && loading)) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="h-8 w-48 rounded bg-brand-primary/10" />
        <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_22rem]">
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-16 rounded-lg bg-brand-primary/5" />
            ))}
          </div>
          <div className="h-64 rounded-xl bg-brand-primary/5" />
        </div>
      </div>
    );
  }

  if (!loggedIn) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center px-4 py-20 text-center">
        <h1 className="font-display text-3xl font-semibold text-brand-primary">
          Checkout
        </h1>
        <p className="mt-3 text-brand-text/60">
          Sign in to place your order.
        </p>
        <Link
          href="/sign-in?callbackURL=%2Fplace-order"
          className="mt-8 rounded-lg bg-brand-primary px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-brand-primary/90"
        >
          Sign In
        </Link>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-red-200 py-20 text-center">
          <p className="text-lg font-medium text-red-600">
            Could not load checkout
          </p>
          <p className="mt-2 text-sm text-brand-text/60">
            Something went wrong. Please try again.
          </p>
          <Link
            href="/place-order"
            className="mt-8 rounded-lg bg-brand-primary px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-brand-primary/90"
            onClick={(e) => {
              e.preventDefault();
              window.location.reload();
            }}
          >
            Try Again
          </Link>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
        <h1 className="font-display text-3xl font-semibold text-brand-primary">
          Checkout
        </h1>
        <div className="mt-10 flex flex-col items-center justify-center rounded-xl border border-dashed border-brand-primary/15 py-20 text-center">
          <p className="text-lg font-medium text-brand-text">
            Your cart is empty
          </p>
          <p className="mt-2 text-sm text-brand-text/60">
            Add items to your cart before placing an order.
          </p>
          <Link
            href="/shop/collection"
            className="mt-8 rounded-lg bg-brand-primary px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-brand-primary/90"
          >
            Start Shopping
          </Link>
        </div>
      </div>
    );
  }

  const qrImageUrl = paymentSettings?.qrCodeUrl || "";
  const upiPayUrl = paymentSettings?.upiId
    ? `upi://pay?pa=${encodeURIComponent(paymentSettings.upiId)}&pn=${encodeURIComponent(paymentSettings.accountName || "Style By Fiza")}&am=${total}&cu=INR&tn=${encodeURIComponent("Style By Fiza Order")}`
    : "";

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="font-display text-3xl font-bold text-brand-primary">
        Checkout
      </h1>

      <form
        onSubmit={handlePlaceOrder}
        className="mt-8 grid gap-8 lg:grid-cols-[1fr_22rem]"
      >
        <div className="space-y-8">
          {/* 1. Delivery Address */}
          <section className="rounded-2xl border border-brand-primary/15 bg-white p-6 shadow-sm">
            <h2 className="font-display text-xl font-semibold text-brand-primary">
              1. Delivery Address
            </h2>

            {addresses.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {addresses.map((addr) => (
                  <button
                    key={addr.id}
                    type="button"
                    onClick={() => handleAddressSelect(addr)}
                    className="rounded-lg border border-brand-primary/15 px-3 py-2 text-left text-xs transition-colors hover:border-brand-gold hover:bg-brand-bg"
                  >
                    <span className="font-medium text-brand-text">
                      {addr.fullName}
                    </span>
                    <span className="block text-brand-text/60">
                      {addr.line1}, {addr.city}, {addr.state} {addr.pincode}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <FieldInput
                label="Full Name"
                value={address.fullName}
                error={addressErrors.fullName}
                onChange={(v) => handleFieldChange("fullName", v)}
                placeholder="John Doe"
              />
              <FieldInput
                label="Phone"
                value={address.phone}
                error={addressErrors.phone}
                onChange={(v) => handleFieldChange("phone", v)}
                placeholder="10-digit mobile number"
                inputMode="tel"
              />
              <FieldInput
                label="Address Line"
                value={address.line1}
                error={addressErrors.line1}
                onChange={(v) => handleFieldChange("line1", v)}
                placeholder="House no., street, area"
                className="sm:col-span-2"
              />
              <FieldInput
                label="City"
                value={address.city}
                error={addressErrors.city}
                onChange={(v) => handleFieldChange("city", v)}
                placeholder="e.g. Bengaluru"
              />
              <FieldInput
                label="State"
                value={address.state}
                error={addressErrors.state}
                onChange={(v) => handleFieldChange("state", v)}
                placeholder="e.g. Karnataka"
              />
              <FieldInput
                label="Pincode"
                value={address.pincode}
                error={addressErrors.pincode}
                onChange={(v) => handleFieldChange("pincode", v)}
                placeholder="6-digit pincode"
                inputMode="numeric"
              />
            </div>

            <label className="mt-4 flex items-center gap-2 text-sm text-brand-text/70">
              <input
                type="checkbox"
                checked={saveAddress}
                onChange={(e) => setSaveAddress(e.target.checked)}
                className="h-4 w-4 rounded border-brand-primary/20 accent-brand-primary"
              />
              Save this address to my profile
            </label>
          </section>

          {/* 2. Scan & Pay via UPI */}
          <section className="rounded-2xl border border-brand-primary/15 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-semibold text-brand-primary">
                2. Scan & Pay via UPI
              </h2>
              <span className="rounded-full bg-brand-gold/10 px-3 py-1 font-mono text-xs font-semibold text-brand-gold">
                Amount to Pay: {formatMoney(total)}
              </span>
            </div>
            <p className="mt-1 text-sm text-brand-text/60">
              Scan the QR code with any UPI app (Google Pay, PhonePe, Paytm,
              Cred, BHIM) to complete payment.
            </p>

            {/* QR Card */}
            <div className="mt-6 flex flex-col items-center rounded-xl border border-brand-primary/15 bg-brand-bg p-6 text-center sm:flex-row sm:items-start sm:gap-8 sm:text-left">
              {/* QR Image Container */}
              <div className="relative flex-none overflow-hidden rounded-xl border-2 border-brand-gold/30 bg-white p-3 shadow-md">
                {qrImageUrl && !qrLoadError ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={qrImageUrl}
                    alt="Style By Fiza UPI Payment QR Code"
                    onError={() => setQrLoadError(true)}
                    className="h-52 w-52 object-contain"
                  />
                ) : (
                  <div className="flex h-52 w-52 items-center justify-center bg-brand-primary/5 px-4 text-center text-xs text-brand-text/50">
                    {!settingsLoaded
                      ? "Loading QR..."
                      : "QR unavailable — pay using the UPI ID"}
                  </div>
                )}
                <div className="mt-2 text-center">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-brand-text/50">
                    Scan with any UPI app
                  </span>
                </div>
              </div>

              {/* Payment Details & Copy UPI */}
              <div className="mt-4 flex flex-1 flex-col justify-between sm:mt-0">
                <div>
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-brand-primary/10 px-3 py-1 text-xs font-medium text-brand-primary">
                    <svg
                      className="h-3.5 w-3.5 text-brand-gold"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                      />
                    </svg>
                    Verified Merchant: {paymentSettings?.accountName || "Style By Fiza"}
                  </div>

                  <p className="mt-3 text-sm text-brand-text/80">
                    {paymentSettings?.instructions ||
                      "Scan using your camera or UPI app, pay the exact order total, and enter the Transaction ID / UTR or upload the payment screenshot below."}
                  </p>

                  {paymentSettings?.upiId && (
                    <div className="mt-4 rounded-lg border border-brand-primary/10 bg-white p-3">
                      <span className="block text-xs font-medium text-brand-text/50">
                        UPI ID:
                      </span>
                      <div className="mt-1 flex items-center justify-between gap-2">
                        <code className="min-w-0 break-all font-mono text-sm font-semibold text-brand-primary">
                          {paymentSettings.upiId}
                        </code>
                        <button
                          type="button"
                          onClick={handleCopyUpi}
                          className="shrink-0 rounded-md bg-brand-primary/10 px-2.5 py-1 text-xs font-medium text-brand-primary transition-colors hover:bg-brand-primary hover:text-white"
                        >
                          {copiedUpi ? "Copied!" : "Copy UPI ID"}
                        </button>
                      </div>
                    </div>
                  )}

                  {upiPayUrl && (
                    <div className="mt-4 sm:hidden">
                      <a
                        href={upiPayUrl}
                        className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-center text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-800 active:scale-98"
                      >
                        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z" />
                        </svg>
                        Pay {formatMoney(total)} via UPI App
                      </a>
                      <p className="mt-1 text-center text-[11px] text-brand-text/60">
                        Tap to open Google Pay, PhonePe, Paytm, or BHIM
                      </p>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 pt-2 text-[11px] text-brand-text/50">
                  <span>Accepted:</span>
                  <span className="rounded bg-white px-2 py-0.5 border border-brand-primary/10">
                    Google Pay
                  </span>
                  <span className="rounded bg-white px-2 py-0.5 border border-brand-primary/10">
                    PhonePe
                  </span>
                  <span className="rounded bg-white px-2 py-0.5 border border-brand-primary/10">
                    Paytm
                  </span>
                  <span className="rounded bg-white px-2 py-0.5 border border-brand-primary/10">
                    BHIM
                  </span>
                  <span className="rounded bg-white px-2 py-0.5 border border-brand-primary/10">
                    Cred
                  </span>
                </div>
              </div>
            </div>

            {/* Payment Proof Inputs */}
            <div className="mt-6 border-t border-brand-primary/10 pt-6">
              <h3 className="text-sm font-semibold text-brand-primary">
                Payment Verification Details
              </h3>
              <p className="mt-0.5 text-xs text-brand-text/60">
                Provide either your 12-digit UPI Transaction ID (UTR) or attach
                a screenshot of the completed payment (or both).
              </p>

              {paymentError && (
                <div className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-600">
                  {paymentError}
                </div>
              )}

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {/* Transaction ID Input */}
                <div>
                  <label className="mb-1 block text-xs font-medium text-brand-text">
                    UPI Transaction ID / UTR (Optional if screenshot attached)
                  </label>
                  <input
                    type="text"
                    value={transactionId}
                    onChange={(e) => {
                      setTransactionId(e.target.value);
                      if (paymentError) setPaymentError("");
                    }}
                    placeholder="e.g. 423456789012"
                    className="w-full rounded-lg border border-brand-primary/15 bg-brand-bg px-4 py-2.5 text-sm text-brand-text outline-none transition-colors focus:border-brand-gold"
                  />
                  <span className="mt-1 block text-[11px] text-brand-text/50">
                    Found on your UPI app payment receipt
                  </span>
                </div>

                {/* Screenshot Upload */}
                <div>
                  <label className="mb-1 block text-xs font-medium text-brand-text">
                    Payment Screenshot (Optional if transaction ID entered)
                  </label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleFileChange}
                    className="hidden"
                  />

                  {paymentProofPreview ? (
                    <div className="flex items-center gap-3 rounded-lg border border-brand-gold/30 bg-brand-gold/5 p-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={paymentProofPreview}
                        alt="Screenshot Preview"
                        className="h-12 w-12 rounded object-cover border border-brand-gold/20"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium text-brand-text">
                          {paymentProofFile?.name}
                        </p>
                        <p className="text-[11px] text-brand-text/50">
                          {paymentProofFile
                            ? `${(paymentProofFile.size / 1024).toFixed(0)} KB`
                            : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleRemoveProof}
                        className="rounded p-1 text-xs text-red-500 hover:bg-red-50"
                        title="Remove"
                      >
                        ✕
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-brand-primary/20 bg-brand-bg px-4 py-2.5 text-xs font-medium text-brand-text/70 transition-colors hover:border-brand-gold hover:bg-brand-gold/5"
                    >
                      <svg
                        className="h-4 w-4 text-brand-gold"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                        />
                      </svg>
                      Upload Payment Screenshot
                    </button>
                  )}
                  <span className="mt-1 block text-[11px] text-brand-text/50">
                    PNG, JPG or WebP up to 5MB
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* 3. Order Summary Items */}
          <section className="rounded-2xl border border-brand-primary/15 bg-white p-6 shadow-sm">
            <h2 className="font-display text-xl font-semibold text-brand-primary">
              3. Order Summary
            </h2>
            <ul className="mt-4 divide-y divide-brand-primary/10">
              {items.map((item) => {
                const image = item.product.images?.[0];
                return (
                  <li
                    key={item.id}
                    className="flex items-center gap-4 py-4 first:pt-0 last:pb-0"
                  >
                    <div className="h-16 w-14 flex-none overflow-hidden rounded-lg border border-brand-primary/10 bg-brand-bg">
                      {image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={image}
                          alt={item.product.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-xs text-brand-text/30">
                          No image
                        </div>
                      )}
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-medium text-brand-text">
                        {item.product.name}
                      </p>
                      <p className="text-xs text-brand-text/60">
                        Size: {item.size} &middot; Qty: {item.quantity}
                      </p>
                    </div>
                    <p className="text-sm font-semibold text-brand-text">
                      {formatMoney(item.product.price * item.quantity)}
                    </p>
                  </li>
                );
              })}
            </ul>
            <div className="mt-4 space-y-2 border-t border-brand-primary/10 pt-4">
              <div className="flex justify-between text-sm text-brand-text/70">
                <span>Subtotal</span>
                <span>{formatMoney(subtotal)}</span>
              </div>
              <div className="flex justify-between text-sm text-brand-text/70">
                <span>Delivery Fee</span>
                <span>{formatMoney(deliveryFee)}</span>
              </div>
              <div className="flex justify-between text-base font-semibold text-brand-primary">
                <span>Total</span>
                <span>{formatMoney(total)}</span>
              </div>
            </div>
          </section>
        </div>

        {/* Sticky Sidebar */}
        <div className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl border border-brand-primary/10 bg-white p-6 shadow-sm">
            {submitError && (
              <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-600">
                {submitError}
              </div>
            )}
            <div className="mb-4 flex justify-between text-lg font-semibold">
              <span className="text-brand-text">Total</span>
              <span className="text-brand-primary">{formatMoney(total)}</span>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-brand-primary px-4 py-3.5 text-sm font-semibold text-white transition-all hover:bg-brand-primary/90 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? "Placing Order..." : "Place Order"}
            </button>

            <p className="mt-3 text-center text-xs text-brand-text/60">
              By placing your order you agree to Style By Fiza&apos;s terms and policies.
            </p>
          </div>
        </div>
      </form>
    </div>
  );
}

interface FieldInputProps {
  label: string;
  value: string;
  error?: string;
  onChange: (value: string) => void;
  placeholder?: string;
  inputMode?: "text" | "tel" | "numeric";
  className?: string;
}

function FieldInput({
  label,
  value,
  error,
  onChange,
  placeholder,
  inputMode = "text",
  className,
}: FieldInputProps) {
  return (
    <div className={className}>
      <label className="mb-1 block text-sm font-medium text-brand-text">
        {label}
      </label>
      <input
        type="text"
        value={value}
        inputMode={inputMode}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`w-full rounded-lg border bg-brand-bg px-4 py-2.5 text-sm text-brand-text outline-none transition-colors focus:border-brand-gold ${
          error ? "border-red-300" : "border-brand-primary/15"
        }`}
      />
      {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
    </div>
  );
}
