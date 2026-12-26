"use client";

import { useState, useEffect, useMemo } from "react";
import { motion } from "framer-motion";
import { TrendingUp, TrendingDown, AlertCircle, Target, BarChart2, Download, Sparkles, ShieldAlert, CalendarCheck } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { apiClient } from "@/lib/apiClient";
import { downloadCsv } from "@/lib/offlineQueue";
import { toISTDateKey } from "@/lib/istDate";
import { useAuth } from "@/context/AuthContext";
import OwnerLockGate from "@/components/security/OwnerLockGate";

const CHART_COLORS = {
  collected: "#1D4ED8",
  pending: "#D97706",
};

function CurrencyTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 shadow-lg text-xs">
      {label && <p className="font-semibold text-slate-700 dark:text-slate-200 mb-1">{label}</p>}
      {payload.map((entry) => (
        <div key={entry.name} className="flex items-center justify-between gap-4 py-0.5">
          <span className="text-slate-500 dark:text-slate-400 capitalize">{entry.name}</span>
          <span className="font-bold tabular-nums text-slate-900 dark:text-white">
            ₹{Number(entry.value || 0).toLocaleString("en-IN")}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function ShopReportPage() {
  const { user, loading: authLoading } = useAuth();
  const [totalPending, setTotalPending] = useState(0);
  const [totalCollected, setTotalCollected] = useState(0);
  const [collectionRate, setCollectionRate] = useState(0);
  const [avgPaymentDelay, setAvgPaymentDelay] = useState(0);
  const [monthlyTrend, setMonthlyTrend] = useState([]);
  const [shopTips, setShopTips] = useState([]);
  const [topDueCustomers, setTopDueCustomers] = useState([]);
  const [allCustomers, setAllCustomers] = useState([]);
  const [agingBuckets, setAgingBuckets] = useState([]);
  const [shopOverview, setShopOverview] = useState(null);
  const [loading, setLoading] = useState(true);

  const [followUpCount, setFollowUpCount] = useState(0);
  const [watchCount, setWatchCount] = useState(0);
  const [regularCount, setRegularCount] = useState(0);
  const [totalCustCount, setTotalCustCount] = useState(0);

  useEffect(() => {
    if (authLoading || !user) return;
    async function loadReport() {
      try {
        let pending = 0;
        let collected = 0;

        const [insightsRes, summaryRes, custRes, dashInsightsRes, entriesRes, overviewRes] = await Promise.all([
          apiClient.getInsights(),
          apiClient.getDashboardSummary(),
          apiClient.getCustomers(),
          apiClient.getDashboardInsights(),
          apiClient.getEntries({ limit: 100 }),
          apiClient.getMLOverview().catch(() => null),
        ]);
        if (overviewRes?.success && overviewRes?.data) {
          setShopOverview(overviewRes.data);
        }

        if (insightsRes?.success && insightsRes?.data) {
          pending = insightsRes.data.totalOutstanding || 0;
          setTotalPending(pending);
          setAvgPaymentDelay(insightsRes.data.avgPaymentDelay || 0);
          setTopDueCustomers(insightsRes.data.topRiskCustomers || []);
        }

        if (summaryRes?.success && summaryRes?.data) {
          collected = summaryRes.data.totalCollected || 0;
          setTotalCollected(collected);
          setCollectionRate(summaryRes.data.collectionRate || 0);
          setTotalCustCount(summaryRes.data.totalCustomers || 0);
        }

        if (custRes?.success && custRes?.data) {
          const items = Array.isArray(custRes.data) ? custRes.data : custRes.data.items || [];
          setAllCustomers(items);
          setFollowUpCount(items.filter((c) => c.riskScore === "high").length);
          setWatchCount(items.filter((c) => c.riskScore === "medium").length);
          setRegularCount(items.filter((c) => c.riskScore === "low").length);
          setTotalCustCount(items.length);
        }

        if (dashInsightsRes?.success && dashInsightsRes?.data) {
          setShopTips(dashInsightsRes.data.aiInsights || []);
        }

        const entryItems = entriesRes?.data?.items || [];
        const nowMs = Date.now();
        let current = 0;
        let days1to7 = 0;
        let days8to14 = 0;
        let days15plus = 0;

        for (const e of entryItems) {
          if (e.type !== "credit" || e.status === "paid") continue;
          const remaining = e.remainingAmount ?? e.amount;
          if (!e.dueDate) {
            current += remaining;
            continue;
          }
          const overdueDays = Math.floor((nowMs - new Date(e.dueDate).getTime()) / (1000 * 60 * 60 * 24));
          if (overdueDays <= 0) current += remaining;
          else if (overdueDays <= 7) days1to7 += remaining;
          else if (overdueDays <= 14) days8to14 += remaining;
          else days15plus += remaining;
        }

        setAgingBuckets([
          { bucket: "Not Due", amount: Math.round(current) },
          { bucket: "1-7 Days Late", amount: Math.round(days1to7) },
          { bucket: "8-14 Days Late", amount: Math.round(days8to14) },
          { bucket: "15+ Days Late", amount: Math.round(days15plus) },
        ]);

        // Compute real 6-month IST buckets from actual ledger entries
        const nowIst = new Date();
        const buckets = [];
        const bucketMap = new Map();
        for (let i = 5; i >= 0; i--) {
          const d = new Date(nowIst.getFullYear(), nowIst.getMonth() - i, 1);
          const key = d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).slice(0, 7);
          const label = d.toLocaleDateString("en-IN", { month: "short", timeZone: "Asia/Kolkata" });
          const row = { month: label, collected: 0, pending: 0 };
          buckets.push(row);
          bucketMap.set(key, row);
        }
        for (const e of entryItems) {
          if (!e.createdAt || e.deletedAt) continue;
          const mKey = new Date(e.createdAt).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).slice(0, 7);
          const row = bucketMap.get(mKey);
          if (!row) continue;
          if (e.type === "payment") {
            row.collected += Number(e.amount || 0);
          } else if (e.type === "credit" && e.status !== "paid") {
            row.pending += Number(e.remainingAmount ?? e.amount ?? 0);
          }
        }
        setMonthlyTrend(
          buckets.map((b) => ({
            month: b.month,
            collected: Math.round(b.collected),
            pending: Math.round(b.pending),
          }))
        );
      } catch {
        setTotalPending(0);
        setTotalCollected(0);
        setCollectionRate(0);
        setAvgPaymentDelay(0);
        setMonthlyTrend([]);
        setShopTips([]);
        setFollowUpCount(0);
        setWatchCount(0);
        setRegularCount(0);
        setTotalCustCount(0);
      } finally {
        setLoading(false);
      }
    }
    loadReport();
    window.addEventListener("srutik:branch-changed", loadReport);
    return () => window.removeEventListener("srutik:branch-changed", loadReport);
  }, [authLoading, user?.id, user?._id]);

  const pieData = useMemo(
    () => [
      { name: "Collected", value: totalCollected || 0 },
      { name: "Pending", value: totalPending || 0 },
    ],
    [totalCollected, totalPending]
  );

  const exportCsv = () => {
    downloadCsv(
      `srutik-shop-report-${toISTDateKey(new Date())}.csv`,
      ["Customer", "Phone", "Pending (INR)", "Status"],
      allCustomers.map((c) => [c.name, c.phone || "", c.totalOwed || 0, c.riskScore || "low"])
    );
  };

  const highPct = totalCustCount > 0 ? Math.round((followUpCount / totalCustCount) * 100) : 0;
  const medPct = totalCustCount > 0 ? Math.round((watchCount / totalCustCount) * 100) : 0;
  const lowPct = totalCustCount > 0 ? Math.round((regularCount / totalCustCount) * 100) : 0;

  return (
    <OwnerLockGate title="Shop Report Locked" subtitle="Unlock Owner Desk to view business analytics, risk rankings, and cashflow forecasts.">
    <div className="min-h-screen bg-[#F6F8FB] dark:bg-[#0D1117] pb-28 lg:pb-12 px-4 lg:px-8 pt-8 text-slate-900 dark:text-white transition-colors">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl lg:text-3xl font-bold font-display tracking-tight">Shop Hisab &amp; Report</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              See how much cash will come in this week, old pending dues, and who pays on time
            </p>
          </div>
          <button
            onClick={exportCsv}
            disabled={allCustomers.length === 0}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Download size={14} /> Save Excel Sheet (CSV)
          </button>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((k) => (
              <div
                key={k}
                className="h-44 rounded-2xl bg-slate-200/60 dark:bg-slate-800/50 animate-pulse"
              />
            ))}
          </div>
        ) : totalCustCount === 0 ? (
          <div className="text-center py-16 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
            <BarChart2 size={36} className="mx-auto mb-3 text-[#1D4ED8] opacity-40" />
            <p className="text-base font-bold">No shop hisab yet</p>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-2 max-w-sm mx-auto">
              Add customers and record udhaar or payments to see your weekly shop report.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Simple Shop Summary Numbers */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4">
              {[
                { label: "Total To Collect", val: `₹${totalPending.toLocaleString("en-IN")}`, icon: TrendingDown, tint: "text-slate-600" },
                { label: "Collected So Far", val: `₹${totalCollected.toLocaleString("en-IN")}`, icon: TrendingUp, tint: "text-[#1D4ED8]" },
                { label: "Collection Rate", val: `${collectionRate}%`, icon: Target, tint: "text-emerald-700" },
                { label: "Avg Payment Time", val: `${avgPaymentDelay} days`, icon: AlertCircle, tint: "text-slate-500" },
              ].map(({ label, val, icon: Icon, tint }) => (
                <motion.div
                  key={label}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-white dark:bg-slate-900 rounded-2xl p-4 lg:p-5 border border-slate-200 dark:border-slate-800"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</span>
                    <Icon size={16} className={tint} />
                  </div>
                  <p className="text-xl lg:text-2xl font-bold font-display tabular-nums">{val}</p>
                </motion.div>
              ))}
            </div>

            {/* Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-base font-bold font-display">Monthly Collection vs Udhaar</h2>
                  <div className="flex items-center gap-3 text-xs text-slate-500">
                    <span>Collected</span>
                    <span>·</span>
                    <span>Pending</span>
                  </div>
                </div>
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={monthlyTrend} margin={{ top: 6, right: 6, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(120,113,108,0.2)" vertical={false} />
                      <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#78716C" }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: "#78716C" }} axisLine={false} tickLine={false} tickFormatter={(v) => `₹${v >= 1000 ? `${Math.round(v / 1000)}k` : v}`} />
                      <Tooltip content={<CurrencyTooltip />} />
                      <Bar dataKey="collected" fill={CHART_COLORS.collected} radius={[6, 6, 0, 0]} />
                      <Bar dataKey="pending" fill={CHART_COLORS.pending} radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800">
                <h2 className="text-base font-bold font-display mb-4">How Old Is Pending Udhaar?</h2>
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={agingBuckets} margin={{ top: 6, right: 6, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(120,113,108,0.2)" vertical={false} />
                      <XAxis dataKey="bucket" tick={{ fontSize: 11, fill: "#78716C" }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: "#78716C" }} axisLine={false} tickLine={false} tickFormatter={(v) => `₹${v >= 1000 ? `${Math.round(v / 1000)}k` : v}`} />
                      <Tooltip content={<CurrencyTooltip />} />
                      <Bar dataKey="amount" name="Balance" radius={[6, 6, 0, 0]}>
                        {agingBuckets.map((_, idx) => (
                          <Cell
                            key={idx}
                            fill={idx === 0 ? "#059669" : idx === 1 ? "#D97706" : idx === 2 ? "#EA580C" : "#DC2626"}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* Split & Customer Mix */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800">
                <h2 className="text-base font-bold font-display mb-4">Collected vs Still Pending</h2>
                <div className="flex items-center gap-6">
                  <div className="w-36 h-36 shrink-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={pieData}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={42}
                          outerRadius={60}
                          paddingAngle={3}
                          stroke="none"
                        >
                          <Cell fill={CHART_COLORS.collected} />
                          <Cell fill={CHART_COLORS.pending} />
                        </Pie>
                        <Tooltip content={<CurrencyTooltip />} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="space-y-3 flex-1">
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Money Collected</p>
                      <p className="text-lg font-bold tabular-nums text-[#1D4ED8] dark:text-blue-400">
                        ₹{totalCollected.toLocaleString("en-IN")}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Yet To Collect</p>
                      <p className="text-lg font-bold tabular-nums text-slate-600">
                        ₹{totalPending.toLocaleString("en-IN")}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800">
                <h2 className="text-base font-bold font-display mb-4">Customer Payment Habits</h2>
                <div className="space-y-4">
                  {[
                    { label: "Need Follow-up Today", count: followUpCount, pct: highPct, color: "bg-red-500" },
                    { label: "Keep a Watch", count: watchCount, pct: medPct, color: "bg-slate-500" },
                    { label: "Regular & Timely", count: regularCount, pct: lowPct, color: "bg-emerald-500" },
                  ].map(({ label, count, pct, color }) => (
                    <div key={label}>
                      <div className="flex justify-between text-xs mb-1.5">
                        <span className="text-slate-600 dark:text-slate-400 font-medium">{label}</span>
                        <span className="font-bold tabular-nums text-slate-800 dark:text-slate-200">
                          {count} · {pct}%
                        </span>
                      </div>
                      <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div className={`h-full ${color} rounded-full transition-all duration-500`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Tips & Highest Pending */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800">
                <h2 className="text-base font-bold font-display mb-3">Helpful Shop Tips</h2>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {shopTips.map((tip, i) => (
                    <p key={i} className="py-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {tip}
                    </p>
                  ))}
                </div>
              </div>

              {topDueCustomers.length > 0 && (
                <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800">
                  <h2 className="text-base font-bold font-display mb-3">Biggest Pending Accounts</h2>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {topDueCustomers.map((c, i) => (
                      <div key={i} className="py-3 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">{c.name}</p>
                          <p className="text-xs text-slate-500">
                            {c.riskScore === "high" ? "Needs follow-up" : c.riskScore === "medium" ? "Keep watch" : "Regular customer"}
                          </p>
                        </div>
                        <span className="text-sm font-bold tabular-nums text-red-600 dark:text-red-400">
                          ₹{Number(c.amount || 0).toLocaleString("en-IN")}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Weekly Cash Estimate & Account Checks (Plain Shopkeeper Copy) */}
            {shopOverview && (
              <div className="space-y-4 pt-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CalendarCheck size={18} className="text-[#1D4ED8]" />
                    <h2 className="text-lg font-bold font-display">This Week&apos;s Expected Cash &amp; Checks</h2>
                  </div>
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Based on your last 21 days hisab
                  </span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800">
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <h3 className="text-base font-bold font-display">Aane Wale 7 Din ka Andaza</h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          Expected cash coming in: ₹{Number(shopOverview.cashflow7d?.predictedInflowTotal || 0).toLocaleString("en-IN")}
                        </p>
                      </div>
                      <span className="text-xs font-bold capitalize text-[#1D4ED8] dark:text-blue-400">
                        {shopOverview.cashflow7d?.trendDirection || "steady"}
                      </span>
                    </div>
                    <div className="h-56 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={shopOverview.cashflow7d?.daily || []} margin={{ top: 6, right: 6, left: -12, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(120,113,108,0.2)" vertical={false} />
                          <XAxis dataKey="day" tick={{ fontSize: 12, fill: "#78716C" }} axisLine={false} tickLine={false} />
                          <YAxis tick={{ fontSize: 11, fill: "#78716C" }} axisLine={false} tickLine={false} tickFormatter={(v) => `₹${v >= 1000 ? `${Math.round(v / 1000)}k` : v}`} />
                          <Tooltip content={<CurrencyTooltip />} />
                          <Bar dataKey="predictedInflow" name="Expected Cash In" fill="#1D4ED8" radius={[6, 6, 0, 0]} />
                          <Bar dataKey="predictedOutflow" name="Expected Expense" fill="#D97706" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Unusual Bills & Limit Checks */}
                  <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <ShieldAlert size={16} className="text-slate-600" />
                        <h3 className="text-base font-bold font-display">Dhyaan Dene Wale Hisab</h3>
                      </div>
                      <span className="text-xs font-bold tabular-nums text-slate-500">
                        {(shopOverview.anomalies || []).length} checks
                      </span>
                    </div>
                    {(shopOverview.anomalies || []).length === 0 ? (
                      <div className="py-10 text-center text-xs text-slate-500">
                        Everything looks normal, no big bills or crossed udhaar limits.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
                        {shopOverview.anomalies.map((a) => (
                          <div key={a.id} className="py-2.5 flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-900 dark:text-white">{a.title}</p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{a.detail}</p>
                            </div>
                            <span className={`text-[10px] font-bold uppercase shrink-0 ${a.severity === "high" ? "text-red-600" : "text-slate-600"}`}>
                              {a.severity === "high" ? "Urgent" : "Watch"}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Who Pays On Time Table */}
                {(shopOverview.customerScores || []).length > 0 && (
                  <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <Sparkles size={16} className="text-[#1D4ED8]" />
                        <h3 className="text-base font-bold font-display">Customer Payment Habits</h3>
                      </div>
                      <span className="text-xs font-bold tabular-nums text-slate-500">
                        {shopOverview.portfolioHealth?.avgRepaymentProbability !== null &&
                        shopOverview.portfolioHealth?.avgRepaymentProbability !== undefined
                          ? `Shop avg: ${shopOverview.portfolioHealth.avgRepaymentProbability}% on time`
                          : "Insufficient history"}
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-400 uppercase text-[10px]">
                            <th className="py-2 pr-3 font-bold">Customer</th>
                            <th className="py-2 px-3 font-bold">Group</th>
                            <th className="py-2 px-3 font-bold text-right">Timely Chance</th>
                            <th className="py-2 px-3 font-bold text-right">Expected Wait</th>
                            <th className="py-2 pl-3 font-bold">Best Time to Remind</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {shopOverview.customerScores.slice(0, 8).map((s) => (
                            <tr key={s.customerId}>
                              <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white">{s.customerName}</td>
                              <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">{s.segment}</td>
                              <td className={`py-2.5 px-3 text-right font-bold tabular-nums ${
                                s.onTimeProbability === null || s.onTimeProbability === undefined
                                  ? "text-slate-400"
                                  : s.onTimeProbability >= 72
                                  ? "text-emerald-700"
                                  : s.onTimeProbability >= 48
                                  ? "text-slate-600"
                                  : "text-red-600"
                              }`}>
                                {s.onTimeProbability !== null && s.onTimeProbability !== undefined
                                  ? `${s.onTimeProbability}%`
                                  : "—"}
                              </td>
                              <td className="py-2.5 px-3 text-right tabular-nums text-slate-600 dark:text-slate-300">
                                {s.expectedRecoveryDays !== null && s.expectedRecoveryDays !== undefined
                                  ? `${s.expectedRecoveryDays} days`
                                  : "—"}
                              </td>
                              <td className="py-2.5 pl-3 text-slate-500 dark:text-slate-400">{s.bestReminderWindow}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
    </OwnerLockGate>
  );
}
