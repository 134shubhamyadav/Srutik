"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Truck, Plus, ArrowUpRight, ArrowDownLeft, X, CheckCircle2, Phone } from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { PageHeader, Card, StatsCard, Loader } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { useAuth } from "@/context/AuthContext";
import OwnerLockGate from "@/components/security/OwnerLockGate";

export default function SuppliersPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { t } = useT();
  const [suppliers, setSuppliers] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [newSup, setNewSup] = useState({ name: "", phone: "", category: "Wholesale", dueDate: "" });
  const [entryForm, setEntryForm] = useState({ type: "purchase", amount: "", note: "", invoiceRef: "" });
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");

  const loadSuppliers = async (preserveId) => {
    try {
      const res = await apiClient.getSuppliers();
      const items = res?.data?.items || [];
      setSuppliers(items);
      const target = preserveId || selectedId || items[0]?._id;
      if (target) {
        setSelectedId(target);
        const det = await apiClient.getSupplierDetails(target);
        if (det?.success) setDetail(det.data);
      }
    } catch {
      setSuppliers([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authLoading || !user) return;
    loadSuppliers();
  }, [authLoading, user?.id, user?._id]);

  const selectSupplier = async (id) => {
    setSelectedId(id);
    const det = await apiClient.getSupplierDetails(id);
    if (det?.success) setDetail(det.data);
  };

  const handleCreateSupplier = async (e) => {
    e.preventDefault();
    if (!newSup.name.trim() || busy) return;
    setBusy(true);
    try {
      const res = await apiClient.createSupplier(newSup);
      if (res?.success) {
        setShowAdd(false);
        setNewSup({ name: "", phone: "", category: "Wholesale", dueDate: "" });
        setToast("Supplier added.");
        setTimeout(() => setToast(""), 2500);
        await loadSuppliers(res.data._id);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleAddEntry = async (e) => {
    e.preventDefault();
    if (!selectedId || !Number(entryForm.amount) || busy) return;
    setBusy(true);
    try {
      const res = await apiClient.addSupplierEntry(selectedId, entryForm);
      if (res?.success) {
        setEntryForm({ type: "purchase", amount: "", note: "", invoiceRef: "" });
        setToast(entryForm.type === "purchase" ? "Stock bill saved." : "Supplier payment saved.");
        setTimeout(() => setToast(""), 2500);
        await loadSuppliers(selectedId);
      }
    } finally {
      setBusy(false);
    }
  };

  const totalPayable = suppliers.reduce((s, sp) => s + Number(sp.totalPayable || 0), 0);

  return (
    <OwnerLockGate title="Suppliers Ledger Locked" subtitle="Unlock Owner Desk to view wholesaler bills and payable balances.">
    <div className="min-h-screen bg-[#F6F8FB] dark:bg-[#0D1117] pb-28 lg:pb-12 pt-6 px-4 sm:px-6">
      <div className="max-w-5xl mx-auto space-y-5">
        <PageHeader
          title={t("navSuppliers", "Suppliers")}
          subtitle="Track wholesaler stock bills & payments you need to give"
          back={() => {
            if (typeof window !== "undefined" && window.history.length > 1) {
              router.back();
            } else {
              router.push("/dashboard");
            }
          }}
          action={
            <button
              onClick={() => setShowAdd(true)}
              className="px-3.5 py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <Plus size={15} /> Add Supplier
            </button>
          }
        />

        {toast && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-700 flex items-center gap-2">
            <CheckCircle2 size={15} /> {toast}
          </div>
        )}

        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          <div className="col-span-2 md:col-span-1">
            <StatsCard
              label={t("toPayTitle", "To Pay (Suppliers)")}
              value={`₹${totalPayable.toLocaleString("en-IN")}`}
              color="orange"
              icon={<Truck size={18} />}
            />
          </div>
          <StatsCard
            label="Wholesalers"
            value={suppliers.length}
            color="blue"
            icon={<Truck size={18} />}
          />
          <StatsCard
            label="Settled Accounts"
            value={suppliers.filter((s) => Number(s.totalPayable || 0) === 0).length}
            color="green"
            icon={<CheckCircle2 size={18} />}
          />
        </div>

        {loading ? (
          <Loader />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left Supplier List */}
            <div className="lg:col-span-5 space-y-2.5">
              {suppliers.map((sp) => (
                <Card
                  key={sp._id}
                  onClick={() => selectSupplier(sp._id)}
                  className={`p-4 transition-all ${
                    selectedId === sp._id
                      ? "ring-2 ring-[#1D4ED8]/50 border-[#1D4ED8]"
                      : "hover:border-slate-300 dark:hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{sp.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {sp.category || "Wholesale"} {sp.dueDate ? `· Due ${sp.dueDate}` : ""}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p
                        className={`text-sm font-bold tabular-nums ${
                          sp.totalPayable > 0
                            ? "text-red-600"
                            : "text-emerald-700 dark:text-emerald-400"
                        }`}
                      >
                        ₹{Number(sp.totalPayable || 0).toLocaleString("en-IN")}
                      </p>
                      <p className="text-[11px] text-slate-500">{sp.totalPayable > 0 ? t("toPayTitle", "To Pay") : "Settled"}</p>
                    </div>
                  </div>
                </Card>
              ))}
            </div>

            {/* Right Ledger + Entry Creator */}
            <Card className="lg:col-span-7 p-5 space-y-5">
              {detail?.supplier ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                    <div>
                      <h2 className="text-base font-bold text-slate-900 dark:text-white">{detail.supplier.name}</h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 mt-0.5">
                        {detail.supplier.category}
                        {detail.supplier.phone && (
                          <span className="inline-flex items-center gap-1">
                            <Phone size={11} /> {detail.supplier.phone}
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-slate-500 dark:text-slate-400">{t("toPayTitle", "Net To Pay")}</p>
                      <p className="text-xl font-bold text-red-600 tabular-nums">
                        ₹{Number(detail.supplier.totalPayable || 0).toLocaleString("en-IN")}
                      </p>
                    </div>
                  </div>

                  <form
                    onSubmit={handleAddEntry}
                    className="space-y-3 bg-[#F6F8FB] dark:bg-slate-800/50 p-4 rounded-2xl border border-slate-200 dark:border-slate-800"
                  >
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setEntryForm((f) => ({ ...f, type: "purchase" }))}
                        className={`flex-1 py-2.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                          entryForm.type === "purchase"
                            ? "bg-red-600 text-white"
                            : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        + Stock Bill (Maal Aaya)
                      </button>
                      <button
                        type="button"
                        onClick={() => setEntryForm((f) => ({ ...f, type: "payment" }))}
                        className={`flex-1 py-2.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                          entryForm.type === "payment"
                            ? "bg-emerald-600 text-white"
                            : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        - Payment Diya
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="number"
                        required
                        min="1"
                        placeholder="Amount ₹"
                        value={entryForm.amount}
                        onChange={(e) => setEntryForm((f) => ({ ...f, amount: e.target.value }))}
                        className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:border-[#1D4ED8]"
                      />
                      <input
                        type="text"
                        placeholder="Bill No. / Note"
                        value={entryForm.note}
                        onChange={(e) => setEntryForm((f) => ({ ...f, note: e.target.value }))}
                        className="sm:col-span-2 px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#1D4ED8]"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full py-3 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      Save Entry
                    </button>
                  </form>

                  <div className="space-y-2">
                    <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 tracking-normal">
                      Bill & Payment History
                    </h3>
                    {(detail.entries || []).map((tx) => {
                      const isPurchase = tx.type === "purchase";
                      return (
                        <div
                          key={tx._id}
                          className="flex items-center justify-between py-2.5 border-b border-slate-100 dark:border-slate-800 last:border-0"
                        >
                          <div>
                            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{tx.note}</p>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {new Date(tx.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} ·{" "}
                              {tx.recordedBy || "Owner Desk"}
                            </p>
                          </div>
                          <span
                            className={`text-sm font-bold tabular-nums flex items-center gap-1 ${
                              isPurchase
                                ? "text-red-600"
                                : "text-emerald-700 dark:text-emerald-400"
                            }`}
                          >
                            {isPurchase ? <ArrowUpRight size={14} /> : <ArrowDownLeft size={14} />}
                            ₹{Number(tx.amount).toLocaleString("en-IN")}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                <p className="text-sm text-slate-500">Select a wholesaler to view bills and payments.</p>
              )}
            </Card>
          </div>
        )}
      </div>

      {/* Add Supplier Modal */}
      {showAdd && (
        <div
          onClick={() => setShowAdd(false)}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateSupplier}
            className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Add Wholesaler / Supplier</h3>
              <button type="button" onClick={() => setShowAdd(false)} className="p-1.5 text-slate-400 cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <input
              type="text"
              required
              placeholder="Wholesaler / Agency Name"
              value={newSup.name}
              onChange={(e) => setNewSup((s) => ({ ...s, name: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
            />
            <input
              type="text"
              placeholder="Category (e.g. Grains, Dairy, Kirana)"
              value={newSup.category}
              onChange={(e) => setNewSup((s) => ({ ...s, category: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
            />
            <input
              type="tel"
              placeholder="Phone (+91...)"
              value={newSup.phone}
              onChange={(e) => setNewSup((s) => ({ ...s, phone: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold cursor-pointer"
            >
              Save Supplier
            </button>
          </form>
        </div>
      )}
    </div>
    </OwnerLockGate>
  );
}
