"use client";

import { useState, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { motion } from "framer-motion";
import {
  LayoutGrid,
  Users,
  Bell,
  Settings,
  BarChart2,
  Mic,
  Search,
  WifiOff,
  RefreshCw,
  Calculator,
  History,
  Truck,
  Package,
  Sparkles,
  Lock,
} from "lucide-react";
import VoiceMicButton from "../voice/VoiceMicButton";
import PWAInstallButton from "./PWAInstallButton";
import BranchSwitcher from "./BranchSwitcher";
import { getOfflineQueue, flushOfflineQueue } from "@/lib/offlineQueue";
import { useAuth } from "@/context/AuthContext";

import { useT } from "@/lib/i18n";

const SrutikAssistant = dynamic(() => import("../voice/SrutikAssistant"), { ssr: false });
const CommandPalette = dynamic(() => import("./CommandPalette"), { ssr: false });

const mobileTabs = [
  { key: "navHome", fallback: "Home", icon: LayoutGrid, path: "/dashboard" },
  { key: "navCustomers", fallback: "Customers", icon: Users, path: "/customers" },
  { key: "navVoice", fallback: "Voice", icon: null, path: "/voice" },
  { key: "navAI", fallback: "Srutik AI", icon: Sparkles, path: "/ai", matchPaths: ["/ai", "/slm"] },
  { key: "navSettings", fallback: "Settings", icon: Settings, path: "/settings" },
];

const desktopNav = [
  { key: "navHome", fallback: "Home", icon: LayoutGrid, path: "/dashboard" },
  { key: "navCustomers", fallback: "Customers", icon: Users, path: "/customers" },
  { key: "navSuppliers", fallback: "Suppliers", icon: Truck, path: "/suppliers" },
  { key: "navCatalog", fallback: "Rate List", icon: Package, path: "/catalog" },
  { key: "navAI", fallback: "Srutik AI", icon: Sparkles, path: "/ai", matchPaths: ["/ai", "/slm"] },
  { key: "navGalla", fallback: "Daily Cash", icon: Calculator, path: "/galla" },
  { key: "navInsights", fallback: "Reports", icon: BarChart2, path: "/insights" },
  { key: "navReminders", fallback: "Reminders", icon: Bell, path: "/reminders" },
  { key: "navHistory", fallback: "Bill History", icon: History, path: "/history" },
  { key: "navSettings", fallback: "Settings", icon: Settings, path: "/settings" },
];

const HIDDEN_PATHS = ["/", "/confirm", "/success", "/login", "/voice", "/terms", "/privacy"];

export function shouldShowAppChrome(pathname) {
  if (!pathname) return false;
  if (HIDDEN_PATHS.includes(pathname)) return false;
  if (pathname.startsWith("/passbook/")) return false;
  if (pathname.startsWith("/customers/") && pathname !== "/customers") return false;
  return true;
}

export default function BottomNavigation() {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useT();
  const { ownerLock, ownerUnlocked, lockOwnerDesk } = useAuth();
  const [cmdOpen, setCmdOpen] = useState(false);
  const [assistantMounted, setAssistantMounted] = useState(false);
  const [assistantAutoListen, setAssistantAutoListen] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [queuedCount, setQueuedCount] = useState(0);

  const closeAssistant = () => {
    setAssistantAutoListen(false);
    setAssistantMounted(false);
  };

  useEffect(() => {
    // Always close and reset auto-listen whenever navigating to another page
    setAssistantAutoListen(false);
    setAssistantMounted(false);
    setCmdOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setIsOnline(navigator.onLine);
    setQueuedCount(getOfflineQueue().length);

    if (localStorage.getItem("srutik_sunlight") === "true") {
      document.documentElement.classList.add("sunlight");
    }

    const handleOnline = async () => {
      setIsOnline(true);
      const res = await flushOfflineQueue();
      setQueuedCount(res.remaining);
    };
    const handleOffline = () => setIsOnline(false);
    const handleQueue = () => setQueuedCount(getOfflineQueue().length);
    const handleOpenAssistant = (evt) => {
      setAssistantAutoListen(Boolean(evt?.detail?.autoListen));
      setAssistantMounted(true);
    };
    const handleCloseAssistant = () => {
      setAssistantAutoListen(false);
      setAssistantMounted(false);
    };
    const handleKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      } else if (e.altKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        setAssistantAutoListen(false);
        setAssistantMounted(true);
      }
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("srutik:queue-change", handleQueue);
    window.addEventListener("srutik:open-assistant", handleOpenAssistant);
    window.addEventListener("srutik:close-assistant", handleCloseAssistant);
    window.addEventListener("keydown", handleKey);

    // Prefetch primary tabs during idle time so switching feels instant
    const prefetchTimer = setTimeout(() => {
      ["/dashboard", "/customers", "/ai", "/settings", "/suppliers", "/galla"].forEach((p) => {
        try { router.prefetch(p); } catch {}
      });
    }, 600);

    return () => {
      clearTimeout(prefetchTimer);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("srutik:queue-change", handleQueue);
      window.removeEventListener("srutik:open-assistant", handleOpenAssistant);
      window.removeEventListener("srutik:close-assistant", handleCloseAssistant);
      window.removeEventListener("keydown", handleKey);
    };
  }, [router]);

  if (!shouldShowAppChrome(pathname)) {
    return (
      <>
        {cmdOpen && <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />}
        {!HIDDEN_PATHS.includes(pathname) && !pathname?.startsWith("/passbook/") && assistantMounted && (
          <SrutikAssistant
            showFloatingButton={false}
            initialOpen
            initialAutoListen={assistantAutoListen}
            onClose={closeAssistant}
          />
        )}
      </>
    );
  }

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex fixed inset-y-0 left-0 w-64 bg-white dark:bg-[#0A1F44] border-r border-[#D9E9F7] dark:border-[#0D3E7C]/60 flex-col p-5 z-40">
        <button
          onClick={() => router.push("/dashboard")}
          className="flex items-center gap-3 mb-6 text-left cursor-pointer whitespace-nowrap"
        >
          <img
            src="/logo.webp"
            alt="Srutik"
            className="w-9 h-9 rounded-xl object-contain bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1"
          />
          <div>
            <span className="text-lg font-bold font-display tracking-tight text-slate-900 block leading-none">
              {t("appName", "Srutik")}
            </span>
            <span className="text-[11px] font-medium text-slate-500">
              {t("digitalKhataTag", "Digital Shop Ledger")}
            </span>
          </div>
        </button>

        <div className="mb-4">
          <BranchSwitcher />
        </div>

        <button
          onClick={() => setCmdOpen(true)}
          className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 mb-5 rounded-xl bg-[#F4F9FD] border border-[#D9E9F7] text-xs text-[#4D627A] hover:border-[#B9DEFF] transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2 whitespace-nowrap truncate">
            <Search size={14} className="shrink-0" /> {t("findCustomerOrPage", "Find customer or page")}
          </span>
          <span className="text-[10px] font-semibold text-slate-400 shrink-0">⌘K</span>
        </button>

        <nav className="flex-1 space-y-1 overflow-y-auto pr-1">
          {desktopNav.map((item) => {
            const Icon = item.icon;
            const targets = item.matchPaths || [item.path];
            const isActive = targets.some((p) => pathname === p || pathname.startsWith(p + "/"));
            return (
              <button
                key={item.path}
                onClick={() => router.push(item.path)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? "bg-[#EAF6FF] text-[#1579E6] dark:bg-[#0D3E7C]/60 dark:text-[#5BAFF9]"
                    : "text-[#4D627A] dark:text-slate-300 hover:bg-[#EAF6FF]/60 dark:hover:bg-[#0D3E7C]/30 hover:text-[#0A1F44] dark:hover:text-white"
                }`}
              >
                <Icon size={18} />
                {t(item.key, item.fallback)}
              </button>
            );
          })}
        </nav>

        <div className="space-y-3 pt-4 border-t border-slate-200/80 dark:border-slate-800/80">
          {(!isOnline || queuedCount > 0) && (
            <button
              onClick={async () => {
                const res = await flushOfflineQueue();
                setQueuedCount(res.remaining);
              }}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-blue-50 border border-blue-200 text-xs font-semibold text-red-700 cursor-pointer"
            >
              {isOnline ? <RefreshCw size={13} /> : <WifiOff size={13} />}
              {!isOnline
                ? `${t("offlineSaved", "Offline")} (${queuedCount})`
                : `${t("saveWaiting", "Sync pending")} (${queuedCount})`}
            </button>
          )}
          {ownerLock?.enabled && ownerUnlocked && (
            <button
              onClick={lockOwnerDesk}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <Lock size={13} /> {t("lockOwnerDesk", "Lock Owner Desk")}
            </button>
          )}
          <PWAInstallButton compact />
          <button
            onClick={() =>
              window.dispatchEvent(new CustomEvent("srutik:open-assistant", { detail: { autoListen: true } }))
            }
            className="w-full flex items-center justify-center gap-2.5 py-3.5 px-4 rounded-xl bg-[#1579E6] hover:bg-[#0D3E7C] text-white text-sm font-bold shadow-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <Mic size={19} strokeWidth={2.2} /> {t("navVoice", "Ask Srutik AI")}
          </button>
        </div>
      </aside>

      {/* Mobile Floating Bottom Navigation */}
      <div className="lg:hidden fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-lg z-40 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="bg-white/95 dark:bg-[#0A1F44]/95 backdrop-blur-xl rounded-[24px] shadow-[0_10px_32px_rgba(10,31,68,0.10)] border border-[#D9E9F7] dark:border-[#0D3E7C]/60 px-2 py-1.5 relative flex items-center justify-between gap-0.5">
          {mobileTabs.map((tab) => {
            const targets = tab.matchPaths || [tab.path];
            const isActive = targets.some((p) => pathname.startsWith(p));
            const Icon = tab.icon;
            const isVoice = tab.path === "/voice";

            if (isVoice) {
              return (
                <div key={tab.path} className="relative flex flex-col items-center justify-center -translate-y-5 mx-1">
                  <VoiceMicButton
                    onClick={() =>
                      window.dispatchEvent(new CustomEvent("srutik:open-assistant", { detail: { autoListen: true } }))
                    }
                    isActive={pathname === "/ai"}
                  />
                </div>
              );
            }

            return (
              <button
                key={tab.path}
                onClick={() => router.push(tab.path)}
                className="relative flex-1 min-w-0 flex flex-col items-center justify-center min-h-[44px] px-1 py-1.5 rounded-xl transition-all cursor-pointer outline-none focus:outline-none"
              >
                {isActive && (
                  <motion.div
                    layoutId="active-nav-pill"
                    className="absolute inset-0 bg-[#EAF6FF] dark:bg-[#0D3E7C]/60 rounded-xl"
                    transition={{ type: "spring", stiffness: 300, damping: 25 }}
                  />
                )}
                <Icon
                  size={18}
                  className={`relative z-10 mb-0.5 shrink-0 transition-all duration-200 ${
                    isActive
                      ? "text-[#1579E6] dark:text-[#5BAFF9]"
                      : "text-[#4D627A] dark:text-slate-400"
                  }`}
                />
                <span
                  className={`relative z-10 max-w-full truncate text-[10px] leading-tight font-bold tracking-tight transition-colors ${
                    isActive ? "text-[#1579E6] dark:text-[#5BAFF9]" : "text-[#4D627A] dark:text-slate-400"
                  }`}
                >
                  {t(tab.key, tab.fallback)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {assistantMounted && (
        <SrutikAssistant
          showFloatingButton={false}
          initialOpen
          initialAutoListen={assistantAutoListen}
          onClose={closeAssistant}
        />
      )}
      {cmdOpen && <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />}
    </>
  );
}
