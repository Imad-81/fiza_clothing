"use client";

import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { useIsMounted } from "@/lib/hooks/use-is-mounted";
import {
  fetchCart,
  useCartItems,
  useIsCartLoaded,
  updateCartQuantity,
  removeFromCart,
  usePendingCart,
} from "@/lib/stores/cart";
import {
  useLocalCartItems,
  updateLocalCartQuantity,
  removeFromLocalCart,
  syncLocalCartProducts,
  pruneLocalCart,
  type LocalCartProduct,
} from "@/lib/stores/local-cart";
import { calculateTotals } from "@/lib/checkout";

const formatMoney = (n: number) => `\u20B9${n.toLocaleString("en-IN")}`;

const DEBOUNCE_MS = 300;
const MAX_ITEM_QTY = 10;

export default function CartPage() {
  const router = useRouter();
  const mounted = useIsMounted();
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const loggedIn = !!session;
  const serverItems = useCartItems();
  const localItems = useLocalCartItems();
  const loaded = useIsCartLoaded();
  const pending = usePendingCart();
  const [error, setError] = useState(false);
  const [qtyError, setQtyError] = useState("");
  const [optimisticQtys, setOptimisticQtys] = useState<Record<string, number>>({});
  const debounceTimers = useRef<Map<string, NodeJS.Timeout>>(new Map());
  const pendingUpdates = useRef<Map<string, number>>(new Map());

  const items = loggedIn ? serverItems : localItems;

  const localIdsKey = useMemo(
    () =>
      Array.from(new Set(localItems.map((i) => i.productId)))
        .sort()
        .join(","),
    [localItems],
  );

  useEffect(() => {
    if (loggedIn && !loaded) {
      fetchCart().catch(() => setError(true));
    }
  }, [loggedIn, loaded]);

  useEffect(() => {
    if (loggedIn || !localIdsKey) return;
    const ids = localIdsKey.split(",").filter(Boolean);
    if (ids.length === 0) return;

    let cancelled = false;
    fetch("/api/products/active", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (cancelled) return;
        if (Array.isArray(json?.data?.products)) {
          syncLocalCartProducts(json.data.products as LocalCartProduct[]);
        } else if (Array.isArray(json?.data?.activeIds)) {
          pruneLocalCart(json.data.activeIds as string[]);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [loggedIn, localIdsKey]);

  useEffect(() => {
    const timers = debounceTimers.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
    };
  }, []);

  const clearItemTimer = (id: string) => {
    const existing = debounceTimers.current.get(id);
    if (existing) {
      clearTimeout(existing);
      debounceTimers.current.delete(id);
    }
    pendingUpdates.current.delete(id);
  };

  const debouncedUpdate = useCallback(
    (id: string, qty: number) => {
      pendingUpdates.current.set(id, qty);
      const existing = debounceTimers.current.get(id);
      if (existing) clearTimeout(existing);

      debounceTimers.current.set(
        id,
        setTimeout(async () => {
          debounceTimers.current.delete(id);
          const finalQty = pendingUpdates.current.get(id);
          pendingUpdates.current.delete(id);
          if (finalQty === undefined) return;

          if (loggedIn) {
            const res = await updateCartQuantity(id, finalQty);
            setOptimisticQtys((prev) => {
              const next = { ...prev };
              delete next[id];
              return next;
            });
            if (res === "unauthorized") {
              router.push("/sign-in?callbackURL=%2Fcart");
            } else if (res === "error") {
              setQtyError("Could not update quantity — check available stock.");
            }
          } else {
            const sep = id.lastIndexOf(":");
            const productId = id.slice(0, sep);
            const size = id.slice(sep + 1);
            updateLocalCartQuantity(productId, size, finalQty);
            setOptimisticQtys((prev) => {
              const next = { ...prev };
              delete next[id];
              return next;
            });
          }
        }, DEBOUNCE_MS),
      );
    },
    [loggedIn, router],
  );

  const handleQuantity = (
    id: string,
    delta: number,
    currentQty: number,
  ) => {
    setQtyError("");
    const next = currentQty + delta;
    if (next > MAX_ITEM_QTY) return;

    if (next < 1) {
      clearItemTimer(id);
      setOptimisticQtys((prev) => {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      });
      if (loggedIn) {
        removeFromCart(id);
      } else {
        const sep = id.lastIndexOf(":");
        removeFromLocalCart(id.slice(0, sep), id.slice(sep + 1));
      }
      return;
    }

    setOptimisticQtys((prev) => ({ ...prev, [id]: next }));
    debouncedUpdate(id, next);
  };

  const handleRemove = async (id: string) => {
    setQtyError("");
    clearItemTimer(id);
    setOptimisticQtys((prev) => {
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });
    if (loggedIn) {
      const result = await removeFromCart(id);
      if (result === "unauthorized") {
        router.push("/sign-in?callbackURL=%2Fcart");
      }
    } else {
      const sep = id.lastIndexOf(":");
      removeFromLocalCart(id.slice(0, sep), id.slice(sep + 1));
    }
  };

  if (!mounted || sessionPending) {
    return <CartSkeleton />;
  }

  if (!loggedIn && localItems.length === 0) {
    return <CartEmpty />;
  }

  if (loggedIn && error) {
    return (
      <CartError
        onRetry={() => {
          setError(false);
          fetchCart({ force: true }).catch(() => setError(true));
        }}
      />
    );
  }

  if (loggedIn && !loaded) {
    return <CartSkeleton />;
  }

  const getItemKey = (item: (typeof items)[number]): string => {
    if (
      "id" in item &&
      typeof (item as Record<string, unknown>).id === "string"
    ) {
      return (item as Record<string, string>).id;
    }
    return `${item.productId}:${item.size}`;
  };

  const totals = calculateTotals(
    items.map((item) => {
      const key = getItemKey(item);
      return {
        price: item.product.price,
        quantity: optimisticQtys[key] ?? item.quantity,
      };
    }),
  );

  const checkoutHref = loggedIn
    ? "/place-order"
    : "/sign-in?callbackURL=%2Fplace-order";

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-semibold text-brand-primary">Your Cart</h1>

      {!loggedIn && items.length > 0 && (
        <div className="mt-4 rounded-lg bg-brand-gold/10 px-4 py-3 text-sm text-brand-gold">
          <Link
            href="/sign-in?callbackURL=%2Fcart"
            className="font-semibold underline underline-offset-2 hover:no-underline"
          >
            Sign in
          </Link>{" "}
          to save your cart and place your order.
        </div>
      )}

      {qtyError && (
        <div
          role="alert"
          className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-600"
        >
          {qtyError}
        </div>
      )}

      {items.length === 0 ? (
        <CartEmpty />
      ) : (
        <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_22rem]">
          <section>
            <ul className="divide-y divide-brand-primary/10 rounded-xl border border-brand-primary/10">
              {items.map((item) => {
                const image = item.product.images?.[0];
                const itemKey = getItemKey(item);
                const displayQty = optimisticQtys[itemKey] ?? item.quantity;
                return (
                  <li
                    key={itemKey}
                    className="flex flex-wrap items-center gap-3 px-4 py-4 sm:flex-nowrap sm:gap-6 sm:px-5"
                  >
                    <div className="h-20 w-16 flex-none overflow-hidden rounded-lg border border-brand-primary/10 bg-brand-bg">
                      {image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={image}
                          alt={item.product.name || "Product"}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-xs text-brand-text/30">
                          No image
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/product/${item.productId}`}
                        className="line-clamp-2 text-sm font-medium text-brand-primary transition-colors hover:text-brand-gold"
                      >
                        {item.product.name || "View Product"}
                      </Link>
                      <p className="mt-0.5 text-xs text-brand-text/60">
                        Size: {item.size}
                      </p>
                      <p className="mt-0.5 text-sm font-semibold text-brand-text">
                        {formatMoney(item.product.price)}
                      </p>
                    </div>

                    <div className="flex w-full items-center justify-between gap-4 pt-1 sm:w-auto sm:justify-end sm:pt-0">
                      <div className="flex items-center gap-1.5 sm:gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            handleQuantity(itemKey, -1, displayQty)
                          }
                          disabled={pending}
                          className="flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-lg border border-brand-primary/15 text-base sm:text-sm font-semibold transition-colors hover:bg-brand-bg active:scale-95 disabled:opacity-40"
                          aria-label="Decrease quantity"
                        >
                          &minus;
                        </button>
                        <span className="w-7 text-center text-sm font-semibold text-brand-text">
                          {displayQty}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleQuantity(itemKey, 1, displayQty)
                          }
                          disabled={pending || displayQty >= MAX_ITEM_QTY}
                          className="flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-lg border border-brand-primary/15 text-base sm:text-sm font-semibold transition-colors hover:bg-brand-bg active:scale-95 disabled:opacity-40"
                          aria-label="Increase quantity"
                        >
                          +
                        </button>
                      </div>

                      <div className="text-right">
                        <p className="text-sm font-semibold text-brand-primary">
                          {formatMoney(item.product.price * displayQty)}
                        </p>
                        <button
                          type="button"
                          onClick={() => handleRemove(itemKey)}
                          disabled={pending}
                          className="mt-1 min-h-[36px] inline-flex items-center text-xs text-red-500 transition-colors hover:text-red-700 disabled:opacity-40"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          <aside className="pb-24 lg:pb-0">
            <div className="rounded-xl border border-brand-primary/10 bg-white p-6">
              <h2 className="text-lg font-semibold text-brand-primary">
                Order Summary
              </h2>
              <dl className="mt-4 space-y-3 text-sm">
                <div className="flex justify-between">
                  <dt className="text-brand-text/60">Subtotal</dt>
                  <dd className="font-medium text-brand-text">
                    {formatMoney(totals.subtotal)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-brand-text/60">Delivery</dt>
                  <dd className="font-medium text-brand-text">
                    {formatMoney(totals.deliveryFee)}
                  </dd>
                </div>
                <div className="border-t border-brand-primary/10 pt-3">
                  <div className="flex justify-between">
                    <dt className="font-semibold text-brand-text">Total</dt>
                    <dd className="font-semibold text-brand-primary">
                      {formatMoney(totals.total)}
                    </dd>
                  </div>
                </div>
              </dl>
              <button
                type="button"
                onClick={() => router.push(checkoutHref)}
                disabled={items.length === 0}
                className="mt-6 w-full rounded-lg bg-brand-primary px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-brand-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loggedIn ? "Place Order" : "Sign In to Order"}
              </button>
            </div>
          </aside>

          {/* Mobile Docked Checkout Bar */}
          <div className="fixed inset-x-0 bottom-0 z-40 border-t border-brand-primary/10 bg-white/95 backdrop-blur-md px-4 py-3 shadow-lg lg:hidden pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <div className="mx-auto flex max-w-md items-center justify-between gap-4">
              <div>
                <span className="text-[11px] font-medium uppercase tracking-wider text-brand-text/60">
                  Total
                </span>
                <p className="font-display text-lg font-bold text-brand-primary">
                  {formatMoney(totals.total)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => router.push(checkoutHref)}
                disabled={items.length === 0}
                className="flex-1 rounded-xl bg-brand-primary px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-primary/90 disabled:opacity-50"
              >
                {loggedIn ? "Place Order →" : "Sign In to Order →"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function CartEmpty() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-semibold text-brand-primary">Your Cart</h1>
      <div className="mt-8 flex flex-col items-center justify-center rounded-xl border border-dashed border-brand-primary/15 py-20 text-center">
        <p className="text-lg font-medium text-brand-text">
          Your cart is empty
        </p>
        <p className="mt-2 text-sm text-brand-text/60">
          Add items to get started.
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

function CartError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-semibold text-brand-primary">Your Cart</h1>
      <div className="mt-8 flex flex-col items-center justify-center rounded-xl border border-dashed border-red-200 py-20 text-center">
        <p className="text-lg font-medium text-red-600">Could not load cart</p>
        <p className="mt-2 text-sm text-brand-text/60">
          Something went wrong. Please try again.
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-8 rounded-lg bg-brand-primary px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-brand-primary/90"
        >
          Try Again
        </button>
      </div>
    </div>
  );
}

function CartSkeleton() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="h-8 w-40 rounded bg-brand-primary/10" />
      <div className="mt-8 space-y-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <div
            key={i}
            className="flex items-center gap-4 rounded-xl border border-brand-primary/10 px-5 py-4"
          >
            <div className="h-20 w-16 flex-none rounded-lg bg-brand-primary/5" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-40 rounded bg-brand-primary/10" />
              <div className="h-3 w-24 rounded bg-brand-primary/5" />
              <div className="h-4 w-16 rounded bg-brand-primary/10" />
            </div>
            <div className="flex items-center gap-2">
              <div className="h-7 w-7 rounded bg-brand-primary/5" />
              <div className="h-4 w-6 rounded bg-brand-primary/5" />
              <div className="h-7 w-7 rounded bg-brand-primary/5" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
