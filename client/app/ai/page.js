"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Sparkles,
  Send,
  Mic,
  ArrowRight,
  Volume2,
  VolumeX,
  Square,
  TrendingUp,
  Users,
  ShieldCheck,
  AlertCircle,
} from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import {
  getSpeechLocale,
  speakInIndianLanguage,
  stopIndianSpeech,
  unlockIndianAudio,
} from "@/lib/languages";
import { useAuth } from "@/context/AuthContext";
import { PageHeader, Card } from "@/components/ui";
import { useT } from "@/lib/i18n";

const WELCOME_GREETINGS = {
  en: "Namaste! I am Srutik AI, your shop assistant. Ask me about any customer's balance, today's galla cash, supplier bills, GST calculation, or expected weekly collections.",
  hi: "नमस्ते! मैं श्रुतिक एआई हूँ, आपकी दुकान का स्मार्ट सहायक। किसी भी ग्राहक का बकाया, आज का गल्ला, व्यापारी बिल, जीएसटी या इस हफ्ते आने वाले पैसे के बारे में पूछें।",
  mr: "नमस्कार! मी श्रुतिक एआय आहे, तुमच्या दुकानाचा स्मार्ट मदतनीस. कोणत्याही ग्राहकाची बाकी, आजचा गल्ला, व्यापाऱ्याचे बिल किंवा जीएसटी विचारू शकता.",
  gu: "નમસ્તે! હું શ્રુતિક AI છું, તમારી દુકાનનો સ્માર્ટ મદદનીશ. કોઈપણ ગ્રાહકની બાકી, આજનો ગલ્લો, વેપારી બિલ કે GST વિશે પૂછો.",
  bn: "নমস্কার! আমি শ্রুতিক AI, আপনার দোকানের স্মার্ট সহকারী। যেকোনো ক্রেতার বাকি, আজকের ক্যাশবাক্স, মহাজনের বিল বা জিএসটি সম্পর্কে জিজ্ঞাসা করুন।",
  te: "నమస్కారం! నేను శ్రుతిక్ AI, మీ దుకాణం స్మార్ట్ సహాయకుడిని. కస్టమర్ బాకీ, ఈరోజు గల్లా, సప్లయర్ బిల్లులు లేదా జీఎస్టీ గురించి అడగండి.",
  ta: "வணக்கம்! நான் ஸ்ருதிக் AI, உங்கள் கடையின் உதவியாளர். வாடிக்கையாளர் பாக்கி, இன்றைய கல்லா, வியாபாரி பில் அல்லது ஜிஎஸ்டி பற்றி கேளுங்கள்.",
  kn: "ನಮಸ್ಕಾರ! ನಾನು ಶ್ರುತಿಕ್ AI, ನಿಮ್ಮ ಅಂಗಡಿಯ ಸ್ಮಾರ್ಟ್ ಸಹಾಯಕ. ಗ್ರಾಹಕರ ಬಾಕಿ, ಇಂದಿನ ಗಲ್ಲಾ, ವ್ಯಾಪಾರಿ ಬಿಲ್ ಅಥವಾ ಜಿಎಸ್‌ಟಿ ಬಗ್ಗೆ ಕೇಳಿ.",
  pa: "ਸਤ ਸ੍ਰੀ ਅਕਾਲ! ਮੈਂ ਸ਼ਰੁਤਿਕ AI ਹਾਂ, ਤੁਹਾਡੀ ਦੁਕਾਨ ਦਾ ਸਮਾਰਟ ਸਾਥੀ। ਕਿਸੇ ਵੀ ਗਾਹਕ ਦਾ ਬਕਾਇਆ, ਅੱਜ ਦਾ ਗੱਲਾ, ਵਪਾਰੀ ਬਿੱਲ ਜਾਂ GST ਬਾਰੇ ਪੁੱਛੋ।",
  ml: "നമസ്കാരം! ഞാൻ ശ്രുതിക് AI, നിങ്ങളുടെ കടയുടെ സഹായി. ഏത് ഉപഭോക്താവിന്റെ ബാക്കിയും ഇന്നത്തെ ഗല്ലയും GST-യും ചോദിക്കാം.",
  bho: "प्रणाम! हम श्रुतिक AI बानी, राउर दोकान के स्मार्ट साथी। कवनो ग्राहक के बाकी, आज के गल्ला, व्यापारी बिल भा GST पूछीं।",
  or: "ନମସ୍କାର! ମୁଁ ଶ୍ରୁତିକ AI, ଆପଣଙ୍କ ଦୋକାନର ସ୍ମାର୍ଟ ସହାୟକ। କୌଣସି ଗ୍ରାହକଙ୍କ ବାକି, ଆଜିର ଗଲ୍ଲା, ବେପାରୀ ବିଲ୍ କିମ୍ବା GST ପଚାରନ୍ତୁ।",
};

const containerVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.05 },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: 0.28, ease: [0.16, 1, 0.3, 1] } },
};

export default function SrutikAIPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { t, lang, langMeta } = useT();

  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [micError, setMicError] = useState("");
  const [speakingIdx, setSpeakingIdx] = useState(null);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [shopSnapshot, setShopSnapshot] = useState(null);
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      text: WELCOME_GREETINGS[lang] || WELCOME_GREETINGS.en,
      language: lang,
      highlights: [],
      actions: [],
    },
  ]);
  const threadRef = useRef(null);
  const recRef = useRef(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "auto" });
      const saved = localStorage.getItem("srutik_auto_speak");
      if (saved !== null) setAutoSpeak(saved === "true");
    }
  }, []);

  useEffect(() => {
    setMessages((prev) =>
      prev.length === 1 && prev[0].role === "assistant"
        ? [{ ...prev[0], text: WELCOME_GREETINGS[lang] || WELCOME_GREETINGS.en, language: lang }]
        : prev
    );
  }, [lang]);

  useEffect(() => {
    if (!authLoading && user) {
      apiClient
        .getMLOverview()
        .then((r) => {
          if (r?.success && r.data) setShopSnapshot(r.data);
        })
        .catch(() => {});
    }
    return () => {
      stopIndianSpeech();
      if (recRef.current) {
        try {
          recRef.current.onresult = null;
          recRef.current.onerror = null;
          recRef.current.onend = null;
          recRef.current.abort();
        } catch {}
        recRef.current = null;
      }
    };
  }, [authLoading, user]);

  // Scroll only inside the chat thread after user interaction, never pulling the window down on load.
  useEffect(() => {
    if ((messages.length > 1 || busy) && threadRef.current) {
      threadRef.current.scrollTo({
        top: threadRef.current.scrollHeight,
        behavior: "smooth",
      });
    }
  }, [messages, busy]);

  const starterPrompts = langMeta.aiStarterPrompts || [];

  const sendMessage = async (overrideText) => {
    const q = (overrideText ?? input).trim();
    if (!q || busy) return;
    unlockIndianAudio();
    stopIndianSpeech();
    setSpeakingIdx(null);
    setInput("");
    const assistantMsgIndex = messages.length + 1;
    setMessages((prev) => [...prev, { role: "user", text: q }]);
    setBusy(true);
    try {
      const res = await apiClient.askSrutikAI(q, lang);
      if (res?.success && res.data) {
        const replyLang = res.data.language || lang;
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            text: res.data.answer,
            language: replyLang,
            highlights: res.data.highlights || [],
            actions: res.data.actions || [],
            intent: res.data.intent,
          },
        ]);
        if (autoSpeak && res.data.answer) {
          speakInIndianLanguage(res.data.answer, replyLang, {
            onStart: () => setSpeakingIdx(assistantMsgIndex),
            onEnd: () => setSpeakingIdx(null),
          });
        }
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: err.message || "Could not check right now. Please try again.", language: lang },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const toggleMic = () => {
    setMicError("");
    if (listening) {
      try { recRef.current?.stop(); } catch {}
      setListening(false);
      return;
    }
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setMicError("Voice input is not supported in this browser. Please type your question below.");
      return;
    }
    unlockIndianAudio();
    stopIndianSpeech();
    setSpeakingIdx(null);
    try { recRef.current?.abort(); } catch {}
    const rec = new SpeechRecognition();
    rec.lang = getSpeechLocale(lang);
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    let handledFinal = false;
    rec.onstart = () => setListening(true);
    rec.onresult = (e) => {
      if (handledFinal) return;
      handledFinal = true;
      const transcript = (e.results?.[0]?.[0]?.transcript || "").trim();
      setListening(false);
      if (transcript) {
        sendMessage(transcript);
      } else {
        setMicError("No speech detected. Tap the mic and speak again.");
      }
    };
    rec.onerror = (e) => {
      setListening(false);
      const code = e?.error;
      if (code === "aborted") return;
      if (code === "not-allowed" || code === "service-not-allowed") {
        setMicError("Microphone permission denied. Allow mic access in browser settings or type below.");
      } else if (code === "no-speech") {
        setMicError("No speech detected. Tap the mic and speak again.");
      } else if (code === "audio-capture") {
        setMicError("Microphone is unavailable or busy. Close other apps using the mic or type below.");
      } else if (code === "network") {
        setMicError("Network error during voice recognition. Check your connection or type below.");
      } else {
        setMicError("Voice recognition service is unavailable right now. Please type below.");
      }
    };
    rec.onend = () => setListening(false);
    recRef.current = rec;
    try {
      rec.start();
    } catch {
      setListening(false);
      recRef.current = null;
      setMicError("Could not start microphone. Please wait a second and try again, or type below.");
    }
  };

  const speakMessage = (idx, txt, msgLang) => {
    if (speakingIdx === idx) {
      stopIndianSpeech();
      setSpeakingIdx(null);
      return;
    }
    unlockIndianAudio();
    speakInIndianLanguage(txt, msgLang || lang, {
      onStart: () => setSpeakingIdx(idx),
      onEnd: () => setSpeakingIdx(null),
    });
  };

  const toggleAutoSpeak = () => {
    const next = !autoSpeak;
    setAutoSpeak(next);
    if (typeof window !== "undefined") {
      localStorage.setItem("srutik_auto_speak", String(next));
    }
    if (!next) {
      stopIndianSpeech();
      setSpeakingIdx(null);
    }
  };

  const repaymentRate =
    shopSnapshot?.portfolioHealth?.collectionRate ??
    shopSnapshot?.portfolioHealth?.avgRepaymentProbability;

  return (
    <div className="min-h-screen bg-[#F6F8FB] pb-32 lg:pb-12 pt-6 px-4 sm:px-6">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="max-w-5xl mx-auto space-y-5"
      >
        <PageHeader
          title={t("aiTitle", "Srutik AI")}
          subtitle={t("aiSubtitle", "Your shop helper in 12 Indian languages")}
          action={
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={toggleAutoSpeak}
                className={`h-9 px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  autoSpeak
                    ? "bg-blue-50 text-[#1D4ED8] border-blue-200"
                    : "bg-white text-slate-600 border-slate-200"
                }`}
              >
                {autoSpeak ? <Volume2 size={14} className="shrink-0" /> : <VolumeX size={14} className="shrink-0" />}
                <span className="whitespace-nowrap">
                  {autoSpeak ? t("voiceOn", "Voice On") : t("voiceOff", "Voice Off")}
                </span>
              </button>
              <span className="h-9 px-3 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 inline-flex items-center whitespace-nowrap shrink-0">
                {langMeta.nativeLabel}
              </span>
            </div>
          }
        />

        {/* Shop Snapshot Cards — equal height & baseline-locked values */}
        {shopSnapshot && (
          <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="show"
            className="grid grid-cols-2 md:grid-cols-4 gap-3 items-stretch"
          >
            <motion.div variants={itemVariants} className="h-full">
              <Card className="p-4 h-full flex flex-col justify-between gap-2 hover:border-slate-300">
                <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
                  <TrendingUp size={14} className="text-[#1D4ED8] shrink-0" />
                  <span className="truncate">{t("expectedThisWeek", "Expected weekly")}</span>
                </div>
                <p className="text-xl font-bold text-slate-900 font-display leading-none tabular-nums">
                  ₹{Number(shopSnapshot.cashflow7d?.predictedInflowTotal || 0).toLocaleString("en-IN")}
                </p>
              </Card>
            </motion.div>
            <motion.div variants={itemVariants} className="h-full">
              <Card className="p-4 h-full flex flex-col justify-between gap-2 hover:border-slate-300">
                <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
                  <ShieldCheck size={14} className="text-[#1D4ED8] shrink-0" />
                  <span className="truncate">{t("collectionRate", "Collection rate")}</span>
                </div>
                <p className="text-xl font-bold text-slate-900 font-display leading-none tabular-nums">
                  {repaymentRate !== null && repaymentRate !== undefined ? `${repaymentRate}%` : "0%"}
                </p>
              </Card>
            </motion.div>
            <motion.div variants={itemVariants} className="h-full">
              <Card className="p-4 h-full flex flex-col justify-between gap-2 hover:border-slate-300">
                <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
                  <Users size={14} className="text-slate-500 shrink-0" />
                  <span className="truncate">{t("aiFollowUpsNeeded", "Follow-ups")}</span>
                </div>
                <p className="text-xl font-bold text-slate-900 font-display leading-none tabular-nums">
                  {shopSnapshot.portfolioHealth?.highRiskCustomers ?? 0}
                </p>
              </Card>
            </motion.div>
            <motion.div variants={itemVariants} className="h-full">
              <Card className="p-4 h-full flex flex-col justify-between gap-2 hover:border-slate-300">
                <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
                  <AlertCircle size={14} className="text-slate-500 shrink-0" />
                  <span className="truncate">{t("aiChecksFlagged", "Checks flagged")}</span>
                </div>
                <p className="text-xl font-bold text-slate-900 font-display leading-none tabular-nums">
                  {shopSnapshot.anomalies?.length || 0}
                </p>
              </Card>
            </motion.div>
          </motion.div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Chat Thread */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-8"
          >
            <Card className="flex flex-col h-[480px] sm:h-[520px] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#1D4ED8] flex items-center justify-center shrink-0">
                    <Sparkles size={17} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">{t("aiTitle", "Srutik AI")} Munim</p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {langMeta.nativeLabel} · Tap speaker icon to hear naturally
                    </p>
                  </div>
                </div>
              </div>

              <div ref={threadRef} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5">
                {messages.map((m, idx) => (
                  <motion.div
                    key={idx}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        m.role === "user"
                          ? "bg-[#1D4ED8] text-white"
                          : "bg-slate-50 text-slate-800 border border-slate-200"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <p className="whitespace-pre-line">{m.text}</p>
                        {m.role === "assistant" && (
                          <button
                            onClick={() => speakMessage(idx, m.text, m.language || lang)}
                            title={speakingIdx === idx ? "Stop voice" : "Listen in your language"}
                            className={`p-1.5 rounded-lg border cursor-pointer shrink-0 transition-colors ${
                              speakingIdx === idx
                                ? "bg-[#1D4ED8] text-white border-[#1D4ED8]"
                                : "bg-white text-slate-500 border-slate-200 hover:border-[#1D4ED8]"
                            }`}
                          >
                            {speakingIdx === idx ? <Square size={13} /> : <Volume2 size={14} />}
                          </button>
                        )}
                      </div>

                      {Array.isArray(m.highlights) && m.highlights.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-3">
                          {m.highlights.map((h) => (
                            <div
                              key={h.label}
                              className="p-2.5 rounded-xl bg-white border border-slate-200"
                            >
                              <p className="text-[11px] text-slate-500">{h.label}</p>
                              <p className="text-xs font-bold text-slate-900 tabular-nums mt-0.5">
                                {h.value}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}

                      {Array.isArray(m.actions) && m.actions.length > 0 && (
                        <div className="flex flex-wrap gap-2 mt-3">
                          {m.actions.map((a) => (
                            <button
                              key={a.label}
                              onClick={() => router.push(a.href)}
                              className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-[#1D4ED8] text-xs font-semibold text-slate-800 flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              {a.label} <ArrowRight size={12} />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </motion.div>
                ))}
                {busy && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="flex items-center gap-2 text-xs text-slate-500"
                  >
                    <span className="w-2 h-2 rounded-full bg-[#1D4ED8] animate-pulse" />
                    Checking your shop khata...
                  </motion.div>
                )}
              </div>

              {micError && (
                <div className="mx-3.5 mt-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
                  <AlertCircle size={14} className="shrink-0 text-amber-600" />
                  <span>{micError}</span>
                </div>
              )}

              <div className="p-3.5 border-t border-slate-100 flex items-center gap-2 bg-white">
                <button
                  onClick={toggleMic}
                  aria-label="Speak question"
                  className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                    listening
                      ? "bg-red-600 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  <Mic size={18} />
                </button>
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && sendMessage()}
                  placeholder={t("aiAskPlaceholder", `Ask in ${langMeta.nativeLabel}...`)}
                  className="flex-1 min-w-0 px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                />
                <button
                  onClick={() => sendMessage()}
                  disabled={!input.trim() || busy}
                  className="h-11 px-4 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer shrink-0 transition-colors"
                >
                  <Send size={14} /> {t("assistantAskBtn", "Ask")}
                </button>
              </div>
            </Card>
          </motion.div>

          {/* Localized Suggested Questions */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-4"
          >
            <Card className="p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">
                Common Shop Questions ({langMeta.nativeLabel})
              </h3>
              <p className="text-xs text-slate-500">
                Tap any question to check your customer dues, today&apos;s cash box, suppliers, or GST right away.
              </p>
              <div className="space-y-2 pt-1">
                {starterPrompts.map((p) => (
                  <motion.button
                    key={p}
                    whileHover={{ x: 2 }}
                    whileTap={{ scale: 0.99 }}
                    onClick={() => sendMessage(p)}
                    className="w-full text-left px-3.5 py-3 rounded-xl bg-slate-50 hover:bg-blue-50/60 border border-slate-200/80 hover:border-blue-200 text-xs font-medium text-slate-800 flex items-center justify-between gap-2 cursor-pointer transition-colors"
                  >
                    <span>{p}</span>
                    <ArrowRight size={13} className="text-slate-400 shrink-0" />
                  </motion.button>
                ))}
              </div>
            </Card>
          </motion.div>
        </div>
      </motion.div>
    </div>
  );
}
