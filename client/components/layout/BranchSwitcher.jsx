"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Store, ChevronDown, Check, Layers, Plus } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useT } from "@/lib/i18n";

export default function BranchSwitcher({ compact = false, className = "" }) {
  const router = useRouter();
  const { t } = useT();
  const { branches, activeBranchId, activeBranch, switchBranch, combinedBranchStats } = useAuth();
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  if (!branches || branches.length === 0) return null;

  const isMulti = branches.length > 1;
  const label = activeBranchId === "all" ? (isMulti ? t("allShops", "All Shops") : branches[0]?.name || t("mainShop", "Main Shop")) : activeBranch?.name || t("mainShop", "Main Shop");

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-white hover:border-slate-300 transition-colors cursor-pointer ${
          compact ? "px-2.5 py-1.5 text-xs" : "w-full px-3 py-2 text-xs"
        }`}
      >
        <span className="flex items-center gap-2 min-w-0">
          {activeBranchId === "all" && isMulti ? (
            <Layers size={14} className="text-[#1D4ED8] shrink-0" />
          ) : (
            <Store size={14} className="text-[#1D4ED8] shrink-0" />
          )}
          <span className="font-bold text-slate-800 truncate">{label}</span>
        </span>
        <ChevronDown size={13} className={`text-slate-400 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="absolute left-0 right-0 sm:right-auto sm:w-64 mt-1.5 bg-white border border-slate-200 rounded-2xl shadow-xl z-[60] p-1.5 space-y-0.5">
          {isMulti && (
            <button
              type="button"
              onClick={() => {
                switchBranch("all");
                setOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-xs cursor-pointer transition-colors ${
                activeBranchId === "all" ? "bg-blue-50 text-[#1D4ED8]" : "hover:bg-slate-50 text-slate-700"
              }`}
            >
              <div className="min-w-0">
                <p className="font-bold flex items-center gap-1.5">
                  <Layers size={13} /> {t("allShopsCombined", "All Shops (Combined)")}
                </p>
                {combinedBranchStats && (
                  <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    {t("dueShort", "Due")}: ₹{Number(combinedBranchStats.receivable || 0).toLocaleString("en-IN")} · {t("todayShort", "Today")}: ₹
                    {Number((combinedBranchStats.todayCashIn || 0) + (combinedBranchStats.todayDigitalIn || 0)).toLocaleString("en-IN")}
                  </p>
                )}
              </div>
              {activeBranchId === "all" && <Check size={14} className="shrink-0" />}
            </button>
          )}

          {branches.map((b) => {
            const selected = activeBranchId === b._id || (!isMulti && activeBranchId === "all");
            return (
              <button
                key={b._id}
                type="button"
                onClick={() => {
                  switchBranch(b._id);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-xs cursor-pointer transition-colors ${
                  selected ? "bg-blue-50 text-[#1D4ED8]" : "hover:bg-slate-50 text-slate-700"
                }`}
              >
                <div className="min-w-0">
                  <p className="font-bold truncate">{b.name}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    {t("dueShort", "Due")}: ₹{Number(b.stats?.receivable || 0).toLocaleString("en-IN")}
                    {b.stats?.gallaClosed ? ` · ${t("gallaClosedTag", "Galla closed")}` : ""}
                  </p>
                </div>
                {selected && <Check size={14} className="shrink-0" />}
              </button>
            );
          })}

          <div className="pt-1 mt-1 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                router.push("/settings#branches");
              }}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:text-[#1D4ED8] cursor-pointer"
            >
              <Plus size={13} /> {t("manageBranches", "Manage Shops & Branches")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
