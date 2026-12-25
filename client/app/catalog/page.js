"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Package, CalendarCheck2, Plus, AlertTriangle, CheckCircle2, Receipt, X } from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { PageHeader, Card, Loader } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";

export default function CatalogAndPlansPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [tab, setTab] = useState("catalog");
  const [items, setItems] = useState([]);
  const [subs, setSubs] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");
  const [showAddItem, setShowAddItem] = useState(false);
  const [showAddSub, setShowAddSub] = useState(false);
  const [newItem, setNewItem] = useState({ name: "", rate: "", unit: "kg", stockQty: 15, category: "General" });
  const [newSub, setNewSub] = useState({ customerId: "", itemName: "", dailyRate: "", unitLabel: "1 Unit" });

  const todayISO = new Date().toISOString().split("T")[0];

  const loadAll = async () => {
    try {
      const [cRes, sRes, cuRes] = await Promise.all([
        apiClient.getCatalog(),
        apiClient.getSubscriptions(),
        apiClient.getCustomers(),
      ]);
      setItems(cRes?.data?.items || []);
      setSubs(sRes?.data?.items || []);
      const custs = cuRes?.data?.items || [];
      setCustomers(custs);
      if (custs[0]?._id && !newSub.customerId) {
        setNewSub((s) => ({ ...s, customerId: custs[0]._id }));
      }
    } catch {
      setItems([]);
      setSubs([]);
      setCustomers([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authLoading || !user) return;
    loadAll();
  }, [authLoading, user?.id, user?._id]);

  const flash = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2600);
  };

  const adjustStock = async (id, delta) => {
    const res = await apiClient.updateCatalogItem(id, { stockDelta: delta });
    if (res?.success) {
      setItems((prev) => prev.map((it) => (it._id === id ? res.data : it)));
    }
  };

  const handleCreateItem = async (e) => {
    e.preventDefault();
    const res = await apiClient.createCatalogItem(newItem);
    if (res?.success) {
      setShowAddItem(false);
      setNewItem({ name: "", rate: "", unit: "kg", stockQty: 15, category: "General" });
      flash("Item added to your shop Rate List.");
      loadAll();
    }
  };

  const handleToggleDay = async (subId) => {
    const res = await apiClient.toggleSubscriptionDay(subId, todayISO);
    if (res?.success) {
      setSubs((prev) => prev.map((s) => (s._id === subId ? res.data : s)));
      flash("Updated today's delivery status.");
    }
  };

  const handleBillSub = async (subId) => {
    try {
      const res = await apiClient.billSubscription(subId);
      if (res?.success) {
        flash(`Added ₹${Number(res.data?.billedAmount || 0).toLocaleString("en-IN")} to customer khata.`);
        loadAll();
      }
    } catch (err) {
      flash(err.message || "Nothing to bill yet.");
    }
  };

  const handleCreateSub = async (e) => {
    e.preventDefault();
    const res = await apiClient.createSubscription(newSub);
    if (res?.success) {
      setShowAddSub(false);
      setNewSub((s) => ({ ...s, itemName: "", dailyRate: "" }));
      flash("Daily milk/water card started.");
      loadAll();
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8FB] dark:bg-[#0D1117] pb-28 lg:pb-12 pt-6 px-4 sm:px-6">
      <div className="max-w-5xl mx-auto space-y-5">
        <PageHeader
          title="Rates & Daily Milk"
          subtitle="Keep item prices, low stock alerts & daily milk/water delivery cards"
          action={
            <button
              onClick={() => (tab === "catalog" ? setShowAddItem(true) : setShowAddSub(true))}
              className="px-4 py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus size={15} /> {tab === "catalog" ? "Add Item" : "New Daily Card"}
            </button>
          }
        />

        {toast && (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/50 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 size={15} /> {toast}
          </div>
        )}

        <div className="flex items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-fit">
          <button
            onClick={() => setTab("catalog")}
            className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1.5 transition-colors ${
              tab === "catalog" ? "bg-[#1D4ED8] text-white" : "text-slate-600 dark:text-slate-400"
            }`}
          >
            <Package size={14} /> Item Rates & Stock ({items.length})
          </button>
          <button
            onClick={() => setTab("subscriptions")}
            className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1.5 transition-colors ${
              tab === "subscriptions" ? "bg-[#1D4ED8] text-white" : "text-slate-600 dark:text-slate-400"
            }`}
          >
            <CalendarCheck2 size={14} /> Daily Milk / Water ({subs.length})
          </button>
        </div>

        {loading ? (
          <Loader />
        ) : tab === "catalog" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {items.map((item) => {
              const isLow = Number(item.stockQty || 0) <= Number(item.lowStockThreshold || 5);
              return (
                <Card key={item._id} className="p-4.5 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white">{item.name}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {item.category} · per {item.unit}
                        </p>
                      </div>
                      <p className="text-base font-bold text-[#1D4ED8] dark:text-blue-400 tabular-nums">
                        ₹{Number(item.rate).toLocaleString("en-IN")}
                      </p>
                    </div>
                    {isLow && (
                      <p className="mt-2.5 text-xs font-semibold text-red-600 flex items-center gap-1.5">
                        <AlertTriangle size={13} /> Low stock ({item.stockQty} {item.unit} left)
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => adjustStock(item._id, -1)}
                        className="w-8 h-8 rounded-lg bg-[#F6F8FB] dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-sm cursor-pointer border border-slate-200 dark:border-slate-700"
                      >
                        -
                      </button>
                      <span className="px-2 text-xs font-bold tabular-nums text-slate-800 dark:text-slate-200">
                        {item.stockQty} {item.unit}
                      </span>
                      <button
                        onClick={() => adjustStock(item._id, 1)}
                        className="w-8 h-8 rounded-lg bg-[#F6F8FB] dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-sm cursor-pointer border border-slate-200 dark:border-slate-700"
                      >
                        +
                      </button>
                    </div>
                    <button
                      onClick={() =>
                        router.push(`/confirm?amount=${item.rate}&type=credit&transcript=${encodeURIComponent(item.name)}`)
                      }
                      className="px-3 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold cursor-pointer whitespace-nowrap"
                    >
                      Bill Item
                    </button>
                  </div>
                </Card>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {subs.map((sub) => {
              const deliveredCount = Object.values(sub.deliveryLog || {}).filter((v) => v === "delivered").length;
              const unbilledAmt = deliveredCount * Number(sub.dailyRate || 0);
              const todayDelivered = sub.deliveryLog?.[todayISO] === "delivered";

              return (
                <Card key={sub._id} className="p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{sub.customerName}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {sub.itemName} · ₹{sub.dailyRate}/{sub.unitLabel}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-base font-bold text-slate-900 dark:text-white tabular-nums">
                        ₹{unbilledAmt.toLocaleString("en-IN")}
                      </p>
                      <p className="text-[11px] text-slate-500">{deliveredCount} days unbilled</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => handleToggleDay(sub._id)}
                      className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                        todayDelivered
                          ? "bg-emerald-600 text-white"
                          : "bg-[#F6F8FB] dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
                      }`}
                    >
                      {todayDelivered ? "✓ Given Today" : "Mark Today Given"}
                    </button>
                    <button
                      onClick={() => handleBillSub(sub._id)}
                      disabled={deliveredCount === 0}
                      className="py-2.5 px-3.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                    >
                      <Receipt size={14} /> Add ₹{unbilledAmt.toLocaleString("en-IN")} to Khata
                    </button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Add Item Modal */}
      {showAddItem && (
        <div
          onClick={() => setShowAddItem(false)}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateItem}
            className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Add Shop Item</h3>
              <button type="button" onClick={() => setShowAddItem(false)} className="p-1 text-slate-400 cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <input
              type="text"
              required
              placeholder="Item Name (e.g. Sugar 1kg)"
              value={newItem.name}
              onChange={(e) => setNewItem((s) => ({ ...s, name: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                required
                placeholder="Rate ₹"
                value={newItem.rate}
                onChange={(e) => setNewItem((s) => ({ ...s, rate: e.target.value }))}
                className="px-3 py-2.5 rounded-xl bg-[#F6F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
              />
              <input
                type="text"
                placeholder="Unit (kg/pkt)"
                value={newItem.unit}
                onChange={(e) => setNewItem((s) => ({ ...s, unit: e.target.value }))}
                className="px-3 py-2.5 rounded-xl bg-[#F6F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
              />
              <input
                type="number"
                placeholder="Stock"
                value={newItem.stockQty}
                onChange={(e) => setNewItem((s) => ({ ...s, stockQty: e.target.value }))}
                className="px-3 py-2.5 rounded-xl bg-[#F6F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <button type="submit" className="w-full py-3 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold cursor-pointer">
              Save Item
            </button>
          </form>
        </div>
      )}

      {/* Add Daily Plan Modal */}
      {showAddSub && (
        <div
          onClick={() => setShowAddSub(false)}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateSub}
            className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Start Daily Milk / Water Card</h3>
              <button type="button" onClick={() => setShowAddSub(false)} className="p-1 text-slate-400 cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <select
              value={newSub.customerId}
              onChange={(e) => setNewSub((s) => ({ ...s, customerId: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
            >
              {customers.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              placeholder="Item Name (e.g. Milk 1L / Water Can)"
              value={newSub.itemName}
              onChange={(e) => setNewSub((s) => ({ ...s, itemName: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
            />
            <input
              type="number"
              required
              placeholder="Daily Rate ₹"
              value={newSub.dailyRate}
              onChange={(e) => setNewSub((s) => ({ ...s, dailyRate: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
            />
            <button type="submit" className="w-full py-3 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold cursor-pointer">
              Start Daily Card
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
