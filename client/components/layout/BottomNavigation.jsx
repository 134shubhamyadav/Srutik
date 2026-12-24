"use client";

import { useState, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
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
} from "lucide-react";
import VoiceMicButton from "../voice/VoiceMicButton";
import CommandPalette from "./CommandPalette";
import { getOfflineQueue, flushOfflineQueue } from "@/lib/offlineQueue";

const mobileTabs = [
  { label: "Home", icon: LayoutGrid, path: "/dashboard" },
  { label: "Customers", icon: Users, path: "/customers" },
  { label: "Voice", icon: null, path: "/voice" },
  { label: "Reminders", icon: Bell, path: "/reminders" },
  { label: "Settings", icon: Settings, path: "/settings" },
];

const desktopNav = [
  { label: "Dashboard", icon: LayoutGrid, path: "/dashboard" },
  { label: "Customers", icon: Users, path: "/customers" },
  { label: "Insights", icon: BarChart2, path: "/insights" },
  { label: "Reminders", icon: Bell, path: "/reminders" },
  { label: "Settings", icon: Settings, path: "/settings" },
];

const HIDDEN_PATHS = ["/", "/confirm", "/success", "/login", "/voice", "/terms", "/privacy"];

export function shouldShowAppChrome(pathname) {
  if (!pathname) return false;
  if (HIDDEN_PATHS.includes(pathname)) return false;
  if (pathname.startsWith("/customers/") && pathname !== "/customers") return false;
  return true;
}

export default function BottomNavigation() {
  const pathname = usePathname();
  const router = useRouter();
  const [cmdOpen, setCmdOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [queuedCount, setQueuedCount] = useState(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setIsOnline(navigator.onLine);
    setQueuedCount(getOfflineQueue().length);

    if (localStorage.getItem("voicekhata_sunlight") === "true") {
      document.documentElement.classList.add("sunlight");
    }

    const handleOnline = async () => {
      setIsOnline(true);
      const res = await flushOfflineQueue();
      setQueuedCount(res.remaining);
    };
    const handleOffline = () => setIsOnline(false);
    const handleQueue = () => setQueuedCount(getOfflineQueue().length);
    const handleKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      }
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("voicekhata:queue-change", handleQueue);
    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("voicekhata:queue-change", handleQueue);
      window.removeEventListener("keydown", handleKey);
    };
  }, []);

  if (!shouldShowAppChrome(pathname)) {
    return <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />;
  }

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex fixed inset-y-0 left-0 w-64 bg-white dark:bg-slate-950 border-r border-slate-200/80 dark:border-slate-800/80 flex-col p-5 z-40">
        <button
          onClick={() => router.push("/dashboard")}
          className="flex items-center gap-3 mb-7 text-left cursor-pointer whitespace-nowrap"
        >
          <img
            src="/logo.png"
            alt="VoiceKhata"
            className="w-9 h-9 rounded-xl object-contain bg-slate-50 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 p-1"
          />
          <span className="text-lg font-extrabold font-display tracking-tight text-slate-900 dark:text-white">
            VoiceKhata
          </span>
        </button>

        <button
          onClick={() => setCmdOpen(true)}
          className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 mb-5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-xs text-slate-500 hover:border-slate-300 dark:hover:border-slate-700 transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2 whitespace-nowrap">
            <Search size={14} /> Quick search
          </span>
          <span className="text-[10px] font-semibold text-slate-400">⌘K</span>
        </button>

        <nav className="flex-1 space-y-1">
          {desktopNav.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.path || pathname.startsWith(item.path + "/");
            return (
              <button
                key={item.path}
                onClick={() => router.push(item.path)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? "bg-[#4285F4]/10 text-[#4285F4]"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-900 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <Icon size={18} />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800/80">
          {(!isOnline || queuedCount > 0) && (
            <button
              onClick={async () => {
                const res = await flushOfflineQueue();
                setQueuedCount(res.remaining);
              }}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/40 text-xs font-semibold text-amber-700 dark:text-amber-300 cursor-pointer"
            >
              {isOnline ? <RefreshCw size={13} /> : <WifiOff size={13} />}
              {!isOnline
                ? `Offline · ${queuedCount} queued`
                : `Sync ${queuedCount} pending`}
            </button>
          )}
          <button
            onClick={() => router.push("/voice")}
            className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#4285F4] hover:bg-[#3367D6] text-white text-sm font-bold shadow-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <Mic size={16} /> Record Voice Entry
          </button>
        </div>
      </aside>

      {/* Mobile Floating Bottom Navigation */}
      <div className="lg:hidden fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-50 px-5 pb-5">
        <div className="bg-white/90 dark:bg-slate-950/95 backdrop-blur-xl rounded-[24px] shadow-lg dark:shadow-[0_8px_30px_rgba(0,0,0,0.4)] border border-slate-200/50 dark:border-slate-900 px-3.5 py-1.5 relative flex items-center justify-between">
          {mobileTabs.map((tab) => {
            const isActive = pathname.startsWith(tab.path);
            const Icon = tab.icon;
            const isVoice = tab.path === "/voice";

            if (isVoice) {
              return (
                <div key={tab.path} className="relative flex flex-col items-center justify-center -translate-y-4">
                  <VoiceMicButton
                    onClick={() => router.push("/voice")}
                    isActive={pathname === "/voice"}
                  />
                </div>
              );
            }

            return (
              <button
                key={tab.path}
                onClick={() => router.push(tab.path)}
                className="relative flex flex-col items-center justify-center min-w-[56px] py-1.5 rounded-xl transition-all cursor-pointer outline-none focus:outline-none"
              >
                {isActive && (
                  <motion.div
                    layoutId="active-nav-pill"
                    className="absolute inset-0 bg-indigo-50/50 dark:bg-indigo-950/30 rounded-xl"
                    transition={{ type: "spring", stiffness: 300, damping: 25 }}
                  />
                )}
                <Icon
                  size={18}
                  className={`relative z-10 mb-1 transition-all duration-200 ${
                    isActive
                      ? "text-[#4285F4]"
                      : "text-slate-400 dark:text-slate-500 hover:text-slate-500"
                  }`}
                />
                <span
                  className={`relative z-10 text-[9px] font-bold tracking-tight transition-colors ${
                    isActive ? "text-[#4285F4]" : "text-slate-400 dark:text-slate-500"
                  }`}
                >
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />
    </>
  );
}
