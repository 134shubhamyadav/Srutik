"use client";
import { motion } from "framer-motion";
import { useT } from "@/lib/i18n";

// Tactile Shopkeeper Button Component
export function Button({ children, variant = "primary", className = "", onClick, disabled, size = "md", type = "button" }) {
  const variants = {
    primary: "bg-[#1579E6] hover:bg-[#0D3E7C] text-white border border-[#0D3E7C]/80",
    secondary: "bg-white border border-[#D9E9F7] text-[#0A1F44] hover:bg-[#EAF6FF] hover:border-[#B9DEFF]",
    ghost: "text-[#4D627A] hover:bg-[#EAF6FF] hover:text-[#0A1F44]",
    danger: "bg-red-600 hover:bg-red-700 text-white border border-red-700",
    accent: "bg-[#1579E6] hover:bg-[#0D3E7C] text-white border border-[#0D3E7C]/80",
    success: "bg-[#2E5D2C] hover:bg-[#1B3B1A] text-white border border-[#1B3B1A]/80",
  };
  const sizes = {
    sm: "px-3.5 py-2 text-xs font-semibold rounded-xl min-h-[40px] whitespace-nowrap shrink-0",
    md: "px-4.5 py-2.5 text-sm font-semibold rounded-xl min-h-[44px] whitespace-nowrap shrink-0",
    lg: "px-6 py-3.5 text-sm font-semibold rounded-2xl min-h-[48px] whitespace-nowrap shrink-0",
  };
  return (
    <motion.button
      type={type}
      whileTap={disabled ? undefined : { scale: 0.98 }}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[#1579E6]/35 select-none ${variants[variant] || variants.primary} ${sizes[size] || sizes.md} ${disabled ? "opacity-40 cursor-not-allowed" : ""} ${className}`}
    >
      {children}
    </motion.button>
  );
}

// Single-Elevation Hairline Card
export function Card({ children, className = "", onClick, glass = false }) {
  return (
    <motion.div
      whileTap={onClick ? { scale: 0.99 } : undefined}
      onClick={onClick}
      className={`rounded-2xl transition-colors duration-150 ${
        glass
          ? "glass"
          : "bg-white border border-[#D9E9F7]"
      } ${onClick ? "cursor-pointer hover:border-[#B9DEFF]" : ""} ${className}`}
    >
      {children}
    </motion.div>
  );
}

// Baseline-Aligned Stats Card
export function StatsCard({ label, value, sub, icon, color = "blue", trend }) {
  const colors = {
    blue: "text-[#1579E6] bg-[#EAF6FF] border-[#B9DEFF]",
    orange: "text-[#4D627A] bg-[#EAF6FF]/60 border-[#D9E9F7]",
    slate: "text-[#4D627A] bg-[#F4F9FD] border-[#D9E9F7]",
    green: "text-[#2E5D2C] bg-[#F3FBE6] border-[#C7E9A5]",
    red: "text-red-700 bg-red-50 border-red-200",
    violet: "text-[#0D3E7C] bg-[#EAF6FF] border-[#B9DEFF]",
  };
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="h-full"
    >
      <Card className="p-4 h-full flex flex-col justify-between hover:border-slate-300">
        <div className="flex items-center justify-between gap-2">
          <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${colors[color] || colors.blue}`}>
            {icon}
          </div>
          {trend !== undefined && (
            <span
              className={`text-[11px] font-semibold tabular-nums whitespace-nowrap shrink-0 ${
                trend > 0 ? "text-emerald-700" : "text-red-600"
              }`}
            >
              {trend > 0 ? "+" : ""}{trend}%
            </span>
          )}
        </div>
        <div className="mt-3.5">
          <div className="text-2xl font-bold text-slate-900 font-display leading-none tracking-tight tabular-nums">
            {value}
          </div>
          <div className="text-xs font-medium text-slate-500 mt-1.5 leading-snug truncate">{label}</div>
          {sub && <div className="text-[11px] text-slate-400 mt-0.5 truncate">{sub}</div>}
        </div>
      </Card>
    </motion.div>
  );
}

// Quiet Unboxed / Hairline Status Label
export function RiskBadge({ level, label }) {
  const { t } = useT();
  const cfg = {
    high: {
      cls: "text-red-700 bg-red-50 border-red-200",
      label: t("riskFollowUp", "Follow up"),
    },
    medium: {
      cls: "text-amber-700 bg-amber-50 border-amber-200",
      label: t("riskWatch", "Watch"),
    },
    low: {
      cls: "text-[#2E5D2C] bg-[#F3FBE6] border-[#C7E9A5]",
      label: t("riskRegular", "Regular"),
    },
  };
  const item = cfg[level] || cfg.low;
  return (
    <span className={`inline-flex items-center text-[11px] font-semibold px-2 py-0.5 rounded-md border whitespace-nowrap shrink-0 ${item.cls}`}>
      {label || item.label}
    </span>
  );
}

// Rounded-Square Avatar
export function Avatar({ initials, color = "from-[#1579E6] to-[#0D3E7C]", size = "md" }) {
  const sizes = {
    sm: "w-8 h-8 text-xs rounded-lg",
    md: "w-10 h-10 text-sm rounded-xl",
    lg: "w-12 h-12 text-base rounded-2xl",
  };
  return (
    <div
      className={`bg-gradient-to-br ${color} flex items-center justify-center font-semibold text-white flex-shrink-0 select-none ${sizes[size] || sizes.md}`}
    >
      {initials}
    </div>
  );
}

// Calm Title-Case Section Header (no uppercase shouting)
export function SectionHeader({ title, action, actionLabel }) {
  const { t } = useT();
  return (
    <div className="flex items-center justify-between gap-3 mb-3">
      <h2 className="text-[13px] font-semibold text-slate-900 font-display tracking-tight">
        {title}
      </h2>
      {action && (
        <button
          onClick={action}
          className="text-xs font-semibold text-[#1579E6] hover:underline cursor-pointer whitespace-nowrap shrink-0 transition-colors"
        >
          {actionLabel || t("viewAll", "See all")}
        </button>
      )}
    </div>
  );
}

// Clean Page Header
export function PageHeader({ title, subtitle, back, action }) {
  const { t } = useT();
  return (
    <div className="flex items-center justify-between gap-3 mb-5">
      <div className="flex items-center gap-3 min-w-0">
        {back && (
          <button
            onClick={back}
            aria-label={t("back", "Go back")}
            className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center cursor-pointer hover:border-slate-300 transition-colors shrink-0"
          >
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="text-slate-700">
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
          </button>
        )}
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-slate-900 font-display tracking-tight leading-tight truncate">
            {title}
          </h1>
          {subtitle && (
            <p className="text-xs text-slate-500 mt-0.5 leading-snug line-clamp-2 sm:truncate">{subtitle}</p>
          )}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

// Spinner Loader
export function Loader() {
  return (
    <div className="flex items-center justify-center py-10">
      <div className="w-6 h-6 border-2 border-slate-200 border-t-[#1579E6] rounded-full animate-spin" />
    </div>
  );
}

// Flat Toggle Component
export function Toggle({ enabled, onChange }) {
  return (
    <button
      onClick={() => onChange(!enabled)}
      className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer shrink-0 ${
        enabled ? "bg-[#1579E6]" : "bg-slate-300"
      }`}
    >
      <motion.div
        animate={{ x: enabled ? 22 : 2 }}
        transition={{ type: "spring", stiffness: 500, damping: 30 }}
        className="w-5 h-5 bg-white rounded-full shadow-sm absolute top-0.5"
      />
    </button>
  );
}

// Clean Input Component
export function Input({ label, placeholder, value, onChange, type = "text", icon }) {
  return (
    <div className="mb-4">
      {label && (
        <label className="block text-xs font-semibold text-slate-600 mb-1.5">
          {label}
        </label>
      )}
      <div className="relative">
        {icon && (
          <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 flex items-center justify-center">
            {icon}
          </div>
        )}
        <input
          type={type}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          className={`w-full bg-slate-50 focus:bg-white border border-slate-200 rounded-xl py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1579E6] focus:ring-2 focus:ring-[#1579E6]/10 transition-all ${
            icon ? "pl-11 pr-4" : "px-4"
          }`}
        />
      </div>
    </div>
  );
}

// Subtle clean top ambient wash
export function FloatingBlobs() {
  return (
    <div className="fixed inset-x-0 top-0 h-44 pointer-events-none z-0 bg-gradient-to-b from-blue-50/45 via-slate-50/20 to-transparent" />
  );
}
