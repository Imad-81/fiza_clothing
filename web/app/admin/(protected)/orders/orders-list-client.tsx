"use client";

import { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  ORDER_STATUSES,
  adminStatusLabel,
  statusBadgeColor,
} from "@/lib/order-status";

interface OrderRow {
  id: string;
  userId: string;
  userEmail: string | null;
  userName: string | null;
  total: number;
  status: string;
  statusLabel: string;
  badgeColor: string;
  paymentMethod: string;
  paymentId: string | null;
  paymentProof: string | null;
  itemCount: number;
  createdAt: string;
  updatedAt: string;
}

interface OrdersListClientProps {
  initialOrders: OrderRow[];
  initialTotal: number;
  initialLimit: number;
}

const formatDate = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));

const formatMoney = (n: number) => `\u20B9${n.toLocaleString("en-IN")}`;

export function OrdersListClient({
  initialOrders,
  initialTotal,
  initialLimit,
}: OrdersListClientProps) {
  const router = useRouter();
  const [orders, setOrders] = useState<OrderRow[]>(initialOrders);
  const [total, setTotal] = useState(initialTotal);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [search, setSearch] = useState("");
  const [submittedSearch, setSubmittedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const limit = initialLimit;

  const fetchOrders = useCallback(
    async (q: string, status: string, p: number) => {
      setLoading(true);
      setErrorMsg("");
      try {
        const params = new URLSearchParams();
        if (q) params.set("q", q);
        if (status) params.set("status", status);
        params.set("page", String(p));
        params.set("limit", String(limit));

        const res = await fetch(`/api/admin/orders?${params}`);
        const json = await res.json();

        if (res.ok && json.success) {
          setOrders(json.data.orders);
          setTotal(json.data.pagination.total);
        } else {
          setErrorMsg(json?.message || "Failed to load orders");
        }
      } catch {
        setErrorMsg("Network error while loading orders.");
      } finally {
        setLoading(false);
      }
    },
    [limit],
  );

  const handleFilter = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittedSearch(search);
    setPage(1);
    fetchOrders(search, statusFilter, 1);
  };

  const totalPages = Math.ceil(total / limit);

  return (
    <div className="mt-6 space-y-4">
      {/* Search & Filter Bar */}
      <form onSubmit={handleFilter} className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by order ID, customer name or email…"
            className="w-full rounded-lg border border-brand-primary/15 bg-brand-bg pl-9 pr-4 py-2.5 text-sm text-brand-text outline-none transition-colors focus:border-brand-gold min-h-[42px]"
          />
          <svg
            className="absolute left-3 top-3 h-4 w-4 text-brand-text/40"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </div>

        <div className="flex gap-2">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setSubmittedSearch(search);
              setPage(1);
              fetchOrders(search, e.target.value, 1);
            }}
            className="flex-1 sm:flex-none rounded-lg border border-brand-primary/15 bg-brand-bg px-3 py-2.5 text-sm text-brand-text outline-none transition-colors focus:border-brand-gold min-h-[42px]"
          >
            <option value="">All statuses</option>
            <option value="pending">Pending Verification</option>
            {ORDER_STATUSES.filter((s) => s !== "pending").map((s) => (
              <option key={s} value={s}>
                {adminStatusLabel(s)}
              </option>
            ))}
            <option value="cancelled">Cancelled</option>
          </select>

          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-brand-primary px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-brand-primary/90 disabled:opacity-60 min-h-[42px]"
          >
            {loading ? "…" : "Search"}
          </button>
        </div>
      </form>

      {errorMsg && (
        <div role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-600">
          {errorMsg}
        </div>
      )}

      {/* Mobile Card View (< md) */}
      <div className="block md:hidden space-y-3">
        {orders.map((order) => {
          const isPending = order.status === "pending";

          return (
            <div
              key={order.id}
              onClick={() => router.push(`/admin/orders/${order.id}`)}
              className={`cursor-pointer rounded-xl border p-4 transition-all active:scale-[0.99] ${
                isPending
                  ? "border-amber-300 bg-amber-50/50 hover:bg-amber-50"
                  : "border-brand-primary/15 bg-white hover:border-brand-gold"
              }`}
            >
              {/* Top row: ID + Status */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-mono text-xs font-bold text-brand-primary">
                    #{order.id.slice(-8)}
                  </span>
                  <span className="text-[11px] text-brand-text/50">· {formatDate(order.createdAt)}</span>
                </div>
                <span
                  className={`inline-block shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                    order.badgeColor ?? statusBadgeColor(order.status)
                  }`}
                >
                  {order.statusLabel}
                </span>
              </div>

              {/* Customer */}
              <div className="mt-2.5">
                <p className="text-sm font-semibold text-brand-text truncate">
                  {order.userName || "Customer"}
                </p>
                {order.userEmail && (
                  <p className="text-xs text-brand-text/60 truncate">
                    {order.userEmail}
                  </p>
                )}
              </div>

              {/* Items & Payment row */}
              <div className="mt-3 flex items-center justify-between border-t border-brand-primary/10 pt-2.5 text-xs text-brand-text/70">
                <div className="flex items-center gap-2">
                  <span>
                    {order.itemCount} {order.itemCount === 1 ? "item" : "items"}
                  </span>
                  <span>·</span>
                  <span className="font-medium">
                    {order.paymentMethod === "UPI_QR" ? "UPI QR" : order.paymentMethod}
                  </span>
                  {order.paymentProof && (
                    <span className="rounded bg-brand-gold/15 px-1.5 py-0.5 text-[10px] font-semibold text-brand-gold">
                      📷 Proof
                    </span>
                  )}
                </div>

                <span className="font-display text-base font-bold text-brand-primary">
                  {formatMoney(order.total)}
                </span>
              </div>

              {/* Action Button */}
              <div className="mt-3 pt-2 border-t border-brand-primary/5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    router.push(`/admin/orders/${order.id}`);
                  }}
                  className={`w-full rounded-lg py-2 text-xs font-bold transition-all min-h-[38px] ${
                    isPending
                      ? "bg-amber-600 text-white hover:bg-amber-700 shadow-xs"
                      : "bg-brand-primary/10 text-brand-primary hover:bg-brand-primary hover:text-white"
                  }`}
                >
                  {isPending ? "⚠️ Verify Payment Now →" : "View Order Details →"}
                </button>
              </div>
            </div>
          );
        })}

        {orders.length === 0 && (
          <div className="rounded-xl border border-brand-primary/15 bg-brand-bg p-8 text-center text-sm text-brand-text/50">
            No orders found matching your search.
          </div>
        )}
      </div>

      {/* Desktop Table View (>= md) */}
      <div className="hidden md:block overflow-x-auto rounded-xl border border-brand-primary/15 bg-white">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-brand-primary/15 bg-brand-primary/5">
              <th className="px-4 py-3 font-semibold text-brand-primary">Order</th>
              <th className="px-4 py-3 font-semibold text-brand-primary">Customer</th>
              <th className="px-4 py-3 font-semibold text-brand-primary">Date</th>
              <th className="px-4 py-3 font-semibold text-brand-primary">Items</th>
              <th className="px-4 py-3 font-semibold text-brand-primary">Total</th>
              <th className="px-4 py-3 font-semibold text-brand-primary">Payment</th>
              <th className="px-4 py-3 font-semibold text-brand-primary">Status</th>
              <th className="px-4 py-3 font-semibold text-brand-primary">Actions</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => (
              <tr
                key={order.id}
                className={`border-b border-brand-primary/5 transition-colors hover:bg-brand-primary/[0.02] ${
                  order.status === "pending" ? "bg-amber-50/40" : ""
                }`}
              >
                <td className="px-4 py-3">
                  <span className="font-mono text-xs text-brand-text font-semibold">
                    {order.id.slice(-8)}
                  </span>
                </td>
                <td className="max-w-[180px] truncate px-4 py-3 text-brand-text/80">
                  <span className="font-medium block text-brand-text truncate">
                    {order.userName ?? "—"}
                  </span>
                  {order.userEmail && (
                    <span className="text-xs text-brand-text/50 truncate block">
                      {order.userEmail}
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-xs text-brand-text/80">
                  {formatDate(order.createdAt)}
                </td>
                <td className="px-4 py-3 text-brand-text/80">{order.itemCount}</td>
                <td className="px-4 py-3 font-semibold text-brand-primary">
                  {formatMoney(order.total)}
                </td>
                <td className="px-4 py-3 text-xs text-brand-text/80">
                  <div className="flex items-center gap-1.5">
                    <span className="font-medium">
                      {order.paymentMethod === "UPI_QR"
                        ? "UPI / QR"
                        : order.paymentMethod}
                    </span>
                    {order.paymentProof && (
                      <span
                        className="inline-flex items-center rounded bg-brand-gold/15 px-1.5 py-0.5 text-[10px] font-semibold text-brand-gold"
                        title="Payment screenshot attached"
                      >
                        📷 Proof
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                      order.badgeColor ?? statusBadgeColor(order.status)
                    }`}
                  >
                    {order.statusLabel}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <button
                    onClick={() => router.push(`/admin/orders/${order.id}`)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                      order.status === "pending"
                        ? "bg-amber-600 text-white hover:bg-amber-700 shadow-xs"
                        : "bg-brand-primary/10 text-brand-primary hover:bg-brand-primary hover:text-white"
                    }`}
                  >
                    {order.status === "pending" ? "Verify" : "View"}
                  </button>
                </td>
              </tr>
            ))}
            {orders.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-sm text-brand-text/40">
                  No orders found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 pt-2 text-sm">
          <button
            disabled={page <= 1}
            onClick={() => {
              const prevPage = page - 1;
              setPage(prevPage);
              fetchOrders(submittedSearch, statusFilter, prevPage);
            }}
            className="rounded-lg border border-brand-primary/15 bg-white px-4 py-2 text-xs font-semibold text-brand-text/70 transition-colors hover:border-brand-primary hover:text-brand-primary disabled:opacity-30 min-h-[38px]"
          >
            &larr; Previous
          </button>
          <span className="text-xs font-medium text-brand-text/60">
            Page {page} of {totalPages}
          </span>
          <button
            disabled={page >= totalPages}
            onClick={() => {
              const nextPage = page + 1;
              setPage(nextPage);
              fetchOrders(submittedSearch, statusFilter, nextPage);
            }}
            className="rounded-lg border border-brand-primary/15 bg-white px-4 py-2 text-xs font-semibold text-brand-text/70 transition-colors hover:border-brand-primary hover:text-brand-primary disabled:opacity-30 min-h-[38px]"
          >
            Next &rarr;
          </button>
        </div>
      )}
    </div>
  );
}