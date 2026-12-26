"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signInWithPopup, GoogleAuthProvider } from "firebase/auth";
import { getFirebaseAuth } from "@/lib/firebase";
import { useAuth } from "@/context/AuthContext";

export default function LoginPage() {
  const router = useRouter();
  const { loginWithFirebaseToken } = useAuth();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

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
      <button
        onClick={handleGoogleLogin}
        disabled={busy}
        className="px-6 py-3 bg-slate-900 text-white rounded-xl font-semibold text-sm flex items-center justify-center gap-2.5 cursor-pointer hover:bg-slate-800 disabled:opacity-50 transition-colors"
      >
        {busy ? "Signing in..." : "Continue with Google"}
      </button>
      {status && (
        <p className="text-xs font-semibold text-emerald-700">{status}</p>
      )}
      {error && (
        <p className="text-xs font-semibold text-rose-600 text-center max-w-xs">{error}</p>
      )}
    </div>
  );
}
