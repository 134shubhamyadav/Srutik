"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Calculator,
  Printer,
  CheckCircle2,
  Banknote,
  Smartphone,
  Landmark,
  TrendingDown,
  Save,
  History,
  Share2,
  X,
  Copy,
  Check,
} from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { useAuth } from "@/context/AuthContext";
import { Card } from "@/components/ui";
import { toISTDateKey } from "@/lib/istDate";
import { useT } from "@/lib/i18n";
import OwnerLockGate from "@/components/security/OwnerLockGate";
import BranchSwitcher from "@/components/layout/BranchSwitcher";

const DENOMINATIONS = [500, 200, 100, 50, 20, 10, 5, 2, 1];
const SNAPSHOT_KEY = "srutik_galla_closes";

function getTodayIso() {
  return toISTDateKey(new Date());
}

export default function GallaClosePage() {
  const router = useRouter();
  const { activeStaff, user, loading: authLoading, activeBranchId, activeBranch, refreshBranches } = useAuth();
  const { t } = useT();
  const [date, setDate] = useState(getTodayIso());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [openingFloat, setOpeningFloat] = useState("0");
  const [notes, setNotes] = useState("");
  const [counts, setCounts] = useState(() =>
    DENOMINATIONS.reduce((acc, d) => ({ ...acc, [d]: "" }), {})
  );
  const [snapshots, setSnapshots] = useState([]);
  const [savedNotice, setSavedNotice] = useState(false);
  const [eodDigest, setEodDigest] = useState(null);
  const [digestBusy, setDigestBusy] = useState(false);
  const [copiedDigest, setCopiedDigest] = useState(false);

  const loadDay = useCallback(async (selectedDate) => {
    setLoading(true);
    try {
      const res = await apiClient.getGallaClose(selectedDate);
      if (res?.success && res?.data) {
        setData(res.data);
        const snap = res.data.snapshot;
        const savedOpening = snap?.openingCash ?? (snap?.openingCashPaise ? snap.openingCashPaise / 100 : res.data.openingCash);
        setOpeningFloat(savedOpening !== undefined && savedOpening !== null ? String(savedOpening) : "0");
        setNotes(snap?.note || snap?.notes || "");
      }
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading || !user) return;
    loadDay(date);
  }, [date, loadDay, authLoading, user?.id, user?._id, activeBranchId]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onBranch = () => loadDay(date);
    window.addEventListener("srutik:branch-changed", onBranch);
    return () => window.removeEventListener("srutik:branch-changed", onBranch);
  }, [date, loadDay]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem(SNAPSHOT_KEY);
        if (raw) setSnapshots(JSON.parse(raw));
      } catch {
        setSnapshots([]);
      }
    }
  }, []);

  const physicalTotal = useMemo(
    () =>
      DENOMINATIONS.reduce(
        (sum, d) => sum + d * (parseInt(counts[d], 10) || 0),
        0
      ),
    [counts]
  );

  const openingNum = Math.max(0, parseFloat(openingFloat) || 0);
  const expectedClosing =
    openingNum +
    Number(data?.cashReceived || 0) +
    Number(data?.cashbookIn || 0) -
    Number(data?.cashbookOut || 0);
  const variance = physicalTotal - expectedClosing;

  const handleSaveSnapshot = async () => {
    const snap = {
      id: `${date}-${Date.now()}`,
      date,
      savedAt: new Date().toISOString(),
      openingFloat: openingNum,
      expectedClosing,
      physicalTotal,
      variance,
      cashReceived: Number(data?.cashReceived || 0),
      upiReceived: Number(data?.upiReceived || 0),
      bankReceived: Number(data?.bankReceived || 0),
      creditGiven: Number(data?.udhaarGiven ?? data?.creditGiven ?? 0),
      cashbookIn: Number(data?.cashbookIn || 0),
      cashbookOut: Number(data?.cashbookOut || 0),
      notes: notes.trim(),
    };
    try {
      if (typeof apiClient.saveGallaSnapshot === "function") {
        await apiClient.saveGallaSnapshot({
          date,
          branchId: activeBranchId !== "all" ? activeBranchId : undefined,
          openingCash: openingNum,
          countedDrawerCash: physicalTotal,
          countedCash: physicalTotal,
          expectedDrawerCash: expectedClosing,
          denominations: counts,
          note: notes.trim() || undefined,
        });
        refreshBranches?.();
      }
    } catch {
      // Keep local snapshot cache if offline
    }
    const next = [snap, ...snapshots.filter((s) => s.date !== date)].slice(0, 30);
    setSnapshots(next);
    if (typeof window !== "undefined") {
      localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(next));
    }
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const resetCounts = () => {
    setCounts(DENOMINATIONS.reduce((acc, d) => ({ ...acc, [d]: "" }), {}));
  };

  const handleOpenDigest = async () => {
    setDigestBusy(true);
    try {
      const res = await apiClient.getEodDigest(date);
      if (res?.success && res.data) {
        setEodDigest(res.data);
      }
    } finally {
      setDigestBusy(false);
    }
  };

  return (
    <OwnerLockGate title="Daily Cash Close Locked" subtitle="Unlock Owner Desk to reconcile the cash drawer and closing totals.">
    <div className="min-h-screen bg-[#F6F8FB] dark:bg-[#0D1117] pb-28 lg:pb-12 px-4 sm:px-6 pt-8">
      <div className="max-w-4xl mx-auto space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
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
                {t("dailyCashDrawer", "Daily Cash Close")}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {activeBranch?.name || "All Shops"} · Counter: {activeStaff?.name || "Owner Desk"}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <BranchSwitcher compact />
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#1D4ED8]"
            />
            <button
              onClick={handleOpenDigest}
              disabled={digestBusy}
              className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Share2 size={14} /> {digestBusy ? "Preparing..." : "Evening WhatsApp Report"}
            </button>
            <button
              onClick={() => window.print()}
              className="px-3.5 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer size={14} /> Print
            </button>
          </div>
        </div>

        <div className="print-sheet space-y-5">
          {/* KPI Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Card className="p-4">
              <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-normal text-emerald-700">
                <Banknote size={13} /> Cash In
              </div>
              <p className="text-xl font-bold tabular-nums text-slate-900 dark:text-white mt-1.5">
                ₹{Number(data?.cashReceived || 0).toLocaleString("en-IN")}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                + Cash bikri ₹{Number(data?.cashbookIn || 0).toLocaleString("en-IN")}
              </p>
            </Card>
            <Card className="p-4">
              <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-normal text-[#1D4ED8]">
                <Smartphone size={13} /> UPI Received
              </div>
              <p className="text-xl font-bold tabular-nums text-slate-900 dark:text-white mt-1.5">
                ₹{Number(data?.upiReceived || 0).toLocaleString("en-IN")}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">PhonePe / GPay / Paytm</p>
            </Card>
            <Card className="p-4">
              <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-normal text-blue-600">
                <Landmark size={13} /> Bank Transfer
              </div>
              <p className="text-xl font-bold tabular-nums text-slate-900 dark:text-white mt-1.5">
                ₹{Number(data?.bankReceived || 0).toLocaleString("en-IN")}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {Number(data?.otherReceived || 0) > 0
                  ? `NEFT / IMPS · +Other ₹${Number(data.otherReceived).toLocaleString("en-IN")}`
                  : "NEFT / IMPS / Cheque"}
              </p>
            </Card>
            <Card className="p-4">
              <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-normal text-slate-600">
                <TrendingDown size={13} /> Udhaar Given
              </div>
              <p className="text-xl font-bold tabular-nums text-slate-900 dark:text-white mt-1.5">
                ₹{Number(data?.udhaarGiven ?? data?.creditGiven ?? 0).toLocaleString("en-IN")}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Expenses ₹{Number(data?.cashbookOut || 0).toLocaleString("en-IN")}
              </p>
            </Card>
          </div>

          {/* Expected Drawer & Physical Count */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Calculator size={16} className="text-[#1D4ED8]" /> Galla Cash Match
                </h2>
                <button
                  onClick={resetCounts}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-700 cursor-pointer print:hidden"
                >
                  Clear counts
                </button>
              </div>

              <div>
                <label className="text-[10px] font-bold tracking-normal text-slate-500 block mb-1">
                  Subah ka Galla / Opening Cash (₹)
                </label>
                <input
                  type="number"
                  value={openingFloat}
                  onChange={(e) => setOpeningFloat(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F8FB] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-bold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div className="space-y-2 text-xs border-t border-slate-100 dark:border-slate-800 pt-3">
                <div className="flex justify-between">
                  <span className="text-slate-500">Opening Cash</span>
                  <span className="font-bold tabular-nums">₹{openingNum.toLocaleString("en-IN")}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">+ Cash Jama (Customers)</span>
                  <span className="font-bold tabular-nums text-emerald-700">
                    +₹{Number(data?.cashReceived || 0).toLocaleString("en-IN")}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">+ Cash Bikri</span>
                  <span className="font-bold tabular-nums text-emerald-700">
                    +₹{Number(data?.cashbookIn || 0).toLocaleString("en-IN")}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">− Shop Kharch</span>
                  <span className="font-bold tabular-nums text-rose-600">
                    −₹{Number(data?.cashbookOut || 0).toLocaleString("en-IN")}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-800 text-sm">
                  <span className="font-bold text-slate-900 dark:text-white">Galle Mein Hona Chahiye</span>
                  <span className="font-bold tabular-nums text-[#1D4ED8]">
                    ₹{expectedClosing.toLocaleString("en-IN")}
                  </span>
                </div>
              </div>

              {/* Physical vs Expected Variance */}
              <div
                className={`p-3.5 rounded-xl border ${
                  variance === 0
                    ? "bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/30 dark:border-emerald-900/40 dark:text-emerald-300"
                    : variance > 0
                    ? "bg-blue-50 border-blue-200 text-blue-800 dark:bg-blue-950/30 dark:border-blue-900/40 dark:text-blue-300"
                    : "bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/30 dark:border-rose-900/40 dark:text-rose-300"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold tracking-normal">
                    {variance === 0 ? "Exact Match" : variance > 0 ? "Zyada Cash" : "Cash Kam Hai"}
                  </span>
                  <span className="text-base font-bold tabular-nums">
                    {variance > 0 ? "+" : ""}₹{variance.toLocaleString("en-IN")}
                  </span>
                </div>
                <p className="text-[11px] opacity-85 mt-0.5 tabular-nums">
                  Counted Notes: ₹{physicalTotal.toLocaleString("en-IN")} vs Expected: ₹{expectedClosing.toLocaleString("en-IN")}
                </p>
              </div>

              <div className="space-y-2 print:hidden">
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Closing note (optional)"
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F6F8FB] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-100 focus:outline-none"
                />
                <button
                  onClick={handleSaveSnapshot}
                  className="w-full py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {savedNotice ? <CheckCircle2 size={15} /> : <Save size={15} />}
                  {savedNotice ? `${t("dailyCashDrawer", "Daily Cash")}: ${t("entrySaved", "Saved!")}` : `${t("save", "Save")} ${t("dailyCashDrawer", "Daily Cash")}`}
                </button>
              </div>
            </Card>

            {/* Denomination Counter */}
            <Card className="p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Physical Cash Counter
                </h2>
                <span className="text-sm font-bold tabular-nums text-emerald-700">
                  ₹{physicalTotal.toLocaleString("en-IN")}
                </span>
              </div>
              <div className="space-y-2">
                {DENOMINATIONS.map((denom) => {
                  const qty = parseInt(counts[denom], 10) || 0;
                  return (
                    <div key={denom} className="grid grid-cols-12 items-center gap-2 text-xs">
                      <span className="col-span-3 font-bold tabular-nums text-slate-700 dark:text-slate-200">
                        ₹{denom}
                      </span>
                      <span className="col-span-1 text-center text-slate-400">×</span>
                      <input
                        type="number"
                        min="0"
                        value={counts[denom]}
                        onChange={(e) =>
                          setCounts((prev) => ({ ...prev, [denom]: e.target.value }))
                        }
                        placeholder="0"
                        className="col-span-4 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-[#4285F4]"
                      />
                      <span className="col-span-4 text-right font-bold tabular-nums text-slate-700 dark:text-slate-200">
                        ₹{(denom * qty).toLocaleString("en-IN")}
                      </span>
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>

          {/* Day's Transactions */}
          <Card className="p-5">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
              Transactions on {date} ({data?.entries?.length || 0})
            </h2>
            {loading ? (
              <p className="text-xs text-slate-400 py-6 text-center">Loading transactions...</p>
            ) : !data?.entries?.length ? (
              <p className="text-xs text-slate-400 py-6 text-center">No entries recorded on this date.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold tracking-normal text-slate-400">
                      <th className="py-2 pr-3">Customer / Note</th>
                      <th className="py-2 px-2">Type</th>
                      <th className="py-2 px-2">Mode</th>
                      <th className="py-2 pl-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.entries.map((entry) => (
                      <tr key={entry._id} className="border-b border-slate-100 dark:border-slate-800/70 last:border-0">
                        <td className="py-2.5 pr-3">
                          <p className="font-bold text-slate-800 dark:text-slate-100">
                            {entry.customerId?.name || "Shop Cashbook"}
                          </p>
                          <p className="text-[11px] text-slate-400">{entry.note || "-"}</p>
                        </td>
                        <td className="py-2.5 px-2 uppercase text-[10px] font-bold text-slate-500">
                          {entry.type}
                        </td>
                        <td className="py-2.5 px-2 uppercase text-[10px] font-bold text-[#4285F4]">
                          {entry.type === "credit"
                            ? "-"
                            : entry.paymentMethod || entry.paymentMode || "Unspecified"}
                        </td>
                        <td
                          className={`py-2.5 pl-2 text-right font-bold tabular-nums ${
                            entry.type === "credit" || entry.type === "cashbook_out"
                              ? "text-red-600"
                              : "text-emerald-700"
                          }`}
                        >
                          ₹{Number(entry.amount).toLocaleString("en-IN")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* Saved Snapshots */}
          {snapshots.length > 0 && (
            <Card className="p-5 print:hidden">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-3">
                <History size={15} className="text-[#4285F4]" /> Saved Galla Snapshots
              </h2>
              <div className="space-y-2">
                {snapshots.slice(0, 7).map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 text-xs"
                  >
                    <div>
                      <p className="font-bold text-slate-800 dark:text-slate-100">{s.date}</p>
                      <p className="text-[11px] text-slate-400">
                        Expected ₹{s.expectedClosing.toLocaleString("en-IN")} · Counted ₹{s.physicalTotal.toLocaleString("en-IN")}
                      </p>
                    </div>
                    <span
                      className={`font-bold tabular-nums ${
                        s.variance === 0
                          ? "text-emerald-700"
                          : s.variance > 0
                          ? "text-[#4285F4]"
                          : "text-rose-500"
                      }`}
                    >
                      {s.variance === 0 ? "Exact" : `${s.variance > 0 ? "+" : ""}₹${s.variance.toLocaleString("en-IN")}`}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>

      {eodDigest && (
        <div
          onClick={() => setEodDigest(null)}
          className="fixed inset-0 z-[80] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Evening Shop Report (WhatsApp)
              </h3>
              <button
                onClick={() => setEodDigest(null)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <pre className="p-3.5 rounded-xl bg-[#F6F8FB] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap font-sans leading-relaxed max-h-72 overflow-y-auto">
              {eodDigest.message || eodDigest.digestText}
            </pre>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(eodDigest.message || eodDigest.digestText || "");
                  setCopiedDigest(true);
                  setTimeout(() => setCopiedDigest(false), 2000);
                }}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
              >
                {copiedDigest ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
                {copiedDigest ? "Copied" : "Copy"}
              </button>
              <a
                href={eodDigest.whatsappUrl || `https://api.whatsapp.com/send?text=${encodeURIComponent(eodDigest.message || eodDigest.digestText || "")}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <Share2 size={14} /> Send on WhatsApp
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
    </OwnerLockGate>
  );
}
