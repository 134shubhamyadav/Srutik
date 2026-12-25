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
import { apiClient } from "@/lib/apiClient";
import { normalizeLangCode } from "@/lib/languages";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);
  const [language, setLanguage] = useState("en");
  const [activeStaff, setActiveStaff] = useState({ name: "Owner Desk", role: "owner" });

  // 1. Session Restoration on Boot
  useEffect(() => {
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

      const legacyToken = localStorage.getItem("voicekhata_token");
      const savedToken = localStorage.getItem("srutik_token") || legacyToken;

      if (savedToken) {
        localStorage.setItem("srutik_token", savedToken);
        if (legacyToken) localStorage.removeItem("voicekhata_token");
        setToken(savedToken);

        // Pre-populate cached profile metadata for instant display,
        // while keeping loading=true until /api/auth/me confirms the token is valid.
        try {
          const cachedProfile = localStorage.getItem("merchant_profile");
          if (cachedProfile) {
            const parsed = JSON.parse(cachedProfile);
            if (parsed && (parsed._id || parsed.id || parsed.email || parsed.phone)) {
              setUser(parsed);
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

        try {
          const response = await apiClient.getMe();
          if (response.success && response.data.user) {
            const loadedUser = response.data.user;
            setUser(loadedUser);
            localStorage.setItem("merchant_profile", JSON.stringify(loadedUser));
            if (loadedUser.language) {
              const norm = normalizeLangCode(loadedUser.language);
              setLanguage(norm);
              localStorage.setItem("srutik_lang", norm);
            }
            if (loadedUser.activeStaffName || loadedUser.role) {
              const staffObj = {
                name: loadedUser.activeStaffName || (loadedUser.role === "munim" ? "Counter Staff" : "Owner Desk"),
                role: loadedUser.role || "owner",
              };
              setActiveStaff(staffObj);
              localStorage.setItem("srutik_active_staff", JSON.stringify(staffObj));
            }
          } else {
            throw new Error("Invalid session profile");
          }
        } catch (err) {
          // Clear session immediately when token is rejected/expired (e.g., server restart or logout elsewhere)
          clearSession();
        }
      }
      setLoading(false);
    }
    restoreSession();
  }, []);

  // 1b. Handle mid-session 401 expiration cleanly without console spam
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onUnauthorized = () => {
      clearSession();
    };
    window.addEventListener("srutik:unauthorized", onUnauthorized);
    return () => window.removeEventListener("srutik:unauthorized", onUnauthorized);
  }, []);

  // 2. Protected Route Redirect Guards
  useEffect(() => {
    if (loading) return;

    const publicRoutes = ["/", "/login", "/terms", "/privacy"];
    const isPassbook = typeof pathname === "string" && pathname.startsWith("/passbook/");
    const isPublic = publicRoutes.includes(pathname) || isPassbook;

    if (!user && !isPublic) {
      router.replace("/");
    } else if (user && user.onboardingIncomplete && !isPublic) {
      router.replace("/");
    } else if (user && isPublic && !isPassbook && !user.onboardingIncomplete) {
      router.replace("/dashboard");
    }
  }, [user, loading, pathname, router]);

  const clearSession = useCallback(() => {
    if (typeof window !== "undefined") {
      localStorage.removeItem("srutik_token");
      localStorage.removeItem("voicekhata_token");
      localStorage.removeItem("merchant_profile");
      localStorage.removeItem("is_authenticated");
      localStorage.removeItem("srutik_active_staff");
    }
    setUser(null);
    setToken(null);
    setActiveStaff({ name: "Owner Desk", role: "owner" });
  }, []);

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
      setLoading(true);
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
        setLoading(false);
        return profile;
      }
      throw new Error(response.message || "Token verification rejected");
    } catch (err) {
      clearSession();
      setLoading(false);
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
      const res = await apiClient.switchActor({ staffId, role, pin });
      if (!res?.success) {
        throw new Error(res?.message || "Could not switch counter role");
      }
      if (res.data?.token) {
        localStorage.setItem("srutik_token", res.data.token);
        setToken(res.data.token);
      }
      const next = {
        name: res.data?.actor?.name || staffObj?.name || (role === "munim" ? "Counter Staff" : "Owner Desk"),
        role: res.data?.actor?.role || role,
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
    try {
      if (typeof apiClient.logout === "function") {
        await apiClient.logout();
      }
    } catch {
      // proceed with clearing client session
    }
    clearSession();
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
