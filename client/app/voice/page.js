"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import { Mic, X, Volume2, VolumeX, Send, Check, RotateCcw, Trash2, Layers, Truck, Languages } from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { useAuth } from "@/context/AuthContext";
import {
  SUPPORTED_LANGUAGES,
  getSpeechLocale,
  normalizeLangCode,
  speakInIndianLanguage,
  stopIndianSpeech,
  unlockIndianAudio,
} from "@/lib/languages";
import { useT } from "@/lib/i18n";
import { toISTDateKey } from "@/lib/istDate";
import { parseVoiceBatchTranscript } from "@/lib/mockBackend";

const DEMO_TRANSCRIPTS = [
  "Ramesh ko 2000 udhaar diya kal dega",
  "Priya Sharma paid 1200 rupees via UPI",
  "Bought vegetables for 500 rupees",
];
const BATCH_EXAMPLE = "Ramesh 200 udhaar, Suresh 500 jama via UPI";

const BAR_COUNT = 28;
const FALLBACK_WEIGHTS = Array.from({ length: BAR_COUNT }, (_, i) =>
  Math.round(14 + Math.sin(i * 0.65) * 14 + ((i * 7) % 10))
);

const voiceTranslations = {
  en: {
    tapToSpeak: "Tap to Speak",
    subTap: "Speak customer entry or type below",
    listening: "Listening...",
    subListening: "Your words appear live as you speak",
    analyzing: "Reading entry...",
    extracted: "Ready to Check",
    subExtracted: "Edit any detail before saving to khata",
    demoSimulation: "Demo Mode",
    realtimeTranscript: "You Said",
    saveDetails: "Continue to Save",
    speakAgain: "Speak Again",
    typePlaceholder: "Or type e.g. \"Ramesh ko 500 udhaar diya\"",
    parseText: "Read",
  },
  hi: {
    tapToSpeak: "बोलने के लिए दबाएं",
    subTap: "उधार, जमा या खर्च बोलें या नीचे लिखें",
    listening: "सुन रहे हैं...",
    subListening: "बोलते समय आपके शब्द यहाँ दिखेंगे",
    analyzing: "हिसाब समझ रहे हैं...",
    extracted: "जाँच के लिए तैयार",
    subExtracted: "खाते में लिखने से पहले विवरण जांच लें",
    demoSimulation: "डेमो मोड",
    realtimeTranscript: "आपने कहा",
    saveDetails: "आगे बढ़ें और लिखें",
    speakAgain: "फिर से बोलें",
    typePlaceholder: "या लिखें जैसे \"रमेश को 500 उधार दिया\"",
    parseText: "समझें",
  },
  mr: {
    tapToSpeak: "बोलण्यासाठी टॅप करा",
    subTap: "उधार, जमा किंवा खर्च बोला किंवा खाली टाईप करा",
    listening: "ऐकत आहोत...",
    subListening: "बोलताना शब्द येथे दिसतील",
    analyzing: "नोंद समजत आहोत...",
    extracted: "तपासणीसाठी तयार",
    subExtracted: "खात्यात जतन करण्यापूर्वी तपशील तपासा",
    demoSimulation: "डेमो मोड",
    realtimeTranscript: "तुम्ही म्हणालात",
    saveDetails: "पुढे जा आणि जतन करा",
    speakAgain: "पुन्हा बोला",
    typePlaceholder: "किंवा टाईप करा \"रमेशला 500 उधार दिले\"",
    parseText: "नोंदवा",
  },
  gu: {
    tapToSpeak: "બોલવા માટે દબાવો",
    subTap: "ઉધાર, જમા કે ખર્ચ બોલો અથવા નીચે લખો",
    listening: "સાંભળી રહ્યા છીએ...",
    subListening: "બોલતી વખતે શબ્દો અહીં દેખાશે",
    analyzing: "હિસાબ સમજી રહ્યા છીએ...",
    extracted: "તપાસ માટે તૈયાર",
    subExtracted: "ખાતામાં સાચવતા પહેલા વિગત તપાસો",
    demoSimulation: "ડેમો મોડ",
    realtimeTranscript: "તમે કહ્યું",
    saveDetails: "આગળ વધો અને સાચવો",
    speakAgain: "ફરીથી બોલો",
    typePlaceholder: "અથવા લખો \"રમેશને 500 ઉધાર આપ્યા\"",
    parseText: "સમજો",
  },
  bn: {
    tapToSpeak: "বলার জন্য ট্যাপ করুন",
    subTap: "বাকি, জমা বা খরচ বলুন অথবা নিচে লিখুন",
    listening: "শুনছি...",
    subListening: "বলার সাথে সাথে কথাগুলো এখানে দেখা যাবে",
    analyzing: "হিসাব বুঝতে পারছি...",
    extracted: "যাচাইয়ের জন্য তৈরি",
    subExtracted: "খাতায় লেখার আগে তথ্য মিলিয়ে নিন",
    demoSimulation: "ডেমো মোড",
    realtimeTranscript: "আপনি বললেন",
    saveDetails: "এগিয়ে যান ও সেভ করুন",
    speakAgain: "আবার বলুন",
    typePlaceholder: "অথবা লিখুন \"রামেশকে 500 টাকা বাকি\"",
    parseText: "বুঝুন",
  },
  te: {
    tapToSpeak: "మాట్లాడటానికి నొక్కండి",
    subTap: "అప్పు, జమ లేదా ఖర్చు చెప్పండి లేదా టైప్ చేయండి",
    listening: "వింటున్నాము...",
    subListening: "మీరు మాట్లాడుతుంటే మాటలు ఇక్కడ కనిపిస్తాయి",
    analyzing: "లెక్క చదువుతున్నాము...",
    extracted: "సరిచూడటానికి సిద్ధం",
    subExtracted: "ఖాతాలో సేవ్ చేసే ముందు వివరాలు చూడండి",
    demoSimulation: "డెమో మోడ్",
    realtimeTranscript: "మీరు అన్నది",
    saveDetails: "సేవ్ చేయడానికి కొనసాగండి",
    speakAgain: "మళ్ళీ చెప్పండి",
    typePlaceholder: "లేదా టైప్ చేయండి \"రాజుకు 500 అప్పు\"",
    parseText: "చదవండి",
  },
  ta: {
    tapToSpeak: "பேச அழுத்தவும்",
    subTap: "கடன், வரவு அல்லது செலவைப் பேசுங்கள்",
    listening: "கேட்கிறோம்...",
    subListening: "நீங்கள் பேசும்போது வார்த்தைகள் இங்கே வரும்",
    analyzing: "கணக்கை அறிகிறோம்...",
    extracted: "சரிபார்க்க தயார்",
    subExtracted: "கணக்கில் சேமிக்கும் முன் விவரங்களைப் பார்க்கவும்",
    demoSimulation: "டெமோ முறை",
    realtimeTranscript: "நீங்கள் சொன்னது",
    saveDetails: "தொடர்ந்து சேமிக்கவும்",
    speakAgain: "மீண்டும் பேசுங்கள்",
    typePlaceholder: "அல்லது \"ரமேஷுக்கு 500 கடன்\" எனத் தட்டச்சு செய்யவும்",
    parseText: "படி",
  },
  kn: {
    tapToSpeak: "ಮಾತನಾಡಲು ಒತ್ತಿರಿ",
    subTap: "ಸಾಲ, ಜಮೆ ಅಥವಾ ಖರ್ಚನ್ನು ಹೇಳಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ",
    listening: "ಕೇಳುತ್ತಿದ್ದೇವೆ...",
    subListening: "ನೀವು ಮಾತನಾಡುವಾಗ ಪದಗಳು ಇಲ್ಲಿ ಕಾಣಿಸುತ್ತವೆ",
    analyzing: "ಲೆಕ್ಕ ಓದುತ್ತಿದ್ದೇವೆ...",
    extracted: "ಪರಿಶೀಲಿಸಲು ಸಿದ್ಧವಾಗಿದೆ",
    subExtracted: "ಖಾತೆಯಲ್ಲಿ ಉಳಿಸುವ ಮೊದಲು ವಿವರ ಪರಿಶೀಲಿಸಿ",
    demoSimulation: "ಡೆಮೊ ಮೋಡ್",
    realtimeTranscript: "ನೀವು ಹೇಳಿದ್ದು",
    saveDetails: "ಮುಂದುವರಿಸಿ ಮತ್ತು ಉಳಿಸಿ",
    speakAgain: "ಮತ್ತೆ ಹೇಳಿ",
    typePlaceholder: "ಅಥವಾ \"ರಮೇಶ್‌ಗೆ 500 ಸಾಲ\" ಎಂದು ಟೈಪ್ ಮಾಡಿ",
    parseText: "ಓದು",
  },
  pa: {
    tapToSpeak: "ਬੋਲਣ ਲਈ ਟੈਪ ਕਰੋ",
    subTap: "ਉਧਾਰ, ਜਮਾਂ ਜਾਂ ਖਰਚ ਬੋਲੋ ਜਾਂ ਹੇਠਾਂ ਲਿਖੋ",
    listening: "ਸੁਣ ਰਹੇ ਹਾਂ...",
    subListening: "ਬੋਲਦੇ ਸਮੇਂ ਸ਼ਬਦ ਇੱਥੇ ਦਿਸਣਗੇ",
    analyzing: "ਹਿਸਾਬ ਸਮਝ ਰਹੇ ਹਾਂ...",
    extracted: "ਜਾਂਚ ਲਈ ਤਿਆਰ",
    subExtracted: "ਖਾਤੇ ਵਿੱਚ ਲਿਖਣ ਤੋਂ ਪਹਿਲਾਂ ਵੇਰਵੇ ਜਾਂਚੋ",
    demoSimulation: "ਡੈਮੋ ਮੋਡ",
    realtimeTranscript: "ਤੁਸੀਂ ਕਿਹਾ",
    saveDetails: "ਅੱਗੇ ਵਧੋ ਅਤੇ ਸੇਵ ਕਰੋ",
    speakAgain: "ਦੁਬਾਰਾ ਬੋਲੋ",
    typePlaceholder: "ਜਾਂ ਲਿਖੋ \"ਰਮੇਸ਼ ਨੂੰ 500 ਉਧਾਰ\"",
    parseText: "ਸਮਝੋ",
  },
  ml: {
    tapToSpeak: "സംസാരിക്കാൻ ടാപ്പ് ചെയ്യുക",
    subTap: "കടം, വരവ് അല്ലെങ്കിൽ ചെലവ് പറയുക",
    listening: "കേൾക്കുന്നു...",
    subListening: "സംസാരിക്കുമ്പോൾ വാക്കുകൾ ഇവിടെ കാണാം",
    analyzing: "കണക്ക് വായിക്കുന്നു...",
    extracted: "പരിശോധിക്കാൻ തയ്യാറാണ്",
    subExtracted: "ഖാതയിൽ സേവ് ചെയ്യുന്നതിന് മുമ്പ് പരിശോധിക്കുക",
    demoSimulation: "ഡെമോ മോഡ്",
    realtimeTranscript: "നിങ്ങൾ പറഞ്ഞത്",
    saveDetails: "തുടർന്ന് സേവ് ചെയ്യുക",
    speakAgain: "വീണ്ടും പറയുക",
    typePlaceholder: "അല്ലെങ്കിൽ \"രമേശിന് 500 കടം\" എന്ന് ടൈപ്പ് ചെയ്യുക",
    parseText: "വായിക്കുക",
  },
  bho: {
    tapToSpeak: "बोले खातिर दबाईं",
    subTap: "उधार, जमा भा खरचा बोलीं भा नीचे लिखीं",
    listening: "सुनत बानी...",
    subListening: "रउआ जवन बोलब ऊ इहाँ लिखाई",
    analyzing: "हिसाब समझत बानी...",
    extracted: "जाँच खातिर तइयार",
    subExtracted: "खाता में लिखे से पहिले देख लीं",
    demoSimulation: "डेमो मोड",
    realtimeTranscript: "रउआ कहनी",
    saveDetails: "आगे बढ़ीं आ सेव करीं",
    speakAgain: "फिर बोलीं",
    typePlaceholder: "भा लिखीं \"रमेश के 500 उधार\"",
    parseText: "समझीं",
  },
  or: {
    tapToSpeak: "କହିବାକୁ ଟ୍ୟାପ୍ କରନ୍ତୁ",
    subTap: "ଉଧାର, ଜମା କିମ୍ବା ଖର୍ଚ୍ଚ କୁହନ୍ତୁ ବା ତଳେ ଲେଖନ୍ତୁ",
    listening: "ଶୁଣୁଛି...",
    subListening: "ଆପଣ ଯାହା କହିବେ ଏଠାରେ ଲେଖାଯିବ",
    analyzing: "ହିସାବ ବୁଝୁଛି...",
    extracted: "ଯାଞ୍ଚ ପାଇଁ ପ୍ରସ୍ତୁତ",
    subExtracted: "ଖାତାରେ ସେଭ୍ ପୂର୍ବରୁ ଦେଖନ୍ତୁ",
    demoSimulation: "ଡେମୋ ମୋଡ୍",
    realtimeTranscript: "ଆପଣ କହିଲେ",
    saveDetails: "ଆଗକୁ ବଢ଼ନ୍ତୁ ଓ ସେଭ୍ କରନ୍ତୁ",
    speakAgain: "ପୁଣି କୁହନ୍ତୁ",
    typePlaceholder: "କିମ୍ବା ଲେଖନ୍ତୁ \"ରମେଶଙ୍କୁ 500 ଉଧାର\"",
    parseText: "ବୁଝନ୍ତୁ",
  },
};

function buildSpokenReadback(parsed, langCode) {
  const code = normalizeLangCode(langCode);
  const amt = parsed.amount || 0;
  const fallbackNames = {
    en: "customer",
    hi: "ग्राहक",
    mr: "ग्राहक",
    gu: "ગ્રાહક",
    bn: "ক্রেতা",
    te: "కస్టమర్",
    ta: "வாடிக்கையாளர்",
    kn: "ಗ್ರಾಹಕ",
    pa: "ਗਾਹਕ",
    ml: "കസ്റ്റമർ",
    bho: "ग्राहक",
    or: "ଗ୍ରାହକ",
  };
  const name = parsed.customerName || parsed.customer || fallbackNames[code] || "customer";
  const type = parsed.type || "credit";

  const scripts = {
    en: {
      payment: `Great! Got ${amt} rupees from ${name}!`,
      cashbook_out: `Got it, noted ${amt} rupees expense.`,
      cashbook_in: `Nice! Recorded ${amt} rupees cash sale!`,
      credit: `Noted, added ${amt} rupees udhaar in ${name}'s khata!`,
    },
    hi: {
      payment: `बहुत बढ़िया! ${name} से ${amt} रुपये जमा हो गए हैं!`,
      cashbook_out: `ठीक है: ${amt} रुपये का खर्च लिख लिया गया है।`,
      cashbook_in: `शाबाश! ${amt} रुपये की नकद बिक्री गल्ले में लिख ली गई है!`,
      credit: `ध्यान रहे: ${name} के खाते में ${amt} रुपये उधार जोड़ दिए गए हैं!`,
    },
    mr: {
      payment: `खूप छान! ${name} यांच्याकडून ${amt} रुपये जमा झाले आहेत!`,
      cashbook_out: `ठीक आहे: ${amt} रुपयांचा खर्च नोंदवला आहे.`,
      cashbook_in: `मस्त! ${amt} रुपयांची रोख विक्री नोंदवली आहे!`,
      credit: `लक्षात ठेवा: ${name} यांच्या खात्यात ${amt} रुपये उधार लिहिले आहेत!`,
    },
    gu: {
      payment: `ખૂબ સરસ! ${name} પાસેથી ${amt} રૂપિયા જમા થઈ ગયા છે!`,
      cashbook_out: `બરાબર: ${amt} રૂપિયાનો ખર્ચ નોંધાઈ ગયો છે.`,
      cashbook_in: `વાહ! ${amt} રૂપિયાનું વેચાણ ગલ્લામાં નોંધાયું છે!`,
      credit: `ધ્યાન રાખજો: ${name} ના ખાતામાં ${amt} રૂપિયા ઉધાર લખ્યા છે!`,
    },
    bn: {
      payment: `খুব ভালো! ${name}-এর কাছ থেকে ${amt} টাকা জমা হয়ে গেছে!`,
      cashbook_out: `ঠিক আছে: ${amt} টাকার খরচ খাতায় লেখা হয়েছে।`,
      cashbook_in: `দারুণ! ${amt} টাকার বিক্রি ক্যাশবাক্সে লেখা হয়েছে!`,
      credit: `মনে রাখবেন: ${name}-এর খাতায় ${amt} টাকা বাকি লেখা হয়েছে!`,
    },
    te: {
      payment: `చాలా బాగుంది! ${name} నుండి ${amt} రూపాయలు జమ అయ్యాయి!`,
      cashbook_out: `సరే: ${amt} రూపాయల ఖర్చు నమోదు చేయబడింది.`,
      cashbook_in: `భలే! ${amt} రూపాయల అమ్మకం గల్లాలో నమోదు అయింది!`,
      credit: `గుర్తుంచుకోండి: ${name} ఖాతాలో ${amt} రూపాయలు అప్పుగా రాశాము!`,
    },
    ta: {
      payment: `மிக நல்லது! ${name} இடமிருந்து ${amt} ரூபாய் வரவு வைக்கப்பட்டது!`,
      cashbook_out: `சரி: ${amt} ரூபாய் செலவு பதிவு செய்யப்பட்டது.`,
      cashbook_in: `அருமை! ${amt} ரூபாய் விற்பனை கல்லாவில் பதிவானது!`,
      credit: `கவனிக்கவும்: ${name} கணக்கில் ${amt} ரூபாய் கடன் எழுதப்பட்டது!`,
    },
    kn: {
      payment: `ತುಂಬಾ ಚೆನ್ನಾಗಿದೆ! ${name} ಅವರಿಂದ ${amt} ರೂಪಾಯಿ ಜಮೆ ಆಗಿದೆ!`,
      cashbook_out: `ಸರಿ: ${amt} ರೂಪಾಯಿ ಖರ್ಚು ದಾಖಲಾಗಿದೆ.`,
      cashbook_in: `ಅದ್ಭುತ! ${amt} ರೂಪಾಯಿ ಮಾರಾಟ ಗಲ್ಲಾದಲ್ಲಿ ದಾಖಲಾಗಿದೆ!`,
      credit: `ಗಮನಿಸಿ: ${name} ಖಾತೆಯಲ್ಲಿ ${amt} ರೂಪಾಯಿ ಸಾಲ ಬರೆಯಲಾಗಿದೆ!`,
    },
    pa: {
      payment: `ਬਹੁਤ ਵਧੀਆ! ${name} ਤੋਂ ${amt} ਰੁਪਏ ਜਮਾਂ ਹੋ ਗਏ ਹਨ!`,
      cashbook_out: `ਠੀਕ ਹੈ: ${amt} ਰੁਪਏ ਦਾ ਖਰਚ ਲਿਖ ਲਿਆ ਹੈ।`,
      cashbook_in: `ਸ਼ਾਬਾਸ਼! ${amt} ਰੁਪਏ ਦੀ ਵਿਕਰੀ ਗੱਲੇ ਵਿੱਚ ਲਿਖ ਲਈ ਹੈ!`,
      credit: `ਧਿਆਨ ਰੱਖਿਓ: ${name} ਦੇ ਖਾਤੇ ਵਿੱਚ ${amt} ਰੁਪਏ ਉਧਾਰ ਲਿਖੇ ਗਏ ਹਨ!`,
    },
    ml: {
      payment: `വളരെ നന്നായി! ${name}-ൽ നിന്ന് ${amt} രൂപ വരവായി!`,
      cashbook_out: `ശരി: ${amt} രൂപ ചെലവ് രേഖപ്പെടുത്തി.`,
      cashbook_in: `അടിപൊളി! ${amt} രൂപ വിൽപ്പന ഗല്ലയിൽ രേഖപ്പെടുത്തി!`,
      credit: `ശ്രദ്ധിക്കൂ: ${name}-ന്റെ ഖാതയിൽ ${amt} രൂപ കടം എഴുതി!`,
    },
    bho: {
      payment: `बहुत बढ़िया! ${name} से ${amt} रुपया जमा हो गइल!`,
      cashbook_out: `ठीक बा: ${amt} रुपया के खरचा लिखा गइल बा।`,
      cashbook_in: `शाबाश! ${amt} रुपया के बिक्री गल्ला में लिखा गइल!`,
      credit: `ध्यान रहे: ${name} के खाता में ${amt} रुपया उधार लिखल गइल बा!`,
    },
    or: {
      payment: `ବହୁତ ଭଲ! ${name} ଙ୍କଠାରୁ ${amt} ଟଙ୍କା ଜମା ହେଲା!`,
      cashbook_out: `ଠିକ୍ ଅଛି: ${amt} ଟଙ୍କାର ଖର୍ଚ୍ଚ ଲେଖାଗଲା।`,
      cashbook_in: `ଶାବାସ୍! ${amt} ଟଙ୍କାର ବିକ୍ରି ଗଲ୍ଲାରେ ଲେଖାଗଲା!`,
      credit: `ଧ୍ୟାନ ଦିଅନ୍ତୁ: ${name} ଙ୍କ ଖାତାରେ ${amt} ଟଙ୍କା ଉଧାର ଯୋଡ଼ାଗଲା!`,
    },
  };

  const pack = scripts[code] || scripts.en;
  return pack[type] || pack.credit;
}

export default function VoicePage() {
  const router = useRouter();
  const { user } = useAuth();

  const [state, setState] = useState("idle"); // idle | listening | processing | done
  const [transcript, setTranscript] = useState("");
  const [manualText, setManualText] = useState("");
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");
  const [useSimulation, setUseSimulation] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [bars, setBars] = useState(() => Array(BAR_COUNT).fill(8));
  const { lang: appLang } = useT();
  const speechLangCode = normalizeLangCode(appLang || user?.language || "en");

  const t = voiceTranslations[speechLangCode] || voiceTranslations.en;
  const { t: uiT } = useT();
  const speechLang = getSpeechLocale(speechLangCode);
  const activeLangObj =
    SUPPORTED_LANGUAGES.find((l) => l.code === speechLangCode) || SUPPORTED_LANGUAGES[0];

  // Inline editable parsed entry state
  const [parsed, setParsed] = useState({
    customer: "",
    amount: "",
    type: "credit",
    paymentMode: "cash",
    transactionDate: "",
    dueDate: "",
    note: "",
    confidence: 0,
    raw: "",
    isSupplierIntent: false,
  });

  // Batch multi-entry review state
  const [batchItems, setBatchItems] = useState([]);
  const [batchSummary, setBatchSummary] = useState("");
  const [savingBatch, setSavingBatch] = useState(false);
  const [batchError, setBatchError] = useState("");

  const recognitionRef = useRef(null);
  const audioCtxRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const rafRef = useRef(null);
  const isListeningRef = useRef(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const savedTts = localStorage.getItem("srutik_tts");
      if (savedTts !== null) setTtsEnabled(savedTts === "true");
    }
  }, [user]);

  useEffect(() => () => stopIndianSpeech(), []);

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
      // Fallback handled cleanly by demo wave bars
    }
  }, []);

  const speakFeedback = useCallback(
    (data) => {
      if (!ttsEnabled) return;
      const spokenLine = buildSpokenReadback(data, speechLangCode);
      speakInIndianLanguage(spokenLine, speechLangCode);
    },
    [ttsEnabled, speechLangCode]
  );

  const parseAndPresent = useCallback(
    async (text) => {
      const trimmed = (text || "").trim();
      if (!trimmed) return;
      setTranscript(trimmed);
      setState("processing");
      setProgress(25);
      const timer = setInterval(() => setProgress((p) => Math.min(92, p + 18)), 120);

      setBatchError("");

      let resultData = {
        customerName: "",
        amount: 0,
        type: "credit",
        paymentMode: null,
        dueDate: null,
        note: "",
        confidence: 0.75,
      };
      let multiItems = null;

      const localBatch = parseVoiceBatchTranscript(trimmed);
      const localUnambiguous =
        Array.isArray(localBatch?.items) &&
        localBatch.items.length > 0 &&
        localBatch.items.every(
          (item) =>
            item &&
            !item.needsClarification &&
            !item.isQuery &&
            Number(item.amount) > 0 &&
            ["credit", "payment", "cashbook_in", "cashbook_out"].includes(item.type) &&
            (item.type.startsWith("cashbook") || Boolean(String(item.customerName || "").trim())) &&
            Number(item.confidence || 0) >= 0.85
        );

      let netSummary = "";
      try {
        const res = await (localUnambiguous
          ? Promise.race([
              apiClient.parseVoiceBatch(trimmed, speechLangCode),
              new Promise((resolve) =>
                setTimeout(() => resolve({ success: true, data: localBatch, _localFastFallback: true }), 2_800)
              ),
            ])
          : apiClient.parseVoiceBatch(trimmed, speechLangCode));
        if (res?.success && res?.data) {
          netSummary = res.data.netSummary || "";
          if (res.data.isBatch && Array.isArray(res.data.items) && res.data.items.length > 1) {
            multiItems = res.data.items;
          } else if (Array.isArray(res.data.items) && res.data.items.length === 1) {
            resultData = res.data.items[0];
          }
        }
      } catch {
        netSummary = localBatch.netSummary || "";
        if (localBatch.isBatch && Array.isArray(localBatch.items) && localBatch.items.length > 1) {
          multiItems = localBatch.items;
        } else if (Array.isArray(localBatch.items) && localBatch.items[0]) {
          resultData = localBatch.items[0];
        } else {
          resultData = {
            customerName: "",
            amount: null,
            type: null,
            paymentMode: "cash",
            transactionDate: toISTDateKey(new Date()),
            dueDate: null,
            note: trimmed,
            needsClarification: true,
            confidence: 0.4,
          };
        }
      } finally {
        clearInterval(timer);
        setProgress(100);

        if (multiItems) {
          setBatchSummary(netSummary);
          setBatchItems(
            multiItems.map((item, idx) => {
              const validType = ["credit", "payment", "cashbook_in", "cashbook_out"].includes(item.type)
                ? item.type
                : "";
              return {
                id: `b-${idx}-${Date.now()}`,
                customerName: item.customerName || "",
                amount: item.amount ? String(item.amount) : "",
                type: validType,
                paymentMode: item.paymentMode || item.paymentMethod || "cash",
                transactionDate: item.transactionDate || toISTDateKey(new Date()),
                dueDate: validType === "payment" ? "" : item.dueDate || "",
                note: item.note || "",
                needsClarification: Boolean(item.needsClarification || !validType || !(Number(item.amount) > 0)),
                clarificationMessage: item.clarificationMessage || "",
                confidence: Math.round((item.confidence || 0.8) * 100),
              };
            })
          );
          if (typeof navigator !== "undefined" && navigator.vibrate) {
            navigator.vibrate(25);
          }
          setState("done");
          return;
        }

        setBatchSummary("");
        setBatchSummary("");
        setBatchItems([]);
        const isSupplierIntent = Boolean(
          resultData.isSupplierIntent ||
            /\b(supplier|vyapari|wholesaler|distributor|agency|agencies|stockist)\b/i.test(trimmed)
        );
        const resolvedType = ["credit", "payment", "cashbook_in", "cashbook_out"].includes(resultData.type)
          ? resultData.type
          : "";
        const nextParsed = {
          customer: resultData.customerName || "",
          amount: resultData.amount ? String(resultData.amount) : "",
          type: resolvedType,
          paymentMode: resultData.paymentMode || "cash",
          transactionDate: resultData.transactionDate || toISTDateKey(new Date()),
          dueDate: resolvedType === "payment" ? "" : resultData.dueDate || "",
          note: resultData.note || "",
          confidence: Math.round((resultData.confidence || 0.8) * 100),
          raw: trimmed,
          isSupplierIntent,
          needsClarification: Boolean(resultData.needsClarification),
          isQuery: Boolean(resultData.isQuery),
          isMultiEntry: Boolean(resultData.isMultiEntry),
          clarificationMessage:
            resultData.clarificationMessage ||
            resultData.message ||
            resultData.reply ||
            "",
        };
        setParsed(nextParsed);
        const canProceed =
          !nextParsed.isQuery &&
          !nextParsed.isMultiEntry &&
          Boolean(nextParsed.type) &&
          Number(nextParsed.amount) > 0 &&
          (nextParsed.type.startsWith("cashbook") || Boolean(nextParsed.customer.trim()));
        if (canProceed) {
          localStorage.setItem(
            "voice_intent",
            JSON.stringify({
              customer: nextParsed.customer,
              amount: Number(nextParsed.amount) || 0,
              type: nextParsed.type,
              paymentMode: nextParsed.type === "credit" ? null : nextParsed.paymentMode,
              transactionDate: nextParsed.transactionDate || null,
              dueDate: nextParsed.type === "payment" ? null : nextParsed.dueDate || null,
              note: nextParsed.note,
              confidence: nextParsed.confidence,
              raw: nextParsed.raw,
            })
          );
        }
        if (typeof navigator !== "undefined" && navigator.vibrate) {
          navigator.vibrate(25);
        }
        if (canProceed) {
          speakFeedback(resultData);
        }
        if (
          canProceed &&
          !nextParsed.needsClarification &&
          typeof window !== "undefined" &&
          localStorage.getItem("srutik_voice_confirm") === "false"
        ) {
          router.push("/confirm?autoSave=true");
        } else {
          setState("done");
        }
      }
    },
    [router, speakFeedback, speechLangCode]
  );

  const runSimulation = () => {
    unlockIndianAudio();
    setState("listening");
    setTranscript("");
    setErrorMsg("");
    const chosen =
      activeLangObj.samplePhrase || DEMO_TRANSCRIPTS[Math.floor(Math.random() * DEMO_TRANSCRIPTS.length)];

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

  const capturedTranscriptRef = useRef("");
  const settleTimerRef = useRef(null);

  useEffect(() => {
    const SpeechRecognition =
      typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SpeechRecognition) return;

    const recognition = new SpeechRecognition();
    recognition.lang = speechLang;
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    let committed = false;
    const flushCaptured = () => {
      if (committed) return;
      if (settleTimerRef.current) {
        clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }
      const txt = capturedTranscriptRef.current.trim();
      if (!txt) return;
      committed = true;
      isListeningRef.current = false;
      stopAudioVisualizer();
      try {
        recognition.stop();
      } catch {
        // ignore
      }
      parseAndPresent(txt);
    };

    recognition.onstart = () => {
      committed = false;
      capturedTranscriptRef.current = "";
    };

    recognition.onresult = (event) => {
      let finalText = "";
      let interimText = "";
      for (let i = 0; i < event.results.length; i += 1) {
        const piece = (event.results[i]?.[0]?.transcript || "").trim();
        if (!piece) continue;
        if (event.results[i].isFinal) {
          finalText = finalText ? `${finalText} ${piece}` : piece;
        } else {
          interimText = interimText ? `${interimText} ${piece}` : piece;
        }
      }
      const combined = [finalText, interimText].filter(Boolean).join(" ").trim();
      if (combined) {
        capturedTranscriptRef.current = combined;
        setTranscript(combined);
      }
      if (settleTimerRef.current) {
        clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }
      if (finalText && !interimText) {
        settleTimerRef.current = setTimeout(flushCaptured, 550);
      }
    };

    recognition.onerror = (event) => {
      if (settleTimerRef.current) {
        clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }
      isListeningRef.current = false;
      stopAudioVisualizer();
      if (event.error === "no-speech" && capturedTranscriptRef.current.trim()) {
        flushCaptured();
        return;
      }
      setState("idle");
      if (event.error === "aborted") return;
      if (event.error === "not-allowed") {
        setErrorMsg("Microphone permission blocked. Use Demo Mode or type below.");
      } else if (event.error === "no-speech") {
        setErrorMsg("No voice heard. Try speaking again or type below.");
      } else {
        setErrorMsg("Voice mic unavailable here. Use Demo Mode or type below.");
      }
    };

    recognition.onend = () => {
      isListeningRef.current = false;
      stopAudioVisualizer();
      if (!committed && capturedTranscriptRef.current.trim()) {
        flushCaptured();
      }
    };

    recognitionRef.current = recognition;
    return () => {
      if (settleTimerRef.current) {
        clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }
      try {
        recognition.abort();
      } catch {
        // ignore
      }
      stopAudioVisualizer();
    };
  }, [speechLang, parseAndPresent, stopAudioVisualizer]);

  const startListening = () => {
    unlockIndianAudio();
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
      if (capturedTranscriptRef.current.trim()) {
        const captured = capturedTranscriptRef.current.trim();
        capturedTranscriptRef.current = "";
        isListeningRef.current = false;
        parseAndPresent(captured);
      } else {
        setState("idle");
      }
      return;
    }
    capturedTranscriptRef.current = "";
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
      setErrorMsg("Could not start microphone. Try Demo Mode or type below.");
    }
  };

  const handleManualSubmit = (e) => {
    e.preventDefault();
    if (!manualText.trim()) return;
    unlockIndianAudio();
    setErrorMsg("");
    parseAndPresent(manualText.trim());
  };

  const isParsedReady =
    !parsed.isQuery &&
    !parsed.isMultiEntry &&
    ["credit", "payment", "cashbook_in", "cashbook_out"].includes(parsed.type) &&
    Number(parsed.amount) > 0 &&
    (parsed.type.startsWith("cashbook") || Boolean(String(parsed.customer || "").trim()));

  const handleConfirm = () => {
    if (!isParsedReady) return;
    localStorage.setItem(
      "voice_intent",
      JSON.stringify({
        customer: parsed.customer.trim(),
        amount: Number(parsed.amount) || 0,
        type: parsed.type,
        paymentMode: parsed.type === "credit" ? null : parsed.paymentMode,
        transactionDate: parsed.transactionDate || null,
        dueDate: parsed.type === "payment" ? null : parsed.dueDate || null,
        note: parsed.note.trim(),
        confidence: parsed.confidence,
        raw: parsed.raw,
      })
    );
    router.push("/confirm");
  };

  const isBatchItemReady = (item) => {
    const validType = ["credit", "payment", "cashbook_in", "cashbook_out"].includes(item?.type);
    const validAmt = Number(item?.amount) > 0;
    const validCust =
      validType && (item.type.startsWith("cashbook") || Boolean(String(item.customerName || "").trim()));
    return !item?.needsClarification && validType && validAmt && validCust;
  };

  const isBatchReady = batchItems.length > 0 && batchItems.every(isBatchItemReady);

  const handleSaveBatch = async () => {
    if (batchItems.length === 0) {
      setBatchError("Add at least one entry to save.");
      return;
    }
    const unresolvedIndex = batchItems.findIndex((item) => !isBatchItemReady(item));
    if (unresolvedIndex !== -1) {
      setBatchError(
        `Entry #${unresolvedIndex + 1} needs clarification (type, customer name, and positive amount) before saving.`
      );
      return;
    }
    setSavingBatch(true);
    setBatchError("");
    try {
      const payload = batchItems.map((item) => ({
        customerName: item.type.startsWith("cashbook") ? undefined : item.customerName.trim(),
        amount: Number(item.amount),
        type: item.type,
        paymentMode: item.type === "credit" ? null : item.paymentMode || "cash",
        paymentMethod: item.type === "credit" ? "cash" : item.paymentMode || "cash",
        transactionDate: item.transactionDate || null,
        dueDate: item.type === "payment" ? null : item.dueDate || null,
        note:
          item.note?.trim() ||
          (item.type.startsWith("cashbook") ? item.customerName?.trim() || `${item.type} via voice batch` : `${item.type} via voice batch`),
        status: item.type === "credit" ? "pending" : "paid",
        needsClarification: false,
      }));
      const res = await apiClient.createEntriesBatch(payload);
      if (res?.success) {
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("srutik:ledger-updated"));
        }
        localStorage.setItem(
          "recent_transaction",
          JSON.stringify({
            customer: `${batchItems.length} entries saved`,
            amount: batchItems.reduce((s, x) => s + Number(x.amount || 0), 0),
            type: "payment",
            dueDate: new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }),
            note: batchItems.map((p) => `${p.customerName || p.type} ₹${p.amount}`).join(", "),
            raw: transcript,
          })
        );
        router.push("/success");
      } else {
        setBatchError(res?.message || "Could not save entries.");
      }
    } catch (err) {
      setBatchError(err.message || "Could not save entries.");
    } finally {
      setSavingBatch(false);
    }
  };

  const updateBatchItem = (id, patch) => {
    setBatchItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        const next = { ...it, ...patch };
        const validType = ["credit", "payment", "cashbook_in", "cashbook_out"].includes(next.type);
        const validAmt = Number(next.amount) > 0;
        const validCust = validType && (next.type.startsWith("cashbook") || Boolean(String(next.customerName || "").trim()));
        if (validType && validAmt && validCust) {
          next.needsClarification = false;
        }
        return next;
      })
    );
  };

  const removeBatchItem = (id) => {
    setBatchItems((prev) => prev.filter((it) => it.id !== id));
  };

  const toggleTts = () => {
    const next = !ttsEnabled;
    setTtsEnabled(next);
    if (typeof window !== "undefined") {
      localStorage.setItem("srutik_tts", String(next));
      if (!next) stopIndianSpeech();
      else unlockIndianAudio();
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F9FD] dark:bg-[#0D1117] flex flex-col relative px-4 sm:px-5 pt-6 pb-10">
      {/* Header */}
      <div className="max-w-xl w-full mx-auto flex items-center justify-between gap-2 mb-5">
        <button
          onClick={() => router.back()}
          aria-label="Close voice recorder"
          className="w-11 h-11 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-center cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shrink-0"
        >
          <X size={18} className="text-slate-600 dark:text-slate-300" />
        </button>

        <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3.5 py-2 min-h-[44px]">
          <Languages size={15} className="text-[#1579E6] shrink-0" />
          <span className="text-xs font-bold text-slate-800">{activeLangObj.nativeLabel}</span>
        </div>

        <button
          onClick={toggleTts}
          aria-label={ttsEnabled ? "Mute voice readback" : "Enable voice readback"}
          className="w-11 h-11 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-center cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shrink-0"
        >
          {ttsEnabled ? (
            <Volume2 size={18} className="text-[#1579E6]" />
          ) : (
            <VolumeX size={18} className="text-slate-400" />
          )}
        </button>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col items-center justify-center max-w-xl w-full mx-auto">
        {/* Live Audio Bars */}
        <div className="flex items-end justify-center gap-1 h-14 mb-7 w-full">
          {bars.map((height, i) => (
            <div
              key={i}
              style={{ height: `${height}px` }}
              className={`w-1 rounded-full transition-all duration-100 ${
                state === "listening"
                  ? "bg-slate-500"
                  : state === "done"
                  ? "bg-emerald-600"
                  : "bg-slate-300 dark:bg-slate-800"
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
          className={`w-24 h-24 rounded-full flex items-center justify-center transition-colors cursor-pointer mb-6 shadow-md ${
            state === "listening"
              ? "bg-red-600 text-white"
              : state === "processing"
              ? "bg-slate-200 dark:bg-slate-800 text-slate-500"
              : state === "done"
              ? "bg-emerald-600 text-white"
              : "bg-[#1579E6] hover:bg-[#0D3E7C] text-white"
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
                <p className="text-sm text-slate-600 dark:text-slate-400">{t.subTap}</p>
              </>
            )}
            {state === "listening" && (
              <>
                <h2 className="text-2xl font-bold font-display text-red-600 mb-1">
                  {t.listening}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400">{t.subListening}</p>
              </>
            )}
            {state === "processing" && (
              <>
                <h2 className="text-xl font-bold font-display text-slate-900 dark:text-white mb-2">
                  {t.analyzing}
                </h2>
                <div className="w-44 h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full mx-auto overflow-hidden">
                  <div
                    className="h-full bg-[#1579E6] rounded-full transition-all duration-150"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </>
            )}
            {state === "done" && (
              <>
                <h2
                  className={`text-2xl font-bold font-display mb-1 ${
                    (batchItems.length > 0 ? isBatchReady : isParsedReady)
                      ? "text-emerald-700 dark:text-emerald-400"
                      : "text-amber-600 dark:text-amber-400"
                  }`}
                >
                  {batchItems.length > 0
                    ? isBatchReady
                      ? t.extracted
                      : uiT("voiceNeedsClarification", "Needs Clarification")
                    : isParsedReady
                    ? t.extracted
                    : parsed.isQuery
                    ? uiT("voiceNotLedger", "Not a Ledger Entry")
                    : parsed.isMultiEntry
                    ? uiT("voiceMultipleDetected", "Multiple Entries Detected")
                    : uiT("voiceNeedsClarification", "Needs Clarification")}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  {batchItems.length > 0
                    ? isBatchReady
                      ? t.subExtracted
                      : uiT("voiceEditBeforeSave", "Edit before saving")
                    : isParsedReady
                    ? t.subExtracted
                    : parsed.isQuery
                    ? uiT("voiceNotLedger", "Not a Ledger Entry")
                    : parsed.isMultiEntry
                    ? uiT("voiceMultipleDetected", "Multiple Entries Detected")
                    : uiT("voiceEditBeforeSave", "Edit before saving")}
                </p>
              </>
            )}
          </motion.div>
        </AnimatePresence>

        {errorMsg && (
          <div className="w-full mb-5 p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs font-medium text-red-700 text-center">
            {errorMsg}
          </div>
        )}

        {/* Live Transcript */}
        {transcript && (
          <div className="w-full mb-5 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p className="text-xs font-bold text-slate-500 mb-1">{t.realtimeTranscript}</p>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-relaxed">
              &ldquo;{transcript}&rdquo;
            </p>
          </div>
        )}

        {/* Batch Review */}
        {state === "done" && batchItems.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 mb-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-white">
                <Layers size={14} className="text-[#1579E6]" />
                <span>{uiT("voiceMultipleHeader", "Multiple Entries")} ({batchItems.length})</span>
              </div>
              <span className="text-[11px] font-semibold text-slate-500">{uiT("voiceEditBeforeSave", "Edit before saving")}</span>
            </div>

            {batchSummary && (
              <div className="text-xs font-bold text-[#1579E6] bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/50 rounded-xl px-3 py-2">
                {batchSummary}
              </div>
            )}

            {batchSummary && (
              <div className="text-xs font-bold text-[#1D4ED8] bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/50 rounded-xl px-3 py-2">
                {batchSummary}
              </div>
            )}

            {batchError && (
              <div className="text-xs font-semibold text-rose-600 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/40 rounded-xl px-3 py-2">
                {batchError}
              </div>
            )}

            <div className="space-y-3 max-h-[42vh] overflow-y-auto pr-0.5">
              {batchItems.map((item, idx) => {
                const itemReady = isBatchItemReady(item);
                return (
                <div
                  key={item.id}
                  className={`p-3 rounded-xl border space-y-2.5 ${
                    itemReady
                      ? "bg-[#F4F9FD] dark:bg-slate-950 border-slate-200 dark:border-slate-800"
                      : "bg-amber-50/70 dark:bg-amber-950/20 border-amber-300 dark:border-amber-700"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        {uiT("voiceEntryNum", "Entry #")}{idx + 1}
                      </span>
                      {!itemReady && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300">
                          {uiT("voiceNeedsClarification", "Needs Clarification")}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => removeBatchItem(item.id)}
                      className="text-slate-400 hover:text-rose-500 cursor-pointer p-1 min-w-[36px] min-h-[36px] flex items-center justify-center"
                      aria-label={`Remove entry ${idx + 1}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      aria-label={`Entry ${idx + 1} customer or label`}
                      value={item.customerName}
                      onChange={(e) => updateBatchItem(item.id, { customerName: e.target.value })}
                      placeholder={item.type?.startsWith("cashbook") ? uiT("voiceCatLabel", "Category / Label") : uiT("voiceCustomer", "Customer")}
                      className="px-3 py-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-[#1579E6]"
                    />
                    <input
                      type="number"
                      aria-label={`Entry ${idx + 1} amount`}
                      value={item.amount}
                      onChange={(e) => updateBatchItem(item.id, { amount: e.target.value })}
                      placeholder={uiT("voiceAmtPlaceholder", "₹ Amount")}
                      className="px-3 py-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-[#1579E6]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      aria-label={`Entry ${idx + 1} type`}
                      value={item.type}
                      onChange={(e) => updateBatchItem(item.id, { type: e.target.value })}
                      className={`px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none ${
                        item.type ? "border-slate-200 dark:border-slate-800" : "border-amber-400"
                      }`}
                    >
                      <option value="" disabled>{uiT("voiceSelectType", "Select type...")}</option>
                      <option value="credit">{uiT("entryTypeCredit", "Credit")}</option>
                      <option value="payment">{uiT("entryTypePayment", "Payment")}</option>
                      <option value="cashbook_in">{uiT("entryTypeCashIn", "Cash In")}</option>
                      <option value="cashbook_out">{uiT("entryTypeCashOut", "Cash Out")}</option>
                    </select>
                    {item.type !== "credit" ? (
                      <select
                        aria-label={`Entry ${idx + 1} payment mode`}
                        value={item.paymentMode || "cash"}
                        onChange={(e) => updateBatchItem(item.id, { paymentMode: e.target.value })}
                        className="px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none"
                      >
                        <option value="cash">{uiT("modeCash", "Cash")}</option>
                        <option value="upi">{uiT("modeUpi", "UPI")}</option>
                        <option value="bank">{uiT("modeBank", "Bank")}</option>
                      </select>
                    ) : (
                      <input
                        type="text"
                        aria-label={`Entry ${idx + 1} note`}
                        value={item.note}
                        onChange={(e) => updateBatchItem(item.id, { note: e.target.value })}
                        placeholder={uiT("noteLabel", "Note")}
                        className="px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-200 focus:outline-none"
                      />
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                        {item.type === "payment" ? uiT("paymentDateLabel", "Payment Date") : uiT("entryDateLabel", "Entry Date")}
                      </label>
                      <input
                        type="date"
                        aria-label={`Entry ${idx + 1} date`}
                        value={item.transactionDate || ""}
                        onChange={(e) => updateBatchItem(item.id, { transactionDate: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] tabular-nums text-slate-800 dark:text-slate-200 focus:outline-none"
                      />
                    </div>
                    {item.type === "credit" && (
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">{uiT("dueDateLabel", "Due Date")}</label>
                        <input
                          type="date"
                          aria-label={`Entry ${idx + 1} due date`}
                          value={item.dueDate || ""}
                          onChange={(e) => updateBatchItem(item.id, { dueDate: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] tabular-nums text-slate-800 dark:text-slate-200 focus:outline-none"
                        />
                      </div>
                    )}
                  </div>
                </div>
                );
              })}
            </div>

            {!isBatchReady && (
              <p className="text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                {uiT("voiceNeedsClarification", "Needs Clarification")} · {uiT("voiceEditBeforeSave", "Edit before saving")}
              </p>
            )}

            <div className="flex gap-2.5 pt-1">
              <button
                onClick={() => {
                  setState("idle");
                  setTranscript("");
                  setBatchItems([]);
                }}
                className="px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <RotateCcw size={15} /> {uiT("voiceReset", "Reset")}
              </button>
              <button
                onClick={handleSaveBatch}
                disabled={savingBatch || !isBatchReady}
                className="flex-1 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Check size={16} />
                {savingBatch ? uiT("savingText", "Saving...") : `${uiT("voiceSaveAll", "Save All Entries")} (${batchItems.length})`}
              </button>
            </div>
          </motion.div>
        )}

        {/* Single Entry Review */}
        {state === "done" && batchItems.length === 0 && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 mb-4"
          >
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
              <span className="font-bold">{uiT("voiceEntryDetails", "Entry Details")}</span>
              <button
                type="button"
                onClick={() => {
                  unlockIndianAudio();
                  const spokenLine = buildSpokenReadback(
                    { customer: parsed.customer, amount: parsed.amount, type: parsed.type },
                    speechLangCode
                  );
                  speakInIndianLanguage(spokenLine, speechLangCode);
                }}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#1579E6] hover:underline cursor-pointer"
              >
                <Volume2 size={14} /> {uiT("voiceListen", "Listen")} ({activeLangObj.nativeLabel})
              </button>
            </div>

            {(parsed.isQuery || parsed.isMultiEntry || parsed.needsClarification || !isParsedReady) && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-xs font-medium text-amber-800 dark:text-amber-200 space-y-1">
                <p className="font-bold">
                  {parsed.isQuery
                    ? uiT("voiceNotLedger", "Not a Ledger Entry")
                    : parsed.isMultiEntry
                    ? uiT("voiceMultipleDetected", "Multiple Entries Detected")
                    : uiT("voiceNeedsClarification", "Needs Clarification")}
                </p>
                {!parsed.isQuery && !parsed.isMultiEntry && parsed.clarificationMessage && (
                  <p>{parsed.clarificationMessage}</p>
                )}
              </div>
            )}

            {parsed.isSupplierIntent && (
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Truck size={15} className="text-red-600 shrink-0" />
                  <span className="text-xs font-semibold text-slate-800 truncate">
                    {uiT("voiceSupplierWarn", "Looks like a wholesaler / supplier entry")}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => router.push("/suppliers")}
                  className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold whitespace-nowrap cursor-pointer"
                >
                  {uiT("voiceOpenSupplier", "Open Supplier Ledger")}
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">{uiT("voiceCustomer", "Customer")}</label>
                <input
                  type="text"
                  value={parsed.customer}
                  onChange={(e) => setParsed((p) => ({ ...p, customer: e.target.value }))}
                  placeholder={uiT("enterFullName", "Name")}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F4F9FD] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-[#1579E6]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">{uiT("amountLabel", "Amount (₹)")}</label>
                <input
                  type="number"
                  value={parsed.amount}
                  onChange={(e) => setParsed((p) => ({ ...p, amount: e.target.value }))}
                  placeholder="0"
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F4F9FD] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-bold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-[#1579E6]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">{uiT("entryTypeCredit", "Entry Type")}</label>
              <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#F4F9FD] dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                {[
                  { id: "credit", label: uiT("assistantShortCredit", "Credit") },
                  { id: "payment", label: uiT("assistantShortPayment", "Payment") },
                  { id: "cashbook_in", label: uiT("assistantShortCashIn", "Cash In") },
                  { id: "cashbook_out", label: uiT("assistantShortCashOut", "Expense") },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setParsed((p) => ({ ...p, type: opt.id }))}
                    className={`py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer truncate px-1 ${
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

            {parsed.type !== "credit" && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">{uiT("paymentModeLabel", "Payment Mode")}</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: "cash", label: uiT("modeCash", "Cash") },
                    { id: "upi", label: uiT("modeUpi", "UPI") },
                    { id: "bank", label: uiT("modeBank", "Bank") },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setParsed((p) => ({ ...p, paymentMode: m.id }))}
                      className={`py-2.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                        parsed.paymentMode === m.id
                          ? "bg-[#1579E6] text-white border-[#1579E6]"
                          : "bg-[#F4F9FD] dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className={parsed.type === "credit" ? "grid grid-cols-2 gap-3" : ""}>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  {parsed.type === "payment" ? uiT("paymentDateLabel", "Payment Date") : uiT("entryDateLabel", "Entry Date")}
                </label>
                <input
                  type="date"
                  value={parsed.transactionDate || toISTDateKey(new Date())}
                  onChange={(e) => setParsed((p) => ({ ...p, transactionDate: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F4F9FD] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-[#1579E6]"
                />
              </div>
              {parsed.type === "credit" && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">{uiT("dueDateLabel", "Due Date")}</label>
                  <input
                    type="date"
                    value={parsed.dueDate}
                    onChange={(e) => setParsed((p) => ({ ...p, dueDate: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F4F9FD] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-[#1579E6]"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                {uiT("noteOptional", "Note / Reason (Optional)")}
              </label>
              <input
                type="text"
                value={parsed.note || ""}
                onChange={(e) => setParsed((p) => ({ ...p, note: e.target.value }))}
                placeholder={uiT("notePlaceholder", "e.g. Shadi ke liye, weekly kirana...")}
                className="w-full px-3 py-2.5 rounded-xl bg-[#F4F9FD] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#1579E6]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                {uiT("noteOptional", "Note / Reason (Optional)")}
              </label>
              <input
                type="text"
                value={parsed.note || ""}
                onChange={(e) => setParsed((p) => ({ ...p, note: e.target.value }))}
                placeholder={uiT("notePlaceholder", "e.g. Shadi ke liye, weekly kirana...")}
                className="w-full px-3 py-2.5 rounded-xl bg-[#F6F8FB] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#1D4ED8]"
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
                disabled={!isParsedReady}
                className="flex-1 py-3 rounded-xl bg-[#1579E6] hover:bg-[#0D3E7C] disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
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
              className="flex-1 px-4 py-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1579E6]"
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

        {/* Demo Mode toggle + sample phrases */}
        {state === "idle" && (
          <div className="mt-6 flex flex-col items-center gap-2.5">
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => parseAndPresent(activeLangObj.samplePhrase)}
                className="text-xs font-bold text-[#1579E6] dark:text-blue-400 hover:underline cursor-pointer"
              >
                {uiT("voiceTryExample", "Try example")} ({activeLangObj.nativeLabel})
              </button>
              <span className="text-slate-300 dark:text-slate-700">•</span>
              <button
                type="button"
                onClick={() => parseAndPresent(BATCH_EXAMPLE)}
                className="text-xs font-bold text-[#1579E6] dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Layers size={13} /> {uiT("voiceTwoEntries", "Two entries together")}
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setUseSimulation((v) => !v);
                setErrorMsg("");
              }}
              className="flex items-center gap-2.5 text-xs font-semibold text-slate-600 dark:text-slate-400 cursor-pointer"
            >
              <span>{t.demoSimulation}</span>
              <span
                className={`w-9 h-5 rounded-full p-0.5 flex items-center transition-colors ${
                  useSimulation ? "bg-[#1579E6] justify-end" : "bg-slate-300 dark:bg-slate-700 justify-start"
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-white shadow-sm block" />
              </span>
            </button>
            <p className="text-xs text-slate-500 text-center">&ldquo;{activeLangObj.samplePhrase}&rdquo;</p>
          </div>
        )}
      </div>
    </div>
  );
}
