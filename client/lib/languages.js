// 12-Language Engine for Srutik:
// - Speech recognition & Indian TTS voice selection (no foreign accent fallback)
// - Natural spoken text normalization for ₹, numbers, and acronyms
// - Regional voice parsing keywords & WhatsApp reminder templates
// - Localized shopkeeper AI starter questions & UI copy

export const SUPPORTED_LANGUAGES = [
  {
    code: "en",
    label: "English",
    nativeLabel: "English",
    short: "EN",
    speechLocale: "en-IN",
    currencyWord: "rupees",
    percentWord: "percent",
    samplePhrase: "Ramesh took 500 credit for rice",
    aiStarterPrompts: [
      "Who owes the most overdue money?",
      "Today's cash drawer & sales summary",
      "Expected cash collection this week",
      "18% GST on 5000",
    ],
  },

  {
    code: "hi",
    label: "Hindi",
    nativeLabel: "हिन्दी",
    short: "हिन्दी",
    speechLocale: "hi-IN",
    currencyWord: "रुपये",
    percentWord: "प्रतिशत",
    samplePhrase: "रमेश को 500 रुपये उधार दिए",
    aiStarterPrompts: [
      "सबसे ज़्यादा उधार किसका बाकी है?",
      "आज का गल्ला और बिक्री बताओ",
      "इस हफ्ते कितना पैसा आने की उम्मीद है?",
      "5000 पर 18% जीएसटी कितना होगा?",
    ],
  },
  {
    code: "mr",
    label: "Marathi",
    nativeLabel: "मराठी",
    short: "मराठी",
    speechLocale: "mr-IN",
    currencyWord: "रुपये",
    percentWord: "टक्के",
    samplePhrase: "रमेशला 500 रुपये उधार दिले",
    aiStarterPrompts: [
      "सर्वात जास्त उधार कोणाकडे बाकी आहे?",
      "आजचा गल्ला आणि विक्री सांगा",
      "या आठवड्यात किती पैसे येतील?",
      "5000 वर 18% जीएसटी किती होतो?",
    ],
  },
  {
    code: "gu",
    label: "Gujarati",
    nativeLabel: "ગુજરાતી",
    short: "ગુજરાતી",
    speechLocale: "gu-IN",
    currencyWord: "રૂપિયા",
    percentWord: "ટકા",
    samplePhrase: "રમેશને 500 રૂપિયા ઉધાર આપ્યા",
    aiStarterPrompts: [
      "સૌથી વધુ ઉધાર કોના બાકી છે?",
      "આજનો ગલ્લો અને વેચાણ જણાવો",
      "આ અઠવાડિયે કેટલા પૈસા આવશે?",
      "5000 પર 18% જીએસટી કેટલો થાય?",
    ],
  },
  {
    code: "bn",
    label: "Bengali",
    nativeLabel: "বাংলা",
    short: "বাংলা",
    speechLocale: "bn-IN",
    currencyWord: "টাকা",
    percentWord: "শতাংশ",
    samplePhrase: "সুমিৎকে 350 টাকা বাকি লেখো",
    aiStarterPrompts: [
      "সবচেয়ে বেশি বাকি কার কাছে আছে?",
      "আজকের ক্যাশবাক্স ও বিক্রি বলুন",
      "এই সপ্তাহে কত টাকা আসতে পারে?",
      "5000 টাকার ওপর 18% জিএসটি কত?",
    ],
  },
  {
    code: "te",
    label: "Telugu",
    nativeLabel: "తెలుగు",
    short: "తెలుగు",
    speechLocale: "te-IN",
    currencyWord: "రూపాయలు",
    percentWord: "శాతం",
    samplePhrase: "రాజుకు 400 రూపాయలు అప్పు రాయండి",
    aiStarterPrompts: [
      "ఎక్కువ అప్పు ఎవరి దగ్గర బాకీ ఉంది?",
      "ఈరోజు గల్లా మరియు అమ్మకం చెప్పండి",
      "ఈ వారం ఎంత డబ్బు రావచ్చు?",
      "5000 పై 18% జీఎస్టీ ఎంత అవుతుంది?",
    ],
  },
  {
    code: "ta",
    label: "Tamil",
    nativeLabel: "தமிழ்",
    short: "தமிழ்",
    speechLocale: "ta-IN",
    currencyWord: "ரூபாய்",
    percentWord: "சதவீதம்",
    samplePhrase: "ரமேஷுக்கு 500 ரூபாய் கடன் எழுதுங்கள்",
    aiStarterPrompts: [
      "அதிக கடன் யாரிடம் பாக்கி உள்ளது?",
      "இன்றைய கல்லா மற்றும் விற்பனை சொல்லுங்கள்",
      "இந்த வாரம் எவ்வளவு பணம் வரும்?",
      "5000 ரூபாய்க்கு 18% ஜிஎஸ்டி எவ்வளவு?",
    ],
  },
  {
    code: "kn",
    label: "Kannada",
    nativeLabel: "ಕನ್ನಡ",
    short: "ಕನ್ನಡ",
    speechLocale: "kn-IN",
    currencyWord: "ರೂಪಾಯಿ",
    percentWord: "ಶೇಕಡಾ",
    samplePhrase: "ರಮೇಶ್ ಅವರಿಗೆ 500 ರೂಪಾಯಿ ಸಾಲ ಬರೆಯಿರಿ",
    aiStarterPrompts: [
      "ಯಾರ ಬಳಿ ಹೆಚ್ಚು ಸಾಲ ಬಾಕಿ ಇದೆ?",
      "ಇಂದಿನ ಗಲ್ಲಾ ಮತ್ತು ವ್ಯಾಪಾರ ತಿಳಿಸಿ",
      "ಈ ವಾರ ಎಷ್ಟು ಹಣ ಬರಬಹುದು?",
      "5000 ಕ್ಕೆ 18% ಜಿಎಸ್‌ಟಿ ಎಷ್ಟು?",
    ],
  },
  {
    code: "pa",
    label: "Punjabi",
    nativeLabel: "ਪੰਜਾਬੀ",
    short: "ਪੰਜਾਬੀ",
    speechLocale: "pa-IN",
    currencyWord: "ਰੁਪਏ",
    percentWord: "ਫੀਸਦੀ",
    samplePhrase: "ਗੁਰਪ੍ਰੀਤ ਤੋਂ 800 ਰੁਪਏ ਜਮਾਂ ਕਰੋ",
    aiStarterPrompts: [
      "ਸਭ ਤੋਂ ਵੱਧ ਉਧਾਰ ਕਿਸ ਵੱਲ ਬਾਕੀ ਹੈ?",
      "ਅੱਜ ਦਾ ਗੱਲਾ ਅਤੇ ਵਿਕਰੀ ਦੱਸੋ",
      "ਇਸ ਹਫ਼ਤੇ ਕਿੰਨੇ ਪੈਸੇ ਆਉਣ ਦੀ ਉਮੀਦ ਹੈ?",
      "5000 ਤੇ 18% ਜੀਐਸਟੀ ਕਿੰਨਾ ਬਣੇਗਾ?",
    ],
  },
  {
    code: "ml",
    label: "Malayalam",
    nativeLabel: "മലയാളം",
    short: "മലയാളം",
    speechLocale: "ml-IN",
    currencyWord: "രൂപ",
    percentWord: "ശതമാനം",
    samplePhrase: "രമേശിന് 500 രൂപ കടം എഴുതുക",
    aiStarterPrompts: [
      "ഏറ്റവും കൂടുതൽ കടം ആരിൽ നിന്നാണ് കിട്ടാനുള്ളത്?",
      "ഇന്നത്തെ ഗല്ലയും കച്ചവടവും പറയൂ",
      "ഈ ആഴ്ച എത്ര പണം വരാൻ സാധ്യതയുണ്ട്?",
      "5000 രൂപയ്ക്ക് 18% ജിഎസ്ടി എത്രയാണ്?",
    ],
  },
  {
    code: "bho",
    label: "Bhojpuri",
    nativeLabel: "भोजपुरी",
    short: "भोजपुरी",
    speechLocale: "hi-IN",
    currencyWord: "रुपया",
    percentWord: "प्रतिशत",
    samplePhrase: "रमेश के 500 रुपया उधार लिख दीं",
    aiStarterPrompts: [
      "सबसे जादे उधार केकरा लगे बाकी बा?",
      "आज के गल्ला आ बिक्री बताव",
      "एह हफ्ता केतना पइसा आ सकेला?",
      "5000 पर 18% जीएसटी केतना होई?",
    ],
  },
  {
    code: "or",
    label: "Odia",
    nativeLabel: "ଓଡ଼ିଆ",
    short: "ଓଡ଼ିଆ",
    speechLocale: "or-IN",
    currencyWord: "ଟଙ୍କା",
    percentWord: "ପ୍ରତିଶତ",
    samplePhrase: "ରମେଶଙ୍କୁ 500 ଟଙ୍କା ଉଧାର ଲେଖନ୍ତୁ",
    aiStarterPrompts: [
      "ସବୁଠାରୁ ଅଧିକ ଉଧାର କାହା ପାଖରେ ବାକି ଅଛି?",
      "ଆଜିର ଗଲ୍ଲା ଓ ବିକ୍ରି କୁହନ୍ତୁ",
      "ଏହି ସପ୍ତାହରେ କେତେ ଟଙ୍କା ଆସିପାରେ?",
      "5000 ଉପରେ 18% ଜିଏସଟି କେତେ ହେବ?",
    ],
  },
];

export function normalizeLangCode(code) {
  if (!code) return "en";
  const lower = String(code).toLowerCase().trim();
  const alias = {
    english: "en",
    "en-in": "en",
    "en-us": "en",
    hindi: "hi",
    "hi-in": "hi",
    marathi: "mr",
    "mr-in": "mr",
    gujarati: "gu",
    "gu-in": "gu",
    bengali: "bn",
    bangla: "bn",
    "bn-in": "bn",
    telugu: "te",
    "te-in": "te",
    tamil: "ta",
    "ta-in": "ta",
    kannada: "kn",
    "kn-in": "kn",
    punjabi: "pa",
    "pa-in": "pa",
    malayalam: "ml",
    "ml-in": "ml",
    bhojpuri: "bho",
    odia: "or",
    oriya: "or",
    "or-in": "or",
  };
  if (alias[lower]) return alias[lower];
  const exact = SUPPORTED_LANGUAGES.find((l) => l.code === lower);
  return exact ? exact.code : "en";
}

export function getLanguageMeta(code) {
  const norm = normalizeLangCode(code);
  return SUPPORTED_LANGUAGES.find((l) => l.code === norm) || SUPPORTED_LANGUAGES[0];
}

export function getSpeechLocale(code) {
  return getLanguageMeta(code).speechLocale || "en-IN";
}

// ─── Natural Indian Speech Preparation & Voice Picker ──────────────────────

const INDIAN_VOICE_HINTS =
  /india|hindi|marathi|gujarati|bengali|bangla|telugu|tamil|kannada|punjabi|malayalam|odia|oriya|heera|ravi|neerja|swara|prabhat|madhur|kalpana|hemant|lekha|veena|rishi|kanya|taruni|valluvar|shruti|dhwani|aarav|ananya/i;

export function detectSpeechEmotion(rawText) {
  const s = String(rawText || "");
  if (
    /great|nice|got |recorded cash sale|bahut badhiya|shabash|badhai|namaste|pranam|sat sri akal|vanakkam|namaskaram|namaskar|jama ho|जमा|बहुत बढ़िया|छान|સરસ|খুব ভালো|చాలా బాగుంది|மிக நல்லது|ತುಂಬಾ ಚೆನ್ನಾಗಿದೆ|ਬਹੁਤ ਵਧੀਆ|വളരെ നന്നായി|ବହୁତ ଭଲ|ନମସ୍କାର|बढ़िया|प्रणाम|नमस्ते|नमस्कार|নমস্কার|నమస్కారం|வணக்கம்|ನಮಸ್ಕಾರ|നമസ്കാരം/i.test(
      s
    )
  ) {
    return { mood: "celebratory", rate: 1.17, pitch: 1.08 };
  }
  if (
    /overdue|alert|dhyan|follow up|follow-up|urgent|warning|missed|udhaar|baaki|thakbaki|baaki hai|low stock|baki|उधार|बाकी|ध्यान|बकाया|थकबाकी|बाकी आहे|બાકી|বাকি|అప్పు|బాకీ|கடன்|பாக்கி|ಸಾಲ|ಬಾಕಿ|ਉਧਾਰ|ਬਾਕੀ|കടം|ബാക്കി|ଉଧାର|ବାକି/i.test(
      s
    )
  ) {
    return { mood: "alert", rate: 1.18, pitch: 0.97 };
  }
  return { mood: "helpful", rate: 1.14, pitch: 1.03 };
}

export function prepareTextForIndianSpeech(rawText, langCode = "en") {
  const meta = getLanguageMeta(langCode);
  let text = String(rawText || "");

  // Clean markdown/UI symbols while preserving expressive punctuation (! ? ,)
  text = text
    .replace(/[*_`~#]/g, " ")
    .replace(/[•·→↗↘↑↓📊📒💵📱🗓⚡✅⚠️❌]/g, ", ")
    .replace(/─+/g, " ")
    .replace(/:\s+/g, ", ")
    .replace(/\n+/g, "! ");

  // Convert ₹1,250 -> ", 1250 rupees," so TTS gives natural breath & clear numbers
  text = text.replace(/₹\s*([\d,]+(?:\.\d+)?)/g, (_, num) => {
    const cleanNum = num.replace(/,/g, "");
    return `, ${cleanNum} ${meta.currencyWord},`;
  });

  // Clean standalone comma numbers like 12,500 -> 12500
  text = text.replace(/\b(\d{1,3}),(\d{2,3}(?:,\d{3})*)\b/g, (m) => m.replace(/,/g, ""));

  // Convert percentages smoothly
  text = text.replace(/(\d+(?:\.\d+)?)\s*%/g, `$1 ${meta.percentWord}`);

  // Replace acronyms & add expressive beats after common Indian openings
  text = text
    .replace(/\bUPI\b/g, "U P I")
    .replace(/\bGST\b/g, "G S T")
    .replace(/\bCGST\b/g, "C G S T")
    .replace(/\bSGST\b/g, "S G S T")
    .replace(/\bEMI\b/g, "E M I")
    .replace(/\b(Namaste|Namaskar|Pranam|Great|Nice|Noted|Got it|Dhyan dein|Dhyan rahe)\s+(?!([!,]))/gi, "$1! ")
    .replace(/,\s*,+/g, ",")
    .replace(/([!?।])\s*,/g, "$1")
    .replace(/\s+/g, " ")
    .trim();

  return text;
}

export function pickIndianSpeechVoice(voices = [], langCode = "en") {
  if (!Array.isArray(voices) || voices.length === 0) return null;
  const norm = normalizeLangCode(langCode);
  const targetLocale = getSpeechLocale(norm).toLowerCase();
  const targetPrefix = targetLocale.split("-")[0];

  // For Roman-script text, Indian English voices read Latin characters far more naturally
  // than a US/UK voice, or Google Hindi if available. Prefer en-IN first, then hi-IN.
  const scoreVoice = (v) => {
    const vLang = String(v.lang || "").toLowerCase();
    const vName = String(v.name || "");
    let score = 0;

    if (vLang === targetLocale) score += 100;
    else if (vLang.startsWith(`${targetPrefix}-`)) score += 75;
    else if (vLang.endsWith("-in")) score += 45;
    else if (vLang === "en-in") score += 40;
    else if (vLang === "hi-in") score += 35;

    if (INDIAN_VOICE_HINTS.test(vName)) score += 30;
    if (/google/i.test(vName) && vLang.endsWith("-in")) score += 20;
    if (/microsoft/i.test(vName) && (/online|natural/i.test(vName) || vLang.endsWith("-in"))) score += 15;
    if (/natural|neural|online/i.test(vName)) score += 10;

    // Penalize foreign accents strongly if any Indian option exists
    if (/en-us|en-gb|en-au|en-ca|fr-|de-|es-/i.test(vLang) && !INDIAN_VOICE_HINTS.test(vName)) {
      score -= 80;
    }
    return score;
  };

  const ranked = [...voices].sort((a, b) => scoreVoice(b) - scoreVoice(a));
  return ranked[0] || null;
}

// Tiny valid silent WAV data URI used solely to unlock browser HTMLAudio inside user gestures
const SILENT_WAV_DATA_URI =
  "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

let sharedAudioEl = null;
let sharedAudioUnlocked = false;
let activeObjectUrl = null;
let speechGeneration = 0;
let activeUtterance = null;
let speechWatchdogTimer = null;
let fallbackSpeakTimer = null;

function getSharedAudio() {
  if (typeof window === "undefined" || typeof Audio === "undefined") return null;
  if (!sharedAudioEl) {
    sharedAudioEl = new Audio();
    sharedAudioEl.preload = "auto";
    sharedAudioEl.setAttribute?.("playsinline", "true");
  }
  return sharedAudioEl;
}

export function unlockIndianAudio() {
  if (typeof window === "undefined") return;
  try {
    const audio = getSharedAudio();
    if (audio && !sharedAudioUnlocked) {
      sharedAudioUnlocked = true;
      audio.src = SILENT_WAV_DATA_URI;
      audio.volume = 0.01;
      const p = audio.play();
      if (p && typeof p.then === "function") {
        p.then(() => {
          audio.pause();
          audio.volume = 1;
        }).catch(() => {
          sharedAudioUnlocked = false;
          audio.volume = 1;
        });
      } else {
        audio.volume = 1;
      }
    }
    if ("speechSynthesis" in window) {
      try {
        window.speechSynthesis.getVoices();
        if (window.speechSynthesis.paused) window.speechSynthesis.resume();
      } catch {
        // ignore synthesis warm-up errors
      }
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      setTimeout(() => ctx.close().catch(() => {}), 150);
    }
  } catch {
    // ignore audio unlock errors
  }
}

export function stopIndianSpeech() {
  speechGeneration += 1;
  if (fallbackSpeakTimer) {
    clearTimeout(fallbackSpeakTimer);
    fallbackSpeakTimer = null;
  }
  if (speechWatchdogTimer) {
    clearTimeout(speechWatchdogTimer);
    speechWatchdogTimer = null;
  }
  activeUtterance = null;
  if (typeof window === "undefined") return;
  try {
    if (sharedAudioEl) {
      sharedAudioEl.onended = null;
      sharedAudioEl.onerror = null;
      sharedAudioEl.onloadedmetadata = null;
      sharedAudioEl.pause();
      try {
        sharedAudioEl.currentTime = 0;
      } catch {
        // ignore
      }
    }
    if (activeObjectUrl) {
      URL.revokeObjectURL(activeObjectUrl);
      activeObjectUrl = null;
    }
  } catch {
    // ignore
  }
  try {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // ignore
  }
}

function splitSpeechChunks(text, maxLen = 175) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];
  const sentences = clean.split(/(?<=[.!?।])\s+/);
  const chunks = [];
  let cur = "";
  for (const s of sentences) {
    if ((cur + " " + s).trim().length <= maxLen) {
      cur = (cur + " " + s).trim();
    } else {
      if (cur) chunks.push(cur);
      if (s.length <= maxLen) {
        cur = s;
      } else {
        const words = s.split(" ");
        let part = "";
        for (const w of words) {
          if ((part + " " + w).trim().length <= maxLen) {
            part = (part + " " + w).trim();
          } else {
            if (part) chunks.push(part);
            part = w.slice(0, maxLen);
          }
        }
        cur = part;
      }
    }
  }
  if (cur) chunks.push(cur);
  return chunks.slice(0, 6);
}

function speakSyncFallback(textToSpeak, langCode, callbacks = {}, genAtCall = speechGeneration) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    callbacks.onEnd?.();
    return false;
  }
  try {
    const synth = window.speechSynthesis;
    const chunks = splitSpeechChunks(textToSpeak, 170);
    if (chunks.length === 0) {
      callbacks.onEnd?.();
      return false;
    }

    const needCancelDelay = synth.speaking || synth.pending;
    if (needCancelDelay) synth.cancel();
    if (synth.paused) synth.resume();

    let notifiedStart = false;

    const speakChunkAt = (idx) => {
      if (genAtCall !== speechGeneration) return;
      if (idx >= chunks.length) {
        if (speechWatchdogTimer) {
          clearTimeout(speechWatchdogTimer);
          speechWatchdogTimer = null;
        }
        activeUtterance = null;
        callbacks.onEnd?.();
        return;
      }

      const chunk = chunks[idx];
      const voices = synth.getVoices() || [];
      const chosenVoice = pickIndianSpeechVoice(voices, langCode);
      const targetLocale = getSpeechLocale(langCode);
      const emotion = detectSpeechEmotion(chunk);

      const utter = new SpeechSynthesisUtterance(chunk);
      activeUtterance = utter;
      if (chosenVoice) {
        utter.voice = chosenVoice;
        utter.lang = chosenVoice.lang || targetLocale;
      } else {
        utter.lang = targetLocale;
      }
      utter.rate = emotion.rate;
      utter.pitch = emotion.pitch;

      const finishToNext = () => {
        if (speechWatchdogTimer) {
          clearTimeout(speechWatchdogTimer);
          speechWatchdogTimer = null;
        }
        if (genAtCall !== speechGeneration) return;
        speakChunkAt(idx + 1);
      };

      utter.onstart = () => {
        if (genAtCall !== speechGeneration) return;
        if (!notifiedStart) {
          notifiedStart = true;
          callbacks.onStart?.();
        }
      };
      utter.onend = finishToNext;
      utter.onerror = (evt) => {
        if (speechWatchdogTimer) {
          clearTimeout(speechWatchdogTimer);
          speechWatchdogTimer = null;
        }
        activeUtterance = null;
        if (genAtCall !== speechGeneration) return;
        if (evt?.error === "canceled" || evt?.error === "interrupted") return;
        callbacks.onEnd?.();
      };

      if (speechWatchdogTimer) clearTimeout(speechWatchdogTimer);
      speechWatchdogTimer = setTimeout(() => {
        if (genAtCall === speechGeneration && activeUtterance === utter) {
          activeUtterance = null;
          callbacks.onEnd?.();
        }
      }, Math.max(9_000, chunk.length * 140));

      if (!notifiedStart) {
        notifiedStart = true;
        callbacks.onStart?.();
      }
      synth.speak(utter);
    };

    if (needCancelDelay) {
      fallbackSpeakTimer = setTimeout(() => {
        fallbackSpeakTimer = null;
        speakChunkAt(0);
      }, 60);
    } else {
      speakChunkAt(0);
    }
    return true;
  } catch {
    activeUtterance = null;
    callbacks.onEnd?.();
    return false;
  }
}

export async function speakInIndianLanguage(rawText, langCode = "en", callbacks = {}) {
  if (typeof window === "undefined") return;
  const textToSpeak = prepareTextForIndianSpeech(rawText, langCode);
  if (!textToSpeak) {
    callbacks.onEnd?.();
    return;
  }

  stopIndianSpeech();
  const gen = speechGeneration;
  const audio = getSharedAudio();
  const normLang = normalizeLangCode(langCode);
  const chunks = splitSpeechChunks(textToSpeak, 175);

  if (!audio || chunks.length === 0) {
    speakSyncFallback(textToSpeak, normLang, callbacks, gen);
    return;
  }

  let started = false;
  try {
    for (const chunk of chunks) {
      if (gen !== speechGeneration) return;
      const chunkEmotion = detectSpeechEmotion(chunk);
      const signal =
        typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
          ? AbortSignal.timeout(5_000)
          : undefined;
      const res = await fetch(
        `/api/tts?lang=${encodeURIComponent(normLang)}&text=${encodeURIComponent(chunk)}`,
        signal ? { signal } : undefined
      );
      if (!res.ok) throw new Error("TTS HTTP error");
      const contentType = (res.headers.get("content-type") || "").toLowerCase();
      if (contentType && !contentType.includes("audio") && !contentType.includes("octet-stream")) {
        throw new Error("Invalid TTS audio response");
      }
      const blob = await res.blob();
      if (!blob || blob.size < 200) throw new Error("Empty TTS blob");
      if (gen !== speechGeneration) return;

      const prevUrl = activeObjectUrl;
      const objectUrl = URL.createObjectURL(blob);
      activeObjectUrl = objectUrl;
      if (prevUrl) {
        URL.revokeObjectURL(prevUrl);
      }

      await new Promise((resolve, reject) => {
        if (gen !== speechGeneration) {
          resolve();
          return;
        }
        let settled = false;
        const safetyTimer = setTimeout(() => {
          if (!settled) {
            settled = true;
            audio.onended = null;
            audio.onerror = null;
            resolve();
          }
        }, 45_000);
        const doneOk = () => {
          if (settled) return;
          settled = true;
          clearTimeout(safetyTimer);
          resolve();
        };
        const doneErr = (err) => {
          if (settled) return;
          settled = true;
          clearTimeout(safetyTimer);
          reject(err instanceof Error ? err : new Error("Audio element playback error"));
        };
        const applyRateAndPitch = () => {
          audio.defaultPlaybackRate = chunkEmotion.rate;
          audio.playbackRate = chunkEmotion.rate;
          if ("preservesPitch" in audio) audio.preservesPitch = true;
          if ("webkitPreservesPitch" in audio) audio.webkitPreservesPitch = true;
          if ("mozPreservesPitch" in audio) audio.mozPreservesPitch = true;
        };
        audio.onloadedmetadata = applyRateAndPitch;
        audio.onended = doneOk;
        audio.onerror = () => doneErr(new Error("Audio element playback error"));
        audio.volume = 1;
        audio.src = objectUrl;
        applyRateAndPitch();
        const playPromise = audio.play();
        applyRateAndPitch();
        if (playPromise && typeof playPromise.then === "function") {
          playPromise
            .then(() => {
              if (gen === speechGeneration && !started) {
                started = true;
                callbacks.onStart?.();
              }
            })
            .catch(doneErr);
        } else if (!started) {
          started = true;
          callbacks.onStart?.();
        }
      });
    }
    if (gen === speechGeneration) {
      callbacks.onEnd?.();
    }
  } catch {
    if (gen !== speechGeneration) return;
    // Fallback cleanly to browser Web Speech if /api/tts or autoplay fails
    speakSyncFallback(textToSpeak, normLang, callbacks, gen);
  }
}

export const REGIONAL_VOICE_KEYWORDS = {
  credit: [
    // Romanized multi-language
    "udhar", "udhaar", "baki", "baaki", "appu", "kadan", "saala", "sala", "kadam",
    "udhari", "vyapari baki", "karja", "karza", "thakbaki", "dhar", "le gaya", "diya",
    "likho", "lekho", "rayandi", "bareyiri",
    // Devanagari (hi/mr/bho)
    "उधार", "बाकी", "थकबाकी", "दिया", "लिया", "दिले", "घेतले", "लिख", "लिखो", "लिख दीं",
    // Gujarati
    "ઉધાર", "બાકી", "આપ્યા", "લખો",
    // Bengali
    "বাকি", "ধার", "লেখো", "নিলো",
    // Telugu
    "అప్పు", "బాకీ", "రాయండి", "తీసుకున్నాడు",
    // Tamil
    "கடன்", "பாக்கி", "எழுதுங்கள்", "வாங்கினார்",
    // Kannada
    "ಸಾಲ", "ಬಾಕಿ", "ಬರೆಯಿರಿ",
    // Punjabi
    "ਉਧਾਰ", "ਬਾਕੀ", "ਲਿਖੋ",
    // Malayalam
    "കടം", "ബാക്കി", "എഴുതുക",
    // Odia
    "ଉଧାର", "ବାକି", "ଧାର", "ଲେଖନ୍ତୁ",
  ],
  payment: [
    // Romanized multi-language
    "jama", "vasuli", "vasul", "mila", "mile", "aaya", "chukta", "paid", "received",
    "settled", "cleared", "returned", "parat", "kattina", "kattaru", "vachindi",
    "koduthar", "bandide", "kittiyathu", "ton mila", "ton jama", "pela",
    // Devanagari
    "जमा", "मिला", "आया", "वसूली", "भुगतान", "परत", "जमा झाले",
    // Gujarati
    "જમા", "મળ્યા", "ચુકતે", "આવ્યા",
    // Bengali
    "জমা", "পেলাম", "দিয়েছে", "শোধ",
    // Telugu
    "జమ", "వచ్చింది", "కట్టారు", "చెల్లించారు",
    // Tamil
    "வரவு", "செலுத்தினார்", "கொடுத்தார்", "ஜமா",
    // Kannada
    "ಜಮೆ", "ಬಂದಿದೆ", "ಕೊಟ್ಟರು", "ಪಾವತಿ",
    // Punjabi
    "ਜਮਾਂ", "ਮਿਲੇ", "ਆਏ", "ਚੁਕਤਾ",
    // Malayalam
    "ലഭിച്ചു", "അടച്ചു", "ജമ",
    // Odia
    "ଜମା", "ମିଳିଲା", "ଦେଇଛନ୍ତି", "ପରିଶୋଧ",
  ],
  expense: [
    "kharch", "kharcha", "expense", "petrol", "diesel", "rent", "bhada", "chai", "bill",
    "kharchu", "selavu", "khoroch", "vyayam", "kharcho",
    "खर्च", "किराया", "भाडे", "पेट्रोल",
    "ખર્ચ", "ભાડું", "খরচ", "ఖర్చు", "செலவு", "ಖರ್ಚು", "ਖਰਚ", "ചെലവ്", "ଖର୍ଚ୍ଚ", "ଭଡା",
  ],
  income: [
    "galla", "bikri", "kamai", "sales", "sold", "counter", "vikri", "becha",
    "बिक्री", "गल्ला", "कमाई", "વેચાણ", "বিক্রি", "అమ్మకం", "விற்பனை", "ಮಾರಾಟ", "ਵਿਕਰੀ", "വിൽപ്പന", "ବିକ୍ରି", "ଗଲ୍ଲା",
  ],
  supplier: [
    "supplier", "vyapari", "wholesaler", "distributor", "agency", "agencies", "stockist", "maal", "invoice",
    "सप्लायर", "व्यापारी", "होलसेलर", "माल आया", "વ્યાપારી", "মহাজন", "వ్యాపారి", "வியாபாரி", "ವ್ಯಾಪಾರಿ", "ਵਪਾਰੀ", "വ്യാപാരി", "ବେପାରୀ", "ମହାଜନ",
  ],
};

export const REGIONAL_WORD_NUMBERS = {
  shambhar: 100, so: 100, nooru: 100, vandha: 100, ekkada: 1,
  ekso: 100, doso: 200, tinso: 300, charso: 400, panchso: 500,
  "শত": 100, "হাজার": 1000, "লাখ": 100000,
  "వంద": 100, "వేయి": 1000, "లక్ష": 100000,
  "நூறு": 100, "ஆயிரம்": 1000, "லட்சம்": 100000,
  "ನೂರು": 100, "ಸಾವಿರ": 1000, "ಲಕ್ಷ": 100000,
  "ਸੌ": 100, "ਹਜ਼ਾਰ": 1000, "ਲੱਖ": 100000,
  "સો": 100, "હજાર": 1000, "લાખ": 100000,
  "നൂറ്": 100, "ആയിരം": 1000, "ലക്ഷം": 100000,
  "ଶହ": 100, "ହଜାର": 1000, "ଲକ୍ଷ": 100000,
};

export function getMultilingualReminder(lang, customerName, amount, shopName = "Srutik Store", tone = "polite") {
  const code = normalizeLangCode(lang);
  const amt = `₹${Number(amount || 0).toLocaleString("en-IN")}`;
  const t = tone === "friendly" ? "polite" : tone === "urgent" ? "firm" : tone || "polite";

  const templates = {
    en: {
      polite: `Namaste ${customerName},\n\nHope you are doing well. A gentle reminder from ${shopName} that your balance of ${amt} is pending.\n\nPlease clear it whenever convenient. Thank you!`,
      reminder: `Namaste ${customerName},\n\nThis is a reminder from ${shopName}.\n\nYour pending amount is ${amt}. Please complete the payment soon.\n\nThank you!`,
      firm: `Namaste ${customerName},\n\nUrgent reminder from ${shopName}: your overdue balance of ${amt} is pending. Kindly settle it today.`,
    },
    hi: {
      polite: `नमस्ते ${customerName} जी,\n\n${shopName} की ओर से विनम्र निवेदन है। आपकी ${amt} की राशि बकाया है।\n\nसुविधा अनुसार भुगतान करने की कृपा करें। धन्यवाद!`,
      reminder: `नमस्ते ${customerName} जी,\n\nयह ${shopName} से एक रिमाइंडर है। आपकी लंबित राशि ${amt} है।\n\nकृपया शीघ्र भुगतान करें।`,
      firm: `नमस्ते ${customerName} जी,\n\n${shopName} से आवश्यक सूचना: आपकी बकाया राशि ${amt} लंबे समय से लंबित है। कृपया आज ही भुगतान पूरा करें।`,
    },
    mr: {
      polite: `नमस्कार ${customerName},\n\n${shopName} कडून नम्र विनंती आहे. तुमची ${amt} रक्कम बाकी आहे.\n\nसोयीनुसार पेमेंट करा. धन्यवाद!`,
      reminder: `नमस्कार ${customerName},\n\n${shopName} कडून स्मरणपत्र: तुमची प्रलंबित रक्कम ${amt} आहे. कृपया लवकरच पेमेंट करा.`,
      firm: `नमस्कार ${customerName},\n\n${shopName} कडून महत्त्वाची सूचना: तुमची ${amt} थकबाकी आजच पूर्ण करा.`,
    },
    gu: {
      polite: `નમસ્તે ${customerName},\n\n${shopName} તરફથી નમ્ર વિનંતી છે. તમારી બાકી રકમ ${amt} છે.\n\nકૃપા કરીને અનુકૂળ સમયે ચુકવણી કરો. આભાર!`,
      reminder: `નમસ્તે ${customerName},\n\n${shopName} તરફથી રીમાઇન્ડર: તમારી બાકી રકમ ${amt} છે. કૃપા કરીને જલ્દી ચુકવણી કરો.`,
      firm: `નમસ્તે ${customerName},\n\n${shopName} તરફથી તાત્કાલિક સૂચના: તમારી બાકી રકમ ${amt} આજે જ ચૂકવો.`,
    },
    bn: {
      polite: `নমস্কার ${customerName},\n\n${shopName} থেকে বিনীত অনুরোধ। আপনার ${amt} টাকা বাকি আছে।\n\nসুবিধামতো পেমেন্ট করে দিন। ধন্যবাদ!`,
      reminder: `নমস্কার ${customerName},\n\n${shopName} থেকে রিমাইন্ডার: আপনার বকেয়া পরিমাণ ${amt}। অনুগ্রহ করে শীঘ্রই পরিশোধ করুন।`,
      firm: `নমস্কার ${customerName},\n\n${shopName} থেকে জরুরি বিজ্ঞপ্তি: আপনার বকেয়া ${amt} আজই পরিশোধ করার অনুরোধ রইল।`,
    },
    te: {
      polite: `నమస్కారం ${customerName} గారు,\n\n${shopName} నుండి వినయపూర్వకమైన గుర్తుచేయడం. మీ బాకీ మొత్తం ${amt} పెండింగ్‌లో ఉంది.\n\nదయచేసి వీలైనప్పుడు చెల్లించండి. ధన్యవాదాలు!`,
      reminder: `నమస్కారం ${customerName} గారు,\n\n${shopName} నుండి రిమైండర్: మీ పెండింగ్ బ్యాలెన్స్ ${amt}. దయచేసి త్వరగా చెల్లించండి.`,
      firm: `నమస్కారం ${customerName} గారు,\n\n${shopName} నుండి ముఖ్య సూచన: మీ బాకీ ${amt} ఈరోజే సెటిల్ చేయగలరు.`,
    },
    ta: {
      polite: `வணக்கம் ${customerName},\n\n${shopName} இலிருந்து அன்பான நினைவூட்டல். உங்கள் நிலுவை தொகை ${amt} உள்ளது.\n\nவசதியான போது செலுத்தவும். நன்றி!`,
      reminder: `வணக்கம் ${customerName},\n\n${shopName} நினைவூட்டல்: உங்கள் நிலுவை ${amt}. தயவுசெய்து விரைவில் செலுத்தவும்.`,
      firm: `வணக்கம் ${customerName},\n\n${shopName} அவசர அறிவிப்பு: உங்கள் நிலுவை ${amt} இன்றே செலுத்தவும்.`,
    },
    kn: {
      polite: `ನಮಸ್ಕಾರ ${customerName},\n\n${shopName} ಕಡೆಯಿಂದ ವಿನಮ್ರ ನೆನಪಿಸುವಿಕೆ. ನಿಮ್ಮ ಬಾಕಿ ಮೊತ್ತ ${amt} ಇದೆ.\n\nದಯವಿಟ್ಟು ಅನುಕೂಲವಾದಾಗ ಪಾವತಿಸಿ. ಧನ್ಯವಾದಗಳು!`,
      reminder: `ನಮಸ್ಕಾರ ${customerName},\n\n${shopName} ನೆನಪಿಸುವಿಕೆ: ನಿಮ್ಮ ಬಾಕಿ ಹಣ ${amt}. ದಯವಿಟ್ಟು ಶೀಘ್ರದಲ್ಲೇ ಪಾವತಿಸಿ.`,
      firm: `ನಮಸ್ಕಾರ ${customerName},\n\n${shopName} ತುರ್ತು ಸೂಚನೆ: ನಿಮ್ಮ ಬಾಕಿ ${amt} ಇಂದೇ ಪಾವತಿಸಲು ವಿನಂತಿ.`,
    },
    pa: {
      polite: `ਸਤ ਸ੍ਰੀ ਅਕਾਲ ${customerName} ਜੀ,\n\n${shopName} ਵੱਲੋਂ ਨਿਮਰ ਬੇਨਤੀ ਹੈ। ਤੁਹਾਡੇ ${amt} ਰੁਪਏ ਬਕਾਇਆ ਹਨ।\n\nਕਿਰਪਾ ਕਰਕੇ ਸਹੂਲਤ ਅਨੁਸਾਰ ਭੁਗਤਾਨ ਕਰੋ। ਧੰਨਵਾਦ!`,
      reminder: `ਸਤ ਸ੍ਰੀ ਅਕਾਲ ${customerName} ਜੀ,\n\n${shopName} ਵੱਲੋਂ ਯਾਦ-ਦਹਾਨੀ: ਤੁਹਾਡੀ ਬਕਾਇਆ ਰਕਮ ${amt} ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਜਲਦੀ ਅਦਾ ਕਰੋ।`,
      firm: `ਸਤ ਸ੍ਰੀ ਅਕਾਲ ${customerName} ਜੀ,\n\n${shopName} ਵੱਲੋਂ ਜ਼ਰੂਰੀ ਸੂਚਨਾ: ਤੁਹਾਡਾ ${amt} ਬਕਾਇਆ ਅੱਜ ਹੀ ਕਲੀਅਰ ਕਰੋ।`,
    },
    ml: {
      polite: `നമസ്കാരം ${customerName},\n\n${shopName}-ൽ നിന്നുള്ള വിനീതമായ ഓർമ്മപ്പെടുത്തൽ. നിങ്ങളുടെ ബാക്കി തുക ${amt} ആണ്.\n\nസൗകര്യപ്പെടുമ്പോൾ അടയ്ക്കുക. നന്ദി!`,
      reminder: `നമസ്കാരം ${customerName},\n\n${shopName} ഓർമ്മപ്പെടുത്തൽ: നിങ്ങളുടെ കുടിശ്ശിക ${amt} ഉടൻ അടയ്ക്കുക.`,
      firm: `നമസ്കാരം ${customerName},\n\n${shopName} അടിയന്തര അറിയിപ്പ്: നിങ്ങളുടെ ${amt} കുടിശ്ശിക ഇന്നുതന്നെ തീർപ്പാക്കുക.`,
    },
    bho: {
      polite: `प्रणाम ${customerName} जी,\n\n${shopName} के तरफ से विनती बा। राउर ${amt} रुपया बाकी बा।\n\nसुविधा अनुसार जमा कर दीं। धन्यवाद!`,
      reminder: `प्रणाम ${customerName} जी,\n\n${shopName} से रिमाइंडर: राउर बाकी ${amt} बा। कृपया जल्दी भुगतान करीं।`,
      firm: `प्रणाम ${customerName} जी,\n\n${shopName} से जरूरी सूचना: राउर ${amt} के बकाया आज ही चुकता करीं।`,
    },
    or: {
      polite: `ନମସ୍କାର ${customerName} ଜୀ,\n\n${shopName} ତରଫରୁ ବିନମ୍ର ଅନୁରୋଧ। ଆପଣଙ୍କର ${amt} ଟଙ୍କା ବାକି ଅଛି।\n\nସୁବିଧା ଅନୁସାରେ ପୈଠ କରନ୍ତୁ। ଧନ୍ୟବାଦ!`,
      reminder: `ନମସ୍କାର ${customerName} ଜୀ,\n\n${shopName} ରୁ ରିମାଇଣ୍ଡର: ଆପଣଙ୍କର ବାକି ରାଶି ${amt} ଅଟେ। ଦୟାକରି ଶୀଘ୍ର ପୈଠ କରନ୍ତୁ।`,
      firm: `ନମସ୍କାର ${customerName} ଜୀ,\n\n${shopName} ରୁ ଜରୁରୀ ସୂଚନା: ଆପଣଙ୍କର ${amt} ବାକି ଟଙ୍କା ଆଜି ହିଁ ପରିଶୋଧ କରନ୍ତୁ।`,
    },
  };

  const pack = templates[code] || templates.en;
  return pack[t] || pack.polite;
}
