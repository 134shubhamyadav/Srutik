"use client";

import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Printer, Share2, CheckCircle2, FileText } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useT } from "@/lib/i18n";

function getMonthKey(tx) {
  if (tx.createdAt) {
    const d = new Date(tx.createdAt);
    if (!Number.isNaN(d.getTime())) {
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    }
  }
  const d = new Date(tx.date);
  if (!Number.isNaN(d.getTime())) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  }
  return "other";
}

function formatMonthLabel(key, t, lang) {
  if (key === "all") return t ? t("stmtAllTime", "All Time") : "All Time";
  if (key === "other") return t ? t("stmtEarlier", "Earlier") : "Earlier";
  const [y, m] = key.split("-").map(Number);
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString(lang && lang !== "en" ? `${lang}-IN` : "en-IN", { month: "long", year: "numeric" });
}

export default function StatementModal({
  open,
  onClose,
  customer,
  shopName = "Srutik Store",
  upiId = "",
  mode = "statement",
  entry = null,
}) {
  const { t, lang } = useT();
  const [monthFilter, setMonthFilter] = useState("all");

  const monthOptions = useMemo(() => {
    if (!customer?.transactions) return [];
    const set = new Set();
    customer.transactions.forEach((tx) => set.add(getMonthKey(tx)));
    return Array.from(set).sort().reverse();
  }, [customer]);

  const statementRows = useMemo(() => {
    if (!customer?.transactions) return [];
    const filtered =
      monthFilter === "all"
        ? customer.transactions
        : customer.transactions.filter((tx) => getMonthKey(tx) === monthFilter);

    const chronological = [...filtered].sort((a, b) => {
      const da = new Date(a.createdAt || a.date).getTime() || 0;
      const db = new Date(b.createdAt || b.date).getTime() || 0;
      return da - db;
    });

    let running = 0;
    return chronological.map((tx) => {
      const isCredit = tx.type === "credit";
      running += isCredit ? Number(tx.amount || 0) : -Number(tx.amount || 0);
      return {
        ...tx,
        debit: isCredit ? Number(tx.amount || 0) : 0,
        credit: !isCredit ? Number(tx.amount || 0) : 0,
        runningBalance: Math.max(0, running),
      };
    });
  }, [customer, monthFilter]);

  const totals = useMemo(() => {
    const totalDebit = statementRows.reduce((s, r) => s + r.debit, 0);
    const totalCredit = statementRows.reduce((s, r) => s + r.credit, 0);
    const closing =
      mode === "statement" && monthFilter === "all"
        ? Number(customer?.pending || 0)
        : Math.max(0, totalDebit - totalCredit);
    return { totalDebit, totalCredit, closing };
  }, [statementRows, customer, mode, monthFilter]);

  const isReceipt = mode === "receipt" && entry;
  const displayAmount = isReceipt ? Number(entry.amount || 0) : totals.closing;
  const cleanUpiId = String(upiId || "").trim();
  const hasValidUpi = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/.test(cleanUpiId);
  const upiUrl = hasValidUpi
    ? `upi://pay?pa=${encodeURIComponent(cleanUpiId)}&pn=${encodeURIComponent(shopName)}${
        displayAmount > 0 && !(isReceipt && entry.type === "payment") ? `&am=${displayAmount}` : ""
      }&cu=INR&tn=${encodeURIComponent(
        isReceipt ? `Receipt #${String(entry.id || "").slice(-6)}` : `Statement for ${customer?.name || "Customer"}`
      )}`
    : "";

  const handlePrint = () => {
    if (typeof window !== "undefined") window.print();
  };

  const handleShareWhatsApp = () => {
    if (!customer) return;
    const phoneDigits = String(customer.phone || "").replace(/\D/g, "");
    const target = phoneDigits.length === 10 ? `91${phoneDigits}` : phoneDigits;

    let text = "";
    if (isReceipt) {
      const verb = entry.type === "payment" ? "Payment Received" : "Credit Recorded";
      text =
        `*${shopName}: ${verb}*\n` +
        `Customer: ${customer.name}\n` +
        `Date: ${entry.date}\n` +
        `Amount: ₹${Number(entry.amount || 0).toLocaleString("en-IN")}` +
        `${(entry.paymentMethod || entry.paymentMode) ? ` (${(entry.paymentMethod || entry.paymentMode).toUpperCase()})` : ""}\n` +
        `Note: ${entry.note || "-"}\n` +
        `Current Balance Due: ₹${Number(customer.pending || 0).toLocaleString("en-IN")}\n\n` +
        `Thank you for your business!`;
    } else {
      const periodLabel = formatMonthLabel(monthFilter, t, lang);
      const lines = statementRows.slice(-8).map(
        (r) =>
          `• ${r.date}: ${r.type === "credit" ? "Dr" : "Cr"} ₹${Number(r.amount).toLocaleString("en-IN")} (${r.note || "-"})`
      );
      text =
        `*${shopName}: Account Statement*\n` +
        `Customer: ${customer.name}\n` +
        `Period: ${periodLabel}\n\n` +
        `Total Credit: ₹${totals.totalDebit.toLocaleString("en-IN")}\n` +
        `Total Paid: ₹${totals.totalCredit.toLocaleString("en-IN")}\n` +
        `*Balance Due: ₹${totals.closing.toLocaleString("en-IN")}*\n\n` +
        (lines.length ? `Recent Entries:\n${lines.join("\n")}\n\n` : "") +
        (totals.closing > 0 ? (hasValidUpi ? `Pay via UPI: ${cleanUpiId}` : `Please settle at the shop counter.`) : `All dues cleared. Thank you!`);
    }

    const url = target
      ? `https://wa.me/${target}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  if (!customer) return null;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="statement-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[90] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0 print:block"
        >
          <motion.div
            key="statement-sheet"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-auto print:max-w-none print:border-0 print:shadow-none print:rounded-none"
          >
            {/* Controls Header (hidden when printing) */}
            <div className="print:hidden flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60">
              <div className="flex items-center gap-2 min-w-0">
                <FileText size={16} className="text-[#4285F4] shrink-0" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {isReceipt ? t("stmtReceiptTitle", "Transaction Receipt") : t("stmtTitle", "Customer Statement")}
                </h3>
              </div>

              <div className="flex items-center gap-2">
                {!isReceipt && (
                  <select
                    value={monthFilter}
                    onChange={(e) => setMonthFilter(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 focus:outline-none"
                  >
                    <option value="all">{t("stmtAllTime", "All Time")}</option>
                    {monthOptions.map((m) => (
                      <option key={m} value={m}>
                        {formatMonthLabel(m, t, lang)}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  onClick={onClose}
                  aria-label={t("close", "Close")}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Printable Area */}
            <div className="print-sheet p-6 max-h-[68vh] overflow-y-auto print:max-h-none print:overflow-visible bg-white text-slate-900">
              {/* Shop Header */}
              <div className="flex items-start justify-between gap-4 pb-5 border-b border-slate-200">
                <div>
                  <p className="text-xs font-bold tracking-normal text-[#4285F4]">
                    {isReceipt ? t("stmtCreditReceiptSub", "Payment / Credit Receipt") : t("stmtLedgerSub", "Account Ledger Statement")}
                  </p>
                  <h2 className="text-xl font-bold font-display text-slate-900 mt-1">
                    {shopName}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {new Date().toLocaleDateString(lang && lang !== "en" ? `${lang}-IN` : "en-IN", { day: "numeric", month: "short", year: "numeric" })}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-bold tracking-normal text-slate-400">{t("voiceCustomer", "Customer")}</p>
                  <p className="text-sm font-bold text-slate-900 mt-0.5">{customer.name}</p>
                  <p className="text-xs text-slate-500">{customer.phone || t("cmdNoPhone", "No phone")}</p>
                  {!isReceipt && (
                    <p className="text-[11px] text-slate-500 mt-1 font-medium">
                      {t("stmtPeriod", "Period")}: {formatMonthLabel(monthFilter, t, lang)}
                    </p>
                  )}
                </div>
              </div>

              {isReceipt ? (
                <div className="py-6 space-y-5">
                  <div className="flex items-center justify-between p-4 rounded-xl bg-slate-50 border border-slate-200">
                    <div>
                      <p className="text-xs font-semibold text-slate-500 tracking-normal">
                        {entry.type === "payment" ? t("entryTypePayment", "Payment Received") : t("entryTypeCredit", "Credit Given")}
                      </p>
                      <p
                        className={`text-3xl font-bold tabular-nums mt-1 ${
                          entry.type === "payment" ? "text-emerald-700" : "text-red-600"
                        }`}
                      >
                        ₹{Number(entry.amount || 0).toLocaleString("en-IN")}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                        <CheckCircle2 size={12} /> {t("stmtRecorded", "Recorded")}
                      </span>
                      <p className="text-[11px] text-slate-500 mt-2">
                        #{String(entry.id || "ENTRY").slice(-6).toUpperCase()}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4 text-xs">
                    <div className="p-3 rounded-xl border border-slate-200">
                      <p className="text-slate-400 font-semibold tracking-normal text-[10px]">{t("stmtDate", "Date")}</p>
                      <p className="font-bold text-slate-800 mt-1">{entry.date}</p>
                    </div>
                    <div className="p-3 rounded-xl border border-slate-200">
                      <p className="text-slate-400 font-semibold tracking-normal text-[10px]">{t("stmtModeStatus", "Mode / Status")}</p>
                      <p className="font-bold text-slate-800 mt-1 uppercase">
                        {(entry.paymentMethod || entry.paymentMode) || (entry.type === "payment" ? t("modeCash", "CASH") : t("assistantShortCredit", "UDHAAR"))} · {entry.status}
                      </p>
                    </div>
                    <div className="col-span-2 p-3 rounded-xl border border-slate-200">
                      <p className="text-slate-400 font-semibold tracking-normal text-[10px]">{t("noteLabel", "Note")}</p>
                      <p className="font-semibold text-slate-800 mt-1">{entry.note || "-"}</p>
                    </div>
                    <div className="col-span-2 p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                      <span className="text-slate-600 font-semibold">{t("remainingBalance", "Remaining Balance")}</span>
                      <span className="text-sm font-bold tabular-nums text-slate-900">
                        ₹{Number(customer.pending || 0).toLocaleString("en-IN")}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {/* Summary Tiles */}
                  <div className="grid grid-cols-3 gap-3 my-5">
                    <div className="p-3 rounded-xl bg-red-50/70 border border-red-200/70">
                      <p className="text-[10px] font-bold tracking-normal text-red-600">{t("entryTypeCredit", "Credit Given")}</p>
                      <p className="text-base font-bold tabular-nums text-slate-700 mt-0.5">
                        ₹{totals.totalDebit.toLocaleString("en-IN")}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/70">
                      <p className="text-[10px] font-bold tracking-normal text-emerald-700">{t("entryTypePayment", "Payment Received")}</p>
                      <p className="text-base font-bold tabular-nums text-emerald-700 mt-0.5">
                        ₹{totals.totalCredit.toLocaleString("en-IN")}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200/70">
                      <p className="text-[10px] font-bold tracking-normal text-[#4285F4]">{t("remainingBalance", "Balance Due")}</p>
                      <p className="text-base font-bold tabular-nums text-slate-900 mt-0.5">
                        ₹{totals.closing.toLocaleString("en-IN")}
                      </p>
                    </div>
                  </div>

                  {/* Running Balance Table */}
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold tracking-normal text-slate-500">
                          <th className="py-2.5 px-3">{t("stmtDate", "Date")}</th>
                          <th className="py-2.5 px-3">{t("stmtParticulars", "Particulars")}</th>
                          <th className="py-2.5 px-3 text-right">{t("stmtCreditCol", "Credit (Dr)")}</th>
                          <th className="py-2.5 px-3 text-right">{t("stmtPaidCol", "Paid (Cr)")}</th>
                          <th className="py-2.5 px-3 text-right">{t("stmtBalanceCol", "Balance")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {statementRows.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-8 text-center text-slate-400">
                              {t("stmtNoTx", "No transactions for this period.")}
                            </td>
                          </tr>
                        ) : (
                          statementRows.map((row) => (
                            <tr key={row.id} className="border-b border-slate-100 last:border-0">
                              <td className="py-2.5 px-3 whitespace-nowrap text-slate-600">{row.date}</td>
                              <td className="py-2.5 px-3 text-slate-800 font-medium">
                                {row.note || (row.type === "credit" ? t("assistantShortCredit", "Credit") : t("assistantShortPayment", "Payment"))}
                                {(row.paymentMethod || row.paymentMode) && row.type === "payment" && (
                                  <span className="ml-1.5 text-[10px] uppercase font-bold text-slate-400">
                                    ({row.paymentMethod || row.paymentMode})
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right tabular-nums text-red-600 font-semibold">
                                {row.debit ? `₹${row.debit.toLocaleString("en-IN")}` : "-"}
                              </td>
                              <td className="py-2.5 px-3 text-right tabular-nums text-emerald-700 font-semibold">
                                {row.credit ? `₹${row.credit.toLocaleString("en-IN")}` : "-"}
                              </td>
                              <td className="py-2.5 px-3 text-right tabular-nums text-slate-900 font-bold">
                                ₹{row.runningBalance.toLocaleString("en-IN")}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {/* UPI QR Footer */}
              <div className="mt-6 pt-5 border-t border-slate-200 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-bold text-slate-900">
                    {hasValidUpi ? t("stmtScanUpi", "Scan to pay via UPI") : t("stmtNoUpi", "UPI ID not configured")}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {hasValidUpi ? cleanUpiId : t("stmtNoUpiHint", "Add your shop UPI ID in Settings to print a payment QR.")}
                  </p>
                  <p className="text-[10px] text-slate-400 mt-2">
                    {t("appName", "Srutik")} · {t("digitalKhataTag", "Digital Shop Ledger")}
                  </p>
                </div>
                {hasValidUpi && (
                  <div className="p-2 bg-white border border-slate-200 rounded-xl shrink-0">
                    <QRCodeSVG value={upiUrl} size={76} level="M" />
                  </div>
                )}
              </div>
            </div>

            {/* Action Buttons (hidden when printing) */}
            <div className="print:hidden flex items-center gap-2.5 px-5 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60">
              <button
                onClick={handlePrint}
                className="flex-1 py-2.5 px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90 transition-opacity"
              >
                <Printer size={14} /> {t("stmtPrintPdf", "Print / Save PDF")}
              </button>
              <button
                onClick={handleShareWhatsApp}
                className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Share2 size={14} /> {t("stmtShareWhatsApp", "Share on WhatsApp")}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
