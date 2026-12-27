"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Globe } from "lucide-react";
import { signInWithPopup, GoogleAuthProvider } from "firebase/auth";
import { getFirebaseAuth } from "@/lib/firebase";
import { useAuth } from "@/context/AuthContext";
import { apiClient } from "@/lib/apiClient";
import { SUPPORTED_LANGUAGES, normalizeLangCode } from "@/lib/languages";

export default function LoginPage() {
  const router = useRouter();
  const { language: authLanguage, changeLanguage, loginWithFirebaseToken } = useAuth();
  const [selectedLang, setSelectedLang] = useState(() => normalizeLangCode(authLanguage || "en"));
  const hasPickedLangRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [wakingServer, setWakingServer] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (typeof apiClient.warmUpBackend === "function") {
      apiClient.warmUpBackend();
    } else {
      apiClient.ping();
    }
  }, []);

  useEffect(() => {
    if (!busy) {
      setWakingServer(false);
      return;
    }
    const timer = setTimeout(() => setWakingServer(true), 2_500);
    return () => clearTimeout(timer);
  }, [busy]);

  const handleLanguageChange = (nextCode) => {
    const norm = normalizeLangCode(nextCode);
    hasPickedLangRef.current = true;
    setSelectedLang(norm);
    if (typeof window !== "undefined") {
      localStorage.setItem("srutik_lang", norm);
    }
    if (changeLanguage) changeLanguage(norm);
  };

  const handleGoogleLogin = async () => {
    if (busy) return;
    setError("");
    setStatus("");
    setBusy(true);
    try {
      const firebaseAuth = await getFirebaseAuth();
      if (!firebaseAuth) {
        setError("Google sign-in is not configured here. Please sign in from the home screen.");
        return;
      }
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });

      const result = await signInWithPopup(firebaseAuth, provider);
      const idToken = await result.user.getIdToken();
      const profile = await loginWithFirebaseToken(idToken);
      if (hasPickedLangRef.current) {
        const resolvedLang = normalizeLangCode(selectedLang);
        try {
          const res = await apiClient.completeOnboarding({ language: resolvedLang });
          if (typeof window !== "undefined") {
            localStorage.setItem("srutik_lang", resolvedLang);
            if (res?.success && res.data?.user) {
              localStorage.setItem("merchant_profile", JSON.stringify(res.data.user));
            }
            if (res?.success && res.data?.token) {
              localStorage.setItem("srutik_token", res.data.token);
            }
          }
          if (changeLanguage) await changeLanguage(resolvedLang);
        } catch {
          // Keep local preference if server sync fails
        }
      }
      setStatus(`Welcome ${result.user.displayName || profile?.name || "Merchant"}`);
      router.replace(profile?.onboardingIncomplete ? "/" : "/dashboard");
    } catch (err) {
      setError(err?.message || "Could not complete Google sign-in. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-screen gap-4 px-4 bg-[#F6F8FB]">
      <div className="w-full max-w-xs flex items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-3.5 py-2.5">
        <label htmlFor="simple-login-lang" className="text-xs font-bold text-slate-600 flex items-center gap-1.5 shrink-0">
          <Globe size={14} className="text-[#1D4ED8]" />
          Language
        </label>
        <div className="relative flex-1 max-w-[170px]">
          <select
            id="simple-login-lang"
            value={selectedLang}
            onChange={(e) => handleLanguageChange(e.target.value)}
            className="w-full appearance-none bg-slate-50 border border-slate-200 rounded-lg py-1.5 pl-2.5 pr-7 text-xs font-bold text-slate-900 focus:outline-none focus:border-[#1D4ED8] cursor-pointer"
          >
            {SUPPORTED_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.nativeLabel === lang.label
                  ? lang.label
                  : `${lang.nativeLabel} (${lang.label})`}
              </option>
            ))}
          </select>
          <ChevronDown size={13} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-slate-500" />
        </div>
      </div>

      <button
        onClick={handleGoogleLogin}
        disabled={busy}
        className="w-full max-w-xs px-6 py-3 bg-slate-900 text-white rounded-xl font-semibold text-sm flex items-center justify-center gap-2.5 cursor-pointer hover:bg-slate-800 disabled:opacity-50 transition-colors"
      >
        {busy ? (wakingServer ? "Waking up server..." : "Signing in...") : "Continue with Google"}
      </button>
      {wakingServer && (
        <p className="text-[11px] font-medium text-slate-500 text-center max-w-xs">
          Connecting to server (first request after idle may take a few seconds)...
        </p>
      )}
      {status && (
        <p className="text-xs font-semibold text-emerald-700">{status}</p>
      )}
      {error && (
        <p className="text-xs font-semibold text-rose-600 text-center max-w-xs">{error}</p>
      )}
    </div>
  );
}
