"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { Mic, X, Send, Sparkles, ArrowRight, Volume2, VolumeX, Square, CheckCircle2, XCircle, Loader2, Layers } from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { enqueueOfflineEntry } from "@/lib/offlineQueue";
import { findCustomerInText } from "@/lib/nameMatcher";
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
  const [multiReceipts, setMultiReceipts] = useState([]);
  const [multiSummary, setMultiSummary] = useState("");
  const [receiptSaving, setReceiptSaving] = useState(false);
  const [receiptCancelling, setReceiptCancelling] = useState(false);
  const [receiptError, setReceiptError] = useState("");
  const [supplierChoices, setSupplierChoices] = useState([]);
  const [supplierSaveState, setSupplierSaveState] = useState({ busyId: null, savedText: "", error: "" });
  const [spokenBanner, setSpokenBanner] = useState("");
  const [autoSpeak, setAutoSpeak] = useState(true);
  const recRef = useRef(null);
  const startListeningRef = useRef(null);
  const autoListenTimerRef = useRef(null);
  const speechSettleTimerRef = useRef(null);
  const latestTranscriptRef = useRef("");
  const commitSpeechRef = useRef(null);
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

  const stopListening = (submitCaptured = false) => {
    if (autoListenTimerRef.current) {
      clearTimeout(autoListenTimerRef.current);
      autoListenTimerRef.current = null;
    }
    if (speechSettleTimerRef.current) {
      clearTimeout(speechSettleTimerRef.current);
      speechSettleTimerRef.current = null;
    }
    const captured = submitCaptured ? latestTranscriptRef.current.trim() : "";
    const rec = recRef.current;
    if (rec) {
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      rec.onstart = null;
      try {
        if (submitCaptured && rec.stop) rec.stop();
        else if (rec.abort) rec.abort();
        else rec.stop?.();
      } catch {}
      recRef.current = null;
    }
    if (isMountedRef.current) setListening(false);
    if (submitCaptured && captured && commitSpeechRef.current) {
      commitSpeechRef.current(captured);
    }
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
    if (speechSettleTimerRef.current) {
      clearTimeout(speechSettleTimerRef.current);
      speechSettleTimerRef.current = null;
    }
    latestTranscriptRef.current = "";
    const rec = new SpeechRecognition();
    rec.lang = getSpeechLocale(activeLang);
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    let handledFinal = false;

    const noSpeechCopy =
      {
        en: "No speech detected. Please try again or type below.",
        hi: "आवाज़ सुनाई नहीं दी। दोबारा बोलें या नीचे लिखें।",
        mr: "आवाज ऐकू आला नाही. पुन्हा प्रयत्न करा किंवा खाली लिहा.",
        gu: "અવાજ સંભળાયો નહીં. ફરી પ્રયાસ કરો અથવા નીચે લખો.",
        bn: "কোনো কথা শোনা যায়নি। আবার বলুন বা নিচে লিখুন।",
        te: "మాట వినిపించలేదు. మళ్ళీ ప్రయత్నించండి లేదా క్రింద టైప్ చేయండి.",
        ta: "குரல் கேட்கவில்லை. மீண்டும் முயற்சிக்கவும் அல்லது கீழே தட்டச்சு செய்யவும்.",
        kn: "ಮಾತು ಕೇಳಿಸಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ ಅಥವಾ ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.",
        pa: "ਆਵਾਜ਼ ਸੁਣਾਈ ਨਹੀਂ ਦਿੱਤੀ। ਮੁੜ ਕੋਸ਼ਿਸ਼ ਕਰੋ ਜਾਂ ਹੇਠਾਂ ਲਿਖੋ।",
        ml: "ശബ്ദം കേട്ടില്ല. വീണ്ടും ശ്രമിക്കുക അല്ലെങ്കിൽ താഴെ ടൈപ്പ് ചെയ്യുക.",
        bho: "आवाज ना सुनाइल। फेर बोलीं चाहे नीचे लिखीं।",
        or: "କଥା ଶୁଣାଗଲା ନାହିଁ। ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ କିମ୍ବା ତଳେ ଲେଖନ୍ତୁ।",
      }[activeLang] || "No speech detected. Please try again or type below.";

    const commitTranscript = (explicitText) => {
      if (handledFinal) return;
      handledFinal = true;
      commitSpeechRef.current = null;
      if (speechSettleTimerRef.current) {
        clearTimeout(speechSettleTimerRef.current);
        speechSettleTimerRef.current = null;
      }
      const txt = String(explicitText ?? latestTranscriptRef.current ?? "").trim();
      if (recRef.current === rec) {
        try { rec.stop?.(); } catch {}
        recRef.current = null;
      }
      if (isMountedRef.current) setListening(false);
      if (txt) {
        setInput(txt);
        handleQuery(txt);
      } else {
        setSpokenBanner(noSpeechCopy);
      }
    };
    commitSpeechRef.current = commitTranscript;

    rec.onstart = () => setListening(true);
    rec.onresult = (evt) => {
      if (handledFinal) return;
      let finalText = "";
      let interimText = "";
      for (let i = 0; i < evt.results.length; i += 1) {
        const piece = (evt.results[i]?.[0]?.transcript || "").trim();
        if (!piece) continue;
        if (evt.results[i].isFinal) {
          finalText = finalText ? `${finalText} ${piece}` : piece;
        } else {
          interimText = interimText ? `${interimText} ${piece}` : piece;
        }
      }
      const txt = [finalText, interimText].filter(Boolean).join(" ").trim();
      if (txt) {
        latestTranscriptRef.current = txt;
        setInput(txt);
      }
      if (speechSettleTimerRef.current) {
        clearTimeout(speechSettleTimerRef.current);
        speechSettleTimerRef.current = null;
      }
      // Wait briefly on pause before submitting so trailing syllables (e.g. "देने वाला है") are captured cleanly
      if (finalText && !interimText) {
        speechSettleTimerRef.current = setTimeout(() => {
          commitTranscript();
        }, 550);
      }
    };
    const errMap = {
      en: {
        denied: "Microphone permission denied. Allow mic access in browser settings or type below.",
        noSpeech: "No speech detected. Tap the mic and speak again.",
        busy: "Microphone is unavailable or busy. Close other apps using the mic or type below.",
        network: "Network error during voice recognition. Check your connection or type below.",
        unavailable: "Voice recognition service is unavailable right now. Please type below.",
        startFail: "Could not start microphone. Please wait a second and try again, or type below.",
        badAmt: "Please use a valid positive amount.",
        badName: "Please enter a valid customer name before saving.",
      },
      hi: {
        denied: "माइक की अनुमति नहीं है। ब्राउज़र सेटिंग में माइक चालू करें या नीचे लिखें।",
        noSpeech: "आवाज़ सुनाई नहीं दी। माइक दबाएँ और फिर बोलें।",
        busy: "माइक उपलब्ध नहीं है या व्यस्त है। अन्य ऐप बंद करें या नीचे लिखें।",
        network: "वॉइस पहचान में नेटवर्क त्रुटि। इंटरनेट जांचें या नीचे लिखें।",
        unavailable: "वॉइस पहचान अभी उपलब्ध नहीं है। कृपया नीचे लिखें।",
        startFail: "माइक शुरू नहीं हो सका। एक सेकंड बाद फिर प्रयास करें या नीचे लिखें।",
        badAmt: "कृपया सही सकारात्मक राशि दर्ज करें।",
        badName: "सेव करने से पहले कृपया सही ग्राहक नाम दर्ज करें।",
      },
      mr: {
        denied: "माइक परवानगी नाकारली. ब्राउझर सेटिंगमध्ये माइक सुरू करा किंवा खाली लिहा.",
        noSpeech: "आवाज ऐकू आला नाही. माइक दाबून पुन्हा बोला.",
        busy: "माइक व्यस्त किंवा अनुपलब्ध आहे. इतर ॲप बंद करा किंवा खाली लिहा.",
        network: "व्हॉइस ओळखण्यात नेटवर्क त्रुटी. कनेक्शन तपासा किंवा खाली लिहा.",
        unavailable: "व्हॉइस ओळख सेवा सध्या उपलब्ध नाही. कृपया खाली लिहा.",
        startFail: "माइक सुरू करता आला नाही. थोड्या वेळाने पुन्हा प्रयत्न करा किंवा खाली लिहा.",
        badAmt: "कृपया वैध सकारात्मक रक्कम टाका.",
        badName: "जतन करण्यापूर्वी कृपया ग्राहकाचे वैध नाव टाका.",
      },
      gu: {
        denied: "માઇક પરવાનગી નથી. બ્રાઉઝર સેટિંગમાં માઇક ચાલુ કરો અથવા નીચે લખો.",
        noSpeech: "અવાજ સંભળાયો નહીં. માઇક દબાવીને ફરી બોલો.",
        busy: "માઇક વ્યસ્ત કે ઉપલબ્ધ નથી. બીજી એપ બંધ કરો અથવા નીચે લખો.",
        network: "વોઇસ ઓળખમાં નેટવર્ક ખામી. કનેક્શન તપાસો અથવા નીચે લખો.",
        unavailable: "વોઇસ ઓળખ સેવા હાલમાં ઉપલબ્ધ નથી. નીચે લખો.",
        startFail: "માઇક શરૂ થઈ શક્યું નહીં. એક સેકન્ડ પછી ફરી પ્રયાસ કરો અથવા નીચે લખો.",
        badAmt: "કૃપા કરીને સાચી હકારાત્મક રકમ દાખલ કરો.",
        badName: "સેવ કરતા પહેલા ગ્રાહકનું સાચું નામ દાખલ કરો.",
      },
      bn: {
        denied: "মাইক অনুমতি নেই। ব্রাউজার সেটিংস থেকে চালু করুন বা নিচে লিখুন।",
        noSpeech: "কোনো কথা শোনা যায়নি। মাইক চেপে আবার বলুন।",
        busy: "মাইক এখন ব্যস্ত বা পাওয়া যাচ্ছে না। অন্য অ্যাপ বন্ধ করুন বা নিচে লিখুন।",
        network: "ভয়েস চিনতে নেটওয়ার্ক সমস্যা। সংযোগ দেখুন বা নিচে লিখুন।",
        unavailable: "ভয়েস সেবা এখন পাওয়া যাচ্ছে না। অনুগ্রহ করে নিচে লিখুন।",
        startFail: "মাইক চালু করা যায়নি। একটু পরে আবার চেষ্টা করুন বা নিচে লিখুন।",
        badAmt: "অনুগ্রহ করে সঠিক পরিমাণ লিখুন।",
        badName: "সেভ করার আগে সঠিক গ্রাহকের নাম লিখুন।",
      },
      te: {
        denied: "మైక్ అనుమతి లేదు. బ్రౌజర్ సెట్టింగ్స్‌లో మైక్ అనుమతించండి లేదా క్రింద టైప్ చేయండి.",
        noSpeech: "మాట వినిపించలేదు. మైక్ నొక్కి మళ్ళీ మాట్లాడండి.",
        busy: "మైక్ బిజీగా ఉంది లేదా అందుబాటులో లేదు. ఇతర యాప్స్ మూసివేయండి లేదా క్రింద టైప్ చేయండి.",
        network: "వాయిస్ గుర్తింపులో నెట్‌వర్క్ లోపం. కనెక్షన్ తనిఖీ చేయండి లేదా క్రింద టైప్ చేయండి.",
        unavailable: "వాయిస్ సేవ ఇప్పుడు అందుబాటులో లేదు. క్రింద టైప్ చేయండి.",
        startFail: "మైక్ ప్రారంభం కాలేదు. ఒక్క సెకను తర్వాత ప్రయత్నించండి లేదా క్రింద టైప్ చేయండి.",
        badAmt: "దయచేసి సరైన ధనాత్మక మొత్తం నమోదు చేయండి.",
        badName: "సేవ్ చేసే ముందు సరైన కస్టమర్ పేరు నమోదు చేయండి.",
      },
      ta: {
        denied: "மைக் அனுமதி மறுக்கப்பட்டது. உலாவி அமைப்பில் அனுமதிக்கவும் அல்லது கீழே தட்டச்சு செய்யவும்.",
        noSpeech: "குரல் கேட்கவில்லை. மைக்கை அழுத்தி மீண்டும் பேசவும்.",
        busy: "மைக் கிடைக்கவில்லை அல்லது பயன்பாட்டில் உள்ளது. பிற செயலிகளை மூடவும் அல்லது கீழே தட்டச்சு செய்யவும்.",
        network: "குரல் அறிதலில் இணையப் பிழை. இணைப்பைச் சரிபார்க்கவும் அல்லது கீழே தட்டச்சு செய்யவும்.",
        unavailable: "குரல் சேவை இப்போது கிடைக்கவில்லை. கீழே தட்டச்சு செய்யவும்.",
        startFail: "மைக்கைத் தொடங்க முடியவில்லை. ஒரு நொடி கழித்து மீண்டும் முயற்சிக்கவும் அல்லது கீழே தட்டச்சு செய்யவும்.",
        badAmt: "சரியான நேர்மறைத் தொகையை உள்ளிடவும்.",
        badName: "சேமிக்கும் முன் சரியான வாடிக்கையாளர் பெயரை உள்ளிடவும்.",
      },
      kn: {
        denied: "ಮೈಕ್ ಅನುಮತಿ ನಿರಾಕರಿಸಲಾಗಿದೆ. ಬ್ರೌಸರ್ ಸೆಟ್ಟಿಂಗ್‌ನಲ್ಲಿ ಅನುಮತಿಸಿ ಅಥವಾ ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.",
        noSpeech: "ಮಾತು ಕೇಳಿಸಲಿಲ್ಲ. ಮೈಕ್ ಒತ್ತಿ ಮತ್ತೆ ಮಾತನಾಡಿ.",
        busy: "ಮೈಕ್ ಲಭ್ಯವಿಲ್ಲ ಅಥವಾ ಕಾರ್ಯನಿರತವಾಗಿದೆ. ಇತರ ಆ್ಯಪ್ ಮುಚ್ಚಿ ಅಥವಾ ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.",
        network: "ಧ್ವನಿ ಗುರುತಿಸುವಿಕೆಯಲ್ಲಿ ನೆಟ್‌ವರ್ಕ್ ದೋಷ. ಸಂಪರ್ಕ ಪರಿಶೀಲಿಸಿ ಅಥವಾ ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.",
        unavailable: "ಧ್ವನಿ ಗುರುತಿಸುವಿಕೆ ಸೇವೆ ಈಗ ಲಭ್ಯವಿಲ್ಲ. ದಯವಿಟ್ಟು ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.",
        startFail: "ಮೈಕ್ ಪ್ರಾರಂಭಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಒಂದು ಕ್ಷಣ ಕಾಯಿರಿ ಅಥವಾ ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.",
        badAmt: "ದಯವಿಟ್ಟು ಮಾನ್ಯವಾದ ಧನಾತ್ಮಕ ಮೊತ್ತ ನಮೂದಿಸಿ.",
        badName: "ಉಳಿಸುವ ಮೊದಲು ದಯವಿಟ್ಟು ಮಾನ್ಯ ಗ್ರಾಹಕರ ಹೆಸರನ್ನು ನಮೂದಿಸಿ.",
      },
      pa: {
        denied: "ਮਾਈਕ ਦੀ ਇਜਾਜ਼ਤ ਨਹੀਂ। ਬ੍ਰਾਊਜ਼ਰ ਸੈਟਿੰਗ ਵਿੱਚ ਮਾਈਕ ਚਾਲੂ ਕਰੋ ਜਾਂ ਹੇਠਾਂ ਲਿਖੋ।",
        noSpeech: "ਆਵਾਜ਼ ਸੁਣਾਈ ਨਹੀਂ ਦਿੱਤੀ। ਮਾਈਕ ਦਬਾ ਕੇ ਮੁੜ ਬੋਲੋ।",
        busy: "ਮਾਈਕ ਵਿਅਸਤ ਜਾਂ ਉਪਲਬਧ ਨਹੀਂ। ਹੋਰ ਐਪਾਂ ਬੰਦ ਕਰੋ ਜਾਂ ਹੇਠਾਂ ਲਿਖੋ।",
        network: "ਆਵਾਜ਼ ਪਛਾਣ ਵਿੱਚ ਨੈੱਟਵਰਕ ਗਲਤੀ। ਇੰਟਰਨੈੱਟ ਜਾਂਚੋ ਜਾਂ ਹੇਠਾਂ ਲਿਖੋ।",
        unavailable: "ਆਵਾਜ਼ ਸੇਵਾ ਇਸ ਵੇਲੇ ਉਪਲਬਧ ਨਹੀਂ। ਕਿਰਪਾ ਕਰਕੇ ਹੇਠਾਂ ਲਿਖੋ।",
        startFail: "ਮਾਈਕ ਸ਼ੁਰੂ ਨਹੀਂ ਹੋ ਸਕਿਆ। ਇੱਕ ਪਲ ਰੁਕ ਕੇ ਮੁੜ ਕੋਸ਼ਿਸ਼ ਕਰੋ ਜਾਂ ਹੇਠਾਂ ਲਿਖੋ।",
        badAmt: "ਕਿਰਪਾ ਕਰਕੇ ਸਹੀ ਰਕਮ ਲਿਖੋ।",
        badName: "ਸੇਵ ਕਰਨ ਤੋਂ ਪਹਿਲਾਂ ਸਹੀ ਗਾਹਕ ਦਾ ਨਾਮ ਲਿਖੋ।",
      },
      ml: {
        denied: "മൈക്ക് അനുമതി നിഷേധിച്ചു. ബ്രൗസർ ക്രമീകരണത്തിൽ അനുവദിക്കുക അല്ലെങ്കിൽ താഴെ ടൈപ്പ് ചെയ്യുക.",
        noSpeech: "ശബ്ദം കേട്ടില്ല. മൈക്ക് അമർത്തി വീണ്ടും സംസാരിക്കുക.",
        busy: "മൈക്ക് തിരക്കിലോ ലഭ്യമല്ലാത്തതോ ആണ്. മറ്റ് ആപ്പുകൾ അടയ്ക്കുക അല്ലെങ്കിൽ താഴെ ടൈപ്പ് ചെയ്യുക.",
        network: "വോയ്സ് തിരിച്ചറിയലിൽ നെറ്റ്‌വർക്ക് പിശക്. കണക്ഷൻ പരിശോധിക്കുക അല്ലെങ്കിൽ താഴെ ടൈപ്പ് ചെയ്യുക.",
        unavailable: "വോയ്സ് സേവനം ഇപ്പോൾ ലഭ്യമല്ല. ദയവായി താഴെ ടൈപ്പ് ചെയ്യുക.",
        startFail: "മൈക്ക് തുടങ്ങാനായില്ല. ഒരു നിമിഷം കഴിഞ്ഞ് വീണ്ടും ശ്രമിക്കുക അല്ലെങ്കിൽ താഴെ ടൈപ്പ് ചെയ്യുക.",
        badAmt: "ശരിയായ തുക നൽകുക.",
        badName: "സേവ് ചെയ്യുന്നതിന് മുമ്പ് ശരിയായ ഉപഭോക്തൃ പേര് നൽകുക.",
      },
      bho: {
        denied: "माइक के अनुमति नइखे। ब्राउज़र सेटिंग से चालू करीं चाहे नीचे लिखीं।",
        noSpeech: "आवाज ना सुनाइल। माइक दबा के फेर बोलीं।",
        busy: "माइक अभी व्यस्त बा। दोसर ऐप बंद करीं चाहे नीचे लिखीं।",
        network: "आवाज पहचाने में नेटवर्क दिक्कत। कनेक्शन जांचीं चाहे नीचे लिखीं।",
        unavailable: "आवाज सेवा अभी उपलब्ध नइखे। कृपया नीचे लिखीं।",
        startFail: "माइक शुरू ना हो सकल। एक सेकंड बाद फिर कोशिश करीं चाहे नीचे लिखीं।",
        badAmt: "कृपया सही पइसा लिखीं।",
        badName: "सेव करे से पहिले सही ग्राहक के नाम लिखीं।",
      },
      or: {
        denied: "ମାଇକ୍ ଅନୁମତି ନାହିଁ। ବ୍ରାଉଜର୍ ସେଟିଂରେ ଚାଲୁ କରନ୍ତୁ କିମ୍ବା ତଳେ ଲେଖନ୍ତୁ।",
        noSpeech: "କଥା ଶୁଣାଗଲା ନାହିଁ। ମାଇକ୍ ଦବାଇ ପୁଣି କୁହନ୍ତୁ।",
        busy: "ମାଇକ୍ ବ୍ୟସ୍ତ ଅଛି। ଅନ୍ୟ ଆପ୍ ବନ୍ଦ କରନ୍ତୁ କିମ୍ବା ତଳେ ଲେଖନ୍ତୁ।",
        network: "ଭଏସ୍ ଚିହ୍ନଟରେ ନେଟୱାର୍କ ତ୍ରୁଟି। ସଂଯୋଗ ଯାଞ୍ଚ କରନ୍ତୁ କିମ୍ବା ତଳେ ଲେଖନ୍ତୁ।",
        unavailable: "ଭଏସ୍ ସେବା ଏବେ ଉପଲବ୍ଧ ନାହିଁ। ଦୟାକରି ତଳେ ଲେଖନ୍ତୁ।",
        startFail: "ମାଇକ୍ ଆରମ୍ଭ ହୋଇପାରିଲା ନାହିଁ। କିଛି କ୍ଷଣ ପରେ ଚେଷ୍ଟା କରନ୍ତୁ କିମ୍ବା ତଳେ ଲେଖନ୍ତୁ।",
        badAmt: "ଦୟାକରି ସଠିକ୍ ଟଙ୍କା ଲେଖନ୍ତୁ।",
        badName: "ସେଭ୍ କରିବା ପୂର୍ବରୁ ସଠିକ୍ ଗ୍ରାହକଙ୍କ ନାମ ଲେଖନ୍ତୁ।",
      },
    };
    const eCopy = errMap[activeLang] || errMap.en;
    rec.onerror = (evt) => {
      if (speechSettleTimerRef.current) {
        clearTimeout(speechSettleTimerRef.current);
        speechSettleTimerRef.current = null;
      }
      commitSpeechRef.current = null;
      setListening(false);
      const code = evt?.error;
      if (code === "aborted") return;
      if (code === "not-allowed" || code === "service-not-allowed") {
        setSpokenBanner(eCopy.denied);
      } else if (code === "no-speech") {
        const partial = latestTranscriptRef.current.trim();
        if (partial && !handledFinal) {
          commitTranscript(partial);
          return;
        }
        setSpokenBanner(eCopy.noSpeech);
      } else if (code === "audio-capture") {
        setSpokenBanner(eCopy.busy);
      } else if (code === "network") {
        setSpokenBanner(eCopy.network);
      } else {
        setSpokenBanner(eCopy.unavailable);
      }
    };
    rec.onend = () => {
      setListening(false);
      if (!handledFinal && latestTranscriptRef.current.trim()) {
        commitTranscript();
      }
    };
    recRef.current = rec;
    try {
      rec.start();
    } catch {
      commitSpeechRef.current = null;
      setListening(false);
      recRef.current = null;
      setSpokenBanner(eCopy.startFail);
    }
  };
  startListeningRef.current = startListening;

  const handleConfirmSaveReceipt = async (draftOverride) => {
    const draft = draftOverride || receipt;
    if (!draft || draft.stage !== "preview" || receiptSaving) return;
    const copy = getReceiptCopy(activeLang);
    const errText = {
      badAmt: {
        en: "Please use a valid positive amount.",
        hi: "कृपया सही सकारात्मक राशि दर्ज करें।",
        mr: "कृपया वैध सकारात्मक रक्कम टाका.",
        gu: "કૃપા કરીને સાચી હકારાત્મક રકમ દાખલ કરો.",
        bn: "অনুগ্রহ করে সঠিক পরিমাণ লিখুন।",
        te: "దయచేసి సరైన ధనాత్మక మొత్తం నమోదు చేయండి.",
        ta: "சரியான நேர்மறைத் தொகையை உள்ளிடவும்.",
        kn: "ದಯವಿಟ್ಟು ಮಾನ್ಯ ಧನಾತ್ಮಕ ಮೊತ್ತ ನಮೂದಿಸಿ.",
        pa: "ਕਿਰਪਾ ਕਰਕੇ ਸਹੀ ਰਕਮ ਲਿਖੋ।",
        ml: "ശരിയായ തുക നൽകുക.",
        bho: "कृपया सही पइसा लिखीं।",
        or: "ଦୟାକରି ସଠିକ୍ ଟଙ୍କା ଲେଖନ୍ତୁ।",
      }[activeLang] || "Please use a valid positive amount.",
      badName: {
        en: "Please enter a valid customer name before saving.",
        hi: "सेव करने से पहले कृपया सही ग्राहक नाम दर्ज करें।",
        mr: "जतन करण्यापूर्वी कृपया ग्राहकाचे वैध नाव टाका.",
        gu: "સેવ કરતા પહેલા ગ્રાહકનું સાચું નામ દાખલ કરો.",
        bn: "সেভ করার আগে সঠিক গ্রাহকের নাম লিখুন।",
        te: "సేవ్ చేసే ముందు సరైన కస్టమర్ పేరు నమోదు చేయండి.",
        ta: "சேமிக்கும் முன் சரியான வாடிக்கையாளர் பெயரை உள்ளிடவும்.",
        kn: "ಉಳಿಸುವ ಮೊದಲು ಮಾನ್ಯ ಗ್ರಾಹಕರ ಹೆಸರನ್ನು ನಮೂದಿಸಿ.",
        pa: "ਸੇਵ ਕਰਨ ਤੋਂ ਪਹਿਲਾਂ ਸਹੀ ਗਾਹਕ ਦਾ ਨਾਮ ਲਿਖੋ।",
        ml: "സേവ് ചെയ്യുന്നതിന് മുമ്പ് ശരിയായ ഉപഭോക്തൃ പേര് നൽകുക.",
        bho: "सेव करे से पहिले सही ग्राहक के नाम लिखीं।",
        or: "ସେଭ୍ କରିବା ପୂର୍ବରୁ ସଠିକ୍ ଗ୍ରାହକଙ୍କ ନାମ ଲେଖନ୍ତୁ।",
      }[activeLang] || "Please enter a valid customer name before saving.",
    };
    const parsedAmount = Number(draft.amount);
    if (!parsedAmount || parsedAmount <= 0) {
      setReceiptError(errText.badAmt);
      return;
    }

    const isCashbook = draft.type === "cashbook_in" || draft.type === "cashbook_out";
    const trimmedName = (draft.customerName || "").trim();
    if (!isCashbook && !trimmedName) {
      setReceiptError(errText.badName);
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

  const handleConfirmSaveMultiReceipts = async () => {
    if (!multiReceipts.length || multiReceipts[0]?.stage !== "preview" || receiptSaving) return;
    const copy = getReceiptCopy(activeLang);
    for (let i = 0; i < multiReceipts.length; i += 1) {
      const it = multiReceipts[i];
      const isCb = it.type === "cashbook_in" || it.type === "cashbook_out";
      if (!Number(it.amount) || Number(it.amount) <= 0) {
        setReceiptError(`Receipt #${i + 1}: Please enter a valid positive amount.`);
        return;
      }
      if (!isCb && !String(it.customerName || "").trim()) {
        setReceiptError(`Receipt #${i + 1}: Please enter a customer name.`);
        return;
      }
    }

    const payloadEntries = multiReceipts.map((it) => {
      const isCb = it.type === "cashbook_in" || it.type === "cashbook_out";
      const party = isCb ? (it.customerName || "").trim() || "Cash Entry" : (it.customerName || "").trim();
      return {
        customerName: isCb ? undefined : party,
        amount: Number(it.amount),
        type: it.type,
        paymentMode: it.type === "credit" ? null : it.paymentMode || "cash",
        paymentMethod: it.type === "credit" ? "cash" : it.paymentMode || "cash",
        transactionDate: it.transactionDate || null,
        dueDate: it.type === "payment" ? null : it.dueDate || null,
        note: it.note?.trim() || `${it.type} entry`,
        status: it.type === "credit" ? "pending" : "paid",
        needsClarification: false,
      };
    });

    setReceiptSaving(true);
    setReceiptError("");
    const totalAmtText = payloadEntries.reduce((s, x) => s + x.amount, 0).toLocaleString("en-IN");
    const firstParty = multiReceipts[0]?.customerName || "Customer";

    try {
      const res = await apiClient.createEntriesBatch(payloadEntries);
      if (res?.success) {
        const savedList = res.data?.items || res.data?.entries || [];
        const msg =
          multiSummary ||
          copy.savedMsg(firstParty, totalAmtText);
        setMultiReceipts((prev) =>
          prev.map((it, idx) => ({
            ...it,
            stage: "saved",
            entryId: savedList[idx]?.entry?._id || savedList[idx]?._id || null,
            receiptId: savedList[idx]?.receipt?.receiptId || `BATCH-${idx + 1}`,
            queuedOffline: false,
            timestamp: formatISTNow(),
          }))
        );
        setReply({
          intent: "receipt_saved",
          language: activeLang,
          answer: msg,
          highlights: [],
          actions: [{ label: t("assistantOpenLedger", "View Full Ledger"), href: "/history" }],
        });
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("srutik:ledger-updated"));
        }
        say(msg, activeLang);
      } else {
        setReceiptError(res?.message || copy.saveErrorMsg());
        say(copy.saveErrorMsg(), activeLang);
      }
    } catch (err) {
      if (err?.isNetworkError) {
        payloadEntries.forEach((p) =>
          enqueueOfflineEntry({
            ...p,
            voiceTranscript: input || "Voice multi-receipt",
          })
        );
        const msg = copy.savedOfflineMsg(firstParty, totalAmtText);
        setMultiReceipts((prev) =>
          prev.map((it) => ({
            ...it,
            stage: "saved",
            receiptId: "OFFLINE",
            queuedOffline: true,
            timestamp: formatISTNow(),
          }))
        );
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

  const handleCancelMultiReceipts = () => {
    const copy = getReceiptCopy(activeLang);
    const msg = copy.previewCancelledMsg();
    setMultiReceipts((prev) => prev.map((it) => ({ ...it, stage: "cancelled" })));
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
  };

  const handleResetReceiptFlow = () => {
    setReceipt(null);
    setMultiReceipts([]);
    setMultiSummary("");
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
    if (multiReceipts.length > 0 && multiReceipts[0]?.stage === "preview") {
      if (CONFIRM_CMD_RE.test(q)) {
        setInput("");
        await handleConfirmSaveMultiReceipts();
        return;
      }
      if (CANCEL_CMD_RE.test(q)) {
        setInput("");
        handleCancelMultiReceipts();
        return;
      }
    }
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
      const quickQuery = isQuestionOrMathQuery(q);
      if (quickQuery) {
        const aiRes = await apiClient.askSrutikAI(q, useLang).catch(() => null);
        setReceipt(null);
        setMultiReceipts([]);
        setMultiSummary("");
        if (aiRes?.success && aiRes.data) {
          setVoiceParsed(null);
          setReply(aiRes.data);
          say(aiRes.data.answer, aiRes.data.language || useLang);
        }
        return;
      }

      const voiceRes = await apiClient.parseVoice(q, useLang).catch(() => null);
      const parsed = voiceRes?.success ? voiceRes.data : null;
      const looksLikeQuery = Boolean(parsed?.isQuery);

      // Show Multi-Receipt Preview immediately for compound transactions (e.g. deduction / installments)
      if (!looksLikeQuery && parsed?.isMultiEntry && Array.isArray(parsed.items) && parsed.items.length >= 2) {
        const replyLang = useLang;
        const langPack = UI_TRANSLATIONS[replyLang] || {};
        const nowStr = formatISTNow();
        const drafts = parsed.items.map((it, idx) => {
          const itemType = it.type || "credit";
          const isCb = itemType === "cashbook_in" || itemType === "cashbook_out";
          return {
            id: `mr-${Date.now()}-${idx}`,
            stage: "preview",
            customerName: it.customerName || (isCb ? langPack.cashbook || "Cash Entry" : parsed.customerName || ""),
            amount: Number(it.amount || 0),
            type: itemType,
            paymentMode: it.paymentMode || null,
            transactionDate: it.transactionDate || parsed.transactionDate || null,
            dueDate: itemType === "payment" ? null : it.dueDate || parsed.dueDate || null,
            note: it.note || "",
            raw: it.raw || q,
            entryId: null,
            receiptId: null,
            queuedOffline: false,
            timestamp: nowStr,
          };
        });
        const validDrafts = drafts.filter((d) => d.amount > 0);
        if (validDrafts.length >= 2) {
          const summaryTxt = parsed.netSummary || `${validDrafts.length} receipts ready`;
          const previewMsg =
            replyLang === "hi"
              ? `${validDrafts.length} रसीद प्रीव्यू तैयार हैं (${summaryTxt})। सेव करने के लिए "कन्फर्म" दबाएँ।`
              : `${validDrafts.length} receipt previews ready (${summaryTxt}). Tap Confirm All to save.`;
          setVoiceParsed(parsed);
          setReceipt(null);
          setMultiReceipts(validDrafts);
          setMultiSummary(parsed.netSummary || "");
          setReply({
            intent: "receipt_preview",
            language: replyLang,
            answer: previewMsg,
            highlights: [],
            actions: [],
          });
          say(previewMsg, replyLang);
          return;
        }
      }

      // Show Preview Receipt immediately from parseVoice without blocking on askSrutikAI
      if (!looksLikeQuery && !parsed?.isMultiEntry && !parsed?.isSupplierIntent && parsed?.amount > 0) {
        const replyLang = useLang;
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
        setMultiReceipts([]);
        setMultiSummary("");
        setReceipt({
          stage: "preview",
          customerName: partyName,
          amount: Number(parsed.amount),
          type,
          paymentMode: type === "credit" ? null : parsed.paymentMode || null,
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

      // Reset supplier picker state on each new query
      setSupplierChoices([]);
      setSupplierSaveState({ busyId: null, savedText: "", error: "" });

      // Only invoke askSrutikAI (passing pre-parsed voice data) when utterance is a query, supplier intent, unclear, or missing amount
      const aiRes = await apiClient.askSrutikAI(q, useLang, parsed).catch(() => null);
      const isOffTopic = Boolean(aiRes?.data?.offTopic);

      // Show standard Srutik AI reply (or off-topic refusal)
      setReceipt(null);
      setMultiReceipts([]);
      setMultiSummary("");

      // Dynamically fetch real suppliers & cross-script match spoken name (e.g. "त्रिशू होलसेलर" -> "Trishu")
      if (parsed?.isSupplierIntent && parsed?.amount > 0 && !isOffTopic) {
        try {
          const supRes = await apiClient.getSuppliers();
          const supList = Array.isArray(supRes?.data?.items)
            ? supRes.data.items
            : Array.isArray(supRes?.data)
            ? supRes.data
            : [];
          if (supRes?.success && supList.length > 0) {
            const matched =
              findCustomerInText(supList, q) ||
              (parsed.supplierName ? findCustomerInText(supList, parsed.supplierName) : null);
            const ordered = matched
              ? [
                  { ...matched, _autoMatched: true },
                  ...supList.filter((s) => s._id !== matched._id),
                ]
              : supList;
            setSupplierChoices(ordered);
          }
        } catch {
          setSupplierChoices([]);
        }
      }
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
              <div className="h-1 w-full bg-[#1579E6] shrink-0 overflow-hidden">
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
                  <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#1579E6] flex items-center justify-center shrink-0">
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
                        ? "bg-blue-50 text-[#1579E6] border-blue-200"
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
                      onClick={listening ? () => stopListening(true) : startListening}
                      aria-label={listening ? t("assistantListening", "Listening") : t("assistantTapToSpeak", "Tap mic to speak")}
                      className={`relative z-10 w-[76px] h-[76px] sm:w-[88px] sm:h-[88px] rounded-full flex items-center justify-center cursor-pointer transition-all shadow-xl ${
                        listening
                          ? "bg-red-600 hover:bg-red-700 text-white shadow-red-500/35 ring-4 ring-red-100"
                          : "bg-[#1579E6] hover:bg-[#0D3E7C] text-white shadow-blue-600/30 ring-4 ring-blue-100"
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
                    className="flex-1 min-w-0 px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1579E6]"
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
                  <p className="text-xs text-[#1579E6] font-medium">{spokenBanner}</p>
                )}

                {/* Localized Quick Chips (hidden when previewing/showing receipt to keep focus clear) */}
                {!receipt && multiReceipts.length === 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {quickChips.map((chip) => (
                      <button
                        key={chip}
                        onClick={() => { setInput(chip); handleQuery(chip); }}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-blue-50 hover:text-[#1579E6] text-xs font-medium text-slate-700 cursor-pointer transition-colors text-left"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                )}

                {/* Loading State */}
                {loading && (
                  <div className="p-4 rounded-2xl bg-slate-50 text-xs text-slate-500 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#1579E6] animate-pulse" />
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
                            ? "bg-[#1579E6] text-white border-[#1579E6]"
                            : "bg-white text-slate-600 border-slate-200 hover:border-[#1579E6]"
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
                    {!receipt && multiReceipts.length === 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {!reply.offTopic && voiceParsed?.isSupplierIntent && voiceParsed?.amount > 0 && (
                          <div className="w-full p-3.5 rounded-2xl bg-[#F3FBE6] border border-[#C7E9A5] space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-bold text-[#1B3B1A]">
                                {activeLang === "hi" ? "किस व्यापारी का हिसाब है?" : "Which supplier is this for?"}
                              </p>
                              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white border border-[#C7E9A5] text-[#2E5D2C] whitespace-nowrap">
                                {voiceParsed.supplierAction === "purchase"
                                  ? activeLang === "hi" ? "माल बिल" : "Stock Bill"
                                  : activeLang === "hi" ? "भुगतान" : "Payment"}{" "}
                                · ₹{Number(voiceParsed.amount).toLocaleString("en-IN")}
                              </span>
                            </div>

                            {supplierSaveState.savedText ? (
                              <div className="p-2.5 rounded-xl bg-white border border-[#C7E9A5] text-xs font-bold text-[#2E5D2C]">
                                {supplierSaveState.savedText}
                              </div>
                            ) : (
                              <>
                                {supplierSaveState.error && (
                                  <p className="text-xs font-semibold text-rose-600">{supplierSaveState.error}</p>
                                )}
                                {supplierChoices.length > 0 ? (
                                  <div className="flex flex-wrap gap-2">
                                    {supplierChoices.map((sup) => (
                                      <button
                                        key={sup._id}
                                        type="button"
                                        disabled={Boolean(supplierSaveState.busyId)}
                                        onClick={async () => {
                                          setSupplierSaveState({ busyId: sup._id, savedText: "", error: "" });
                                          try {
                                            const actionType = voiceParsed.supplierAction === "purchase" ? "purchase" : "payment";
                                            const saveRes = await apiClient.addSupplierEntry(sup._id, {
                                              type: actionType,
                                              amount: Number(voiceParsed.amount),
                                              paymentMode: actionType === "payment" ? voiceParsed.paymentMode || "cash" : undefined,
                                              note: voiceParsed.note || voiceParsed.raw || "",
                                            });
                                            if (saveRes?.success) {
                                              const savedMsg =
                                                activeLang === "hi"
                                                  ? `✓ ${sup.name} के खाते में ₹${Number(voiceParsed.amount).toLocaleString("en-IN")} सेव हो गया`
                                                  : `✓ Saved ₹${Number(voiceParsed.amount).toLocaleString("en-IN")} in ${sup.name}'s supplier ledger`;
                                              setSupplierSaveState({ busyId: null, savedText: savedMsg, error: "" });
                                              say(savedMsg, activeLang);
                                            } else {
                                              setSupplierSaveState({
                                                busyId: null,
                                                savedText: "",
                                                error: saveRes?.message || (activeLang === "hi" ? "सेव नहीं हो पाया" : "Could not save entry"),
                                              });
                                            }
                                          } catch (err) {
                                            setSupplierSaveState({
                                              busyId: null,
                                              savedText: "",
                                              error: err?.message || (activeLang === "hi" ? "सेव नहीं हो पाया" : "Could not save entry"),
                                            });
                                          }
                                        }}
                                        className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-[#0A1F44] text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors ${
                                          sup._autoMatched
                                            ? "bg-[#EAF6FF] border-[#1579E6] ring-2 ring-[#1579E6]/20"
                                            : "bg-white hover:bg-[#EAF6FF] border-[#C7E9A5] hover:border-[#1579E6]"
                                        }`}
                                      >
                                        {sup._autoMatched && (
                                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#1579E6] text-white">
                                            {activeLang === "hi" ? "✓ मिला" : "✓ Match"}
                                          </span>
                                        )}
                                        <span>{sup.name}</span>
                                        <span className="text-[11px] font-semibold text-[#4D627A] tabular-nums">
                                          · ₹{Number(sup.totalPayable || 0).toLocaleString("en-IN")}
                                        </span>
                                      </button>
                                    ))}
                                  </div>
                                ) : (
                                  <p className="text-xs text-[#2E5D2C]">
                                    {activeLang === "hi"
                                      ? "अभी कोई व्यापारी जुड़ा नहीं है। नीचे से नया व्यापारी जोड़ें।"
                                      : "No suppliers added yet. Open Suppliers to add one."}
                                  </p>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    closeAssistant();
                                    router.push("/suppliers");
                                  }}
                                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#1579E6] hover:bg-[#0D3E7C] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  {t("assistantOpenSuppliers", "Open Suppliers")} <ArrowRight size={13} />
                                </button>
                              </>
                            )}
                          </div>
                        )}
                        {Array.isArray(reply.actions) &&
                          reply.actions.map((act) => (
                            <button
                              key={act.label}
                              onClick={() => { closeAssistant(); router.push(act.href); }}
                              className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-800 hover:border-[#1579E6] flex items-center gap-1 cursor-pointer"
                            >
                              {act.label} <ArrowRight size={12} />
                            </button>
                          ))}
                      </div>
                    )}
                  </motion.div>
                )}

                {/* Multi-Receipt Compound Flow (deductions, balance cuts, split installments) */}
                {!loading && multiReceipts.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-blue-50 border border-blue-200">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#1579E6] min-w-0">
                        <Layers size={14} className="shrink-0" />
                        <span className="truncate">
                          {multiSummary || `${multiReceipts.length} Receipts`}
                        </span>
                      </div>
                      <span className="text-[11px] font-bold text-slate-600 shrink-0 tabular-nums">
                        {multiReceipts.length}x
                      </span>
                    </div>

                    {multiReceipts.map((item, idx) => (
                      <AssistantReceiptCard
                        key={item.id}
                        receipt={item}
                        shopName={shopName}
                        compactMulti={true}
                        indexLabel={`#${idx + 1}`}
                        onRemoveDraft={
                          multiReceipts.length > 1 && item.stage === "preview"
                            ? () => setMultiReceipts((prev) => prev.filter((x) => x.id !== item.id))
                            : null
                        }
                        onUpdateDraft={(patch) =>
                          setMultiReceipts((prev) =>
                            prev.map((x) => (x.id === item.id ? { ...x, ...patch } : x))
                          )
                        }
                        onDone={handleResetReceiptFlow}
                      />
                    ))}

                    {receiptError && (
                      <p className="text-xs font-medium text-red-600 px-1">{receiptError}</p>
                    )}

                    {multiReceipts[0]?.stage === "preview" ? (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={receiptSaving}
                          onClick={handleConfirmSaveMultiReceipts}
                          className="flex-1 h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                        >
                          {receiptSaving ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={15} />}
                          {receiptSaving
                            ? t("assistantSaving", "Saving...")
                            : `${t("assistantConfirmSave", "Confirm & Save")} (${multiReceipts.length})`}
                        </button>
                        <button
                          type="button"
                          disabled={receiptSaving}
                          onClick={handleCancelMultiReceipts}
                          className="h-10 px-3.5 rounded-xl bg-white border border-red-200 text-red-600 hover:bg-red-50 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <XCircle size={14} /> {t("cancel", "Cancel")}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={handleResetReceiptFlow}
                        className="w-full h-10 px-4 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
                      >
                        {t("assistantDone", "Done")}
                      </button>
                    )}
                  </div>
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
                        transactionDate: receipt.transactionDate || "",
                        dueDate: receipt.dueDate || "",
                        note: receipt.note || "",
                        transcript: receipt.raw || input,
                      }).toString();
                      router.push(`/confirm?${qs}`);
                    }}
                    onDone={handleResetReceiptFlow}
                  />
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
