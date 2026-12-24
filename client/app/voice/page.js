"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import { Mic, X, Volume2, VolumeX, Send, Check, RotateCcw } from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { useAuth } from "@/context/AuthContext";

const DEMO_TRANSCRIPTS = [
  "Ramesh ko 2000 udhaar diya kal dega",
  "Priya Sharma paid 1200 rupees just now",
  "Bought vegetables for 500 rupees",
];

const BAR_COUNT = 28;
const FALLBACK_WEIGHTS = Array.from({ length: BAR_COUNT }, (_, i) =>
  Math.round(14 + Math.sin(i * 0.65) * 14 + ((i * 7) % 10))
);

const voiceTranslations = {
  en: {
    tapToSpeak: "Tap to Speak",
    subTap: "Speak transaction details or type below",
    listening: "Listening...",
    subListening: "Live transcript updates as you speak",
    analyzing: "Parsing intent...",
    extracted: "Ready to review",
    subExtracted: "Tap any field to edit before saving",
    demoSimulation: "Simulation Mode",
    langHint: "Matches your preferred language or English",
    realtimeTranscript: "Transcript",
    saveDetails: "Continue to Confirm",
    speakAgain: "Speak Again",
    typePlaceholder: "Or type e.g. \"Ramesh ko 500 udhaar diya kal dega\"",
    parseText: "Parse",
  },
  hi: {
    tapToSpeak: "बोलने के लिए टैप करें",
    subTap: "लेन-देन रिकॉर्ड करने के लिए बोलें या लिखें",
    listening: "सुन रहे हैं...",
    subListening: "बोलते समय शब्द यहाँ दिखेंगे",
    analyzing: "विश्लेषण कर रहे हैं...",
    extracted: "समीक्षा के लिए तैयार",
    subExtracted: "सहेजने से पहले कोई भी फ़ील्ड बदलें",
    demoSimulation: "सिमुलेशन मोड",
    langHint: "आपकी चुनी भाषा या अंग्रेजी में बोलें",
    realtimeTranscript: "प्रतिलेख",
    saveDetails: "सत्यापित करें और आगे बढ़ें",
    speakAgain: "फिर से बोलें",
    typePlaceholder: "या लिखें उदा. \"रमेश को 500 उधार दिया\"",
    parseText: "समझें",
  },
  mr: {
    tapToSpeak: "बोलण्यासाठी टॅप करा",
    subTap: "व्यवहार नोंदवण्यासाठी बोला किंवा टाईप करा",
    listening: "ऐकत आहे...",
    subListening: "बोलताना शब्द येथे दिसतील",
    analyzing: "विश्लेषण करत आहे...",
    extracted: "तपासणीसाठी तयार",
    subExtracted: "जतन करण्यापूर्वी कोणतेही मूल्य बदला",
    demoSimulation: "सिम्युलेशन मोड",
    langHint: "पसंतीची भाषा किंवा इंग्रजीत बोला",
    realtimeTranscript: "मसुदा",
    saveDetails: "पडताळणी करून पुढे जा",
    speakAgain: "पुन्हा बोला",
    typePlaceholder: "किंवा टाईप करा उदा. \"Ramesh la 500 udhar dile\"",
    parseText: "ओळखा",
  },
};

function buildSpokenReadback(parsed, lang) {
  const amt = parsed.amount || 0;
  const name = parsed.customerName || (lang === "hi" ? "ग्राहक" : "customer");
  if (lang === "hi") {
    if (parsed.type === "payment") return `${name} से ${amt} रुपये भुगतान प्राप्त हुआ`;
    if (parsed.type === "cashbook_out") return `${amt} रुपये का खर्च दर्ज किया गया`;
    if (parsed.type === "cashbook_in") return `${amt} रुपये की बिक्री दर्ज की गई`;
    return `${name} के खाते में ${amt} रुपये उधार जोड़ा गया`;
  }
  if (parsed.type === "payment") return `Payment of ${amt} rupees from ${name}`;
  if (parsed.type === "cashbook_out") return `Expense of ${amt} rupees recorded`;
  if (parsed.type === "cashbook_in") return `Income of ${amt} rupees recorded`;
  return `Credit of ${amt} rupees for ${name}`;
}

export default function VoicePage() {
  const router = useRouter();
  const { user } = useAuth();
  const lang = user?.language && voiceTranslations[user.language] ? user.language : "en";
  const t = voiceTranslations[lang];

  const [state, setState] = useState("idle"); // idle | listening | processing | done
  const [transcript, setTranscript] = useState("");
  const [manualText, setManualText] = useState("");
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");
  const [useSimulation, setUseSimulation] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [bars, setBars] = useState(() => Array(BAR_COUNT).fill(8));
  const [speechLang, setSpeechLang] = useState("en-IN");

  // Inline editable parsed intent state
  const [parsed, setParsed] = useState({
    customer: "",
    amount: "",
    type: "credit",
    dueDate: "",
    note: "",
    confidence: 0,
    raw: "",
  });

  const recognitionRef = useRef(null);
  const audioCtxRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const rafRef = useRef(null);
  const isListeningRef = useRef(false);

  useEffect(() => {
    const map = { en: "en-IN", hi: "hi-IN", ta: "ta-IN", mr: "mr-IN", gu: "gu-IN", bho: "hi-IN" };
    setSpeechLang(map[user?.language] || "en-IN");
    if (typeof window !== "undefined") {
      const savedTts = localStorage.getItem("voicekhata_tts");
      if (savedTts !== null) setTtsEnabled(savedTts === "true");
    }
  }, [user]);

  const stopAudioVisualizer = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setBars(Array(BAR_COUNT).fill(8));
  }, []);

  const startAudioVisualizer = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      const freqData = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        analyser.getByteFrequencyData(freqData);
        const nextBars = Array.from({ length: BAR_COUNT }, (_, i) => {
          const val = freqData[i % freqData.length] || 0;
          return Math.max(8, Math.round((val / 255) * 48) + 8);
        });
        setBars(nextBars);
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      // Fallback handled cleanly by simulation wave bars
    }
  }, []);

  const speakFeedback = useCallback(
    (data) => {
      if (!ttsEnabled || typeof window === "undefined" || !("speechSynthesis" in window)) return;
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(buildSpokenReadback(data, lang));
        utter.lang = speechLang;
        utter.rate = 1.0;
        window.speechSynthesis.speak(utter);
      } catch {
        // Ignore TTS unsupported environments
      }
    },
    [ttsEnabled, lang, speechLang]
  );

  const parseAndPresent = useCallback(
    async (text) => {
      const trimmed = (text || "").trim();
      if (!trimmed) return;
      setTranscript(trimmed);
      setState("processing");
      setProgress(25);
      const timer = setInterval(() => setProgress((p) => Math.min(92, p + 18)), 120);

      let resultData = {
        customerName: "",
        amount: 0,
        type: "credit",
        dueDate: null,
        note: "",
        confidence: 0.75,
      };

      try {
        const res = await apiClient.parseVoice(trimmed);
        if (res?.success && res?.data) {
          resultData = res.data;
        }
      } catch {
        const amountMatch = trimmed.match(/(\d[\d,]*)/);
        resultData = {
          customerName: "",
          amount: amountMatch ? parseInt(amountMatch[1].replace(/,/g, ""), 10) : 500,
          type: /paid|mila|aaya|diya/i.test(trimmed) ? "payment" : "credit",
          dueDate: null,
          note: trimmed,
          confidence: 0.7,
        };
      } finally {
        clearInterval(timer);
        setProgress(100);
        const nextParsed = {
          customer: resultData.customerName || "",
          amount: resultData.amount ? String(resultData.amount) : "",
          type: resultData.type || "credit",
          dueDate: resultData.dueDate || "",
          note: resultData.note || "",
          confidence: Math.round((resultData.confidence || 0.8) * 100),
          raw: trimmed,
        };
        setParsed(nextParsed);
        localStorage.setItem(
          "voice_intent",
          JSON.stringify({
            customer: nextParsed.customer,
            amount: Number(nextParsed.amount) || 0,
            type: nextParsed.type,
            dueDate: nextParsed.dueDate || null,
            note: nextParsed.note,
            confidence: nextParsed.confidence,
            raw: nextParsed.raw,
          })
        );
        if (typeof navigator !== "undefined" && navigator.vibrate) {
          navigator.vibrate(25);
        }
        speakFeedback(resultData);
        if (typeof window !== "undefined" && localStorage.getItem("voicekhata_voice_confirm") === "false") {
          router.push("/confirm?autoSave=true");
        } else {
          setState("done");
        }
      }
    },
    [router, speakFeedback]
  );

  const runSimulation = () => {
    setState("listening");
    setTranscript("");
    setErrorMsg("");
    const chosen = DEMO_TRANSCRIPTS[Math.floor(Math.random() * DEMO_TRANSCRIPTS.length)];

    const waveInterval = setInterval(() => {
      setBars(
        Array.from({ length: BAR_COUNT }, (_, i) =>
          Math.max(8, Math.round(FALLBACK_WEIGHTS[i] * (0.6 + Math.random() * 0.9)))
        )
      );
    }, 110);

    let idx = 0;
    const typeInterval = setInterval(() => {
      setTranscript(chosen.slice(0, idx++));
      if (idx > chosen.length) {
        clearInterval(typeInterval);
        clearInterval(waveInterval);
        setBars(Array(BAR_COUNT).fill(8));
        parseAndPresent(chosen);
      }
    }, 45);
  };

  useEffect(() => {
    const SpeechRecognition =
      typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SpeechRecognition) return;

    const recognition = new SpeechRecognition();
    recognition.lang = speechLang;
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    let latestFinal = "";

    recognition.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const piece = event.results[i][0].transcript;
        if (event.results[i].isFinal) latestFinal += piece;
        else interim += piece;
      }
      setTranscript((latestFinal + " " + interim).trim());
      if (latestFinal.trim()) {
        stopAudioVisualizer();
        parseAndPresent(latestFinal.trim());
        latestFinal = "";
      }
    };

    recognition.onerror = (event) => {
      isListeningRef.current = false;
      stopAudioVisualizer();
      setState("idle");
      if (event.error === "not-allowed") {
        setErrorMsg("Microphone permission denied. Use Simulation Mode or type below.");
      } else if (event.error === "no-speech") {
        setErrorMsg("No speech detected. Try again or type below.");
      } else {
        setErrorMsg(`Voice recognition unavailable (${event.error}). Try Simulation Mode or type below.`);
      }
    };

    recognition.onend = () => {
      isListeningRef.current = false;
      stopAudioVisualizer();
    };

    recognitionRef.current = recognition;
    return () => {
      try {
        recognition.abort();
      } catch {
        // ignore
      }
      stopAudioVisualizer();
    };
  }, [speechLang, parseAndPresent, stopAudioVisualizer]);

  const startListening = () => {
    setErrorMsg("");
    if (useSimulation) {
      runSimulation();
      return;
    }
    if (!recognitionRef.current) {
      setUseSimulation(true);
      runSimulation();
      return;
    }
    if (isListeningRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      stopAudioVisualizer();
      setState("idle");
      return;
    }
    setTranscript("");
    setState("listening");
    isListeningRef.current = true;
    startAudioVisualizer();
    try {
      recognitionRef.current.start();
    } catch {
      isListeningRef.current = false;
      stopAudioVisualizer();
      setState("idle");
      setErrorMsg("Could not start microphone. Try Simulation Mode or type below.");
    }
  };

  const handleManualSubmit = (e) => {
    e.preventDefault();
    if (!manualText.trim()) return;
    setErrorMsg("");
    parseAndPresent(manualText.trim());
  };

  const handleConfirm = () => {
    localStorage.setItem(
      "voice_intent",
      JSON.stringify({
        customer: parsed.customer.trim(),
        amount: Number(parsed.amount) || 0,
        type: parsed.type,
        dueDate: parsed.dueDate || null,
        note: parsed.note.trim(),
        confidence: parsed.confidence,
        raw: parsed.raw,
      })
    );
    router.push("/confirm");
  };

  const toggleTts = () => {
    const next = !ttsEnabled;
    setTtsEnabled(next);
    if (typeof window !== "undefined") {
      localStorage.setItem("voicekhata_tts", String(next));
      if (!next && "speechSynthesis" in window) window.speechSynthesis.cancel();
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B0F19] flex flex-col relative px-5 pt-6 pb-10">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <button
          onClick={() => router.back()}
          aria-label="Close voice recorder"
          className="w-11 h-11 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-center cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
        >
          <X size={18} className="text-slate-600 dark:text-slate-300" />
        </button>

        <h1 className="text-sm font-bold font-display text-slate-900 dark:text-white tracking-tight">
          Voice Ledger
        </h1>

        <button
          onClick={toggleTts}
          aria-label={ttsEnabled ? "Mute voice readback" : "Enable voice readback"}
          className="w-11 h-11 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-center cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
        >
          {ttsEnabled ? (
            <Volume2 size={18} className="text-[#4285F4]" />
          ) : (
            <VolumeX size={18} className="text-slate-400" />
          )}
        </button>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col items-center justify-center max-w-md w-full mx-auto">
        {/* Live Web Audio Frequency Visualizer */}
        <div className="flex items-end justify-center gap-1 h-16 mb-8 w-full">
          {bars.map((height, i) => (
            <div
              key={i}
              style={{ height: `${height}px` }}
              className={`w-1 rounded-full transition-all duration-100 ${
                state === "listening"
                  ? "bg-[#4285F4]"
                  : state === "done"
                  ? "bg-emerald-500"
                  : "bg-slate-200 dark:bg-slate-800"
              }`}
            />
          ))}
        </div>

        {/* Mic Trigger */}
        <motion.button
          whileHover={{ scale: state === "processing" ? 1 : 1.04 }}
          whileTap={{ scale: state === "processing" ? 1 : 0.94 }}
          onClick={state === "processing" ? undefined : startListening}
          aria-label={state === "listening" ? "Stop listening" : "Start speaking"}
          className={`w-24 h-24 rounded-full flex items-center justify-center transition-colors cursor-pointer mb-6 shadow-lg ${
            state === "listening"
              ? "bg-orange-500 text-white"
              : state === "processing"
              ? "bg-slate-200 dark:bg-slate-800 text-slate-500"
              : state === "done"
              ? "bg-emerald-600 text-white"
              : "bg-[#4285F4] hover:bg-[#3367D6] text-white"
          }`}
        >
          {state === "processing" ? (
            <div className="w-6 h-6 border-2 border-slate-400 border-t-transparent rounded-full animate-spin" />
          ) : (
            <Mic size={28} />
          )}
        </motion.button>

        {/* Status Text */}
        <AnimatePresence mode="wait">
          <motion.div
            key={state}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className="text-center mb-6"
          >
            {state === "idle" && (
              <>
                <h2 className="text-2xl font-bold font-display text-slate-900 dark:text-white mb-1">
                  {t.tapToSpeak}
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">{t.subTap}</p>
              </>
            )}
            {state === "listening" && (
              <>
                <h2 className="text-2xl font-bold font-display text-orange-600 dark:text-orange-400 mb-1">
                  {t.listening}
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">{t.subListening}</p>
              </>
            )}
            {state === "processing" && (
              <>
                <h2 className="text-xl font-bold font-display text-slate-900 dark:text-white mb-2">
                  {t.analyzing}
                </h2>
                <div className="w-44 h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full mx-auto overflow-hidden">
                  <div
                    className="h-full bg-[#4285F4] rounded-full transition-all duration-150"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </>
            )}
            {state === "done" && (
              <>
                <h2 className="text-2xl font-bold font-display text-emerald-600 dark:text-emerald-400 mb-1">
                  {t.extracted}
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">{t.subExtracted}</p>
              </>
            )}
          </motion.div>
        </AnimatePresence>

        {errorMsg && (
          <div className="w-full mb-5 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 text-xs text-amber-800 dark:text-amber-300 text-center">
            {errorMsg}
          </div>
        )}

        {/* Live Transcript */}
        {transcript && (
          <div className="w-full mb-5 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p className="text-xs font-semibold text-slate-400 mb-1">{t.realtimeTranscript}</p>
            <p className="text-sm font-medium text-slate-800 dark:text-slate-100 leading-relaxed">
              &ldquo;{transcript}&rdquo;
            </p>
          </div>
        )}

        {/* Inline Editable Parsed Fields */}
        {state === "done" && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 mb-4"
          >
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Parsed details</span>
              <span className="tabular-nums">{parsed.confidence}% match</span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Customer</label>
                <input
                  type="text"
                  value={parsed.customer}
                  onChange={(e) => setParsed((p) => ({ ...p, customer: e.target.value }))}
                  placeholder="Name"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-[#4285F4]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Amount (₹)</label>
                <input
                  type="number"
                  value={parsed.amount}
                  onChange={(e) => setParsed((p) => ({ ...p, amount: e.target.value }))}
                  placeholder="0"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-bold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-[#4285F4]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1.5">Entry type</label>
              <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-950">
                {[
                  { id: "credit", label: "Credit" },
                  { id: "payment", label: "Payment" },
                  { id: "cashbook_in", label: "Income" },
                  { id: "cashbook_out", label: "Expense" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setParsed((p) => ({ ...p, type: opt.id }))}
                    className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                      parsed.type === opt.id
                        ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm"
                        : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Due date</label>
              <input
                type="date"
                value={parsed.dueDate}
                onChange={(e) => setParsed((p) => ({ ...p, dueDate: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-[#4285F4]"
              />
            </div>

            <div className="flex gap-2.5 pt-1">
              <button
                onClick={() => {
                  setState("idle");
                  setTranscript("");
                }}
                className="px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <RotateCcw size={15} /> {t.speakAgain}
              </button>
              <button
                onClick={handleConfirm}
                className="flex-1 py-3 rounded-xl bg-[#4285F4] hover:bg-[#3367D6] text-white text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Check size={16} /> {t.saveDetails}
              </button>
            </div>
          </motion.div>
        )}

        {/* Type-to-Parse fallback input */}
        {state !== "listening" && (
          <form onSubmit={handleManualSubmit} className="w-full flex gap-2 mt-2">
            <input
              type="text"
              value={manualText}
              onChange={(e) => setManualText(e.target.value)}
              placeholder={t.typePlaceholder}
              className="flex-1 px-4 py-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#4285F4]"
            />
            <button
              type="submit"
              disabled={!manualText.trim()}
              className="px-4 py-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-bold disabled:opacity-40 cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
            >
              <Send size={14} /> {t.parseText}
            </button>
          </form>
        )}

        {/* Simulation Mode toggle */}
        {state === "idle" && (
          <div className="mt-6 flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setUseSimulation((v) => !v);
                setErrorMsg("");
              }}
              className="flex items-center gap-2.5 text-xs font-semibold text-slate-500 dark:text-slate-400 cursor-pointer"
            >
              <span>{t.demoSimulation}</span>
              <span
                className={`w-9 h-5 rounded-full p-0.5 flex items-center transition-colors ${
                  useSimulation ? "bg-[#4285F4] justify-end" : "bg-slate-300 dark:bg-slate-700 justify-start"
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-white shadow-sm block" />
              </span>
            </button>
            <p className="text-xs text-slate-400">{t.langHint}</p>
          </div>
        )}
      </div>
    </div>
  );
}
