"use client";
import Image from "next/image";
import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import { ChevronRight, ChevronDown, Globe, Phone, Store, Check, AlertCircle } from "lucide-react";
import { signInWithPopup, signOut, GoogleAuthProvider, RecaptchaVerifier, signInWithPhoneNumber } from "firebase/auth";
import { getFirebaseAuth, isDemoAuthAllowed } from "@/lib/firebase";
import { useAuth } from "@/context/AuthContext";
import { apiClient } from "@/lib/apiClient";
import HeroGraphic from "@/components/HeroGraphic";
import { SUPPORTED_LANGUAGES, normalizeLangCode } from "@/lib/languages";

export default function OnboardingPage() {
  const router = useRouter();
  const { user, loading, language: authLanguage, changeLanguage, loginWithFirebaseToken, completeMerchantOnboarding, logout } = useAuth();

  const [step, setStep] = useState("auth-selector");
  const [mobileNumber, setMobileNumber] = useState("");
  const [otp, setOtp] = useState(["", "", "", "", "", ""]);
  const [otpError, setOtpError] = useState("");
  const [resendTimer, setResendTimer] = useState(30);
  const [loadingVerify, setLoadingVerify] = useState(false);
  const [loadingGoogle, setLoadingGoogle] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [wakingServer, setWakingServer] = useState(false);

  const [shopName, setShopName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [setupPhone, setSetupPhone] = useState("");
  const [businessType, setBusinessType] = useState("Kirana");
  const [language, setLanguage] = useState(() => normalizeLangCode(authLanguage || "en"));
  const [demoAllowedMode, setDemoAllowedMode] = useState(false);

  const otpRefs = [useRef(null), useRef(null), useRef(null), useRef(null), useRef(null), useRef(null)];
  const verifyingOtpRef = useRef(false);
  const verifiedPhoneCredRef = useRef(null);
  const hasPickedLanguageRef = useRef(false);
  const handlingAuthRef = useRef(false);

  const handleLanguageSelect = (nextCode) => {
    const norm = normalizeLangCode(nextCode);
    hasPickedLanguageRef.current = true;
    setLanguage(norm);
    if (typeof window !== "undefined") {
      localStorage.setItem("srutik_lang", norm);
    }
    if (changeLanguage) {
      changeLanguage(norm);
    }
  };

  useEffect(() => {
    if (!hasPickedLanguageRef.current && authLanguage) {
      setLanguage(normalizeLangCode(authLanguage));
    }
  }, [authLanguage]);

  useEffect(() => {
    if (typeof apiClient.warmUpBackend === "function") {
      apiClient.warmUpBackend();
    } else {
      apiClient.ping();
    }
    isDemoAuthAllowed()
      .then((allowed) => setDemoAllowedMode(Boolean(allowed)))
      .catch(() => setDemoAllowedMode(false));
  }, []);

  useEffect(() => {
    if (!loadingGoogle && !isVerifyingOtp) {
      setWakingServer(false);
      return;
    }
    const timer = setTimeout(() => setWakingServer(true), 2_500);
    return () => clearTimeout(timer);
  }, [loadingGoogle, isVerifyingOtp]);

  useEffect(() => {
    if (handlingAuthRef.current) return;
    if (user) {
      if (user.onboardingIncomplete || (!user.phone && user.email)) {
        setStep("merchant-setup");
        setOwnerName(user.name || "");
        setShopName(user.shopName || "");
        setBusinessType(user.businessType || "Kirana");
        setSetupPhone(user.phone ? String(user.phone).replace(/\D/g, "").slice(-10) : "");
        if (!hasPickedLanguageRef.current && user.language) {
          setLanguage(normalizeLangCode(user.language));
        }
      } else {
        window.location.href = "/dashboard";
      }
    }
  }, [user]);

  useEffect(() => {
    if (step === "otp-verify" && resendTimer > 0) {
      const t = setTimeout(() => setResendTimer(resendTimer - 1), 1000);
      return () => clearTimeout(t);
    }
  }, [step, resendTimer]);

  const handleOtpChange = async (index, value) => {
    const digitsOnly = String(value || "").replace(/\D/g, "");
    if (digitsOnly.length > 1) {
      const chars = digitsOnly.slice(0, 6).split("");
      const nextOtp = ["", "", "", "", "", ""];
      chars.forEach((ch, idx) => {
        nextOtp[idx] = ch;
      });
      setOtpError("");
      setOtp(nextOtp);
      const focusIdx = Math.min(chars.length, 5);
      otpRefs[focusIdx].current?.focus();
      if (nextOtp.every((val) => val !== "")) {
        handleVerifyOtp(nextOtp.join(""));
      }
      return;
    }
    if (value && !/^\d$/.test(value)) return;
    setOtpError("");
    const newOtp = [...otp];
    newOtp[index] = value;
    setOtp(newOtp);
    if (value && index < 5) otpRefs[index + 1].current?.focus();
    if (newOtp.every((val) => val !== "")) {
      handleVerifyOtp(newOtp.join(""));
    }
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === "Backspace" && !otp[index] && index > 0) {
      otpRefs[index - 1].current?.focus();
    }
  };

  const triggerGoogleAuth = async () => {
    if (loadingGoogle) return;
    try {
      setOtpError("");
      setLoadingGoogle(true);
      const firebaseAuth = await getFirebaseAuth();
      if (!firebaseAuth) {
        const demoAllowed = await isDemoAuthAllowed();
        setOtpError(
          demoAllowed
            ? "Use Instant Demo Store or demo mobile login below."
            : "Google sign-in is not configured yet. Please contact support."
        );
        return;
      }
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      const result = await signInWithPopup(firebaseAuth, provider);
      const idToken = await result.user.getIdToken();
      handlingAuthRef.current = true;
      const profile = await loginWithFirebaseToken(idToken);
      if (profile.onboardingIncomplete || (!profile.phone && profile.email)) {
        setOwnerName(profile.name || "Shop Owner");
        setShopName(profile.shopName || "");
        setBusinessType(profile.businessType || "Kirana");
        setSetupPhone(profile.phone ? String(profile.phone).replace(/\D/g, "").slice(-10) : "");
        if (!hasPickedLanguageRef.current && profile.language) {
          setLanguage(normalizeLangCode(profile.language));
        }
        setStep("merchant-setup");
      } else {
        if (hasPickedLanguageRef.current) {
          const resolvedLang = normalizeLangCode(language);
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
          } catch {
            // Keep local preference if server sync fails
          }
        }
        window.location.href = "/dashboard";
      }
    } catch (err) {
      if (err?.code === "auth/popup-closed-by-user" || err?.code === "auth/cancelled-popup-request") {
        setOtpError("Google sign-in was cancelled.");
      } else {
        setOtpError("Login failed: " + (err?.message || "Please try again."));
      }
    } finally {
      handlingAuthRef.current = false;
      setLoadingGoogle(false);
    }
  };

  const FIREBASE_TEST_NUMBERS =
    process.env.NODE_ENV !== "production"
      ? {
          "9876543210": "741852",
          "9988776655": "987654",
        }
      : {};

  const handleMobileSubmit = async (e) => {
    e.preventDefault();
    if (mobileNumber.length !== 10 || loadingVerify) return;
    setOtpError("");
    setLoadingVerify(true);
    verifiedPhoneCredRef.current = null;

    const demoAllowed = process.env.NODE_ENV !== "production" ? await isDemoAuthAllowed() : false;
    const DEMO_NUMBERS =
      process.env.NODE_ENV !== "production"
        ? ["9999999999", "8888888888", "1234567890", "1111111111", "0000000000"]
        : [];
    try {
      if (typeof window === "undefined") return;
      if (demoAllowed && DEMO_NUMBERS.includes(mobileNumber)) {
        window.confirmationResult = {
          confirm: async () => ({
            user: { getIdToken: async () => `demo-${mobileNumber}` },
          }),
        };
        setResendTimer(30);
        setOtp(["1", "2", "3", "4", "5", "6"]);
        setStep("otp-verify");
        setLoadingVerify(false);
        return;
      }

      const firebaseAuth = await getFirebaseAuth();
      if (!firebaseAuth) {
        if (demoAllowed && FIREBASE_TEST_NUMBERS[mobileNumber]) {
          window.confirmationResult = {
            confirm: async (code) => {
              if (code !== FIREBASE_TEST_NUMBERS[mobileNumber]) {
                const invalidErr = new Error("Invalid test OTP");
                invalidErr.code = "auth/invalid-verification-code";
                throw invalidErr;
              }
              return { user: { getIdToken: async () => `demo-${mobileNumber}` } };
            },
          };
          setResendTimer(30);
          setOtp(["", "", "", "", "", ""]);
          setStep("otp-verify");
          setLoadingVerify(false);
          return;
        }
        setOtpError(
          demoAllowed
            ? "Firebase sign-in is not configured in this environment. Use demo mode to explore."
            : "Mobile OTP authentication is not configured yet. Please contact support."
        );
        setLoadingVerify(false);
        return;
      }
      if (window.recaptchaVerifier) {
        try {
          window.recaptchaVerifier.clear();
        } catch {
          // ignore stale verifier cleanup error
        }
        window.recaptchaVerifier = null;
      }
      window.recaptchaVerifier = new RecaptchaVerifier(firebaseAuth, "recaptcha-container", { size: "invisible" });
      const confirmationResult = await signInWithPhoneNumber(firebaseAuth, `+91${mobileNumber}`, window.recaptchaVerifier);
      window.confirmationResult = confirmationResult;
      setResendTimer(30);
      setOtp(["", "", "", "", "", ""]);
      setStep("otp-verify");
    } catch (err) {
      setOtpError("Could not send OTP: " + (err?.message || "Please try again."));
    } finally {
      setLoadingVerify(false);
    }
  };

  const handleVerifyOtp = async (submittedOtp) => {
    if (verifyingOtpRef.current) return;
    const finalOtp = submittedOtp || otp.join("");
    if (finalOtp.length !== 6) return;
    verifyingOtpRef.current = true;
    setOtpError("");
    setIsVerifyingOtp(true);
    try {
      let idToken;
      const cachedCred = verifiedPhoneCredRef.current;
      if (cachedCred && cachedCred.phone === mobileNumber && cachedCred.otp === finalOtp) {
        idToken = await cachedCred.user.getIdToken();
      } else {
        if (!window.confirmationResult) throw new Error("OTP session expired. Please request a new OTP.");
        const credential = await window.confirmationResult.confirm(finalOtp);
        verifiedPhoneCredRef.current = { phone: mobileNumber, otp: finalOtp, user: credential.user };
        idToken = await credential.user.getIdToken();
      }

      handlingAuthRef.current = true;
      const profile = await loginWithFirebaseToken(idToken);
      if (profile.onboardingIncomplete || (!profile.phone && profile.email)) {
        setOwnerName(profile.name || "");
        setShopName(profile.shopName || "");
        setBusinessType(profile.businessType || "Kirana");
        setSetupPhone(profile.phone ? String(profile.phone).replace(/\D/g, "").slice(-10) : "");
        if (!hasPickedLanguageRef.current && profile.language) {
          setLanguage(normalizeLangCode(profile.language));
        }
        setStep("merchant-setup");
      } else {
        if (hasPickedLanguageRef.current) {
          const resolvedLang = normalizeLangCode(language);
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
          } catch {
            // Keep local preference if server sync fails
          }
        }
        window.location.href = "/dashboard";
      }
    } catch (err) {
      const code = err?.code || "";
      if (code === "auth/invalid-verification-code" || err?.message === "Invalid test OTP") {
        if (demoAllowedMode && FIREBASE_TEST_NUMBERS[mobileNumber] === finalOtp) {
          setOtpError(
            `OTP ${finalOtp} was rejected by Firebase. Ensure +91 ${mobileNumber} (code ${finalOtp}) is added in Firebase Console → Phone → Testing.`
          );
        } else {
          setOtpError("Invalid OTP code. Please check and try again.");
        }
      } else if (code === "auth/code-expired" || code === "auth/session-expired") {
        verifiedPhoneCredRef.current = null;
        setOtpError("OTP session expired. Please tap Resend Code.");
      } else if (code === "auth/too-many-requests") {
        setOtpError("Too many attempts. Please wait a minute and try again.");
      } else {
        setOtpError("Login failed: " + (err?.message || "Could not complete sign-in. Please try again."));
      }
    } finally {
      handlingAuthRef.current = false;
      verifyingOtpRef.current = false;
      setIsVerifyingOtp(false);
    }
  };

  const handleResendOtp = async () => {
    setOtpError("");
    setResendTimer(30);
    setOtp(["", "", "", "", "", ""]);
    verifiedPhoneCredRef.current = null;
    try {
      const firebaseAuth = await getFirebaseAuth();
      if (!firebaseAuth) {
        if (await isDemoAuthAllowed() && FIREBASE_TEST_NUMBERS[mobileNumber]) {
          window.confirmationResult = {
            confirm: async (code) => {
              if (code !== FIREBASE_TEST_NUMBERS[mobileNumber]) {
                const invalidErr = new Error("Invalid test OTP");
                invalidErr.code = "auth/invalid-verification-code";
                throw invalidErr;
              }
              return { user: { getIdToken: async () => `demo-${mobileNumber}` } };
            },
          };
          return;
        }
        setOtpError("Mobile OTP authentication is not configured yet. Please contact support.");
        return;
      }
      if (window.recaptchaVerifier) {
        try {
          window.recaptchaVerifier.clear();
        } catch {
          // ignore stale verifier cleanup error
        }
        window.recaptchaVerifier = null;
      }
      window.recaptchaVerifier = new RecaptchaVerifier(firebaseAuth, "recaptcha-container", { size: "invisible" });
      const confirmationResult = await signInWithPhoneNumber(firebaseAuth, `+91${mobileNumber}`, window.recaptchaVerifier);
      window.confirmationResult = confirmationResult;
    } catch (err) {
      setOtpError("Could not resend OTP: " + (err?.message || "Please try again."));
    }
  };

  const completeOnboarding = async () => {
    if (!shopName.trim()) return;
    if (!user?.phone && setupPhone.length !== 10) {
      setOtpError("Please enter a valid 10-digit mobile number.");
      return;
    }
    const resolvedLanguage = normalizeLangCode(language);
    try {
      setOtpError("");
      await completeMerchantOnboarding({
        name: ownerName.trim() || "Shop Owner",
        shopName: shopName.trim(),
        language: resolvedLanguage,
        businessType,
        ...(!user?.phone ? { phone: setupPhone } : {}),
      });
      window.location.href = "/dashboard";
    } catch (err) {
      setOtpError("Could not save shop details: " + err.message);
    }
  };

  const transitionConfig = {
    initial: { opacity: 0, y: 12 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -12 },
    transition: { duration: 0.2 },
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F8FB] text-slate-800 flex items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-[#1D4ED8] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs text-slate-500 font-semibold">Opening your shop khata...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-[100dvh] w-full bg-[#F6F8FB] text-slate-900 flex flex-col justify-between overflow-x-hidden">
      {(step === "mobile-input" || step === "otp-verify" || step === "merchant-setup") && (
        <div className="w-full max-w-md mx-auto relative mb-2 shrink-0 rounded-b-3xl overflow-hidden border-b border-slate-200 bg-white">
          <button
            type="button"
            onClick={async () => {
              setOtpError("");
              if (step === "merchant-setup") {
                try {
                  const fa = await getFirebaseAuth();
                  if (fa) await signOut(fa);
                } catch {
                  // ignore firebase signout error
                }
                await logout();
                setStep("auth-selector");
              } else if (step === "otp-verify") {
                setStep("mobile-input");
              } else if (step === "mobile-input") {
                setStep("auth-selector");
              }
            }}
            className="absolute top-4 left-4 z-20 p-2 bg-white/95 hover:bg-white rounded-full border border-slate-200 text-slate-800 cursor-pointer shadow-sm"
            aria-label="Go Back"
          >
            <ChevronRight className="rotate-180" size={20} />
          </button>
          <HeroGraphic />
        </div>
      )}

      <div className="relative z-10 flex-1 flex flex-col w-full max-w-md mx-auto px-5 py-6">
        <AnimatePresence mode="wait">
          {step === "auth-selector" && (
            <motion.div key="auth-selector" {...transitionConfig} className="flex-1 flex flex-col justify-between gap-5">
              <div className="relative flex-1 flex flex-col justify-between rounded-3xl overflow-hidden border border-slate-200 bg-white p-6 text-center shadow-sm">
                {/* Subtle 12-language brand watermark background */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none select-none absolute inset-0 z-0 overflow-hidden"
                >
                  {[
                    { text: "Srutik", top: "3%", left: "4%", rotate: "-8deg", size: "11px" },
                    { text: "श्रुतिक", top: "4%", left: "28%", rotate: "6deg", size: "11px" },
                    { text: "ଶ୍ରୁତିକ", top: "3%", left: "58%", rotate: "-6deg", size: "10.5px" },
                    { text: "শ্রুতিক", top: "5%", left: "82%", rotate: "9deg", size: "11px" },
                    { text: "શ્રુતિક", top: "16%", left: "2%", rotate: "10deg", size: "10.5px" },
                    { text: "శ్రుతిక్", top: "19%", left: "87%", rotate: "-10deg", size: "10.5px" },
                    { text: "ஸ்ருதிக்", top: "35%", left: "1%", rotate: "-7deg", size: "9.5px" },
                    { text: "ಶ್ರುತಿಕ್", top: "36%", left: "85%", rotate: "8deg", size: "10px" },
                    { text: "ਸ਼ਰੁਤਿਕ", top: "52%", left: "3%", rotate: "7deg", size: "10.5px" },
                    { text: "ശ്രുതിക്", top: "53%", left: "83%", rotate: "-9deg", size: "10px" },
                    { text: "श्रुतिक", top: "63%", left: "14%", rotate: "-6deg", size: "10.5px" },
                    { text: "Srutik", top: "64%", left: "73%", rotate: "7deg", size: "11px" },
                    { text: "ଶ୍ରୁତିକ", top: "73%", left: "3%", rotate: "-11deg", size: "10.5px" },
                    { text: "শ্রুতিক", top: "74%", left: "24%", rotate: "8deg", size: "10.5px" },
                    { text: "శ్రుతిక్", top: "72%", left: "66%", rotate: "-8deg", size: "10.5px" },
                    { text: "શ્રુતિક", top: "75%", left: "86%", rotate: "10deg", size: "10.5px" },
                    { text: "ಶ್ರುತಿಕ್", top: "86%", left: "5%", rotate: "6deg", size: "10px" },
                    { text: "ஸ்ருதிக்", top: "88%", left: "26%", rotate: "-7deg", size: "9.5px" },
                    { text: "Srutik", top: "90%", left: "48%", rotate: "5deg", size: "11px" },
                    { text: "ਸ਼ਰੁਤਿਕ", top: "88%", left: "67%", rotate: "9deg", size: "10px" },
                    { text: "ശ്രുതിക്", top: "87%", left: "84%", rotate: "-8deg", size: "9.5px" },
                    { text: "श्रुतिक", top: "94%", left: "13%", rotate: "-5deg", size: "10px" },
                    { text: "ଶ୍ରୁତିକ", top: "95%", left: "36%", rotate: "7deg", size: "10px" },
                    { text: "শ্রুতিক", top: "95%", left: "76%", rotate: "-6deg", size: "10px" },
                  ].map((item, idx) => (
                    <span
                      key={`${item.text}-${idx}`}
                      className="absolute font-medium text-slate-300/75 whitespace-nowrap tracking-wide"
                      style={{
                        top: item.top,
                        left: item.left,
                        fontSize: item.size,
                        transform: `rotate(${item.rotate})`,
                      }}
                    >
                      {item.text}
                    </span>
                  ))}
                  {/* Soft central wash so the headline stays crisp */}
                  <div className="absolute inset-x-8 bottom-6 h-32 rounded-full bg-white/75 blur-xl" />
                </div>

                <div className="relative z-10 w-full flex-1 min-h-[240px] sm:min-h-[280px] rounded-2xl overflow-hidden bg-gradient-to-br from-blue-50 to-amber-50 border border-slate-100 flex items-center justify-center">
                  <Image
                    src="/splash-graphic.webp"
                    alt="Srutik Digital Khata"
                    fill
                    priority
                    className="object-cover"
                  />
                </div>
                <div className="relative z-20 pt-3">
                  <div className="w-16 h-16 -mt-11 mb-2 mx-auto relative rounded-2xl bg-white border-2 border-slate-200 shadow-lg flex items-center justify-center p-2">
                    <img src="/logo.webp" alt="Srutik Logo" className="w-full h-full object-contain rounded-xl" />
                  </div>
                  <h1 className="text-3xl font-bold tracking-tight font-display text-slate-900">
                    Srutik
                  </h1>
                  <p className="text-sm font-bold text-[#1D4ED8] mt-1">
                    Bolke Rakho Dukaan ka Hisaab
                  </p>
                  <p className="text-xs text-slate-500 mt-1.5 max-w-xs mx-auto leading-relaxed">
                    Simple udhaar khata, daily galla &amp; WhatsApp reminders in 12 Indian languages.
                  </p>
                </div>
              </div>

              <div className="w-full shrink-0 space-y-3">
                {otpError && (
                  <div className="p-3 bg-red-50 text-red-700 text-xs rounded-xl font-medium border border-red-200 flex items-center gap-2">
                    <AlertCircle size={15} className="shrink-0" /> {otpError}
                  </div>
                )}

                <div className="flex items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl px-4 py-2.5">
                  <label htmlFor="login-language-select" className="text-xs font-bold text-slate-600 flex items-center gap-2 shrink-0">
                    <Globe size={15} className="text-[#1D4ED8]" />
                    Language
                  </label>
                  <div className="relative flex-1 max-w-[200px]">
                    <select
                      id="login-language-select"
                      value={language}
                      onChange={(e) => handleLanguageSelect(e.target.value)}
                      className="w-full appearance-none bg-slate-50 border border-slate-200 rounded-xl py-2 pl-3 pr-8 text-xs font-bold text-slate-900 focus:outline-none focus:border-[#1D4ED8] cursor-pointer"
                    >
                      {SUPPORTED_LANGUAGES.map((lang) => (
                        <option key={lang.code} value={lang.code}>
                          {lang.nativeLabel === lang.label
                            ? lang.label
                            : `${lang.nativeLabel} (${lang.label})`}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={14} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
                  </div>
                </div>

                <button
                  onClick={() => { setOtpError(""); setStep("mobile-input"); }}
                  className="w-full py-3.5 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-bold text-sm rounded-2xl flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Phone size={16} /> Login with Mobile Number
                </button>

                <button
                  onClick={triggerGoogleAuth}
                  disabled={loadingGoogle}
                  className="w-full py-3.5 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-700 border border-slate-200 font-bold text-sm rounded-2xl flex items-center justify-center gap-3 cursor-pointer transition-colors"
                >
                  <img src="https://www.svgrepo.com/show/475656/google-color.svg" alt="G" className="w-5 h-5" />
                  {loadingGoogle
                    ? wakingServer
                      ? "Waking up server..."
                      : "Signing in..."
                    : "Continue with Google"}
                </button>
                {wakingServer && (
                  <p className="text-[11px] font-medium text-slate-500 text-center">
                    Connecting to server (first request after idle may take a few seconds)...
                  </p>
                )}
              </div>
            </motion.div>
          )}

          {step === "mobile-input" && (
            <motion.div key="mobile-input" {...transitionConfig} className="flex-1 flex flex-col pt-2">
              <div className="mb-5">
                <h2 className="text-2xl font-bold font-display text-slate-900 mb-1.5">Enter Mobile Number</h2>
                <p className="text-xs text-slate-500">We will send a 6-digit code to open your shop khata.</p>
              </div>

              <div className="mb-4 p-3 bg-amber-50/90 border border-amber-200 rounded-xl text-xs text-amber-900 leading-relaxed">
                <span className="font-bold">Testing Note:</span> Mobile number OTP login is currently for testing purpose only. Live SMS OTP is coming soon.
              </div>

              {otpError && (
                <div className="mb-4 p-3 bg-red-50 text-red-700 text-xs rounded-xl font-medium border border-red-200 flex items-start gap-2">
                  <AlertCircle size={15} className="shrink-0 mt-0.5" />
                  <span>{otpError}</span>
                </div>
              )}

              <form onSubmit={handleMobileSubmit} className="space-y-5">
                <div>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 font-bold text-sm border-r border-slate-200 pr-3">+91</span>
                    <input
                      type="tel"
                      value={mobileNumber}
                      onChange={(e) => setMobileNumber(e.target.value.replace(/\D/g, "").slice(0, 10))}
                      placeholder="98765 43210"
                      className="w-full bg-white border border-slate-200 rounded-2xl py-4 pl-16 pr-4 text-base font-bold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                  {demoAllowedMode && (
                    <div className="mt-2.5 text-xs text-slate-500 bg-white p-3 rounded-xl border border-slate-200 space-y-2">
                      <p>
                        Firebase test numbers (click to fill):
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {Object.entries(FIREBASE_TEST_NUMBERS).map(([num, code]) => (
                          <button
                            key={num}
                            type="button"
                            onClick={() => { setOtpError(""); setMobileNumber(num); }}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-[#1D4ED8] text-slate-700 font-semibold transition-colors cursor-pointer"
                          >
                            +91 {num.slice(0, 5)} {num.slice(5)} <span className="text-slate-400 font-normal">(OTP: {code})</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={mobileNumber.length !== 10 || loadingVerify}
                  className="w-full py-3.5 bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold text-sm rounded-2xl flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  {loadingVerify ? "Sending..." : <>Send OTP <ChevronRight size={15} /></>}
                </button>
              </form>
            </motion.div>
          )}

          {step === "otp-verify" && (
            <motion.div key="otp-verify" {...transitionConfig} className="flex-1 flex flex-col pt-2">
              <div className="mb-6">
                <h2 className="text-2xl font-bold font-display text-slate-900 mb-1.5">Enter 6-Digit OTP</h2>
                <p className="text-sm text-slate-500">
                  Sent to <span className="font-bold text-slate-800">+91 {mobileNumber}</span>
                  <button onClick={() => setStep("mobile-input")} className="ml-2 text-[#1D4ED8] font-bold hover:underline cursor-pointer">Edit</button>
                </p>
              </div>

              {demoAllowedMode && FIREBASE_TEST_NUMBERS[mobileNumber] && (
                <div className="mb-4 p-3 bg-blue-50 text-blue-800 text-xs rounded-xl font-medium border border-blue-200 flex items-center justify-between gap-2">
                  <span>
                    Test OTP for +91 {mobileNumber}: <strong>{FIREBASE_TEST_NUMBERS[mobileNumber]}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setOtpError("");
                      setOtp(FIREBASE_TEST_NUMBERS[mobileNumber].split(""));
                    }}
                    className="px-2.5 py-1 bg-white border border-blue-200 rounded-lg text-[#1D4ED8] font-bold hover:bg-blue-100 cursor-pointer"
                  >
                    Fill OTP
                  </button>
                </div>
              )}

              {otpError && (
                <div className="mb-4 p-3 bg-red-50 text-red-700 text-xs rounded-xl font-medium border border-red-200 flex items-center gap-2">
                  <AlertCircle size={15} /> {otpError}
                </div>
              )}

              <div className="space-y-6">
                <div className="flex gap-2 justify-between">
                  {otp.map((digit, i) => (
                    <input
                      key={i}
                      ref={otpRefs[i]}
                      type="text"
                      maxLength="1"
                      value={digit}
                      onChange={(e) => handleOtpChange(i, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(i, e)}
                      className="w-12 h-14 bg-white border border-slate-200 focus:border-[#1D4ED8] rounded-xl text-center text-xl font-bold text-slate-900 focus:outline-none"
                    />
                  ))}
                </div>

                <div className="text-center">
                  {resendTimer > 0 ? (
                    <p className="text-xs text-slate-500 font-semibold">Resend OTP in {resendTimer}s</p>
                  ) : (
                    <button onClick={handleResendOtp} className="text-xs text-[#1D4ED8] font-bold cursor-pointer hover:underline">
                      Resend Code
                    </button>
                  )}
                </div>

                <button
                  onClick={() => handleVerifyOtp()}
                  disabled={otp.some((d) => d === "") || isVerifyingOtp}
                  className="w-full py-3.5 bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold text-sm rounded-2xl cursor-pointer transition-colors"
                >
                  {isVerifyingOtp ? (wakingServer ? "Waking up server..." : "Verifying...") : "Verify & Open Shop"}
                </button>
                {wakingServer && (
                  <p className="text-[11px] font-medium text-slate-500 text-center">
                    Connecting to server (first request after idle may take a few seconds)...
                  </p>
                )}
              </div>
            </motion.div>
          )}

          {step === "merchant-setup" && (
            <motion.div key="merchant-setup" {...transitionConfig} className="flex-1 flex flex-col pt-2 pb-4">
              <div className="mb-5">
                <div className="inline-flex items-center gap-1 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1 mb-2.5">
                  <Check size={12} className="text-emerald-700" />
                  <span className="text-[11px] text-emerald-700 font-bold">
                    {user?.phone ? "Mobile Verified" : "Google Verified"}
                  </span>
                </div>
                <h2 className="text-2xl font-bold font-display text-slate-900 mb-1">Set Up Your Shop</h2>
                <p className="text-xs text-slate-500">Pick your language so Srutik AI talks and writes in your local style.</p>
              </div>

              {otpError && (
                <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-semibold p-3 rounded-xl mb-4">
                  {otpError}
                </div>
              )}

              <div className="space-y-4 mb-6">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1.5">Your Name</label>
                  <input
                    type="text"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="e.g. Ramesh Gupta"
                    className="w-full bg-white border border-slate-200 rounded-xl py-3 px-4 text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>

                {!user?.phone && (
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1.5">Mobile Number</label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 font-bold text-xs border-r border-slate-200 pr-2.5">+91</span>
                      <input
                        type="tel"
                        value={setupPhone}
                        onChange={(e) => setSetupPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                        placeholder="98765 43210"
                        className="w-full bg-white border border-slate-200 rounded-xl py-3 pl-14 pr-4 text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1.5">Shop Name</label>
                  <div className="relative">
                    <Store size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={shopName}
                      onChange={(e) => setShopName(e.target.value)}
                      placeholder="e.g. Gupta Kirana Store"
                      className="w-full bg-white border border-slate-200 rounded-xl py-3 pl-10 pr-4 text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-2">Shop Type</label>
                  <div className="flex flex-wrap gap-2">
                    {["Kirana", "Medical", "Tea / Hotel", "Garments", "Dairy", "Other"].map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setBusinessType(type)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                          businessType === type
                            ? "bg-[#1D4ED8] border-[#1D4ED8] text-white"
                            : "bg-white border-slate-200 text-slate-600"
                        }`}
                      >
                        {type}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="setup-language-select" className="block text-xs font-bold text-slate-600 mb-1.5">
                    Shop Language
                  </label>
                  <div className="relative">
                    <Globe size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#1D4ED8]" />
                    <select
                      id="setup-language-select"
                      value={language}
                      onChange={(e) => handleLanguageSelect(e.target.value)}
                      className="w-full appearance-none bg-white border border-slate-200 rounded-xl py-3 pl-10 pr-10 text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#1D4ED8] cursor-pointer"
                    >
                      {SUPPORTED_LANGUAGES.map((lang) => (
                        <option key={lang.code} value={lang.code}>
                          {lang.nativeLabel === lang.label
                            ? lang.label
                            : `${lang.nativeLabel} (${lang.label})`}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={16} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  </div>
                </div>
              </div>

              <button
                onClick={completeOnboarding}
                disabled={!shopName.trim() || (!user?.phone && setupPhone.length !== 10)}
                className="w-full py-3.5 bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold text-sm rounded-2xl flex items-center justify-center gap-1.5 cursor-pointer"
              >
                Open My Shop Khata <ChevronRight size={16} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="relative z-10 text-center pb-5 px-6">
        <p className="text-slate-500 text-xs max-w-xs mx-auto">
          By logging in, you agree to our{" "}
          <span onClick={() => router.push("/terms")} className="text-[#1D4ED8] underline cursor-pointer">Terms</span> and{" "}
          <span onClick={() => router.push("/privacy")} className="text-[#1D4ED8] underline cursor-pointer">Privacy Policy</span>.
        </p>
      </div>

      <div id="recaptcha-container" />
    </div>
  );
}
