"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { ArrowUpRight, ArrowDownLeft, ShieldCheck, IndianRupee, Store } from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { Card, Loader } from "@/components/ui";

export default function PublicPassbookPage() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const loadPassbook = () => {
    if (!token) {
      setError("Invalid passbook link.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        setError("Khata service is taking too long to respond. Please try again.");
        setLoading(false);
      }
    }, 10000);

    apiClient
      .getPublicPassbook(token)
      .then((res) => {
        if (settled) return;
        settled = true;
        if (res?.success && res?.data) setData(res.data);
        else setError(res?.message || "Khata link not found.");
      })
      .catch((err) => {
        if (settled) return;
        settled = true;
        setError(err?.message || "Khata link not found or temporarily unavailable.");
      })
      .finally(() => {
        clearTimeout(timer);
        setLoading(false);
      });
  };

  useEffect(() => {
    loadPassbook();
  }, [token]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F8FB] dark:bg-[#0D1117] flex items-center justify-center">
        <Loader />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#F6F8FB] dark:bg-[#0D1117] flex items-center justify-center p-4">
        <Card className="max-w-md w-full p-6 text-center space-y-3">
          <h1 className="text-base font-bold text-slate-900 dark:text-white">Khata Unavailable</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {error || "This customer passbook link may have expired."}
          </p>
          <button
            type="button"
            onClick={loadPassbook}
            className="px-4 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold cursor-pointer"
          >
            Try Again
          </button>
        </Card>
      </div>
    );
  }

  const { customer, shop, entries, upiPayLink } = data;
  const pct = customer.creditLimit > 0 ? Math.min(100, Math.round((customer.totalOwed / customer.creditLimit) * 100)) : 0;

  return (
    <div className="min-h-screen bg-[#F6F8FB] dark:bg-[#0D1117] py-8 px-4">
      <div className="max-w-xl mx-auto space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/30 text-[#1D4ED8] flex items-center justify-center border border-blue-200 dark:border-blue-900/40">
              <Store size={20} />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900 dark:text-white">{shop.shopName}</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Live Customer Ledger · {customer.name}{customer.phoneMasked ? ` · ${customer.phoneMasked}` : ""}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            <ShieldCheck size={14} /> Verified
          </span>
        </div>

        <Card className="p-6 bg-gradient-to-br from-slate-900 to-slate-800 text-white border-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs text-slate-300">Current Pending Balance</p>
              <p className="text-3xl font-bold tabular-nums mt-1">
                ₹{Number(customer.totalOwed || 0).toLocaleString("en-IN")}
              </p>
              {Number(customer.advanceBalance || 0) > 0 && (
                <p className="text-xs font-semibold text-emerald-300 mt-1">
                  Advance Credit: ₹{Number(customer.advanceBalance).toLocaleString("en-IN")}
                </p>
              )}
            </div>
            {upiPayLink && (
              <a
                href={upiPayLink}
                className="px-4 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#20bd5a] text-white text-xs font-bold flex items-center gap-1.5"
              >
                <IndianRupee size={14} /> Pay via UPI
              </a>
            )}
          </div>
          <div>
            <div className="flex justify-between text-[11px] text-slate-300 mb-1.5">
              <span>Udhaar Limit Used</span>
              <span className="tabular-nums">
                ₹{Number(customer.totalOwed || 0).toLocaleString("en-IN")} / ₹{Number(customer.creditLimit || 10000).toLocaleString("en-IN")}
              </span>
            </div>
            <div className="h-2 rounded-full bg-white/15 overflow-hidden">
              <div className="h-full bg-[#3B82F6] rounded-full" style={{ width: `${pct}%` }} />
            </div>
          </div>
        </Card>

        <Card className="p-5 space-y-3">
          <h2 className="text-xs font-bold text-slate-500 dark:text-slate-400 tracking-normal">Recent Entries</h2>
          {entries.length === 0 ? (
            <p className="text-xs text-slate-400">No entries recorded yet.</p>
          ) : (
            entries.map((tx) => {
              const isCredit = tx.type === "credit";
              return (
                <div
                  key={tx._id}
                  className="flex items-center justify-between py-2.5 border-b border-slate-100 dark:border-slate-800 last:border-0"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                      {tx.note || (isCredit ? "Udhaar Purchase" : "Payment Settled")}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {new Date(tx.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                      {(tx.paymentMethod || tx.paymentMode) ? ` · ${(tx.paymentMethod || tx.paymentMode).toUpperCase()}` : ""}
                    </p>
                  </div>
                  <span
                    className={`text-sm font-bold tabular-nums flex items-center gap-1 ${
                      isCredit ? "text-red-600" : "text-emerald-700 dark:text-emerald-400"
                    }`}
                  >
                    {isCredit ? <ArrowUpRight size={14} /> : <ArrowDownLeft size={14} />}
                    ₹{Number(tx.amount).toLocaleString("en-IN")}
                  </span>
                </div>
              );
            })
          )}
        </Card>

        <p className="text-center text-xs text-slate-500">Powered by Srutik Digital Khata</p>
      </div>
    </div>
  );
}
