"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Trash2,
  RotateCcw,
  History,
  AlertTriangle,
  Lock,
  ListChecks,
  Search,
} from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { useAuth } from "@/context/AuthContext";
import { Card } from "@/components/ui";
import OwnerLockGate from "@/components/security/OwnerLockGate";

const TYPE_FILTERS = [
  { id: "all", label: "All" },
  { id: "credit", label: "Udhaar" },
  { id: "payment", label: "Jama" },
  { id: "cashbook_in", label: "Bikri" },
  { id: "cashbook_out", label: "Kharch" },
];

const TYPE_LABELS = {
  credit: "Udhaar",
  payment: "Payment",
  cashbook_in: "Cash In",
  cashbook_out: "Expense",
};

export default function HistoryTrashPage() {
  const router = useRouter();
  const { activeStaff, user, loading: authLoading } = useAuth();
  const isMunim = activeStaff?.role === "munim";
  const [tab, setTab] = useState("all"); // "all" | "trash" | "edits"
  const [transactions, setTransactions] = useState([]);
  const [trash, setTrash] = useState([]);
  const [edits, setEdits] = useState([]);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [allRes, trashRes, editsRes] = await Promise.all([
        apiClient.getEntries({ limit: 100 }),
        apiClient.getTrashEntries(),
        apiClient.getEntries({ hasHistory: "true", limit: 100 }),
      ]);
      const allItems = allRes?.data?.items || allRes?.data?.entries || [];
      setTransactions(allRes?.success && Array.isArray(allItems) ? allItems : []);

      if (trashRes?.success && Array.isArray(trashRes.data?.items)) {
        setTrash(trashRes.data.items);
      } else {
        setTrash([]);
      }
      const editItems = editsRes?.data?.items || editsRes?.data?.entries || [];
      if (editsRes?.success && Array.isArray(editItems)) {
        setEdits(editItems);
      } else {
        setEdits([]);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading || !user) return;
    loadAll();
  }, [loadAll, authLoading, user?.id, user?._id]);

  const filteredTransactions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((entry) => {
      if (typeFilter !== "all" && entry.type !== typeFilter) return false;
      if (!q) return true;
      const custName = (entry.customerId?.name || entry.customerName || "Cashbook").toLowerCase();
      const note = (entry.note || "").toLowerCase();
      const amt = String(entry.amount || "");
      return custName.includes(q) || note.includes(q) || amt.includes(q);
    });
  }, [transactions, search, typeFilter]);

  const handleRestore = async (id) => {
    setActionError("");
    setBusyId(id);
    try {
      await apiClient.restoreEntry(id);
      await loadAll();
    } catch (err) {
      setActionError(err.message || "Could not restore entry.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDeletePermanent = async (id) => {
    if (isMunim) return;
    setActionError("");
    setBusyId(id);
    try {
      await apiClient.deleteEntryPermanent(id);
      await loadAll();
    } catch (err) {
      setActionError(err.message || "Only Owner Desk can permanently delete entries.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <OwnerLockGate title="Transactions & Audit Locked" subtitle="Unlock Owner Desk to view transactions, deleted bills, and edit logs.">
    <div className="min-h-screen bg-[#F6F8FB] dark:bg-[#0D1117] pb-28 lg:pb-12 px-4 sm:px-6 pt-8">
      <div className="max-w-3xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => router.back()}
              aria-label="Go back"
              className="w-10 h-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-600 cursor-pointer"
            >
              <ArrowLeft size={16} />
            </button>
            <div>
              <h1 className="text-xl font-bold font-display text-slate-900 dark:text-white">
                Transactions &amp; History
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                All active ledger entries, deleted bills, and edit revisions
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            Counter: {activeStaff?.name || "Owner Desk"}
          </span>
        </div>

        {isMunim && (
          <div className="flex items-center gap-2.5 p-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-800">
            <Lock size={15} className="shrink-0" />
            <span>
              Munim Counter mode: you can restore entries, while permanent delete stays locked to the Shop Owner.
            </span>
          </div>
        )}

        {actionError && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/40 text-xs font-semibold text-rose-700 dark:text-rose-300">
            {actionError}
          </div>
        )}

        {/* Tabs */}
        <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-slate-200/80 dark:bg-slate-900">
          <button
            onClick={() => setTab("all")}
            className={`py-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              tab === "all"
                ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm"
                : "text-slate-600 dark:text-slate-400"
            }`}
          >
            <ListChecks size={14} /> All ({transactions.length})
          </button>
          <button
            onClick={() => setTab("trash")}
            className={`py-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              tab === "trash"
                ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm"
                : "text-slate-600 dark:text-slate-400"
            }`}
          >
            <Trash2 size={14} /> Trash ({trash.length})
          </button>
          <button
            onClick={() => setTab("edits")}
            className={`py-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              tab === "edits"
                ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm"
                : "text-slate-600 dark:text-slate-400"
            }`}
          >
            <History size={14} /> Edits ({edits.length})
          </button>
        </div>

        {loading ? (
          <Card className="p-8 text-center text-xs text-slate-400">Loading history...</Card>
        ) : tab === "all" ? (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search customer, note, or amount..."
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {TYPE_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setTypeFilter(f.id)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      typeFilter === f.id
                        ? "bg-[#1D4ED8] text-white border-[#1D4ED8]"
                        : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredTransactions.length === 0 ? (
              <Card className="p-10 text-center">
                <ListChecks size={28} className="mx-auto mb-2.5 text-slate-300" />
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">No transactions found</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Recorded credits, payments, and cashbook entries will appear here.
                </p>
              </Card>
            ) : (
              <div className="space-y-2.5">
                {filteredTransactions.map((entry) => {
                  const isOut = entry.type === "credit" || entry.type === "cashbook_out";
                  const custId = entry.customerId?._id || (typeof entry.customerId === "string" ? entry.customerId : null);
                  return (
                    <Card
                      key={entry._id}
                      onClick={custId ? () => router.push(`/customers/${custId}`) : undefined}
                      className={`p-4 flex items-center justify-between gap-3 ${custId ? "cursor-pointer hover:border-blue-300" : ""}`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-bold text-slate-800 dark:text-slate-100 break-words [overflow-wrap:anywhere]">
                            {entry.customerId?.name || entry.customerName || "Shop Cashbook"}
                          </p>
                          <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400">
                            {TYPE_LABELS[entry.type] || entry.type}
                          </span>
                          {entry.status && (
                            <span
                              className={`text-[10px] uppercase font-bold ${
                                entry.status === "overdue"
                                  ? "text-rose-600"
                                  : entry.status === "paid"
                                  ? "text-emerald-600"
                                  : "text-amber-600"
                              }`}
                            >
                              {entry.status}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 break-words">
                          {entry.note || (entry.type === "credit" ? "Udhaar entry" : "Payment received")}
                        </p>
                        <p className="text-[10px] text-slate-400 mt-1">
                          {entry.createdAt
                            ? new Date(entry.createdAt).toLocaleString("en-IN", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                              })
                            : ""}
                          {entry.paymentMode || entry.paymentMethod ? ` · ${(entry.paymentMode || entry.paymentMethod).toUpperCase()}` : ""}
                        </p>
                      </div>
                      <span
                        className={`text-sm font-bold tabular-nums shrink-0 ${
                          isOut ? "text-rose-600 dark:text-rose-400" : "text-emerald-700 dark:text-emerald-400"
                        }`}
                      >
                        {isOut ? "−" : "+"}₹{Number(entry.amount || 0).toLocaleString("en-IN")}
                      </span>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        ) : tab === "trash" ? (
          trash.length === 0 ? (
            <Card className="p-10 text-center">
              <Trash2 size={28} className="mx-auto mb-2.5 text-slate-300" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">Trash is empty</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Deleted entries appear here so you can restore them anytime.
              </p>
            </Card>
          ) : (
            <div className="space-y-3">
              {trash.map((item) => (
                <Card key={item._id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-slate-800 dark:text-slate-100 break-words [overflow-wrap:anywhere]">
                        {item.customerId?.name || "Unknown Customer"}
                      </p>
                      <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400">
                        {item.type}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {item.note || "-"} {item.recordedBy ? `· By ${item.recordedBy}` : ""}
                    </p>
                    <p className="text-[10px] text-rose-500 mt-1">
                      Deleted {item.deletedAt ? new Date(item.deletedAt).toLocaleString("en-IN") : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold tabular-nums text-slate-900 dark:text-white mr-2">
                      ₹{Number(item.amount || 0).toLocaleString("en-IN")}
                    </span>
                    <button
                      onClick={() => handleRestore(item._id)}
                      disabled={busyId === item._id}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw size={12} /> Restore
                    </button>
                    {!isMunim ? (
                      <button
                        onClick={() => handleDeletePermanent(item._id)}
                        disabled={busyId === item._id}
                        className="px-3 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 border border-rose-200 dark:border-rose-900/40 text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <AlertTriangle size={12} /> Delete Forever
                      </button>
                    ) : (
                      <span className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[11px] font-semibold inline-flex items-center gap-1">
                        <Lock size={11} /> Owner only
                      </span>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )
        ) : edits.length === 0 ? (
          <Card className="p-10 text-center">
            <History size={28} className="mx-auto mb-2.5 text-slate-300" />
            <p className="text-sm font-bold text-slate-700 dark:text-slate-200">No edits recorded yet</p>
            <p className="text-xs text-slate-400 mt-1">
              Every transaction edit saves a before-and-after snapshot here.
            </p>
          </Card>
        ) : (
          <div className="space-y-3">
            {edits.map((entry) => (
              <Card key={entry._id} className="p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-100 break-words [overflow-wrap:anywhere]">
                      {entry.customerId?.name || "Customer"}: ₹{Number(entry.amount || 0).toLocaleString("en-IN")}
                    </p>
                    <p className="text-xs text-slate-400 break-words">{entry.note}</p>
                  </div>
                  <span className="text-[10px] font-bold uppercase text-slate-600 shrink-0">
                    {entry.history?.length || 0} revision{entry.history?.length === 1 ? "" : "s"}
                  </span>
                </div>
                <div className="space-y-1.5 border-t border-slate-100 dark:border-slate-800 pt-2.5">
                  {(entry.history || []).map((rev, idx) => (
                    <div
                      key={idx}
                      className="text-[11px] bg-slate-50 dark:bg-slate-950 rounded-lg px-3 py-2 border border-slate-100 dark:border-slate-800"
                    >
                      <span className="font-bold text-slate-500">
                        {new Date(rev.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                      </span>
                      <div className="mt-1 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        <span className="text-rose-600 dark:text-rose-400">
                          Before: ₹{Number(rev.before?.amount || 0).toLocaleString("en-IN")} · {rev.before?.type} · {rev.before?.note || "-"}
                        </span>
                        <span className="text-emerald-700 dark:text-emerald-400">
                          After: ₹{Number(rev.after?.amount || 0).toLocaleString("en-IN")} · {rev.after?.type} · {rev.after?.note || "-"}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
    </OwnerLockGate>
  );
}
