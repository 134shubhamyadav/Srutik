"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Trash2, RotateCcw, History, AlertTriangle, Lock } from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { useAuth } from "@/context/AuthContext";
import { Card } from "@/components/ui";
import OwnerLockGate from "@/components/security/OwnerLockGate";

export default function HistoryTrashPage() {
  const router = useRouter();
  const { activeStaff, user, loading: authLoading } = useAuth();
  const isMunim = activeStaff?.role === "munim";
  const [tab, setTab] = useState("trash"); // "trash" | "edits"
  const [trash, setTrash] = useState([]);
  const [edits, setEdits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [trashRes, editsRes] = await Promise.all([
        apiClient.getTrashEntries(),
        apiClient.getEntries({ hasHistory: "true", limit: 100 }),
      ]);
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
    <OwnerLockGate title="Audit History Locked" subtitle="Unlock Owner Desk to view deleted bills and edit history logs.">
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
                Bill History & Trash
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Restore deleted entries or check before & after changes on any bill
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
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-200/80 dark:bg-slate-900">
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
            <History size={14} /> Edit History ({edits.length})
          </button>
        </div>

        {loading ? (
          <Card className="p-8 text-center text-xs text-slate-400">Loading history...</Card>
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
                      <p className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">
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
                  <div>
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                      {entry.customerId?.name || "Customer"}: ₹{Number(entry.amount || 0).toLocaleString("en-IN")}
                    </p>
                    <p className="text-xs text-slate-400">{entry.note}</p>
                  </div>
                  <span className="text-[10px] font-bold uppercase text-slate-600">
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
