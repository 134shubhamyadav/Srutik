"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Package,
  CalendarCheck2,
  Plus,
  AlertTriangle,
  CheckCircle2,
  Receipt,
  X,
  ScanLine,
  ShoppingCart,
  CalendarClock,
  Pencil,
  Search,
  Barcode,
  Minus,
} from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { PageHeader, Card, Loader } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { toISTDateKey } from "@/lib/istDate";
import BarcodeScannerModal from "@/components/catalog/BarcodeScannerModal";
import BranchSwitcher from "@/components/layout/BranchSwitcher";

function getExpiryInfo(expiryDate, alertDays = 30, todayISO) {
  if (!expiryDate || !/^\d{4}-\d{2}-\d{2}$/.test(expiryDate)) return null;
  const todayMs = Date.parse(`${todayISO}T00:00:00Z`);
  const expMs = Date.parse(`${expiryDate}T00:00:00Z`);
  const daysLeft = Math.round((expMs - todayMs) / 86_400_000);
  const windowDays = Math.max(1, Number(alertDays) || 30);
  if (daysLeft < 0) return { state: "expired", daysLeft, label: `Expired ${Math.abs(daysLeft)}d ago` };
  if (daysLeft === 0) return { state: "expiring", daysLeft, label: "Expires today" };
  if (daysLeft <= windowDays) return { state: "expiring", daysLeft, label: `Expires in ${daysLeft}d` };
  return { state: "fresh", daysLeft, label: `Exp: ${expiryDate}` };
}

const EMPTY_ITEM = {
  name: "",
  rate: "",
  unit: "pcs",
  stockQty: 10,
  lowStockThreshold: 5,
  category: "General",
  barcode: "",
  batchNo: "",
  expiryDate: "",
  expiryAlertDays: 30,
};

export default function CatalogAndPlansPage() {
  const router = useRouter();
  const { user, loading: authLoading, activeBranchId } = useAuth();
  const [tab, setTab] = useState("catalog");
  const [filter, setFilter] = useState("all"); // all | expiring | expired | low
  const [search, setSearch] = useState("");
  const [items, setItems] = useState([]);
  const [subs, setSubs] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");
  const [showItemModal, setShowItemModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [showAddSub, setShowAddSub] = useState(false);
  const [itemForm, setItemForm] = useState(EMPTY_ITEM);
  const [newSub, setNewSub] = useState({ customerId: "", itemName: "", dailyRate: "", unitLabel: "1 Unit" });

  // Barcode / QR Quick Billing State
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerPurpose, setScannerPurpose] = useState("bill"); // "bill" | "fill"
  const [cart, setCart] = useState([]); // [{ item, qty }]
  const [cartOpen, setCartOpen] = useState(false);
  const [deductStock, setDeductStock] = useState(true);

  const todayISO = toISTDateKey(new Date());

  const flash = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  }, []);

  const loadAll = useCallback(async () => {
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
      setNewSub((s) => (custs[0]?._id && !s.customerId ? { ...s, customerId: custs[0]._id } : s));
    } catch {
      setItems([]);
      setSubs([]);
      setCustomers([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading || !user) return;
    loadAll();
  }, [authLoading, user?.id, user?._id, activeBranchId, loadAll]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onBranch = () => loadAll();
    window.addEventListener("srutik:branch-changed", onBranch);
    return () => window.removeEventListener("srutik:branch-changed", onBranch);
  }, [loadAll]);

  const enrichedItems = useMemo(
    () =>
      items.map((item) => ({
        ...item,
        expiryInfo: getExpiryInfo(item.expiryDate, item.expiryAlertDays, todayISO),
        isLow: Number(item.stockQty || 0) <= Number(item.lowStockThreshold || 5),
      })),
    [items, todayISO]
  );

  const expiryStats = useMemo(() => {
    let expired = 0;
    let expiringSoon = 0;
    let lowStock = 0;
    for (const it of enrichedItems) {
      if (it.expiryInfo?.state === "expired") expired += 1;
      else if (it.expiryInfo?.state === "expiring") expiringSoon += 1;
      if (it.isLow) lowStock += 1;
    }
    return { expired, expiringSoon, lowStock };
  }, [enrichedItems]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedItems.filter((it) => {
      if (filter === "expired" && it.expiryInfo?.state !== "expired") return false;
      if (filter === "expiring" && it.expiryInfo?.state !== "expiring") return false;
      if (filter === "low" && !it.isLow) return false;
      if (q) {
        const matchName = String(it.name || "").toLowerCase().includes(q);
        const matchCode = String(it.barcode || "").toLowerCase().includes(q);
        const matchCat = String(it.category || "").toLowerCase().includes(q);
        if (!matchName && !matchCode && !matchCat) return false;
      }
      return true;
    });
  }, [enrichedItems, filter, search]);

  const addToCart = useCallback(
    (item) => {
      setCart((prev) => {
        const existing = prev.find((c) => c.item._id === item._id);
        if (existing) {
          return prev.map((c) => (c.item._id === item._id ? { ...c, qty: c.qty + 1 } : c));
        }
        return [...prev, { item, qty: 1 }];
      });
      flash(`Added ${item.name} to quick bill.`);
    },
    [flash]
  );

  const updateCartQty = (id, delta) => {
    setCart((prev) =>
      prev
        .map((c) => (c.item._id === id ? { ...c, qty: c.qty + delta } : c))
        .filter((c) => c.qty > 0)
    );
  };

  const cartTotal = useMemo(
    () => cart.reduce((sum, c) => sum + Number(c.item.rate || 0) * c.qty, 0),
    [cart]
  );
  const cartCount = useMemo(() => cart.reduce((sum, c) => sum + c.qty, 0), [cart]);

  const handleCheckoutCart = async (entryType = "cashbook_in") => {
    if (cart.length === 0) return;
    if (deductStock) {
      await Promise.allSettled(
        cart.map((c) => apiClient.updateCatalogItem(c.item._id, { stockDelta: -c.qty }))
      );
    }
    const summary = cart.map((c) => `${c.item.name} x${c.qty}`).join(", ");
    setCart([]);
    setCartOpen(false);
    router.push(
      `/confirm?amount=${cartTotal.toFixed(2)}&type=${entryType}&transcript=${encodeURIComponent(summary)}`
    );
  };

  const openScanner = (purpose = "bill") => {
    setScannerPurpose(purpose);
    setScannerOpen(true);
  };

  const handleBarcodeDetected = async (code) => {
    setScannerOpen(false);
    if (scannerPurpose === "fill") {
      setItemForm((prev) => ({ ...prev, barcode: code }));
      flash(`Barcode ${code} attached.`);
      return;
    }

    // Try local catalog first, then server lookup
    const localMatch = items.find((it) => it.barcode && String(it.barcode).trim().toLowerCase() === code.toLowerCase());
    if (localMatch) {
      addToCart(localMatch);
      setCartOpen(true);
      return;
    }

    try {
      const res = await apiClient.getCatalogByBarcode(code);
      if (res?.success && res.data) {
        addToCart(res.data);
        setCartOpen(true);
        return;
      }
    } catch {
      // not found — open Add Item form pre-filled with scanned barcode
    }

    setEditingId(null);
    setItemForm({ ...EMPTY_ITEM, barcode: code });
    setShowItemModal(true);
    flash(`New barcode ${code}. Save item details to start billing.`);
  };

  const adjustStock = async (id, delta) => {
    const res = await apiClient.updateCatalogItem(id, { stockDelta: delta });
    if (res?.success) {
      setItems((prev) => prev.map((it) => (it._id === id ? res.data : it)));
    }
  };

  const openCreateItem = () => {
    setEditingId(null);
    setItemForm(EMPTY_ITEM);
    setShowItemModal(true);
  };

  const openEditItem = (item) => {
    setEditingId(item._id);
    setItemForm({
      name: item.name || "",
      rate: item.rate ?? "",
      unit: item.unit || "pcs",
      stockQty: item.stockQty ?? 0,
      lowStockThreshold: item.lowStockThreshold ?? 5,
      category: item.category || "General",
      barcode: item.barcode || "",
      batchNo: item.batchNo || "",
      expiryDate: item.expiryDate || "",
      expiryAlertDays: item.expiryAlertDays || 30,
    });
    setShowItemModal(true);
  };

  const handleSaveItem = async (e) => {
    e.preventDefault();
    const payload = {
      ...itemForm,
      rate: Number(itemForm.rate),
      stockQty: Math.max(0, Number(itemForm.stockQty) || 0),
      lowStockThreshold: Math.max(0, Number(itemForm.lowStockThreshold) || 5),
      expiryAlertDays: Math.max(1, Math.min(365, parseInt(itemForm.expiryAlertDays, 10) || 30)),
      barcode: itemForm.barcode.trim() || null,
      batchNo: itemForm.batchNo.trim() || null,
      expiryDate: itemForm.expiryDate || null,
    };
    const res = editingId
      ? await apiClient.updateCatalogItem(editingId, payload)
      : await apiClient.createCatalogItem(payload);
    if (res?.success) {
      setShowItemModal(false);
      setEditingId(null);
      setItemForm(EMPTY_ITEM);
      flash(editingId ? "Item updated." : "Item added to your shop Rate List.");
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
    <div className="min-h-screen bg-[#F6F8FB] pb-36 lg:pb-20 pt-6 px-4 sm:px-6">
      <div className="max-w-5xl mx-auto space-y-5">
        <PageHeader
          title="Rates, Stock & Barcode Billing"
          subtitle="Scan items, track expiry dates & manage daily milk/water cards"
          action={
            <div className="flex items-center gap-2">
              {tab === "catalog" && (
                <button
                  onClick={() => openScanner("bill")}
                  className="px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <ScanLine size={15} /> Scan Bill
                </button>
              )}
              <button
                onClick={() => (tab === "catalog" ? openCreateItem() : setShowAddSub(true))}
                className="px-4 py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus size={15} /> {tab === "catalog" ? "Add Item" : "New Daily Card"}
              </button>
            </div>
          }
        />

        <div className="sm:hidden">
          <BranchSwitcher compact />
        </div>

        {toast && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-700 flex items-center gap-2">
            <CheckCircle2 size={15} /> {toast}
          </div>
        )}

        {/* Expiry Alert Strip */}
        {(expiryStats.expired > 0 || expiryStats.expiringSoon > 0) && tab === "catalog" && (
          <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 text-xs text-amber-900 font-semibold">
              <CalendarClock size={16} className="text-amber-600 shrink-0" />
              <span>
                {expiryStats.expired > 0 && (
                  <strong className="text-rose-700">{expiryStats.expired} expired</strong>
                )}
                {expiryStats.expired > 0 && expiryStats.expiringSoon > 0 && " · "}
                {expiryStats.expiringSoon > 0 && (
                  <span>{expiryStats.expiringSoon} item{expiryStats.expiringSoon > 1 ? "s" : ""} expiring soon</span>
                )}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {expiryStats.expired > 0 && (
                <button
                  onClick={() => setFilter("expired")}
                  className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                >
                  View Expired
                </button>
              )}
              {expiryStats.expiringSoon > 0 && (
                <button
                  onClick={() => setFilter("expiring")}
                  className="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[11px] font-bold cursor-pointer"
                >
                  View Expiring
                </button>
              )}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-xl w-fit">
            <button
              onClick={() => setTab("catalog")}
              className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1.5 transition-colors ${
                tab === "catalog" ? "bg-[#1D4ED8] text-white" : "text-slate-600"
              }`}
            >
              <Package size={14} /> Items & Stock ({items.length})
            </button>
            <button
              onClick={() => setTab("subscriptions")}
              className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1.5 transition-colors ${
                tab === "subscriptions" ? "bg-[#1D4ED8] text-white" : "text-slate-600"
              }`}
            >
              <CalendarCheck2 size={14} /> Daily Milk / Water ({subs.length})
            </button>
          </div>

          {tab === "catalog" && (
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search item or barcode…"
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-800 outline-none focus:border-[#1D4ED8]"
              />
            </div>
          )}
        </div>

        {tab === "catalog" && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {[
              { id: "all", label: `All (${items.length})` },
              { id: "expiring", label: `Expiring Soon (${expiryStats.expiringSoon})` },
              { id: "expired", label: `Expired (${expiryStats.expired})` },
              { id: "low", label: `Low Stock (${expiryStats.lowStock})` },
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border whitespace-nowrap cursor-pointer transition-colors ${
                  filter === f.id
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}

        {loading ? (
          <Loader />
        ) : tab === "catalog" ? (
          filteredItems.length === 0 ? (
            <Card className="p-8 text-center space-y-2">
              <Package size={28} className="mx-auto text-slate-300" />
              <p className="text-sm font-bold text-slate-700">No matching items</p>
              <p className="text-xs text-slate-500">Add an item or scan a product barcode to get started.</p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {filteredItems.map((item) => (
                <Card key={item._id} className="p-4 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">{item.name}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {item.category} · per {item.unit}
                          {item.batchNo ? ` · Batch ${item.batchNo}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <p className="text-base font-bold text-[#1D4ED8] tabular-nums">
                          ₹{Number(item.rate).toLocaleString("en-IN")}
                        </p>
                        <button
                          onClick={() => openEditItem(item)}
                          aria-label="Edit item"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <Pencil size={13} />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                      {item.barcode && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-mono font-semibold">
                          <Barcode size={11} /> {item.barcode}
                        </span>
                      )}
                      {item.expiryInfo && (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${
                            item.expiryInfo.state === "expired"
                              ? "bg-rose-50 text-rose-700 border border-rose-200"
                              : item.expiryInfo.state === "expiring"
                              ? "bg-amber-50 text-amber-800 border border-amber-200"
                              : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          }`}
                        >
                          <CalendarClock size={11} /> {item.expiryInfo.label}
                        </span>
                      )}
                    </div>

                    {item.isLow && (
                      <p className="mt-2 text-xs font-semibold text-red-600 flex items-center gap-1.5">
                        <AlertTriangle size={13} /> Low stock ({item.stockQty} {item.unit} left)
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => adjustStock(item._id, -1)}
                        className="w-8 h-8 rounded-lg bg-[#F6F8FB] text-slate-700 font-bold text-sm cursor-pointer border border-slate-200"
                      >
                        -
                      </button>
                      <span className="px-2 text-xs font-bold tabular-nums text-slate-800">
                        {item.stockQty} {item.unit}
                      </span>
                      <button
                        onClick={() => adjustStock(item._id, 1)}
                        className="w-8 h-8 rounded-lg bg-[#F6F8FB] text-slate-700 font-bold text-sm cursor-pointer border border-slate-200"
                      >
                        +
                      </button>
                    </div>
                    <button
                      onClick={() => addToCart(item)}
                      className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer whitespace-nowrap flex items-center gap-1"
                    >
                      <ShoppingCart size={12} /> Add
                    </button>
                  </div>
                </Card>
              ))}
            </div>
          )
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
                      <p className="text-sm font-bold text-slate-900">{sub.customerName}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {sub.itemName} · ₹{sub.dailyRate}/{sub.unitLabel}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-base font-bold text-slate-900 tabular-nums">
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
                          : "bg-[#F6F8FB] text-slate-700 border border-slate-200"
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

      {/* Quick Bill Floating Cart Bar */}
      {cartCount > 0 && !cartOpen && (
        <div className="fixed bottom-24 lg:bottom-6 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-md">
          <button
            onClick={() => setCartOpen(true)}
            className="w-full px-5 py-3.5 rounded-2xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white shadow-xl flex items-center justify-between cursor-pointer"
          >
            <span className="flex items-center gap-2 text-xs font-bold">
              <ShoppingCart size={16} /> {cartCount} item{cartCount > 1 ? "s" : ""} in quick bill
            </span>
            <span className="text-sm font-bold tabular-nums">
              ₹{cartTotal.toLocaleString("en-IN")} →
            </span>
          </button>
        </div>
      )}

      {/* Quick Bill Cart Drawer */}
      {cartOpen && (
        <div
          onClick={() => setCartOpen(false)}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 p-5 space-y-4 max-h-[85vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <ShoppingCart size={16} className="text-[#1D4ED8]" /> Quick Counter Bill
              </h3>
              <button onClick={() => setCartOpen(false)} className="p-1 text-slate-400 cursor-pointer">
                <X size={16} />
              </button>
            </div>

            <div className="space-y-2.5">
              {cart.map(({ item, qty }) => (
                <div key={item._id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#F6F8FB] border border-slate-100">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">{item.name}</p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      ₹{Number(item.rate).toLocaleString("en-IN")} × {qty} = ₹
                      {(Number(item.rate) * qty).toLocaleString("en-IN")}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => updateCartQty(item._id, -1)}
                      className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center cursor-pointer"
                    >
                      <Minus size={12} />
                    </button>
                    <span className="w-6 text-center text-xs font-bold tabular-nums">{qty}</span>
                    <button
                      onClick={() => updateCartQty(item._id, 1)}
                      className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center cursor-pointer"
                    >
                      <Plus size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={deductStock}
                onChange={(e) => setDeductStock(e.target.checked)}
                className="rounded border-slate-300 text-[#1D4ED8]"
              />
              Auto-reduce stock quantities after billing
            </label>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <span className="text-xs font-bold text-slate-500">Total Bill</span>
              <span className="text-lg font-bold text-slate-900 tabular-nums">
                ₹{cartTotal.toLocaleString("en-IN")}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={() => openScanner("bill")}
                className="col-span-2 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ScanLine size={14} /> Scan Another Item
              </button>
              <button
                onClick={() => handleCheckoutCart("cashbook_in")}
                className="py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                Cash / UPI Sale
              </button>
              <button
                onClick={() => handleCheckoutCart("credit")}
                className="py-3 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold cursor-pointer"
              >
                Add as Udhaar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Item Modal */}
      {showItemModal && (
        <div
          onClick={() => setShowItemModal(false)}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveItem}
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">{editingId ? "Edit Shop Item" : "Add Shop Item"}</h3>
              <button type="button" onClick={() => setShowItemModal(false)} className="p-1 text-slate-400 cursor-pointer">
                <X size={16} />
              </button>
            </div>

            <input
              type="text"
              required
              placeholder="Item Name (e.g. Amul Butter 500g)"
              value={itemForm.name}
              onChange={(e) => setItemForm((s) => ({ ...s, name: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F8FB] border border-slate-200 text-sm text-slate-900"
            />

            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                required
                step="0.01"
                placeholder="Rate ₹"
                value={itemForm.rate}
                onChange={(e) => setItemForm((s) => ({ ...s, rate: e.target.value }))}
                className="px-3 py-2.5 rounded-xl bg-[#F6F8FB] border border-slate-200 text-sm text-slate-900"
              />
              <input
                type="text"
                placeholder="Unit (kg/pkt)"
                value={itemForm.unit}
                onChange={(e) => setItemForm((s) => ({ ...s, unit: e.target.value }))}
                className="px-3 py-2.5 rounded-xl bg-[#F6F8FB] border border-slate-200 text-sm text-slate-900"
              />
              <input
                type="number"
                placeholder="Stock"
                value={itemForm.stockQty}
                onChange={(e) => setItemForm((s) => ({ ...s, stockQty: e.target.value }))}
                className="px-3 py-2.5 rounded-xl bg-[#F6F8FB] border border-slate-200 text-sm text-slate-900"
              />
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                placeholder="Barcode / QR SKU (optional)"
                value={itemForm.barcode}
                onChange={(e) => setItemForm((s) => ({ ...s, barcode: e.target.value }))}
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#F6F8FB] border border-slate-200 text-xs font-mono text-slate-900"
              />
              <button
                type="button"
                onClick={() => openScanner("fill")}
                className="px-3 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
              >
                <ScanLine size={14} /> Scan
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] font-bold text-slate-500 block mb-1">Expiry Date</label>
                <input
                  type="date"
                  value={itemForm.expiryDate}
                  onChange={(e) => setItemForm((s) => ({ ...s, expiryDate: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F8FB] border border-slate-200 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-500 block mb-1">Alert Window</label>
                <select
                  value={itemForm.expiryAlertDays}
                  onChange={(e) => setItemForm((s) => ({ ...s, expiryAlertDays: Number(e.target.value) }))}
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F8FB] border border-slate-200 text-xs text-slate-900"
                >
                  <option value={15}>15 days before</option>
                  <option value={30}>30 days before</option>
                  <option value={60}>60 days before</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Batch No. (optional)"
                value={itemForm.batchNo}
                onChange={(e) => setItemForm((s) => ({ ...s, batchNo: e.target.value }))}
                className="px-3 py-2 rounded-xl bg-[#F6F8FB] border border-slate-200 text-xs text-slate-900"
              />
              <input
                type="text"
                placeholder="Category"
                value={itemForm.category}
                onChange={(e) => setItemForm((s) => ({ ...s, category: e.target.value }))}
                className="px-3 py-2 rounded-xl bg-[#F6F8FB] border border-slate-200 text-xs text-slate-900"
              />
            </div>

            <button type="submit" className="w-full py-3 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold cursor-pointer">
              {editingId ? "Update Item" : "Save Item"}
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
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Start Daily Milk / Water Card</h3>
              <button type="button" onClick={() => setShowAddSub(false)} className="p-1 text-slate-400 cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <select
              value={newSub.customerId}
              onChange={(e) => setNewSub((s) => ({ ...s, customerId: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F8FB] border border-slate-200 text-sm text-slate-900"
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
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F8FB] border border-slate-200 text-sm text-slate-900"
            />
            <input
              type="number"
              required
              placeholder="Daily Rate ₹"
              value={newSub.dailyRate}
              onChange={(e) => setNewSub((s) => ({ ...s, dailyRate: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F8FB] border border-slate-200 text-sm text-slate-900"
            />
            <button type="submit" className="w-full py-3 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold cursor-pointer">
              Start Daily Card
            </button>
          </form>
        </div>
      )}

      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={handleBarcodeDetected}
        title={scannerPurpose === "fill" ? "Scan Item Barcode / QR" : "Scan to Quick Bill"}
      />
    </div>
  );
}
