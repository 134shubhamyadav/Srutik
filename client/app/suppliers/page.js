"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { Truck, Plus, ArrowUpRight, ArrowDownLeft, X, CheckCircle2, Phone, Search, Pencil } from "lucide-react";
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
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [newSup, setNewSup] = useState({ name: "", phone: "", category: "Wholesale", dueDate: "" });
  const [editingSup, setEditingSup] = useState(null);
  const [editError, setEditError] = useState("");
  const [formError, setFormError] = useState("");
  const [entryError, setEntryError] = useState("");
  const [entryForm, setEntryForm] = useState({ type: "purchase", amount: "", note: "", invoiceRef: "", paymentMode: "cash" });
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  const selectSeqRef = useRef(0);

  const loadSuppliers = async (preserveId) => {
    const seq = ++selectSeqRef.current;
    try {
      const res = await apiClient.getSuppliers();
      if (seq !== selectSeqRef.current) return;
      const items = res?.data?.items || [];
      setSuppliers(items);
      const target = preserveId || selectedId || items[0]?._id;
      if (target) {
        setSelectedId(target);
        setDetailLoading(true);
        const det = await apiClient.getSupplierDetails(target);
        if (seq !== selectSeqRef.current) return;
        if (det?.success) setDetail(det.data);
      } else {
        setDetail(null);
      }
    } catch {
      if (seq === selectSeqRef.current) setSuppliers([]);
    } finally {
      if (seq === selectSeqRef.current) {
        setLoading(false);
        setDetailLoading(false);
      }
    }
  };

  useEffect(() => {
    if (authLoading || !user) return;
    loadSuppliers();
  }, [authLoading, user?.id, user?._id]);

  const filteredSuppliers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      (s) =>
        String(s.name || "").toLowerCase().includes(q) ||
        String(s.category || "").toLowerCase().includes(q) ||
        String(s.phone || "").toLowerCase().includes(q)
    );
  }, [suppliers, search]);

  const selectSupplier = async (id) => {
    const seq = ++selectSeqRef.current;
    setSelectedId(id);
    setDetail(null);
    setEntryError("");
    setDetailLoading(true);
    try {
      const det = await apiClient.getSupplierDetails(id);
      if (seq !== selectSeqRef.current) return;
      if (det?.success) setDetail(det.data);
    } finally {
      if (seq === selectSeqRef.current) setDetailLoading(false);
    }
  };

  const handleCreateSupplier = async (e) => {
    e.preventDefault();
    if (!newSup.name.trim() || busy) return;
    setFormError("");
    setBusy(true);
    try {
      const res = await apiClient.createSupplier(newSup);
      if (res?.success) {
        setShowAdd(false);
        setNewSup({ name: "", phone: "", category: "Wholesale", dueDate: "" });
        setToast("Supplier added.");
        setTimeout(() => setToast(""), 2500);
        await loadSuppliers(res.data._id);
      } else {
        setFormError(res?.message || "Could not add supplier.");
      }
    } catch (err) {
      setFormError(err.message || "Could not add supplier.");
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateSupplier = async (e) => {
    e.preventDefault();
    if (!editingSup || !editingSup.name.trim() || busy) return;
    setEditError("");
    setBusy(true);
    try {
      const res = await apiClient.updateSupplier(editingSup._id, {
        name: editingSup.name.trim(),
        phone: editingSup.phone.trim() || null,
        category: editingSup.category.trim() || "Wholesale",
        dueDate: editingSup.dueDate || null,
      });
      if (res?.success) {
        setEditingSup(null);
        setToast("Supplier updated.");
        setTimeout(() => setToast(""), 2500);
        await loadSuppliers(editingSup._id);
      } else {
        setEditError(res?.message || "Could not update supplier.");
      }
    } catch (err) {
      setEditError(err.message || "Could not update supplier.");
    } finally {
      setBusy(false);
    }
  };

  const handleAddEntry = async (e) => {
    e.preventDefault();
    if (!selectedId || !Number(entryForm.amount) || busy) return;
    setEntryError("");
    setBusy(true);
    try {
      const payload = {
        type: entryForm.type,
        amount: Number(entryForm.amount),
        note: entryForm.note,
        invoiceRef: entryForm.invoiceRef,
        paymentMode: entryForm.type === "payment" ? entryForm.paymentMode || "cash" : undefined,
      };
      const res = await apiClient.addSupplierEntry(selectedId, payload);
      if (res?.success) {
        setEntryForm((prev) => ({ type: "purchase", amount: "", note: "", invoiceRef: "", paymentMode: prev.paymentMode || "cash" }));
        setToast(entryForm.type === "purchase" ? "Stock bill saved." : "Supplier payment saved.");
        setTimeout(() => setToast(""), 2500);
        await loadSuppliers(selectedId);
      } else {
        setEntryError(res?.message || "Could not save entry.");
      }
    } catch (err) {
      setEntryError(err?.message || "Could not save entry.");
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
              onClick={() => {
                setFormError("");
                setShowAdd(true);
              }}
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

        <div className="relative">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search wholesalers by name, category, or phone..."
            className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl py-2.5 pl-10 pr-4 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>

        {loading ? (
          <Loader />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left Supplier List */}
            <div className="lg:col-span-5 space-y-2.5">
              {filteredSuppliers.length === 0 ? (
                <Card className="p-6 text-center text-xs text-slate-500">
                  {suppliers.length === 0 ? "No suppliers added yet." : "No matching wholesalers found."}
                </Card>
              ) : (
                filteredSuppliers.map((sp) => (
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
                ))
              )}
            </div>

            {/* Right Ledger + Entry Creator */}
            <Card className="lg:col-span-7 p-5 space-y-5">
              {detailLoading ? (
                <div className="py-12 text-center text-xs font-semibold text-slate-500">
                  Loading supplier ledger...
                </div>
              ) : detail?.supplier ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h2 className="text-base font-bold text-slate-900 dark:text-white break-words [overflow-wrap:anywhere]">
                          {detail.supplier.name}
                        </h2>
                        <button
                          type="button"
                          onClick={() => {
                            setEditError("");
                            setEditingSup({
                              _id: detail.supplier._id,
                              name: detail.supplier.name || "",
                              category: detail.supplier.category || "Wholesale",
                              phone: detail.supplier.phone || "",
                              dueDate: detail.supplier.dueDate || "",
                            });
                          }}
                          aria-label="Edit supplier"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-[#1D4ED8] hover:bg-blue-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Pencil size={14} />
                        </button>
                      </div>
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
                        className={`flex-1 min-h-[44px] py-2.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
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
                        className={`flex-1 min-h-[44px] py-2.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                          entryForm.type === "payment"
                            ? "bg-emerald-600 text-white"
                            : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        - Payment Diya
                      </button>
                    </div>

                    {entryForm.type === "payment" && (
                      <div>
                        <span className="block text-[10px] font-bold text-slate-500 mb-1.5">Payment Mode</span>
                        <div className="grid grid-cols-3 gap-2">
                          {[
                            { id: "cash", label: "Cash" },
                            { id: "upi", label: "UPI" },
                            { id: "bank", label: "Bank" },
                          ].map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => setEntryForm((f) => ({ ...f, paymentMode: m.id }))}
                              className={`min-h-[44px] py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                                entryForm.paymentMode === m.id
                                  ? "bg-[#1D4ED8] text-white border-[#1D4ED8]"
                                  : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                              }`}
                            >
                              {m.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {entryError && (
                      <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-600">
                        {entryError}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="number"
                        aria-label="Supplier entry amount"
                        required
                        min="1"
                        placeholder="Amount ₹"
                        value={entryForm.amount}
                        onChange={(e) => setEntryForm((f) => ({ ...f, amount: e.target.value }))}
                        className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:border-[#1D4ED8]"
                      />
                      <input
                        type="text"
                        aria-label="Supplier entry note or bill number"
                        placeholder="Bill No. / Note"
                        value={entryForm.note}
                        onChange={(e) => setEntryForm((f) => ({ ...f, note: e.target.value }))}
                        className="sm:col-span-2 px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#1D4ED8]"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full min-h-[44px] py-3 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      Save Entry
                    </button>
                  </form>

                  <div className="space-y-2">
                    <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 tracking-normal">
                      Bill &amp; Payment History
                    </h3>
                    {(detail.entries || []).map((tx) => {
                      const isPurchase = tx.type === "purchase";
                      return (
                        <div
                          key={tx._id}
                          className="flex items-center justify-between py-2.5 border-b border-slate-100 dark:border-slate-800 last:border-0"
                        >
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{tx.note}</p>
                              {!isPurchase && tx.paymentMode && (
                                <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-blue-50 text-[#1D4ED8] border border-blue-200">
                                  {tx.paymentMode}
                                </span>
                              )}
                            </div>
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
          className="fixed inset-0 z-[80] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateSupplier}
            className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Add Wholesaler / Supplier</h3>
              <button type="button" onClick={() => setShowAdd(false)} aria-label="Close add supplier modal" className="p-1.5 text-slate-400 cursor-pointer">
                <X size={16} />
              </button>
            </div>
            {formError && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-600">
                {formError}
              </div>
            )}
            <div>
              <label htmlFor="add-sup-name" className="block text-[10px] font-bold text-slate-500 mb-1">Wholesaler / Agency Name</label>
              <input
                id="add-sup-name"
                type="text"
                required
                placeholder="Wholesaler / Agency Name"
                value={newSup.name}
                onChange={(e) => setNewSup((s) => ({ ...s, name: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="add-sup-cat" className="block text-[10px] font-bold text-slate-500 mb-1">Category</label>
              <input
                id="add-sup-cat"
                type="text"
                placeholder="Category (e.g. Grains, Dairy, Kirana)"
                value={newSup.category}
                onChange={(e) => setNewSup((s) => ({ ...s, category: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="add-sup-phone" className="block text-[10px] font-bold text-slate-500 mb-1">Phone</label>
              <input
                id="add-sup-phone"
                type="tel"
                placeholder="Phone (+91...)"
                value={newSup.phone}
                onChange={(e) => setNewSup((s) => ({ ...s, phone: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              Save Supplier
            </button>
          </form>
        </div>
      )}

      {/* Edit Supplier Modal */}
      {editingSup && (
        <div
          onClick={() => setEditingSup(null)}
          className="fixed inset-0 z-[80] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleUpdateSupplier}
            className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Edit Wholesaler / Supplier</h3>
              <button type="button" onClick={() => setEditingSup(null)} aria-label="Close edit supplier modal" className="p-1.5 text-slate-400 cursor-pointer">
                <X size={16} />
              </button>
            </div>
            {editError && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-600">
                {editError}
              </div>
            )}
            <div>
              <label htmlFor="edit-sup-name" className="block text-[10px] font-bold text-slate-500 mb-1">Wholesaler / Agency Name</label>
              <input
                id="edit-sup-name"
                type="text"
                required
                placeholder="Wholesaler / Agency Name"
                value={editingSup.name}
                onChange={(e) => setEditingSup((s) => ({ ...s, name: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="edit-sup-cat" className="block text-[10px] font-bold text-slate-500 mb-1">Category</label>
              <input
                id="edit-sup-cat"
                type="text"
                placeholder="Category"
                value={editingSup.category}
                onChange={(e) => setEditingSup((s) => ({ ...s, category: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="edit-sup-phone" className="block text-[10px] font-bold text-slate-500 mb-1">10-digit Phone (optional)</label>
              <input
                id="edit-sup-phone"
                type="tel"
                placeholder="10-digit Phone (optional)"
                value={editingSup.phone}
                onChange={(e) => setEditingSup((s) => ({ ...s, phone: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {busy ? "Saving..." : "Save Changes"}
            </button>
          </form>
        </div>
      )}
    </div>
    </OwnerLockGate>
  );
}
