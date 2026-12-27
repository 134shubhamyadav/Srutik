"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { Mic, X, Send, Sparkles, ArrowRight, Volume2, VolumeX, Square } from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { enqueueOfflineEntry } from "@/lib/offlineQueue";
import {
  getSpeechLocale,
  speakInIndianLanguage,
  stopIndianSpeech,
  unlockIndianAudio,
} from "@/lib/languages";
import { useT, UI_TRANSLATIONS } from "@/lib/i18n";
import { useAuth } from "@/context/AuthContext";
import AssistantReceiptCard, {
  getReceiptCopy,
  getReceiptTypeMeta,
} from "./AssistantReceiptCard";

const CONFIRM_CMD_RE =
  /^(save|confirm|yes|ok|okay|done|haan|ha|han|ji|kar\s*do|save\s*kar\s*do|save\s*karo|seve|ठीक\s*है|हाँ|हां|सेव\s*करो|सेव\s*कर\s*दो|हो|होय|सेव्ह\s*करा|સેવ\s*કરો|હા)[\s!.?]*$/i;

const CANCEL_CMD_RE =
  /^(cancel|no|discard|delete|void|radd|mat\s*karo|nahi|nahin|cancel\s*kar\s*do|cancel\s*karo|रद्द|नहीं|नही|कैंसिल|रद्द\s*करो|कैंसिल\s*करो|नको|ના|રદ\s*કરો)[\s!.?]*$/i;

const NON_ENTRY_INTENTS = new Set([
  "off_topic",
  "gst_calc",
  "overdue_recovery",
  "supplier_payable",
  "galla_today",
  "ml_forecast",
  "catalog_stock",
  "customer_lookup",
  "general_help",
]);

function isQuestionOrMathQuery(text) {
  const raw = String(text || "").trim();
  if (!raw) return false;
  const lower = raw.toLowerCase();
  if (
    /\d+\s*%/.test(lower) ||
    /\b(?:gst|cgst|sgst|igst|percent|percentage|tax\s+on|inclusive|exclusive)\b/i.test(lower) ||
    /जीएसटी|सीजीएसटी|एसजीएसटी|प्रतिशत|ટકા|শতাংশ|జీఎస్టీ|ஜிஎஸ்டி|ಜಿಎಸ್‌ಟಿ|ਜੀਐਸਟੀ|ജിഎസ്ടി|ଜିଏସଟି/u.test(raw)
  ) {
    return true;
  }
  const hasExplicitRecordCommand =
    /\b(?:likho|likh|add\s+entry|save\s+entry|record\s+entry|entry\s+kar|udhaar\s+likho)\b|लिखो|लिख\s+दो|लिख\s+दीं|एंट्री\s+कर/u.test(lower);
  if (hasExplicitRecordCommand) return false;
  if (/[?？]\s*$/.test(raw)) return true;
  return (
    /\b(?:how\s+much|how\s+many|what\s+is|what's|who\s+owes|which\s+customer|tell\s+me|show\s+me|check\s+balance|summary|forecast|predict|report|kitna|kitne|kitni|kiska|kiske|kisko|kon|kaun|kya\s+|batao|bataiye|dikhao)\b/i.test(lower) ||
    /(?:कितना|कितने|कितनी|क्या|कौन|किसका|किसके|किसको|बताओ|बताइए|दिखाओ|सांगा|किती|कोणाकडे|કેટલા|કોના|જણાવો|কত|কার|বলুন|ఎంత|ఎవరి|చెప్పండి|எவ்வளவு|யாரிடம்|சொல்லுங்கள்|ಎಷ್ಟು|ಯಾರ|ತಿಳಿಸಿ|ਕਿੰਨਾ|ਕਿਸ|ਦੱਸੋ|എത്ര|ആരിൽ|പറയൂ|केतना|केकरा|बताव|କେତେ|କାହା|କୁହନ୍ତୁ)/u.test(raw)
  );
}

function formatISTNow() {
  return new Date().toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
}

export default function SrutikAssistant({
  showFloatingButton = true,
  initialOpen = false,
  initialAutoListen = false,
  onClose = null,
}) {
  const router = useRouter();
  const { user } = useAuth();
  const { t, lang: activeLang, langMeta } = useT();
  const [open, setOpen] = useState(initialOpen);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [reply, setReply] = useState(null);
  const [voiceParsed, setVoiceParsed] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [receiptSaving, setReceiptSaving] = useState(false);
  const [receiptCancelling, setReceiptCancelling] = useState(false);
  const [receiptError, setReceiptError] = useState("");
  const [spokenBanner, setSpokenBanner] = useState("");
  const [autoSpeak, setAutoSpeak] = useState(true);
  const recRef = useRef(null);
  const startListeningRef = useRef(null);
  const autoListenTimerRef = useRef(null);
  const didAutoListenRef = useRef(false);
  const isMountedRef = useRef(true);

  const shopName = user?.shopName || "Srutik Store";

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("srutik_auto_speak");
      if (saved !== null) setAutoSpeak(saved === "true");
    }
  }, []);

  const stopListening = () => {
    if (autoListenTimerRef.current) {
      clearTimeout(autoListenTimerRef.current);
      autoListenTimerRef.current = null;
    }
    const rec = recRef.current;
    if (rec) {
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      rec.onstart = null;
      try { rec.abort ? rec.abort() : rec.stop(); } catch {}
      recRef.current = null;
    }
    if (isMountedRef.current) setListening(false);
  };

  const stopSpeaking = () => {
    stopIndianSpeech();
    if (isMountedRef.current) setSpeaking(false);
  };

  const closeAssistant = () => {
    stopListening();
    stopSpeaking();
    didAutoListenRef.current = false;
    setOpen(false);
    if (typeof onClose === "function") {
      onClose();
    }
  };

  useEffect(() => {
    if (initialOpen && initialAutoListen && !didAutoListenRef.current) {
      didAutoListenRef.current = true;
      if (autoListenTimerRef.current) clearTimeout(autoListenTimerRef.current);
      autoListenTimerRef.current = setTimeout(() => {
        if (isMountedRef.current) startListeningRef.current?.();
      }, 140);
    }
    return () => {
      if (autoListenTimerRef.current) {
        clearTimeout(autoListenTimerRef.current);
        autoListenTimerRef.current = null;
      }
    };
  }, [initialOpen, initialAutoListen]);

  const openRef = useRef(open);
  openRef.current = open;

  useEffect(() => {
    const onKey = (e) => {
      if (e.altKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (openRef.current) {
          closeAssistant();
        } else {
          setOpen(true);
        }
      } else if (e.key === "Escape" && openRef.current) {
        closeAssistant();
      }
    };
    const onOpenEvent = (evt) => {
      setOpen(true);
      if (evt?.detail?.autoListen) {
        if (autoListenTimerRef.current) clearTimeout(autoListenTimerRef.current);
        autoListenTimerRef.current = setTimeout(() => {
          if (isMountedRef.current) startListeningRef.current?.();
        }, 120);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("srutik:open-assistant", onOpenEvent);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("srutik:open-assistant", onOpenEvent);
      stopListening();
      stopIndianSpeech();
    };
  }, []);

  const say = (text, langCode = activeLang) => {
    if (!autoSpeak || !text) return;
    unlockIndianAudio();
    speakInIndianLanguage(text, langCode, {
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
    });
  };

  const startListening = () => {
    if (typeof window === "undefined") return;
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setSpokenBanner(t("assistantMicNotSupported", "Mic is not supported in this browser. Type your question below."));
      return;
    }
    setSpokenBanner("");
    unlockIndianAudio();
    stopSpeaking();
    try { recRef.current?.abort(); } catch {}
    const rec = new SpeechRecognition();
    rec.lang = getSpeechLocale(activeLang);
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    let handledFinal = false;
    rec.onstart = () => setListening(true);
    rec.onresult = (evt) => {
      if (handledFinal) return;
      const txt = Array.from(evt.results).map((r) => r[0]?.transcript || "").join(" ").trim();
      setInput(txt);
      if (evt.results[evt.results.length - 1]?.isFinal) {
        handledFinal = true;
        setListening(false);
        if (txt) {
          handleQuery(txt);
        } else {
          setSpokenBanner("No speech detected. Please try again or type below.");
        }
      }
    };
    rec.onerror = (evt) => {
      setListening(false);
      const code = evt?.error;
      if (code === "aborted") return;
      if (code === "not-allowed" || code === "service-not-allowed") {
        setSpokenBanner("Microphone permission denied. Allow mic access in browser settings or type below.");
      } else if (code === "no-speech") {
        setSpokenBanner("No speech detected. Tap the mic and speak again.");
      } else if (code === "audio-capture") {
        setSpokenBanner("Microphone is unavailable or busy. Close other apps using the mic or type below.");
      } else if (code === "network") {
        setSpokenBanner("Network error during voice recognition. Check your connection or type below.");
      } else {
        setSpokenBanner("Voice recognition service is unavailable right now. Please type below.");
      }
    };
    rec.onend = () => setListening(false);
    recRef.current = rec;
    try {
      rec.start();
    } catch {
      setListening(false);
      recRef.current = null;
      setSpokenBanner("Could not start microphone. Please wait a second and try again, or type below.");
    }
  };
  startListeningRef.current = startListening;

  const handleConfirmSaveReceipt = async (draftOverride) => {
    const draft = draftOverride || receipt;
    if (!draft || draft.stage !== "preview" || receiptSaving) return;
    const copy = getReceiptCopy(activeLang);
    const parsedAmount = Number(draft.amount);
    if (!parsedAmount || parsedAmount <= 0) {
      setReceiptError("Please use a valid positive amount.");
      return;
    }

    const isCashbook = draft.type === "cashbook_in" || draft.type === "cashbook_out";
    const trimmedName = (draft.customerName || "").trim();
    if (!isCashbook && !trimmedName) {
      setReceiptError("Please enter a valid customer name before saving.");
      return;
    }
    const partyName = isCashbook ? trimmedName || "Cash Entry" : trimmedName;
    const payload = {
      amount: parsedAmount,
      type: draft.type,
      transactionDate: draft.transactionDate || null,
      dueDate: draft.type === "payment" ? null : draft.dueDate || null,
      note:
        draft.note?.trim() ||
        (isCashbook
          ? partyName
          : draft.type === "credit"
          ? "Credit entry"
          : "Payment received"),
      voiceTranscript: draft.raw || "Voice assistant entry",
      idempotencyKey:
        draft.idempotencyKey ||
        (typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `srk_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`),
    };
    if (!isCashbook) {
      payload.customerName = partyName;
    }

    setReceiptSaving(true);
    setReceiptError("");
    const amtText = parsedAmount.toLocaleString("en-IN");

    try {
      const response = await apiClient.createEntry(payload, { idempotencyKey: payload.idempotencyKey });
      if (response?.success) {
        const savedEntryId = response.data?.entry?._id || null;
        const savedReceiptId = response.data?.receipt?.receiptId || null;
        const savedName = isCashbook
          ? partyName
          : response.data?.customer?.name || response.data?.entry?.customerId?.name || partyName;
        const msg = copy.savedMsg(savedName, amtText);

        setReceipt({
          ...draft,
          stage: "saved",
          customerName: savedName,
          entryId: savedEntryId,
          receiptId: savedReceiptId,
          queuedOffline: false,
          timestamp: formatISTNow(),
        });
        setReply({
          intent: "receipt_saved",
          language: activeLang,
          answer: msg,
          highlights: [],
          actions: savedEntryId
            ? [{ label: t("assistantOpenLedger", "View Full Ledger"), href: "/history" }]
            : [],
        });
        if (typeof window !== "undefined") {
          localStorage.setItem(
            "recent_transaction",
            JSON.stringify({
              id: savedEntryId,
              receiptId: savedReceiptId,
              customer: savedName,
              amount: parsedAmount,
              type: payload.type,
              dueDate: "None",
              note: payload.note,
              raw: payload.voiceTranscript,
              queuedOffline: false,
            })
          );
          window.dispatchEvent(new CustomEvent("srutik:ledger-updated"));
        }
        say(msg, activeLang);
      } else {
        const errText = response?.message || copy.saveErrorMsg();
        setReceiptError(errText);
        say(copy.saveErrorMsg(), activeLang);
      }
    } catch (err) {
      if (err?.isNetworkError) {
        enqueueOfflineEntry(payload);
        const msg = copy.savedOfflineMsg(partyName, amtText);
        setReceipt({
          ...draft,
          stage: "saved",
          customerName: partyName,
          entryId: null,
          receiptId: "OFFLINE",
          queuedOffline: true,
          timestamp: formatISTNow(),
        });
        setReply({
          intent: "receipt_saved_offline",
          language: activeLang,
          answer: msg,
          highlights: [],
          actions: [],
        });
        say(msg, activeLang);
      } else {
        setReceiptError(err?.message || copy.saveErrorMsg());
        say(copy.saveErrorMsg(), activeLang);
      }
    } finally {
      setReceiptSaving(false);
    }
  };

  const handleCancelReceipt = async () => {
    if (!receipt || receiptCancelling) return;
    const copy = getReceiptCopy(activeLang);
    const amtText = Number(receipt.amount || 0).toLocaleString("en-IN");

    // Cancelling an unsaved preview receipt
    if (receipt.stage === "preview") {
      const msg = copy.previewCancelledMsg();
      setReceipt({ ...receipt, stage: "cancelled" });
      setVoiceParsed(null);
      setReceiptError("");
      setReply({
        intent: "receipt_cancelled",
        language: activeLang,
        answer: msg,
        highlights: [],
        actions: [],
      });
      say(msg, activeLang);
      return;
    }

    // Cancelling (voiding/deleting) an already saved receipt
    if (receipt.stage === "saved" && receipt.entryId && !receipt.queuedOffline) {
      setReceiptCancelling(true);
      setReceiptError("");
      try {
        const res = await apiClient.deleteEntry(receipt.entryId);
        if (res?.success !== false) {
          const msg = copy.savedCancelledMsg(receipt.customerName, amtText);
          setReceipt({ ...receipt, stage: "cancelled" });
          setVoiceParsed(null);
          setReply({
            intent: "receipt_cancelled",
            language: activeLang,
            answer: msg,
            highlights: [],
            actions: [],
          });
          if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("srutik:ledger-updated"));
          }
          say(msg, activeLang);
        } else {
          setReceiptError(res?.message || copy.cancelErrorMsg());
          say(copy.cancelErrorMsg(), activeLang);
        }
      } catch (err) {
        setReceiptError(err?.message || copy.cancelErrorMsg());
        say(copy.cancelErrorMsg(), activeLang);
      } finally {
        setReceiptCancelling(false);
      }
    }
  };

  const handleResetReceiptFlow = () => {
    setReceipt(null);
    setVoiceParsed(null);
    setReceiptError("");
    setReply(null);
    setInput("");
  };

  const handleQuery = async (textOverride, langOverride) => {
    const q = (textOverride ?? input).trim();
    const useLang = langOverride || activeLang;
    if (!q || loading) return;

    // Hands-free voice confirm/cancel shortcuts when a receipt is active
    if (receipt?.stage === "preview") {
      if (CONFIRM_CMD_RE.test(q)) {
        setInput("");
        await handleConfirmSaveReceipt(receipt);
        return;
      }
      if (CANCEL_CMD_RE.test(q)) {
        setInput("");
        await handleCancelReceipt();
        return;
      }
    } else if (receipt?.stage === "saved" && receipt.entryId && !receipt.queuedOffline) {
      if (CANCEL_CMD_RE.test(q)) {
        setInput("");
        await handleCancelReceipt();
        return;
      }
    }

    unlockIndianAudio();
    stopSpeaking();
    setLoading(true);
    setSpokenBanner("");
    setReceiptError("");
    try {
      const [aiRes, voiceRes] = await Promise.all([
        apiClient.askSrutikAI(q, useLang).catch(() => null),
        apiClient.parseVoice(q, useLang).catch(() => null),
      ]);

      const isOffTopic = Boolean(aiRes?.data?.offTopic);
      const aiIntent = aiRes?.data?.intent;
      const isNonEntryIntent = Boolean(aiIntent && NON_ENTRY_INTENTS.has(aiIntent));
      const parsed = voiceRes?.success ? voiceRes.data : null;
      const looksLikeQuery = isQuestionOrMathQuery(q) || Boolean(parsed?.isQuery);

      // Show Preview Receipt ONLY for genuine ledger entry intents (never for GST math, stats questions, or off-topic queries)
      if (!isOffTopic && !isNonEntryIntent && !looksLikeQuery && parsed?.amount > 0 && !parsed?.isSupplierIntent) {
        const replyLang = aiRes?.data?.language || useLang;
        const copy = getReceiptCopy(replyLang);
        const type = parsed.type || "credit";
        const isCashbook = type === "cashbook_in" || type === "cashbook_out";
        const langPack = UI_TRANSLATIONS[replyLang] || {};
        const defaultCustomerWord = langPack.navCustomers || t("customerName", "Customer");
        const partyName = parsed.customerName ? parsed.customerName : isCashbook ? (langPack.cashbook || t("cashbook", "Cash Entry")) : "";
        const typeMeta = getReceiptTypeMeta(type);
        const shortKeyMap = {
          credit: ["assistantShortCredit", typeMeta.short],
          payment: ["assistantShortPayment", typeMeta.short],
          cashbook_in: ["assistantShortCashIn", typeMeta.short],
          cashbook_out: ["assistantShortCashOut", typeMeta.short],
        };
        const [shortKey, shortFallback] = shortKeyMap[type] || shortKeyMap.credit;
        const localizedShort = langPack[shortKey] || t(shortKey, shortFallback);
        const amtText = Number(parsed.amount).toLocaleString("en-IN");
        const previewAnswer = copy.previewMsg(
          partyName || (isCashbook ? (langPack.cashbook || "Cash Entry") : defaultCustomerWord),
          amtText,
          localizedShort
        );

        const rawHasNonAscii = /[^\x00-\x7F]/.test(q);
        const noteLooksEnglishOnly = parsed.note && !/[^\x00-\x7F]/.test(parsed.note);
        const localizedNote = rawHasNonAscii && noteLooksEnglishOnly ? q : parsed.note || q;

        setVoiceParsed(parsed);
        setReceipt({
          stage: "preview",
          customerName: partyName,
          amount: Number(parsed.amount),
          type,
          transactionDate: parsed.transactionDate || null,
          dueDate: type === "payment" ? null : parsed.dueDate || null,
          note: localizedNote,
          raw: q,
          entryId: null,
          receiptId: null,
          queuedOffline: false,
          timestamp: formatISTNow(),
        });
        setReply({
          intent: "receipt_preview",
          language: replyLang,
          answer: previewAnswer,
          highlights: [],
          actions: [],
        });
        say(previewAnswer, replyLang);
        return;
      }

      // Otherwise show standard Srutik AI reply (or off-topic refusal)
      setReceipt(null);
      if (aiRes?.success && aiRes.data) {
        setReply(aiRes.data);
        if (isOffTopic || looksLikeQuery) {
          setVoiceParsed(null);
        } else if (parsed) {
          setVoiceParsed(parsed);
        }
        say(aiRes.data.answer, aiRes.data.language || useLang);
      } else if (parsed && !isOffTopic && !looksLikeQuery) {
        setVoiceParsed(parsed);
      }
    } finally {
      setLoading(false);
    }
  };

  const speakAnswer = (txt, replyLang) => {
    if (speaking) {
      stopSpeaking();
      return;
    }
    unlockIndianAudio();
    speakInIndianLanguage(txt, replyLang || activeLang, {
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
    });
  };

  const toggleAutoSpeak = () => {
    const next = !autoSpeak;
    setAutoSpeak(next);
    if (typeof window !== "undefined") {
      localStorage.setItem("srutik_auto_speak", String(next));
    }
    if (!next) stopSpeaking();
  };

  const quickChips = langMeta.aiStarterPrompts || [];

  return (
    <>
      {/* Floating Hey Srutik Trigger (hidden when unified with middle Mic in BottomNavigation) */}
      {showFloatingButton && (
        <button
          onClick={() => { unlockIndianAudio(); setOpen(true); }}
          aria-label={t("aiTitle", "Srutik AI")}
          className="fixed bottom-5 right-4 lg:bottom-6 lg:right-6 z-40 h-11 px-4 rounded-full bg-slate-900 text-white shadow-xl hover:scale-[1.03] active:scale-95 transition-all flex items-center gap-2 cursor-pointer border border-slate-700/60"
        >
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-[#3B82F6] animate-pulse" />
          </span>
          <span className="text-xs font-bold whitespace-nowrap">{t("askAI", "Ask AI")}</span>
        </button>
      )}

      {/* Shop Assistant Bottom Sheet */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeAssistant}
            className="fixed inset-0 z-[90] bg-slate-950/50 backdrop-blur-sm flex items-end justify-center pt-[max(2.25rem,env(safe-area-inset-top))] sm:p-4"
          >
            <motion.div
              initial={{ y: 100, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 100, opacity: 0 }}
              transition={{ type: "spring", stiffness: 380, damping: 34 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xl max-h-full sm:max-h-[86dvh] flex flex-col bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom)]"
            >
              {/* Single calm Trust Blue active bar */}
              <div className="h-1 w-full bg-[#1D4ED8] shrink-0 overflow-hidden">
                {listening && (
                  <motion.div
                    initial={{ x: "-100%" }}
                    animate={{ x: "100%" }}
                    transition={{ repeat: Infinity, duration: 1.1, ease: "easeInOut" }}
                    className="h-full w-1/2 bg-white/50"
                  />
                )}
              </div>

              {/* Pinned Single-Line Header (never clips when content scrolls) */}
              <div className="px-5 pt-4 pb-3 border-b border-slate-100 bg-white shrink-0 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#1D4ED8] flex items-center justify-center shrink-0">
                    <Sparkles size={18} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 whitespace-nowrap truncate">
                      {t("aiTitle", "Srutik AI")}
                    </h3>
                    <p className="text-[11px] text-slate-500 whitespace-nowrap truncate">
                      {langMeta.nativeLabel} · {t("assistantSubtitle", "Shop Assistant")}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={toggleAutoSpeak}
                    aria-label={autoSpeak ? t("assistantMuted", "Muted") : t("assistantVoiceOn", "Voice On")}
                    className={`h-8 px-2.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                      autoSpeak
                        ? "bg-blue-50 text-[#1D4ED8] border-blue-200"
                        : "bg-slate-100 text-slate-500 border-slate-200"
                    }`}
                  >
                    {autoSpeak ? <Volume2 size={13} /> : <VolumeX size={13} />}
                    <span className="hidden sm:inline">{autoSpeak ? t("assistantVoiceOn", "Voice On") : t("assistantMuted", "Muted")}</span>
                  </button>
                  <button
                    onClick={closeAssistant}
                    aria-label={t("close", "Close")}
                    className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:bg-slate-100 cursor-pointer shrink-0"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              <div className="p-4 sm:p-5 pt-3.5 sm:pt-4 space-y-3.5 sm:space-y-4 overflow-y-auto flex-1 min-h-0">

                {/* Large Centered Voice Mic */}
                <div className="flex flex-col items-center justify-center py-1 sm:py-2">
                  <div className="relative flex items-center justify-center">
                    {listening && (
                      <>
                        <span className="absolute w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-red-500/15 animate-ping" />
                        <span className="absolute w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-red-500/20 animate-pulse" />
                      </>
                    )}
                    {!listening && (
                      <span className="absolute w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-blue-500/10 pointer-events-none" />
                    )}
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.94 }}
                      onClick={listening ? stopListening : startListening}
                      aria-label={listening ? t("assistantListening", "Listening") : t("assistantTapToSpeak", "Tap mic to speak")}
                      className={`relative z-10 w-[76px] h-[76px] sm:w-[88px] sm:h-[88px] rounded-full flex items-center justify-center cursor-pointer transition-all shadow-xl ${
                        listening
                          ? "bg-red-600 hover:bg-red-700 text-white shadow-red-500/35 ring-4 ring-red-100"
                          : "bg-[#1D4ED8] hover:bg-[#1E40AF] text-white shadow-blue-600/30 ring-4 ring-blue-100"
                      }`}
                    >
                      <Mic size={34} strokeWidth={2.2} />
                    </motion.button>
                  </div>
                  <p
                    className={`mt-3 text-xs font-bold tracking-tight ${
                      listening ? "text-red-600" : "text-slate-700"
                    }`}
                  >
                    {listening
                      ? t("assistantListening", "Listening... Tap to stop")
                      : receipt?.stage === "preview"
                      ? t("assistantSaySaveOrCancel", 'Tap mic & say "Save" or "Cancel"')
                      : t("assistantTapToSpeak", "Tap mic to speak")}
                  </p>
                </div>

                {/* Text Input Row */}
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleQuery()}
                    placeholder={
                      listening
                        ? t("assistantListening", "Listening...")
                        : receipt?.stage === "preview"
                        ? t("assistantOrTypeSaveOrCancel", 'Or type "Save" or "Cancel"...')
                        : langMeta.samplePhrase
                    }
                    className="flex-1 min-w-0 px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8]"
                  />
                  <button
                    onClick={() => handleQuery()}
                    disabled={!input.trim() || loading}
                    className="h-12 px-4 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer shrink-0"
                  >
                    <Send size={14} /> {t("assistantAskBtn", "Ask")}
                  </button>
                </div>

                {spokenBanner && (
                  <p className="text-xs text-[#1D4ED8] font-medium">{spokenBanner}</p>
                )}

                {/* Localized Quick Chips (hidden when previewing/showing receipt to keep focus clear) */}
                {!receipt && (
                  <div className="flex flex-wrap gap-1.5">
                    {quickChips.map((chip) => (
                      <button
                        key={chip}
                        onClick={() => { setInput(chip); handleQuery(chip); }}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-blue-50 hover:text-[#1D4ED8] text-xs font-medium text-slate-700 cursor-pointer transition-colors text-left"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                )}

                {/* Loading State */}
                {loading && (
                  <div className="p-4 rounded-2xl bg-slate-50 text-xs text-slate-500 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#1D4ED8] animate-pulse" />
                    {t("assistantCheckingKhata", "Srutik AI is checking your ledger...")}
                  </div>
                )}

                {/* Srutik AI Spoken Assistant Reply Bubble */}
                {!loading && reply && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    className={`p-4 rounded-2xl border space-y-3 ${
                      reply.offTopic
                        ? "bg-slate-50 border-slate-300"
                        : reply.intent === "receipt_saved" || reply.intent === "receipt_saved_offline"
                        ? "bg-emerald-50/70 border-emerald-200"
                        : reply.intent === "receipt_cancelled"
                        ? "bg-red-50/60 border-red-200"
                        : "bg-slate-50 border-slate-200"
                    }`}
                  >
                    {reply.offTopic && (
                      <span className="inline-block text-[10px] font-bold tracking-normal text-slate-600">
                        {t("assistantBusinessOnly", "Business queries only")}
                      </span>
                    )}
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm text-slate-800 whitespace-pre-line leading-relaxed">
                        {reply.answer}
                      </p>
                      <button
                        onClick={() => speakAnswer(reply.answer, reply.language || activeLang)}
                        aria-label={speaking ? t("assistantMuted", "Stop") : t("assistantVoiceOn", "Listen")}
                        className={`p-2 rounded-xl border cursor-pointer shrink-0 transition-colors ${
                          speaking
                            ? "bg-[#1D4ED8] text-white border-[#1D4ED8]"
                            : "bg-white text-slate-600 border-slate-200 hover:border-[#1D4ED8]"
                        }`}
                      >
                        {speaking ? <Square size={14} /> : <Volume2 size={15} />}
                      </button>
                    </div>

                    {Array.isArray(reply.highlights) && reply.highlights.length > 0 && (
                      <div className="grid grid-cols-3 gap-2 pt-1">
                        {reply.highlights.map((h) => (
                          <div key={h.label} className="p-2.5 rounded-xl bg-white border border-slate-200/80">
                            <p className="text-[11px] text-slate-500 truncate">{h.label}</p>
                            <p className="text-sm font-bold text-slate-900 tabular-nums mt-0.5 truncate">{h.value}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Standard navigation / supplier action buttons (when no receipt card handles saving) */}
                    {!receipt && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {!reply.offTopic && voiceParsed?.isSupplierIntent && voiceParsed?.amount > 0 && (
                          <button
                            onClick={() => {
                              closeAssistant();
                              router.push("/suppliers");
                            }}
                            className="px-3.5 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            {t("assistantOpenSuppliers", "Open Suppliers")} (₹{Number(voiceParsed.amount).toLocaleString("en-IN")}) <ArrowRight size={13} />
                          </button>
                        )}
                        {Array.isArray(reply.actions) &&
                          reply.actions.map((act) => (
                            <button
                              key={act.label}
                              onClick={() => { closeAssistant(); router.push(act.href); }}
                              className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-800 hover:border-[#1D4ED8] flex items-center gap-1 cursor-pointer"
                            >
                              {act.label} <ArrowRight size={12} />
                            </button>
                          ))}
                      </div>
                    )}
                  </motion.div>
                )}

                {/* Interactive Preview Receipt → Official Saved Receipt → Cancelled Card */}
                {!loading && receipt && (
                  <AssistantReceiptCard
                    receipt={receipt}
                    shopName={shopName}
                    saving={receiptSaving}
                    cancelling={receiptCancelling}
                    error={receiptError}
                    onUpdateDraft={(patch) => {
                      setReceipt((prev) => {
                        if (!prev) return prev;
                        const next = { ...prev, ...patch };
                        if (next.stage === "preview" && (patch.type || patch.amount !== undefined || patch.customerName !== undefined)) {
                          const replyLang = reply?.language || activeLang;
                          const langPack = UI_TRANSLATIONS[replyLang] || {};
                          const typeMeta = getReceiptTypeMeta(next.type || "credit");
                          const shortKeyMap = {
                            credit: ["assistantShortCredit", typeMeta.short],
                            payment: ["assistantShortPayment", typeMeta.short],
                            cashbook_in: ["assistantShortCashIn", typeMeta.short],
                            cashbook_out: ["assistantShortCashOut", typeMeta.short],
                          };
                          const [sk, sf] = shortKeyMap[next.type] || shortKeyMap.credit;
                          const localizedShort = langPack[sk] || t(sk, sf);
                          const party = next.customerName || langPack.navCustomers || "Customer";
                          const amtText = Number(next.amount || 0).toLocaleString("en-IN");
                          const copy = getReceiptCopy(replyLang);
                          setReply((r) =>
                            r && r.intent === "receipt_preview"
                              ? { ...r, answer: copy.previewMsg(party, amtText, localizedShort) }
                              : r
                          );
                        }
                        return next;
                      });
                    }}
                    onConfirmSave={() => handleConfirmSaveReceipt(receipt)}
                    onCancel={handleCancelReceipt}
                    onEditFullForm={() => {
                      closeAssistant();
                      const qs = new URLSearchParams({
                        name: receipt.customerName || "",
                        amount: String(receipt.amount || ""),
                        type: receipt.type || "credit",
                        dueDate: receipt.dueDate || "",
                        transcript: receipt.raw || input,
                      }).toString();
                      router.push(`/confirm?${qs}`);
                    }}
                    onDone={handleResetReceiptFlow}
                  />
                )}

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                  <span className="truncate">{t("assistantFooterHint", "Only shop & ledger questions are answered")}</span>
                  <button
                    type="button"
                    onClick={() => { closeAssistant(); router.push("/voice"); }}
                    className="font-semibold text-[#1D4ED8] hover:underline cursor-pointer shrink-0"
                  >
                    {t("assistantFullVoice", "Full voice recorder →")}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
