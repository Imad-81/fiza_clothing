import { atom, computed } from "nanostores";
import { useStore } from "@nanostores/react";

export interface LocalCartProduct {
  id: string;
  name: string;
  slug: string;
  price: number;
  images: string[];
}

export interface LocalCartItem {
  productId: string;
  size: string;
  quantity: number;
  product: LocalCartProduct;
}

const STORAGE_KEY = "fiza:cart-items";
const LEGACY_STORAGE_KEY = "aarovi:cart-items";

function readStorage(): LocalCartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ??
      localStorage.getItem(LEGACY_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as LocalCartItem[]) : [];
  } catch {
    return [];
  }
}

function writeStorage(items: LocalCartItem[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    /* storage full — ignore */
  }
}

export const localCartItems = atom<LocalCartItem[]>(readStorage());
export const localCartCount = computed(localCartItems, (items) =>
  items.reduce((sum, item) => sum + item.quantity, 0),
);

export function addToLocalCart(item: LocalCartItem, maxQty = 10) {
  const cap = Math.max(1, Math.min(10, maxQty));
  const current = localCartItems.get();
  const existing = current.find(
    (i) => i.productId === item.productId && i.size === item.size,
  );

  const next = existing
    ? current.map((i) =>
        i.productId === item.productId && i.size === item.size
          ? {
              ...i,
              quantity: Math.min(cap, i.quantity + item.quantity),
              product: item.product.name ? item.product : i.product,
            }
          : i,
      )
    : [...current, { ...item, quantity: Math.min(cap, item.quantity) }];

  localCartItems.set(next);
  writeStorage(next);
}

export function updateLocalCartQuantity(
  productId: string,
  size: string,
  quantity: number,
) {
  const clamped = Math.max(1, Math.min(10, quantity));
  const current = localCartItems.get();
  const next = current.map((i) =>
    i.productId === productId && i.size === size
      ? { ...i, quantity: clamped }
      : i,
  );
  localCartItems.set(next);
  writeStorage(next);
}

export function removeFromLocalCart(productId: string, size: string) {
  const current = localCartItems.get();
  const next = current.filter(
    (i) => i.productId !== productId || i.size !== size,
  );
  localCartItems.set(next);
  writeStorage(next);
}

export function clearLocalCart() {
  localCartItems.set([]);
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export function syncLocalCartProducts(
  activeProducts: Array<LocalCartProduct & { inStock?: boolean; stock?: number }>,
) {
  const productMap = new Map(activeProducts.map((p) => [p.id, p]));
  const current = localCartItems.get();
  let changed = false;

  const next: LocalCartItem[] = [];
  for (const item of current) {
    const live = productMap.get(item.productId);
    if (!live) {
      changed = true;
      continue;
    }
    const maxCap =
      typeof live.stock === "number" && live.stock > 0
        ? Math.min(10, live.stock)
        : 10;
    const nextQty = Math.min(item.quantity, maxCap);
    const needsMetaUpdate =
      nextQty !== item.quantity ||
      item.product.name !== live.name ||
      item.product.price !== live.price ||
      item.product.slug !== live.slug ||
      (item.product.images?.[0] ?? "") !== (live.images?.[0] ?? "");
    if (needsMetaUpdate) {
      changed = true;
      next.push({
        ...item,
        quantity: nextQty,
        product: {
          id: live.id,
          name: live.name,
          slug: live.slug,
          price: live.price,
          images: live.images,
        },
      });
    } else {
      next.push(item);
    }
  }

  if (changed) {
    localCartItems.set(next);
    writeStorage(next);
  }
}

export function pruneLocalCart(activeIds: string[]) {
  const activeSet = new Set(activeIds);
  const current = localCartItems.get();
  const next = current.filter((item) => activeSet.has(item.productId));
  if (next.length !== current.length) {
    localCartItems.set(next);
    writeStorage(next);
  }
}

export function useLocalCartCount() {
  return useStore(localCartCount);
}

export function useLocalCartItems() {
  return useStore(localCartItems);
}
