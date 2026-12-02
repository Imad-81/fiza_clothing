"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CategorySelect } from "@/lib/queries/products";

interface FilterSidebarProps {
  categories: CategorySelect[];
  basePath: string;
  isSubcategoryPage?: boolean;
  onNavigate?: () => void;
}

export default function FilterSidebar({
  categories,
  basePath,
  isSubcategoryPage = false,
  onNavigate,
}: FilterSidebarProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const gender = searchParams.get("gender") ?? "";
  const selectedCategories = (searchParams.get("category") ?? "")
    .split(",")
    .filter(Boolean);
  const urlMinPrice = searchParams.get("minPrice") ?? "";
  const urlMaxPrice = searchParams.get("maxPrice") ?? "";
  const inStockOnly = searchParams.get("inStock") === "true";

  const [localMinPrice, setLocalMinPrice] = useState(urlMinPrice);
  const [localMaxPrice, setLocalMaxPrice] = useState(urlMaxPrice);
  const [prevUrlMinPrice, setPrevUrlMinPrice] = useState(urlMinPrice);
  const [prevUrlMaxPrice, setPrevUrlMaxPrice] = useState(urlMaxPrice);
  const priceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  if (urlMinPrice !== prevUrlMinPrice) {
    setPrevUrlMinPrice(urlMinPrice);
    setLocalMinPrice(urlMinPrice);
  }
  if (urlMaxPrice !== prevUrlMaxPrice) {
    setPrevUrlMaxPrice(urlMaxPrice);
    setLocalMaxPrice(urlMaxPrice);
  }

  useEffect(() => {
    return () => {
      if (priceTimerRef.current) clearTimeout(priceTimerRef.current);
    };
  }, []);

  const pushParams = useCallback(
    (updater: (params: URLSearchParams) => void, closeDrawer = false) => {
      const params = new URLSearchParams(searchParams.toString());
      params.delete("page");
      updater(params);
      const qs = params.toString();
      router.push(qs ? `${basePath}?${qs}` : basePath);
      if (closeDrawer) onNavigate?.();
    },
    [searchParams, router, basePath, onNavigate],
  );

  const setGender = (value: string) => {
    pushParams((params) => {
      if (value) params.set("gender", value);
      else params.delete("gender");
      params.delete("category");
    });
  };

  const toggleCategory = (slug: string) => {
    pushParams((params) => {
      const current = (params.get("category") ?? "").split(",").filter(Boolean);
      const next = current.includes(slug)
        ? current.filter((c) => c !== slug)
        : [...current, slug];
      if (next.length > 0) params.set("category", next.join(","));
      else params.delete("category");
    });
  };

  const handlePriceChange = (field: "minPrice" | "maxPrice", value: string) => {
    if (field === "minPrice") setLocalMinPrice(value);
    else setLocalMaxPrice(value);

    if (priceTimerRef.current) clearTimeout(priceTimerRef.current);
    priceTimerRef.current = setTimeout(() => {
      const nextMin = field === "minPrice" ? value : localMinPrice;
      const nextMax = field === "maxPrice" ? value : localMaxPrice;
      pushParams((params) => {
        if (nextMin.trim()) params.set("minPrice", nextMin.trim());
        else params.delete("minPrice");
        if (nextMax.trim()) params.set("maxPrice", nextMax.trim());
        else params.delete("maxPrice");
      });
    }, 400);
  };

  const toggleInStock = () => {
    pushParams((params) => {
      if (inStockOnly) params.delete("inStock");
      else params.set("inStock", "true");
    });
  };

  const clearAll = () => {
    if (priceTimerRef.current) clearTimeout(priceTimerRef.current);
    setLocalMinPrice("");
    setLocalMaxPrice("");
    pushParams((params) => {
      params.delete("gender");
      params.delete("category");
      params.delete("subCategory");
      params.delete("minPrice");
      params.delete("maxPrice");
      params.delete("inStock");
    });
  };

  const visibleCategories = gender
    ? categories.filter(
        (c) =>
          c.gender?.toLowerCase() === gender.toLowerCase() ||
          c.gender?.toLowerCase() === "unisex",
      )
    : categories;

  const availableGenders = [
    "women",
    "men",
    ...(categories.some((c) => c.gender?.toLowerCase() === "unisex")
      ? ["unisex"]
      : []),
  ];

  const hasActiveFilters =
    (!isSubcategoryPage && (!!gender || selectedCategories.length > 0)) ||
    !!urlMinPrice ||
    !!urlMaxPrice ||
    inStockOnly;

  return (
    <div className="space-y-7">
      {hasActiveFilters && (
        <button
          type="button"
          onClick={clearAll}
          className="text-xs font-medium uppercase tracking-wider text-brand-gold hover:underline"
        >
          Clear all filters
        </button>
      )}

      {!isSubcategoryPage ? (
        <>
          {/* Gender */}
          <div>
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-widest text-brand-text/50">
              Department
            </h3>
            <div className="flex flex-wrap gap-2">
              {availableGenders.map((g) => {
                const active = gender === g;
                return (
                  <button
                    type="button"
                    key={g}
                    onClick={() => setGender(active ? "" : g)}
                    className={`rounded-full px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                      active
                        ? "bg-brand-primary text-white"
                        : "bg-white text-brand-text/70 hover:text-brand-gold"
                    }`}
                  >
                    {g}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Categories */}
          <div>
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-widest text-brand-text/50">
              Categories
            </h3>
            <ul className="space-y-2">
              {visibleCategories.map((cat) => {
                const checked = selectedCategories.includes(cat.slug);
                return (
                  <li key={cat.id}>
                    <label className="flex cursor-pointer items-center gap-2 text-sm text-brand-text/80">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleCategory(cat.slug)}
                        className="h-4 w-4 rounded border-brand-primary/20 accent-brand-primary"
                      />
                      <span className="capitalize">{cat.name}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      ) : (
        <div>
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-widest text-brand-text/50">
            Browse Categories
          </h3>
          <ul className="space-y-1.5">
            <li>
              <button
                type="button"
                onClick={() => {
                  router.push("/shop/collection");
                  onNavigate?.();
                }}
                className="text-sm text-brand-gold hover:underline"
              >
                View All Collection
              </button>
            </li>
            {categories.map((cat) => {
              const target = `/shop/${cat.slug}`;
              const current = basePath === target;
              return (
                <li key={cat.id}>
                  <button
                    type="button"
                    onClick={() => {
                      router.push(target);
                      onNavigate?.();
                    }}
                    className={`text-sm capitalize transition-colors ${
                      current
                        ? "font-semibold text-brand-primary"
                        : "text-brand-text/70 hover:text-brand-gold"
                    }`}
                  >
                    {cat.name}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Price range */}
      <div>
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-widest text-brand-text/50">
          Price Range
        </h3>
        <div className="flex items-center gap-2">
          <input
            type="number"
            min={0}
            placeholder="Min"
            aria-label="Minimum price"
            value={localMinPrice}
            onChange={(e) => handlePriceChange("minPrice", e.target.value)}
            className="w-full min-h-[44px] rounded-lg border border-brand-primary/15 bg-white px-3 py-2 text-base md:text-sm text-brand-text outline-none focus:border-brand-gold"
          />
          <span className="text-brand-text/40">—</span>
          <input
            type="number"
            min={0}
            placeholder="Max"
            aria-label="Maximum price"
            value={localMaxPrice}
            onChange={(e) => handlePriceChange("maxPrice", e.target.value)}
            className="w-full min-h-[44px] rounded-lg border border-brand-primary/15 bg-white px-3 py-2 text-base md:text-sm text-brand-text outline-none focus:border-brand-gold"
          />
        </div>
      </div>

      {/* In stock */}
      <div>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-brand-text/80">
          <input
            type="checkbox"
            checked={inStockOnly}
            onChange={toggleInStock}
            className="h-4 w-4 rounded border-brand-primary/20 accent-brand-primary"
          />
          <span>In stock only</span>
        </label>
      </div>
    </div>
  );
}
