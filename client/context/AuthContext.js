"use client";

/**
 * AuthContext.js
 * Unified React Context and Session Provider for Srutik.
 * Orchestrates Firebase authentication states, secure JWT validation,
 * routing protections, and persistent storage synchronization.
 */

"use strict";

import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { useRouter, usePathname } from "next/navigation";
import { apiClient, clearApiCache, setOwnerUnlockToken } from "@/lib/apiClient";
import { normalizeLangCode } from "@/lib/languages";
import { verifyOwnerBiometric } from "@/lib/ownerLock";

const AuthContext = createContext(null);
const OWNER_IDLE_LOCK_MS = 5 * 60 * 1000;

function decodeJwtClaims(jwtToken) {
  try {
    if (!jwtToken || typeof jwtToken !== "string") return null;
    const parts = jwtToken.split(".");
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const decoded = JSON.parse(atob(padded));
    if (!decoded || !decoded.id) return null;
    if (decoded.exp && decoded.exp * 1000 <= Date.now()) return null;
    return {
      _id: decoded.id,
      id: decoded.id,
      firebaseUid: decoded.firebaseUid || null,
      name: decoded.name || "Merchant",
      email: decoded.email || null,
      phone: decoded.phone || null,
      shopName: decoded.shopName || "Srutik Store",
      businessType: decoded.businessType || null,
      businessCategory: decoded.businessCategory || null,
      businessSubcategory: decoded.businessSubcategory || null,
      language: decoded.language || "en",
      upiId: decoded.upiId || null,
      role: decoded.role || "owner",
      onboardingIncomplete: Boolean(decoded.onboardingIncomplete),
    };
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);
  const [language, setLanguage] = useState("en");
  const [activeStaff, setActiveStaff] = useState({ name: "Owner Desk", role: "owner" });

  // Multi-Shop / Branch Switcher state
  const [branches, setBranches] = useState([]);
  const [combinedBranchStats, setCombinedBranchStats] = useState(null);
  const [activeBranchId, setActiveBranchId] = useState("all");

  // Owner Desk App-Lock state (unlocked flag stays strictly in React memory)
  const [ownerLock, setOwnerLock] = useState({
    hasPin: false,
    enabled: false,
    biometricEnabled: false,
    credentialId: null,
  });
  const [ownerUnlocked, setOwnerUnlocked] = useState(false);

  // 0. Guard against stale Service Worker / JS chunk mismatches after app updates
  useEffect(() => {
    if (typeof window === "undefined") return;

    if (process.env.NODE_ENV !== "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .catch(() => {});
      if ("caches" in window) {
        caches
          .keys()
          .then((keys) =>
            Promise.all(
              keys
                .filter((k) => k.includes("workbox") || k.includes("next-") || k.includes("pages"))
                .map((k) => caches.delete(k))
            )
          )
          .catch(() => {});
      }
    }

    const handleStaleChunk = (reason) => {
      const msg = String(reason?.message || reason?.reason?.message || reason || "");
      const isChunkErr =
        /ChunkLoadError|Loading chunk [\d]+ failed|Failed to fetch dynamically imported module|Importing a module script failed/i.test(
          msg
        );
      if (!isChunkErr) return;
      try {
        const last = Number(sessionStorage.getItem("srutik_chunk_reload_ts") || 0);
        if (Date.now() - last < 30_000) return;
        sessionStorage.setItem("srutik_chunk_reload_ts", String(Date.now()));
      } catch {
        // proceed with reload even if sessionStorage is restricted
      }
      if ("caches" in window) {
        caches
          .keys()
          .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
          .catch(() => {})
          .finally(() => window.location.reload());
      } else {
        window.location.reload();
      }
    };

    const onError = (evt) => handleStaleChunk(evt?.error || evt?.message);
    const onRejection = (evt) => handleStaleChunk(evt?.reason);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  // 1. Session Restoration on Boot (non-blocking when cached session exists)
  useEffect(() => {
    let cancelled = false;

    async function restoreSession() {
      if (typeof window === "undefined") return;

      // Default to light mode (dark mode disabled for now)
      document.documentElement.classList.remove("dark");
      document.body.classList.remove("dark-theme");
      localStorage.setItem("theme", "light");

      const savedLang = localStorage.getItem("srutik_lang");
      if (savedLang) {
        setLanguage(normalizeLangCode(savedLang));
      }

      try {
        const savedStaff = localStorage.getItem("srutik_active_staff");
        if (savedStaff) setActiveStaff(JSON.parse(savedStaff));
      } catch {
        // ignore invalid local staff snapshot
      }

      const savedBranch = localStorage.getItem("srutik_active_branch_id");
      if (savedBranch) {
        setActiveBranchId(savedBranch);
      }

      const savedToken = localStorage.getItem("srutik_token");

      if (savedToken) {
        setToken(savedToken);

        let restoredOptimistic = false;
        try {
          const cachedProfile = localStorage.getItem("merchant_profile");
          if (cachedProfile) {
            const parsed = JSON.parse(cachedProfile);
            if (parsed && (parsed._id || parsed.id || parsed.email || parsed.phone)) {
              setUser(parsed);
              restoredOptimistic = true;
              if (parsed.language) {
                const norm = normalizeLangCode(parsed.language);
                setLanguage(norm);
                localStorage.setItem("srutik_lang", norm);
              }
            }
          }
        } catch {
          // ignore corrupted cache
        }

        if (!restoredOptimistic) {
          const fallbackClaims = decodeJwtClaims(savedToken);
          if (fallbackClaims) {
            setUser(fallbackClaims);
            restoredOptimistic = true;
            if (fallbackClaims.language) {
              const norm = normalizeLangCode(fallbackClaims.language);
              setLanguage(norm);
              localStorage.setItem("srutik_lang", norm);
            }
          }
        }

        // Unblock the UI immediately whenever we have a valid cached session,
        // and revalidate /api/auth/me in the background so cold starts or app updates
        // never lock the dashboard behind an invisible loading spinner.
        if (restoredOptimistic) {
          setLoading(false);
        }

        let shouldRevalidateLater = false;
        try {
          const response = await apiClient.getMe();
          if (cancelled) return;
          if (response?.success && response?.data?.user) {
            const loadedUser = response.data.user;
            setUser(loadedUser);
            localStorage.setItem("merchant_profile", JSON.stringify(loadedUser));
            if (loadedUser.language) {
              const norm = normalizeLangCode(loadedUser.language);
              setLanguage(norm);
              localStorage.setItem("srutik_lang", norm);
            }
            if (loadedUser.activeActor || loadedUser.activeStaffName || loadedUser.role) {
              const staffObj = {
                name:
                  loadedUser.activeActor ||
                  loadedUser.activeStaffName ||
                  (loadedUser.role === "munim" ? "Counter Staff" : "Owner Desk"),
                role: loadedUser.role || "owner",
              };
              setActiveStaff(staffObj);
              localStorage.setItem("srutik_active_staff", JSON.stringify(staffObj));
            }
          }
        } catch (err) {
          if (cancelled) return;
          // ONLY clear session when the server explicitly rejects the token (HTTP 401).
          // Transient errors (HTTP 502/503/504, timeouts, cold starts, offline) during
          // updates or redeploys must NOT log the merchant out.
          if (err?.status === 401) {
            clearSession();
          } else {
            shouldRevalidateLater = true;
          }
        }
        if (shouldRevalidateLater && !cancelled) {
          window.dispatchEvent(new CustomEvent("srutik:session-pending-retry"));
        }
      }
      if (!cancelled) {
        setLoading(false);
      }
    }
    restoreSession();
    return () => {
      cancelled = true;
    };
  }, []);

  // 1a. Automatically revalidate session when server recovers from a 502/503/offline boot
  useEffect(() => {
    if (typeof window === "undefined") return;
    let retryTimer = null;
    let cancelled = false;
    let attempt = 0;

    const revalidate = async () => {
      const savedToken = localStorage.getItem("srutik_token");
      if (!savedToken || cancelled) return;
      try {
        const res = await apiClient.getMe();
        if (res?.success && res.data?.user && !cancelled) {
          const loadedUser = res.data.user;
          setUser(loadedUser);
          localStorage.setItem("merchant_profile", JSON.stringify(loadedUser));
          attempt = 0;
        }
      } catch (err) {
        if (err?.status === 401) {
          clearSession();
          return;
        }
        attempt += 1;
        if (attempt <= 4 && !cancelled) {
          retryTimer = setTimeout(revalidate, Math.min(3000 * attempt, 12000));
        }
      }
    };

    const onPendingRetry = () => {
      if (retryTimer) clearTimeout(retryTimer);
      attempt = 0;
      retryTimer = setTimeout(revalidate, 3000);
    };
    const onOnline = () => {
      attempt = 0;
      revalidate();
    };

    window.addEventListener("srutik:session-pending-retry", onPendingRetry);
    window.addEventListener("online", onOnline);
    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      window.removeEventListener("srutik:session-pending-retry", onPendingRetry);
      window.removeEventListener("online", onOnline);
    };
  }, []);

  // 1b. Handle mid-session 401 expiration and 403 OWNER_LOCKED cleanly
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onUnauthorized = () => {
      clearSession();
    };
    const onOwnerLocked = () => {
      setOwnerUnlockToken(null);
      setOwnerUnlocked(false);
    };
    window.addEventListener("srutik:unauthorized", onUnauthorized);
    window.addEventListener("srutik:owner-locked", onOwnerLocked);
    return () => {
      window.removeEventListener("srutik:unauthorized", onUnauthorized);
      window.removeEventListener("srutik:owner-locked", onOwnerLocked);
    };
  }, []);

  // 1c. Keep <html lang="..."> aligned with the active merchant language
  useEffect(() => {
    if (typeof document === "undefined") return;
    const norm = normalizeLangCode(language);
    document.documentElement.lang = norm === "bho" ? "bho" : norm;
  }, [language]);

  // 2. Protected Route Redirect Guards
  useEffect(() => {
    if (loading) return;

    const publicRoutes = ["/", "/login", "/terms", "/privacy"];
    const legalRoutes = ["/terms", "/privacy"];
    const isPassbook = typeof pathname === "string" && pathname.startsWith("/passbook/");
    const isLegal = legalRoutes.includes(pathname);
    const isPublic = publicRoutes.includes(pathname) || isPassbook;
    const needsSetup = Boolean(user && (user.onboardingIncomplete || (!user.phone && user.email)));

    if (!user && !isPublic) {
      router.replace("/");
    } else if (user && needsSetup && !isPublic) {
      router.replace("/");
    } else if (user && isPublic && !isPassbook && !isLegal && !needsSetup) {
      router.replace("/dashboard");
    }
  }, [user, loading, pathname, router]);

  const clearSession = useCallback(() => {
    if (typeof window !== "undefined") {
      localStorage.removeItem("srutik_token");
      localStorage.removeItem("merchant_profile");
      localStorage.removeItem("is_authenticated");
      localStorage.removeItem("srutik_active_staff");
      localStorage.removeItem("srutik_active_branch_id");
      try {
        for (let i = localStorage.length - 1; i >= 0; i -= 1) {
          const k = localStorage.key(i);
          if (k && k.startsWith("srutik_dashboard_cache_")) {
            localStorage.removeItem(k);
          }
        }
      } catch {
        // ignore storage errors
      }
    }
    setOwnerUnlockToken(null);
    clearApiCache();
    setUser(null);
    setToken(null);
    setActiveStaff({ name: "Owner Desk", role: "owner" });
    setBranches([]);
    setCombinedBranchStats(null);
    setActiveBranchId("all");
    setOwnerLock({ hasPin: false, enabled: false, biometricEnabled: false, credentialId: null });
    setOwnerUnlocked(false);
  }, []);

  const refreshBranches = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiClient.getBranches();
      if (res?.success && res.data) {
        const list = Array.isArray(res.data.branches) ? res.data.branches : [];
        setBranches(list);
        setCombinedBranchStats(res.data.combined || null);
        // Ensure active branch still exists
        setActiveBranchId((curr) => {
          if (curr === "all" || curr === "main") return curr;
          return list.some((b) => b._id === curr) ? curr : "all";
        });
      }
    } catch {
      // leave previous branch state intact offline
    }
  }, [user]);

  const switchBranch = useCallback((nextId) => {
    const clean = nextId || "all";
    setActiveBranchId(clean);
    if (typeof window !== "undefined") {
      localStorage.setItem("srutik_active_branch_id", clean);
    }
    clearApiCache();
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("srutik:branch-changed", { detail: { branchId: clean } }));
      window.dispatchEvent(new CustomEvent("srutik:ledger-updated"));
    }
  }, []);

  const refreshOwnerLock = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiClient.getOwnerLockStatus();
      if (res?.success && res.data) {
        setOwnerLock({
          hasPin: Boolean(res.data.hasPin),
          enabled: Boolean(res.data.enabled),
          biometricEnabled: Boolean(res.data.biometricEnabled),
          credentialId: res.data.credentialId || null,
        });
        if (!res.data.enabled) setOwnerUnlocked(true);
      }
    } catch {
      // keep existing lock state
    }
  }, [user]);

  const unlockOwnerWithPin = useCallback(async (pin) => {
    const res = await apiClient.verifyOwnerLock(pin);
    if (res?.success && res.data?.verified) {
      if (res.data.ownerUnlockToken) {
        setOwnerUnlockToken(res.data.ownerUnlockToken);
      }
      setOwnerUnlocked(true);
      return true;
    }
    throw new Error(res?.message || "Incorrect Owner PIN.");
  }, []);

  const unlockOwnerWithBiometric = useCallback(async () => {
    const verified = await verifyOwnerBiometric(ownerLock.credentialId);
    if (verified) {
      setOwnerUnlocked(true);
      return true;
    }
    throw new Error("Biometric verification failed.");
  }, [ownerLock.credentialId]);

  const lockOwnerDesk = useCallback(() => {
    setOwnerUnlockToken(null);
    if (ownerLock.enabled) {
      setOwnerUnlocked(false);
    }
  }, [ownerLock.enabled]);

  // Hydrate branches & owner-lock status when user signs in
  useEffect(() => {
    if (loading || !user) return;
    refreshBranches();
    refreshOwnerLock();
  }, [loading, user?.id, user?._id]);

  // Auto-lock Owner Desk after 5 minutes of inactivity when lock is enabled
  useEffect(() => {
    if (!ownerLock.enabled || !ownerUnlocked || typeof window === "undefined") return;
    let timer = setTimeout(() => {
      setOwnerUnlockToken(null);
      setOwnerUnlocked(false);
    }, OWNER_IDLE_LOCK_MS);
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        setOwnerUnlockToken(null);
        setOwnerUnlocked(false);
      }, OWNER_IDLE_LOCK_MS);
    };
    const events = ["pointerdown", "keydown", "touchstart"];
    events.forEach((ev) => window.addEventListener(ev, reset, { passive: true }));
    return () => {
      clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, reset));
    };
  }, [ownerLock.enabled, ownerUnlocked]);

  const activeBranch =
    activeBranchId === "all"
      ? { _id: "all", name: "All Shops", isCombined: true }
      : branches.find((b) => b._id === activeBranchId) || branches[0] || { _id: "main", name: user?.shopName || "Main Shop" };

  const changeLanguage = useCallback(
    async (nextCode) => {
      const norm = normalizeLangCode(nextCode);
      setLanguage(norm);
      if (typeof window !== "undefined") {
        localStorage.setItem("srutik_lang", norm);
      }
      if (user) {
        setUser((prev) => (prev ? { ...prev, language: norm } : prev));
        try {
          const res = await apiClient.completeOnboarding({ language: norm });
          if (res?.success && res.data?.user) {
            setUser(res.data.user);
            if (res.data.token) {
              localStorage.setItem("srutik_token", res.data.token);
              setToken(res.data.token);
            }
          }
        } catch {
          // Local preference remains active even when offline
        }
      }
    },
    [user]
  );

  const loginWithFirebaseToken = async (idToken) => {
    try {
      const response = await apiClient.verifyToken(idToken);
      if (response.success && response.data) {
        const { token: sessionToken, user: profile } = response.data;
        if (sessionToken) {
          localStorage.setItem("srutik_token", sessionToken);
          setToken(sessionToken);
        }
        localStorage.setItem("merchant_profile", JSON.stringify(profile));
        localStorage.setItem("is_authenticated", "true");
        if (profile.language) {
          const norm = normalizeLangCode(profile.language);
          setLanguage(norm);
          localStorage.setItem("srutik_lang", norm);
        }
        setUser(profile);
        return profile;
      }
      throw new Error(response.message || "Token verification rejected");
    } catch (err) {
      if (err?.status === 401 || err?.status === 403) {
        clearSession();
      }
      throw err;
    }
  };

  const completeMerchantOnboarding = async (profileData) => {
    try {
      setLoading(true);
      const response = await apiClient.completeOnboarding(profileData);
      if (response.success && response.data.user) {
        const updatedUser = response.data.user;
        if (response.data.token) {
          localStorage.setItem("srutik_token", response.data.token);
          setToken(response.data.token);
        }
        if (updatedUser.language) {
          const norm = normalizeLangCode(updatedUser.language);
          setLanguage(norm);
          localStorage.setItem("srutik_lang", norm);
        }
        localStorage.setItem("merchant_profile", JSON.stringify(updatedUser));
        setUser(updatedUser);
        setLoading(false);
        return updatedUser;
      }
      throw new Error(response.message || "Failed to save customization details");
    } catch (err) {
      setLoading(false);
      throw err;
    }
  };

  const switchStaffRole = async (staffObj, pin) => {
    const role = staffObj?.role === "munim" ? "munim" : "owner";
    const staffId = staffObj?._id || staffObj?.id || null;
    if (typeof apiClient.switchActor === "function" && user) {
      const res = await apiClient.switchActor({
        staffId: staffId === "owner" ? null : staffId,
        role,
        pin,
      });
      if (!res?.success) {
        throw new Error(res?.message || "Could not switch counter role");
      }
      if (res.data?.token) {
        localStorage.setItem("srutik_token", res.data.token);
        setToken(res.data.token);
      }
      const actorPayload = res.data?.activeStaff || res.data?.actor;
      const next = {
        name: actorPayload?.name || staffObj?.name || (role === "munim" ? "Counter Staff" : "Owner Desk"),
        role: actorPayload?.role || role,
      };
      setActiveStaff(next);
      localStorage.setItem("srutik_active_staff", JSON.stringify(next));
      return next;
    }
    const next = staffObj?.name
      ? { name: staffObj.name, role }
      : { name: "Owner Desk", role: "owner" };
    setActiveStaff(next);
    if (typeof window !== "undefined") {
      localStorage.setItem("srutik_active_staff", JSON.stringify(next));
    }
    return next;
  };

  const logout = async () => {
    clearSession();
    try {
      if (typeof apiClient.logout === "function") {
        await apiClient.logout();
      }
    } catch {
      // proceed even if logout request fails
    }
    router.replace("/");
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        language,
        changeLanguage,
        activeStaff,
        switchStaffRole,
        branches,
        combinedBranchStats,
        activeBranchId,
        activeBranch,
        switchBranch,
        refreshBranches,
        ownerLock,
        ownerUnlocked,
        refreshOwnerLock,
        unlockOwnerWithPin,
        unlockOwnerWithBiometric,
        lockOwnerDesk,
        loginWithFirebaseToken,
        completeMerchantOnboarding,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be called inside an AuthProvider");
  }
  return context;
}
