"use client";
import { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { Search, Plus, Clock, AlertCircle, Users, Star, CalendarClock, Truck, GitMerge, Loader2 } from "lucide-react";
import { Avatar, RiskBadge, FloatingBlobs } from "@/components/ui";
import { apiClient } from "@/lib/apiClient";
import { useAuth } from "@/context/AuthContext";
import { toISTDateKey } from "@/lib/istDate";
import { useT } from "@/lib/i18n";
import { findDuplicateCustomerPairs } from "@/lib/nameMatcher";
import { filterCustomers, getCustomerAccountCounts } from "@/lib/customerFilters";

function CustomerCard({ c, i, onClick, toCollectLabel, t }) {
  const isOverdue = c.daysOverdue > 0;
  const nearCap = c.creditLimit > 0 && c.pending >= c.creditLimit * 0.85;
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: i * 0.04 }}
      whileTap={{ scale: 0.99 }}
      onClick={onClick}
      className="flex items-center gap-3.5 bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 cursor-pointer hover:border-[#1D4ED8]/40 transition-colors"
    >
      <div className="relative">
        <Avatar initials={c.avatar} color={c.color} size="md" />
        {isOverdue && c.risk === "high" && (
          <div className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 bg-rose-500 rounded-full flex items-center justify-center border border-white dark:border-slate-900">
            <AlertCircle size={8} className="text-white" />
          </div>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 mb-1">
          {c.pinned && <Star size={12} className="text-[#1D4ED8] fill-[#1D4ED8] shrink-0" />}
          <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate leading-tight">{c.name}</p>
          <RiskBadge level={c.risk} />
        </div>
        <div className="flex items-center flex-wrap gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 font-semibold">
          {isOverdue && (
            <>
              <Clock size={10} className="text-slate-600" />
              <span className="text-slate-600 font-bold">{c.daysOverdue} {t("daysPending", "days pending")}</span>
            </>
          )}
          {!isOverdue && <span className="text-emerald-700 dark:text-emerald-400 font-bold">{t("onTime", "On time")}</span>}
          {nearCap && (
            <>
              <span className="text-slate-300 dark:text-slate-700">•</span>
              <span className="text-rose-600 font-bold">{t("nearLimit", "Near Limit")}</span>
            </>
          )}
          {c.promiseDate && c.pending > 0 && (() => {
            const today = toISTDateKey(new Date());
            const isDue = c.promiseDate <= today;
            const label =
              c.promiseDate === today
                ? t("promisedToday", "Promised Today")
                : c.promiseDate < today
                ? `${t("missedShort", "Missed")} ${c.promiseDate.slice(5)}`
                : `${t("dueShort", "Due")} ${c.promiseDate.slice(5)}`;
            return (
              <>
                <span className="text-slate-300 dark:text-slate-700">•</span>
                <span className={`inline-flex items-center gap-0.5 font-bold ${isDue ? "text-rose-600" : "text-[#1D4ED8]"}`}>
                  <CalendarClock size={10} /> {label}
                </span>
              </>
            );
          })()}
          {!c.promiseDate && (
            <>
              <span className="text-slate-300 dark:text-slate-700">•</span>
              <span>{c.lastTransaction}</span>
            </>
          )}
        </div>
      </div>
      <div className="text-right flex-shrink-0">
        {c.pending > 0 ? (
          <>
            <p className="text-sm font-bold tabular-nums text-red-600">
              ₹{c.pending.toLocaleString("en-IN")}
            </p>
            <p className="text-[10px] text-slate-400 font-bold tracking-normal mt-0.5">{toCollectLabel}</p>
          </>
        ) : c.advanceBalance > 0 ? (
          <>
            <p className="text-sm font-bold tabular-nums text-[#1D4ED8] dark:text-blue-400">
              ₹{c.advanceBalance.toLocaleString("en-IN")}
            </p>
            <p className="text-[10px] text-blue-600 dark:text-blue-400 font-bold tracking-normal mt-0.5">{t("advanceLabel", "Advance")}</p>
          </>
        ) : (
          <>
            <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400">{t("clearLabel", "Clear")}</p>
            <p className="text-[10px] text-slate-400 font-bold tracking-normal mt-0.5">{t("settledLabel", "Settled")}</p>
          </>
        )}
      </div>
    </motion.div>
  );
}

export default function CustomersPage() {
  const { user, activeBranchId, loading: authLoading } = useAuth();
  const { t } = useT();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [mergingKey, setMergingKey] = useState("");
  const [mergeFeedback, setMergeFeedback] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);
  const custSeqRef = useRef(0);
  const hasCustomersRef = useRef(false);
  const router = useRouter();

  useEffect(() => {
    if (authLoading || !user) return;
    setLoading((prev) => prev || !hasCustomersRef.current);
    async function loadCustomers() {
      const seq = ++custSeqRef.current;
      try {
        const response = await apiClient.getCustomers();
        if (seq !== custSeqRef.current) return;
        if (response.success && response.data && response.data.items) {
          setLoadError("");
          const mapped = response.data.items.map((c, i) => {
            const initials = c.name.split(" ").map((n) => n[0]).join("").toUpperCase().substring(0, 2);
            const avatars = [
              "from-[#1D4ED8] to-blue-700",
              "from-slate-700 to-slate-800",
              "from-[#1D4ED8] to-blue-700",
              "from-emerald-500 to-emerald-600",
              "from-rose-500 to-rose-600",
            ];

            return {
              id: c._id,
              name: c.name,
              phone: c.phone || "",
              avatar: initials,
              color: avatars[i % avatars.length],
              pending: c.totalOwed || 0,
              advanceBalance: Number(c.advanceBalance || 0),
              totalCredit: c.totalOwed || 0,
              totalPaid: 0,
              risk: c.riskScore || "low",
              daysOverdue: Number(c.daysOverdue || 0),
              creditLimit: Number(c.creditLimit || 10000),
              lastTransaction: t("recently", "Recently"),
              pinned: Boolean(c.pinned),
              promiseDate: c.promiseDate || null,
              promiseNote: c.promiseNote || "",
            };
          });
          mapped.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.pending - a.pending);
          hasCustomersRef.current = mapped.length > 0;
          setCustomers(mapped);
        }
      } catch (err) {
        if (seq === custSeqRef.current) {
          setLoadError(err?.message || t("dashWakingYet", "Server is waking up — could not load customers yet."));
        }
      } finally {
        if (seq === custSeqRef.current) setLoading(false);
      }
    }

    loadCustomers();

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        loadCustomers();
      }
    };
    const handleFocus = () => loadCustomers();

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleFocus);
    window.addEventListener("srutik:branch-changed", handleFocus);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("srutik:branch-changed", handleFocus);
    };
  }, [authLoading, user?.id, user?._id, activeBranchId, refreshTick]);

  const duplicatePairs = findDuplicateCustomerPairs(customers);
  const isOwner = user?.role !== "munim";

  const handleMergePair = async (pair) => {
    if (!pair?.duplicate?.id || !pair?.primary?.id || mergingKey) return;
    setMergingKey(`${pair.duplicate.id}-${pair.primary.id}`);
    setMergeFeedback("");
    try {
      const res = await apiClient.mergeCustomers(pair.duplicate.id, pair.primary.id);
      if (res?.success) {
        setMergeFeedback(t("dupMergedFeedback", `Merged "${pair.duplicate.name}" into "${pair.primary.name}".`));
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("srutik:ledger-updated"));
        }
        setRefreshTick((n) => n + 1);
      } else {
        setMergeFeedback(res?.message || t("mergeError", "Could not merge accounts. Please try again."));
      }
    } catch (err) {
      setMergeFeedback(err?.message || t("mergeError", "Could not merge accounts. Please try again."));
    } finally {
      setMergingKey("");
    }
  };

  const accountCounts = getCustomerAccountCounts(customers);
  const filtered = filterCustomers(customers, filter, query);

  const totalPending = customers.reduce((s, c) => s + c.pending, 0);

  return (
    <div className="min-h-screen bg-[#F6F8FB] dark:bg-[#0D1117] pb-28 lg:pb-12 relative transition-colors duration-200">
      <FloatingBlobs />
      <div className="max-w-5xl mx-auto">
        {/* Header */}
        <div className="relative z-10 px-4 sm:px-5 pt-8 pb-4">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight font-display">
                {t("navCustomers", "Customers")}
              </h1>
              <p className="text-xs text-slate-600 dark:text-slate-400 font-semibold mt-0.5 tabular-nums">
                {customers.length} {t("customersLabel", "customers")} • ₹{totalPending.toLocaleString("en-IN")} {t("toCollectShort", "To collect")}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => router.push("/suppliers")}
                className="px-3.5 min-h-[44px] py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer hover:border-[#1D4ED8]/50"
              >
                <Truck size={14} className="text-[#1D4ED8]" /> {t("navSuppliers", "Suppliers")}
              </button>
              <motion.button
                whileTap={{ scale: 0.93 }}
                onClick={() => router.push("/confirm?manual=true")}
                aria-label={t("addCustomerEntryAria", "Add customer entry")}
                className="w-11 h-11 bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-xl flex items-center justify-center cursor-pointer shadow-sm outline-none"
              >
                <Plus size={18} className="text-white" />
              </motion.button>
            </div>
          </div>

          {/* Search */}
          <div className="relative mb-3.5">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`${t("search", "Search")}...`}
              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl py-3 pl-10 pr-4 text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8] transition-all"
            />
          </div>

          {/* Primary Balance Filters — balanced 2x2 / 4-column bar, then tidy status strip */}
          <div className="space-y-2" role="group" aria-label={t("accountFiltersAria", "Filter customer accounts")}>
            <div className="flex flex-wrap gap-1.5 sm:gap-2">
              {[
                { val: "all", label: t("filterAll", "All"), count: accountCounts.all, activeCls: "bg-[#1D4ED8] text-white border-[#1D4ED8] shadow-sm" },
                { val: "given", label: t("filterGiven", "Given"), count: accountCounts.given, activeCls: "bg-red-600 text-white border-red-600 shadow-sm" },
                { val: "got", label: t("filterGot", "Got"), count: accountCounts.got, activeCls: "bg-[#1D4ED8] text-white border-[#1D4ED8] shadow-sm" },
                { val: "settled", label: t("filterSettled", "Settled"), count: accountCounts.settled, activeCls: "bg-emerald-600 text-white border-emerald-600 shadow-sm" },
              ].map(({ val, label, count, activeCls }) => {
                const isActive = filter === val;
                return (
                  <button
                    key={val}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setFilter(val)}
                    className={`flex-1 min-w-[calc(50%-4px)] sm:min-w-0 min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border whitespace-nowrap inline-flex items-center justify-center gap-1.5 ${
                      isActive
                        ? activeCls
                        : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                    }`}
                  >
                    <span className="truncate">{label}</span>
                    <span className={`tabular-nums text-[11px] shrink-0 ${isActive ? "text-white/90" : "text-slate-400 dark:text-slate-500"}`}>
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { val: "overdue", label: t("filterPending", "Pending") },
                { val: "high", label: t("riskFollowUp", "Follow up") },
                { val: "medium", label: t("riskWatch", "Watch") },
                { val: "low", label: t("riskRegular", "Regular") },
              ].map(({ val, label }) => {
                const isActive = filter === val;
                return (
                  <button
                    key={val}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setFilter(isActive ? "all" : val)}
                    className={`min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer border whitespace-nowrap shrink-0 inline-flex items-center justify-center ${
                      isActive
                        ? "bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100 shadow-sm"
                        : "bg-white/80 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 border-slate-200/90 dark:border-slate-800 hover:border-slate-300"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {mergeFeedback && (
            <div className="mt-3 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
              {mergeFeedback}
            </div>
          )}

          {isOwner && duplicatePairs.length > 0 && (
            <div className="mt-3 p-3.5 rounded-2xl bg-blue-50/90 border border-blue-200 space-y-2.5">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#1D4ED8] text-white flex items-center justify-center shrink-0">
                  <GitMerge size={15} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-slate-900">
                    {t("dupFoundTitle", "Same customer found in two languages")} ({duplicatePairs.length})
                  </p>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    {t("dupFoundDesc", "Combine duplicate cards so all udhaar and payments stay in one khata.")}
                  </p>
                </div>
              </div>
              <div className="space-y-2">
                {duplicatePairs.slice(0, 3).map((pair) => {
                  const busyKey = `${pair.duplicate.id}-${pair.primary.id}`;
                  const isBusy = mergingKey === busyKey;
                  return (
                    <div
                      key={busyKey}
                      className="flex items-center justify-between gap-2 bg-white rounded-xl border border-blue-100 px-3 py-2"
                    >
                      <p className="text-xs font-semibold text-slate-800 truncate">
                        {pair.duplicate.name} <span className="text-slate-400 font-normal">→</span> {pair.primary.name}
                      </p>
                      <button
                        type="button"
                        disabled={Boolean(mergingKey)}
                        onClick={() => handleMergePair(pair)}
                        className="px-3 py-1.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 text-white text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        {isBusy ? <Loader2 size={12} className="animate-spin" /> : <GitMerge size={12} />}
                        {t("mergeBtn", "Merge")}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Summary count tiles — calm interactive quick-filter cards */}
        <div className="relative z-10 px-4 sm:px-5 mb-5">
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3 items-stretch">
            {[
              {
                val: "high",
                label: t("riskFollowUp", "Follow up"),
                count: customers.filter((c) => c.risk === "high").length,
                activeCls: "text-red-600",
              },
              {
                val: "overdue",
                label: t("overdueLabel", "Overdue"),
                count: customers.filter((c) => c.daysOverdue > 0).length,
                activeCls: "text-red-600",
              },
              {
                val: "settled",
                label: t("filterSettled", "Settled"),
                count: accountCounts.settled,
                activeCls: "text-emerald-700 dark:text-emerald-400",
              },
            ].map(({ val, label, count, activeCls }) => {
              const isSelected = filter === val;
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() => setFilter(isSelected ? "all" : val)}
                  className={`min-h-[44px] text-left rounded-2xl p-3.5 border flex flex-col justify-between gap-1.5 transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-blue-50/50 dark:bg-blue-950/30 border-[#1D4ED8]/60"
                      : "bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-800 hover:border-slate-300"
                  }`}
                >
                  <p className={`text-2xl font-bold font-display leading-none tabular-nums ${count > 0 ? activeCls : "text-slate-900 dark:text-slate-100"}`}>
                    {count}
                  </p>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap truncate">{label}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Customers List */}
        <div className="relative z-10 px-4 sm:px-5">
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-2">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-20 bg-white dark:bg-slate-900 rounded-2xl animate-pulse border border-slate-200 dark:border-slate-800" />
              ))}
            </div>
          ) : customers.length === 0 && loadError ? (
            <div className="text-center py-12 bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-2xl p-6">
              <p className="text-sm font-bold text-amber-900 dark:text-amber-100">{loadError}</p>
              <button
                type="button"
                onClick={() => {
                  setLoadError("");
                  setLoading(true);
                  setRefreshTick((n) => n + 1);
                }}
                className="mt-4 min-h-[44px] px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-xs font-bold text-amber-900 dark:text-amber-100 cursor-pointer hover:bg-amber-100"
              >
                {t("retry", "Retry")}
              </button>
            </div>
          ) : customers.length === 0 ? (
            <div className="text-center py-16 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
              <Users size={32} className="mx-auto mb-3 opacity-30 text-slate-400" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">{t("noCustomersTitle", "No customers yet")}</p>
              <p className="text-xs text-slate-500 mt-1 max-w-[220px] mx-auto leading-relaxed">
                {t("noCustomersDesc", "Start by recording an udhaar entry or tapping the plus button above.")}
              </p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-16 px-6">
              <div className="w-16 h-16 bg-white dark:bg-slate-900 rounded-full flex items-center justify-center mx-auto mb-4 border border-slate-200 dark:border-slate-800">
                <Search className="w-6 h-6 text-slate-300 dark:text-slate-600" />
              </div>
              <h3 className="text-slate-800 dark:text-slate-200 font-bold mb-1">{t("noMatchingCustomers", "No matching customers")}</h3>
              <p className="text-slate-500 dark:text-slate-400 text-xs">{t("noMatchingCustomersDesc", "Try searching with another name or switch the filter.")}</p>
              {(filter !== "all" || query.trim() !== "") && (
                <button
                  type="button"
                  onClick={() => {
                    setFilter("all");
                    setQuery("");
                  }}
                  className="mt-4 min-h-[44px] px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-[#1D4ED8] dark:text-blue-400 hover:border-[#1D4ED8]/50 cursor-pointer"
                >
                  {t("showAllCustomers", "Show all customers")}
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filtered.map((c, i) => (
                <CustomerCard key={c.id} c={c} i={i} t={t} toCollectLabel={t("toCollectShort", "To collect")} onClick={() => router.push(`/customers/${c.id}`)} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
