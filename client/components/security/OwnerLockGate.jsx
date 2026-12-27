"use client";

import { useState, useEffect } from "react";
import { Lock, Fingerprint, Delete, ShieldCheck, ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { getOwnerUnlockToken } from "@/lib/apiClient";
import { useT } from "@/lib/i18n";

export default function OwnerLockGate({ title, subtitle, children }) {
  const router = useRouter();
  const { t } = useT();
  const { ownerLock, ownerUnlocked, unlockOwnerWithPin, unlockOwnerWithBiometric, activeStaff } = useAuth();
  const resolvedTitle = title || t("ownerDeskLocked", "Owner Desk Locked");
  const resolvedSubtitle = subtitle || t("ownerDeskLockSub", "Enter your Owner PIN or use Fingerprint / Face ID to view private shop numbers.");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const shouldLock = Boolean(ownerLock?.enabled && (!ownerUnlocked || activeStaff?.role === "munim"));

  useEffect(() => {
    if (!shouldLock) {
      setPin("");
      setError("");
    }
  }, [shouldLock]);

  const submitPin = async (value) => {
    if (value.length < 4 || busy) return;
    setBusy(true);
    setError("");
    try {
      await unlockOwnerWithPin(value);
      setPin("");
    } catch (err) {
      setError(err?.message || t("incorrectPin", "Incorrect Owner PIN."));
      setPin("");
    } finally {
      setBusy(false);
    }
  };

  const handleDigit = (d) => {
    if (busy || pin.length >= 6) return;
    setError("");
    const next = pin + d;
    setPin(next);
  };

  const handleBiometric = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await unlockOwnerWithBiometric();
      if (ownerLock?.enabled && !getOwnerUnlockToken()) {
        setError(t("biometricPinPrompt", "Device biometric confirmed — enter your Owner PIN once to verify your session."));
      }
    } catch (err) {
      setError(err?.message || t("biometricFailed", "Biometric check failed. Use your PIN instead."));
    } finally {
      setBusy(false);
    }
  };

  if (!shouldLock) return children;

  return (
    <div className="min-h-screen bg-[#F6F8FB] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm bg-white border border-slate-200 rounded-3xl shadow-sm p-6 space-y-5">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => router.push("/dashboard")}
            className="w-9 h-9 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-600 cursor-pointer"
            aria-label={t("backToHome", "Back to Home")}
          >
            <ArrowLeft size={16} />
          </button>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#1D4ED8] bg-blue-50 px-2.5 py-1 rounded-full">
            <ShieldCheck size={13} /> {t("ownerModeBadge", "Owner Desk")}
          </span>
        </div>

        <div className="text-center space-y-1.5">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#1D4ED8]/10 text-[#1D4ED8] flex items-center justify-center">
            <Lock size={26} />
          </div>
          <h1 className="text-lg font-bold text-slate-900 font-display">{resolvedTitle}</h1>
          <p className="text-xs text-slate-500 leading-relaxed">{resolvedSubtitle}</p>
        </div>

        <div className="flex items-center justify-center gap-2.5 py-1">
          {[0, 1, 2, 3, 4, 5].map((idx) => (
            <span
              key={idx}
              className={`w-3.5 h-3.5 rounded-full transition-colors ${
                idx < pin.length ? "bg-[#1D4ED8]" : idx < 4 ? "bg-slate-200" : "bg-slate-100"
              }`}
            />
          ))}
        </div>

        {error && (
          <p className="text-center text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-100 rounded-xl px-3 py-2">
            {error}
          </p>
        )}

        <div className="grid grid-cols-3 gap-2.5">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
            <button
              key={d}
              type="button"
              disabled={busy}
              onClick={() => handleDigit(d)}
              className="h-12 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-lg font-bold text-slate-900 tabular-nums cursor-pointer transition-colors"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            disabled={busy || !ownerLock?.biometricEnabled}
            onClick={handleBiometric}
            aria-label="Unlock with biometrics"
            className="h-12 rounded-xl bg-blue-50 hover:bg-blue-100 disabled:opacity-35 border border-blue-200 text-[#1D4ED8] flex items-center justify-center cursor-pointer"
          >
            <Fingerprint size={20} />
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => handleDigit("0")}
            className="h-12 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-lg font-bold text-slate-900 tabular-nums cursor-pointer transition-colors"
          >
            0
          </button>
          <button
            type="button"
            disabled={busy || pin.length === 0}
            onClick={() => setPin((p) => p.slice(0, -1))}
            aria-label="Backspace"
            className="h-12 rounded-xl bg-slate-50 hover:bg-slate-100 disabled:opacity-40 border border-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
          >
            <Delete size={18} />
          </button>
        </div>

        <button
          type="button"
          disabled={busy || pin.length < 4}
          onClick={() => submitPin(pin)}
          className="w-full py-3 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
        >
          {busy ? t("checkingLabel", "Checking…") : t("unlockOwnerDesk", "Unlock Owner Desk")}
        </button>
      </div>
    </div>
  );
}
