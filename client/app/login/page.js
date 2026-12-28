"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Globe } from "lucide-react";
import { signInWithPopup, signInWithRedirect, getRedirectResult, GoogleAuthProvider } from "firebase/auth";
import { getFirebaseAuth } from "@/lib/firebase";
import { getFirebaseAuthErrorMessage, isIframeContext, shouldFallbackToRedirect } from "@/lib/authErrors";
import { useAuth } from "@/context/AuthContext";
import { apiClient } from "@/lib/apiClient";
import { SUPPORTED_LANGUAGES, normalizeLangCode } from "@/lib/languages";

const LOGIN_COPY = {
  en: {
    language: "Language",
    waking: "Waking up server...",
    signingIn: "Signing in...",
    continueGoogle: "Continue with Google",
    connectingNote: "Connecting to server (first request after idle may take a few seconds)...",
    welcomePrefix: "Welcome",
    merchantDefault: "Merchant",
    googleNotConfigured: "Google sign-in is not configured here. Please sign in from the home screen.",
    googleFailed: "Could not complete Google sign-in. Please try again.",
  },
  hi: {
    language: "भाषा",
    waking: "सर्वर शुरू हो रहा है...",
    signingIn: "साइन इन हो रहा है...",
    continueGoogle: "गूगल से आगे बढ़ें",
    connectingNote: "सर्वर से जुड़ रहा है (पहले अनुरोध में कुछ सेकंड लग सकते हैं)...",
    welcomePrefix: "स्वागत है",
    merchantDefault: "दुकानदार",
    googleNotConfigured: "यहाँ गूगल साइन-इन उपलब्ध नहीं है। कृपया होम स्क्रीन से लॉगिन करें।",
    googleFailed: "गूगल साइन-इन पूरा नहीं हो सका। कृपया फिर प्रयास करें।",
  },
  mr: {
    language: "भाषा",
    waking: "सर्व्हर सुरू होत आहे...",
    signingIn: "साइन इन होत आहे...",
    continueGoogle: "गुगलसह पुढे जा",
    connectingNote: "सर्व्हरशी जोडले जात आहे (पहिल्या वेळी काही सेकंद लागू शकतात)...",
    welcomePrefix: "स्वागत आहे",
    merchantDefault: "व्यापारी",
    googleNotConfigured: "येथे गुगल साइन-इन उपलब्ध नाही. कृपया होम स्क्रीनवरून लॉगिन करा.",
    googleFailed: "गुगल साइन-इन पूर्ण झाले नाही. कृपया पुन्हा प्रयत्न करा.",
  },
  gu: {
    language: "ભાષા",
    waking: "સર્વર શરૂ થઈ રહ્યું છે...",
    signingIn: "સાઇન ઇન થઈ રહ્યું છે...",
    continueGoogle: "ગૂગલ વડે આગળ વધો",
    connectingNote: "સર્વર સાથે જોડાઈ રહ્યું છે (પ્રથમ વખત થોડી સેકન્ડ લાગી શકે છે)...",
    welcomePrefix: "સ્વાગત છે",
    merchantDefault: "વેપારી",
    googleNotConfigured: "અહીં ગૂગલ સાઇન-ઇન ઉપલબ્ધ નથી. કૃપા કરીને હોમ સ્ક્રીનથી લોગિન કરો.",
    googleFailed: "ગૂગલ સાઇન-ઇન પૂર્ણ થઈ શક્યું નહીં. કૃપા કરીને ફરી પ્રયાસ કરો.",
  },
  bn: {
    language: "ভাষা",
    waking: "সার্ভার চালু হচ্ছে...",
    signingIn: "সাইন ইন হচ্ছে...",
    continueGoogle: "গুগল দিয়ে এগিয়ে যান",
    connectingNote: "সার্ভারের সাথে সংযোগ হচ্ছে (প্রথমবারে কয়েক সেকেন্ড লাগতে পারে)...",
    welcomePrefix: "স্বাগতম",
    merchantDefault: "ব্যবসায়ী",
    googleNotConfigured: "এখানে গুগল সাইন-ইন সেটআপ করা নেই। অনুগ্রহ করে হোম স্ক্রিন থেকে লগইন করুন।",
    googleFailed: "গুগল সাইন-ইন সম্পূর্ণ করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।",
  },
  te: {
    language: "భాష",
    waking: "సర్వర్ ప్రారంభమవుతోంది...",
    signingIn: "సైన్ ఇన్ అవుతోంది...",
    continueGoogle: "గూగుల్‌తో కొనసాగండి",
    connectingNote: "సర్వర్‌కు కనెక్ట్ అవుతోంది (మొదటిసారి కొన్ని సెకన్లు పట్టవచ్చు)...",
    welcomePrefix: "స్వాగతం",
    merchantDefault: "వ్యాపారి",
    googleNotConfigured: "ఇక్కడ గూగుల్ సైన్-ఇన్ అందుబాటులో లేదు. దయచేసి హోమ్ స్క్రీన్ నుండి లాగిన్ అవ్వండి.",
    googleFailed: "గూగుల్ సైన్-ఇన్ పూర్తి కాలేదు. దయచేసి మళ్లీ ప్రయత్నించండి.",
  },
  ta: {
    language: "மொழி",
    waking: "சர்வர் தொடங்குகிறது...",
    signingIn: "உள்நுழைகிறது...",
    continueGoogle: "கூகுள் மூலம் தொடரவும்",
    connectingNote: "சர்வருடன் இணைகிறது (முதல் முறை சில வினாடிகள் ஆகலாம்)...",
    welcomePrefix: "நல்வரவு",
    merchantDefault: "வியாபாரி",
    googleNotConfigured: "இங்கு கூகுள் உள்நுழைவு அமைக்கப்படவில்லை. முகப்புத் திரையில் இருந்து உள்நுழையவும்.",
    googleFailed: "கூகுள் உள்நுழைவை முடிக்க முடியவில்லை. மீண்டும் முயற்சிக்கவும்.",
  },
  kn: {
    language: "ಭಾಷೆ",
    waking: "ಸರ್ವರ್ ಪ್ರಾರಂಭವಾಗುತ್ತಿದೆ...",
    signingIn: "ಸೈನ್ ಇನ್ ಆಗುತ್ತಿದೆ...",
    continueGoogle: "ಗೂಗಲ್ ಮೂಲಕ ಮುಂದುವರಿಸಿ",
    connectingNote: "ಸರ್ವರ್‌ಗೆ ಸಂಪರ್ಕಿಸುತ್ತಿದೆ (ಮೊದಲ ಬಾರಿ ಕೆಲವು ಸೆಕೆಂಡುಗಳು ಬೇಕಾಗಬಹುದು)...",
    welcomePrefix: "ಸ್ವಾಗತ",
    merchantDefault: "ವ್ಯಾಪಾರಿ",
    googleNotConfigured: "ಇಲ್ಲಿ ಗೂಗಲ್ ಸೈನ್-ಇನ್ ಲಭ್ಯವಿಲ್ಲ. ದಯವಿಟ್ಟು ಮುಖಪುಟದಿಂದ ಲಾಗಿನ್ ಮಾಡಿ.",
    googleFailed: "ಗೂಗಲ್ ಸೈನ್-ಇನ್ ಪೂರ್ಣಗೊಳಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
  },
  pa: {
    language: "ਭਾਸ਼ਾ",
    waking: "ਸਰਵਰ ਸ਼ੁਰੂ ਹੋ ਰਿਹਾ ਹੈ...",
    signingIn: "ਸਾਈਨ ਇਨ ਹੋ ਰਿਹਾ ਹੈ...",
    continueGoogle: "ਗੂਗਲ ਨਾਲ ਅੱਗੇ ਵਧੋ",
    connectingNote: "ਸਰਵਰ ਨਾਲ ਜੁੜ ਰਿਹਾ ਹੈ (ਪਹਿਲੀ ਵਾਰ ਕੁਝ ਸਕਿੰਟ ਲੱਗ ਸਕਦੇ ਹਨ)...",
    welcomePrefix: "ਸੁਆਗਤ ਹੈ",
    merchantDefault: "ਦੁਕਾਨਦਾਰ",
    googleNotConfigured: "ਇੱਥੇ ਗੂਗਲ ਸਾਈਨ-ਇਨ ਸੈੱਟ ਨਹੀਂ ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਹੋਮ ਸਕ੍ਰੀਨ ਤੋਂ ਲੌਗਿਨ ਕਰੋ।",
    googleFailed: "ਗੂਗਲ ਸਾਈਨ-ਇਨ ਪੂਰਾ ਨਹੀਂ ਹੋ ਸਕਿਆ। ਕਿਰਪਾ ਕਰਕੇ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।",
  },
  ml: {
    language: "ഭാഷ",
    waking: "സെർവർ തുടങ്ങുന്നു...",
    signingIn: "സൈൻ ഇൻ ചെയ്യുന്നു...",
    continueGoogle: "ഗൂഗിൾ വഴി തുടരുക",
    connectingNote: "സെർവറുമായി ബന്ധിപ്പിക്കുന്നു (ആദ്യ തവണ കുറച്ച് സെക്കൻഡുകൾ എടുത്തേക്കാം)...",
    welcomePrefix: "സ്വാഗതം",
    merchantDefault: "വ്യാപാരി",
    googleNotConfigured: "ഇവിടെ ഗൂഗിൾ സൈൻ-ഇൻ സജ്ജീകരിച്ചിട്ടില്ല. ഹോം സ്ക്രീനിൽ നിന്ന് ലോഗിൻ ചെയ്യുക.",
    googleFailed: "ഗൂഗിൾ സൈൻ-ഇൻ പൂർത്തിയാക്കാനായില്ല. ദയവായി വീണ്ടും ശ്രമിക്കുക.",
  },
  bho: {
    language: "भाषा",
    waking: "सर्वर चालू हो रहल बा...",
    signingIn: "साइन इन हो रहल बा...",
    continueGoogle: "गूगल से आगे बढ़ीं",
    connectingNote: "सर्वर से जुड़ रहल बा (पहिला बेर कुछ सेकंड लाग सकेला)...",
    welcomePrefix: "स्वागत बा",
    merchantDefault: "दोकानदार",
    googleNotConfigured: "इहाँ गूगल साइन-इन नइखे। होम स्क्रीन से लॉगिन करीं।",
    googleFailed: "गूगल साइन-इन पूरा ना हो पाइल। फिर से कोशिश करीं।",
  },
  or: {
    language: "ଭାଷା",
    waking: "ସର୍ଭର ଆରମ୍ଭ ହେଉଛି...",
    signingIn: "ସାଇନ୍ ଇନ୍ ହେଉଛି...",
    continueGoogle: "ଗୁଗୁଲ୍ ସହିତ ଆଗକୁ ବଢ଼ନ୍ତୁ",
    connectingNote: "ସର୍ଭର ସହିତ ସଂଯୋଗ ହେଉଛି (ପ୍ରଥମ ଥର କିଛି ସେକେଣ୍ଡ ଲାଗିପାରେ)...",
    welcomePrefix: "ସ୍ୱାଗତ",
    merchantDefault: "ଦୋକାନୀ",
    googleNotConfigured: "ଏଠାରେ ଗୁଗୁଲ୍ ସାଇନ୍-ଇନ୍ ସେଟ୍ ହୋଇନାହିଁ। ହୋମ୍ ସ୍କ୍ରିନରୁ ଲଗଇନ୍ କରନ୍ତୁ।",
    googleFailed: "ଗୁଗୁଲ୍ ସାଇନ୍-ଇନ୍ ସମ୍ପୂର୍ଣ୍ଣ ହୋଇପାରିଲା ନାହିଁ। ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।",
  },
};

export default function LoginPage() {
  const router = useRouter();
  const { language: authLanguage, changeLanguage, loginWithFirebaseToken } = useAuth();
  const [selectedLang, setSelectedLang] = useState(() => normalizeLangCode(authLanguage || "en"));
  const hasPickedLangRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [wakingServer, setWakingServer] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const L = LOGIN_COPY[selectedLang] || LOGIN_COPY.en;

  const completeGoogleToken = async (fbUser) => {
    const idToken = await fbUser.getIdToken();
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
    setStatus(`${L.welcomePrefix} ${fbUser.displayName || profile?.name || L.merchantDefault}`);
    router.replace(profile?.onboardingIncomplete ? "/" : "/dashboard");
  };

  useEffect(() => {
    if (typeof apiClient.warmUpBackend === "function") {
      apiClient.warmUpBackend();
    } else {
      apiClient.ping();
    }
    let cancelled = false;
    getFirebaseAuth()
      .then(async (firebaseAuth) => {
        if (!firebaseAuth || cancelled) return;
        const redirectResult = await getRedirectResult(firebaseAuth);
        if (!redirectResult?.user || cancelled) return;
        setBusy(true);
        try {
          await completeGoogleToken(redirectResult.user);
        } catch (err) {
          if (!cancelled) {
            const activeLang =
              (typeof window !== "undefined" && localStorage.getItem("srutik_lang")) || selectedLang;
            setError(getFirebaseAuthErrorMessage(err, activeLang));
          }
        } finally {
          if (!cancelled) setBusy(false);
        }
      })
      .catch((err) => {
        if (!cancelled && err?.code) {
          const activeLang =
            (typeof window !== "undefined" && localStorage.getItem("srutik_lang")) || selectedLang;
          setError(getFirebaseAuthErrorMessage(err, activeLang));
        }
      });
    return () => {
      cancelled = true;
    };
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
      if (typeof apiClient.warmUpBackend === "function") {
        apiClient.warmUpBackend();
      }
      const firebaseAuth = await getFirebaseAuth();
      if (!firebaseAuth) {
        setError(L.googleNotConfigured);
        return;
      }
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });

      let result;
      try {
        result = await signInWithPopup(firebaseAuth, provider);
      } catch (popupErr) {
        if (shouldFallbackToRedirect(popupErr) && !isIframeContext()) {
          await signInWithRedirect(firebaseAuth, provider);
          return;
        }
        throw popupErr;
      }
      await completeGoogleToken(result.user);
    } catch (err) {
      setError(getFirebaseAuthErrorMessage(err, selectedLang));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-screen gap-4 px-4 bg-[#F6F8FB]">
      <div className="w-full max-w-xs flex items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-3.5 py-2.5">
        <label htmlFor="simple-login-lang" className="text-xs font-bold text-slate-600 flex items-center gap-1.5 shrink-0">
          <Globe size={14} className="text-[#1D4ED8]" />
          {L.language}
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
        {busy ? (wakingServer ? L.waking : L.signingIn) : L.continueGoogle}
      </button>
      {wakingServer && (
        <p className="text-[11px] font-medium text-slate-500 text-center max-w-xs">
          {L.connectingNote}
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
