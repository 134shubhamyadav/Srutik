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
  Moon,
  Sun,
  Download,
  X,
  ArrowRight,
} from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { downloadCsv } from "@/lib/offlineQueue";

const QUICK_PAGES = [
  { label: "Dashboard", subtitle: "Overview & daily summary", path: "/dashboard", icon: LayoutGrid },
  { label: "Customers", subtitle: "Balances & risk tracking", path: "/customers", icon: Users },
  { label: "Voice Ledger", subtitle: "Speak to record credit or payment", path: "/voice", icon: Mic },
  { label: "Insights", subtitle: "Interactive cashflow & aging charts", path: "/insights", icon: BarChart2 },
  { label: "Reminders", subtitle: "WhatsApp payment follow-ups", path: "/reminders", icon: Bell },
  { label: "Settings", subtitle: "Language, UPI ID, theme", path: "/settings", icon: Settings },
];

export default function CommandPalette({ open, onClose }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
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
  }, [open]);

  const filteredPages = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return QUICK_PAGES;
    return QUICK_PAGES.filter(
      (p) => p.label.toLowerCase().includes(q) || p.subtitle.toLowerCase().includes(q)
    );
  }, [query]);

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

  const toggleDark = () => {
    const isDark = document.documentElement.classList.toggle("dark");
    document.body.classList.toggle("dark-theme", isDark);
    localStorage.setItem("theme", isDark ? "dark" : "light");
    onClose();
  };

  const toggleSunlight = () => {
    const isSun = document.documentElement.classList.toggle("sunlight");
    localStorage.setItem("voicekhata_sunlight", String(isSun));
    onClose();
  };

  const exportCsv = () => {
    if (customers.length === 0) return;
    downloadCsv(
      `voicekhata-customers-${new Date().toISOString().split("T")[0]}.csv`,
      ["Name", "Phone", "Pending (INR)", "Risk"],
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
                placeholder="Search customers, pages, or actions..."
                className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
              />
              <button
                onClick={onClose}
                aria-label="Close search"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto p-2 space-y-3">
              {filteredCustomers.length > 0 && (
                <div>
                  <p className="px-3 py-1.5 text-xs font-semibold text-slate-400 dark:text-slate-500">
                    Customers {loading ? "· Loading..." : ""}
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
                          {c.phone || "No phone"} · {c.riskScore || "low"} risk
                        </p>
                      </div>
                      <span className="text-sm font-bold tabular-nums text-slate-700 dark:text-slate-200 shrink-0">
                        ₹{Number(c.totalOwed || 0).toLocaleString("en-IN")}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {filteredPages.length > 0 && (
                <div>
                  <p className="px-3 py-1.5 text-xs font-semibold text-slate-400 dark:text-slate-500">
                    Pages
                  </p>
                  {filteredPages.map((p) => {
                    const Icon = p.icon;
                    return (
                      <button
                        key={p.path}
                        onClick={() => go(p.path)}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors cursor-pointer text-left"
                      >
                        <Icon size={16} className="text-[#4285F4] shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                            {p.label}
                          </p>
                          <p className="text-xs text-slate-400 truncate">{p.subtitle}</p>
                        </div>
                        <ArrowRight size={14} className="text-slate-300 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="border-t border-slate-100 dark:border-slate-800 pt-2">
                <p className="px-3 py-1.5 text-xs font-semibold text-slate-400 dark:text-slate-500">
                  Quick actions
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 px-1">
                  <button
                    onClick={toggleDark}
                    className="flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                  >
                    <Moon size={14} /> Toggle Theme
                  </button>
                  <button
                    onClick={toggleSunlight}
                    className="flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                  >
                    <Sun size={14} /> Sunlight Mode
                  </button>
                  <button
                    onClick={exportCsv}
                    disabled={customers.length === 0}
                    className="flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                  >
                    <Download size={14} /> Export CSV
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
