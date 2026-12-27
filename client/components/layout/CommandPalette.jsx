"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search,
  Mic,
  LayoutGrid,
  Users,
  Bell,
  BarChart2,
  Settings,
  Sun,
  Download,
  X,
  ArrowRight,
  Calculator,
  History,
  Truck,
  Package,
  Sparkles,
  Camera,
} from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { toISTDateKey } from "@/lib/istDate";
import { downloadCsv } from "@/lib/offlineQueue";

import { useT } from "@/lib/i18n";
import { useAuth } from "@/context/AuthContext";

const QUICK_PAGES = [
  { key: "navHome", subKey: "cmdSubHome", label: "Home", subtitle: "Today's cash, credit & shop overview", path: "/dashboard", icon: LayoutGrid },
  { key: "navCustomers", subKey: "cmdSubCustomers", label: "Customers", subtitle: "Balances, payment plans & follow-ups", path: "/customers", icon: Users },
  { key: "navSuppliers", subKey: "cmdSubSuppliers", label: "Suppliers", subtitle: "Wholesaler purchase bills & payments", path: "/suppliers", icon: Truck },
  { key: "navCatalog", subKey: "cmdSubCatalog", label: "Rate List", subtitle: "Item price list & daily delivery cards", path: "/catalog", icon: Package },
  { key: "navAI", subKey: "cmdSubAI", label: "Srutik AI", subtitle: "Ask anything in 12 Indian languages", path: "/ai", icon: Sparkles },
  { key: "billPhoto", subKey: "cmdSubBill", label: "Bill Attachment", subtitle: "Read customer or supplier bill photo", path: "/confirm?scan=1", icon: Camera },
  { key: "navGalla", subKey: "cmdSubGalla", label: "Daily Cash", subtitle: "Count evening drawer cash, UPI & bank", path: "/galla", icon: Calculator },
  { key: "navVoice", subKey: "cmdSubVoice", label: "Voice Entry", subtitle: "Speak entries in 12 Indian languages", path: "/voice", icon: Mic },
  { key: "navInsights", subKey: "cmdSubInsights", label: "Reports", subtitle: "Weekly expected cash & payment checks", path: "/insights", icon: BarChart2 },
  { key: "navReminders", subKey: "cmdSubReminders", label: "Reminders", subtitle: "Send WhatsApp reminders in local language", path: "/reminders", icon: Bell },
  { key: "navHistory", subKey: "cmdSubHistory", label: "Bill History", subtitle: "Restore deleted bills & view edits", path: "/history", icon: History },
  { key: "navSettings", subKey: "cmdSubSettings", label: "Settings", subtitle: "Shop language, counter access & UPI ID", path: "/settings", icon: Settings },
];

export default function CommandPalette({ open, onClose }) {
  const router = useRouter();
  const { t } = useT();
  const { user, loading: authLoading } = useAuth();
  const [query, setQuery] = useState("");
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    if (authLoading || !user) return;
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const res = await apiClient.getCustomers();
        if (active && res?.success && res?.data?.items) {
          setCustomers(res.data.items);
        }
      } catch {
        // silent when logged out
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [open, authLoading, user?.id, user?._id]);

  const filteredPages = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return QUICK_PAGES;
    return QUICK_PAGES.filter((p) => {
      const locLabel = t(p.key, p.label).toLowerCase();
      const locSub = t(p.subKey, p.subtitle).toLowerCase();
      return (
        locLabel.includes(q) ||
        locSub.includes(q) ||
        p.label.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q)
      );
    });
  }, [query, t]);

  const filteredCustomers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers.slice(0, 5);
    return customers
      .filter((c) => c.name?.toLowerCase().includes(q) || String(c.phone || "").includes(q))
      .slice(0, 6);
  }, [customers, query]);

  const go = (path) => {
    onClose();
    router.push(path);
  };

  const toggleSunlight = () => {
    const isSun = document.documentElement.classList.toggle("sunlight");
    localStorage.setItem("srutik_sunlight", String(isSun));
    onClose();
  };

  const exportCsv = () => {
    if (customers.length === 0) return;
    downloadCsv(
      `srutik-customers-${toISTDateKey(new Date())}.csv`,
      ["Name", "Phone", "Pending (INR)", "Status"],
      customers.map((c) => [c.name, c.phone || "", c.totalOwed || 0, c.riskScore || "low"])
    );
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="cmd-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onClick={onClose}
          className="fixed inset-0 z-[100] bg-slate-950/50 backdrop-blur-sm flex items-start justify-center pt-[12vh] px-4"
        >
          <motion.div
            key="cmd-panel"
            initial={{ opacity: 0, scale: 0.96, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-100 dark:border-slate-800">
              <Search size={18} className="text-slate-400 shrink-0" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("searchPlaceholder", "Search customers, pages, or actions...")}
                className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
              <button
                onClick={onClose}
                aria-label={t("close", "Close")}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto p-2 space-y-3">
              {filteredCustomers.length > 0 && (
                <div>
                  <p className="px-3 py-1.5 text-xs font-semibold text-slate-400">
                    {t("customersLabel", "Customers")} {loading ? `· ${t("loading", "Loading...")}` : ""}
                  </p>
                  {filteredCustomers.map((c) => (
                    <button
                      key={c._id}
                      onClick={() => go(`/customers/${c._id}`)}
                      className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors cursor-pointer text-left"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {c.name}
                        </p>
                        <p className="text-xs text-slate-400 truncate">
                          {c.phone || t("cmdNoPhone", "No phone")}
                        </p>
                      </div>
                      <span className="text-sm font-bold tabular-nums text-slate-700 shrink-0">
                        ₹{Number(c.totalOwed || 0).toLocaleString("en-IN")}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {filteredPages.length > 0 && (
                <div>
                  <p className="px-3 py-1.5 text-xs font-semibold text-slate-400">
                    {t("cmdPages", "Pages")}
                  </p>
                  {filteredPages.map((p) => {
                    const Icon = p.icon;
                    return (
                      <button
                        key={p.path}
                        onClick={() => go(p.path)}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer text-left"
                      >
                        <Icon size={16} className="text-[#1D4ED8] shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-slate-800">
                            {t(p.key, p.label)}
                          </p>
                          <p className="text-xs text-slate-400 truncate">{t(p.subKey, p.subtitle)}</p>
                        </div>
                        <ArrowRight size={14} className="text-slate-300 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="border-t border-slate-100 pt-2">
                <p className="px-3 py-1.5 text-xs font-semibold text-slate-400">
                  {t("cmdQuickActions", "Quick actions")}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 px-1">
                  <button
                    onClick={toggleSunlight}
                    className="flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                  >
                    <Sun size={14} /> {t("cmdSunlightMode", "Sunlight Mode")}
                  </button>
                  <button
                    onClick={exportCsv}
                    disabled={customers.length === 0}
                    className="flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                  >
                    <Download size={14} /> {t("cmdSaveCsv", "Save Excel CSV")}
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
