"use client";
import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import {
  Bell,
  ArrowUpRight,
  ArrowDownLeft,
  IndianRupee,
  Users,
  Clock,
  BookOpen,
  CreditCard,
  Calculator,
  ChevronRight,
  Download,
  Star,
  CalendarClock,
  CheckCircle2,
  Sparkles,
  Truck,
  BookMarked,
  Camera,
  MessageSquareText,
  Send,
  X,
  Copy,
  AlertCircle,
  Plus,
  Minus,
  Trash2,
  RotateCcw,
  Receipt,
  Banknote,
  Share2,
  MapPin,
  Phone,
  Check,
} from "lucide-react";
import { Card, StatsCard, Avatar, SectionHeader, FloatingBlobs } from "@/components/ui";
import { apiClient } from "@/lib/apiClient";
import { useAuth } from "@/context/AuthContext";
import { useT } from "@/lib/i18n";
import { getLanguageMeta } from "@/lib/languages";
import BranchSwitcher from "@/components/layout/BranchSwitcher";
import { toISTDateKey } from "@/lib/istDate";

function TransactionCard({ tx, i }) {
  const isCredit = tx.type === "credit";
  return (
    <motion.div
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: i * 0.04 }}
      className="flex items-center gap-3 py-3.5 border-b border-slate-100 dark:border-slate-800 last:border-0"
    >
      <Avatar initials={tx.avatar} size="sm" color={isCredit ? "from-red-600 to-red-700" : "from-emerald-600 to-emerald-700"} />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">{tx.customer}</p>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">{tx.note} · {tx.time}</p>
      </div>
      <div className={`flex items-center gap-0.5 font-bold text-sm tabular-nums ${isCredit ? "text-red-600" : "text-emerald-700 dark:text-emerald-400"}`}>
        {isCredit ? <ArrowUpRight size={14} /> : <ArrowDownLeft size={14} />}
        ₹{Number(tx.amount || 0).toLocaleString("en-IN")}
      </div>
    </motion.div>
  );
}

const SHOP_CARD_DESIGNS = [
  {
    id: "classic_dark",
    label: "Slate",
    grad: "from-slate-900 via-slate-800 to-slate-900",
    hexStart: "#0f172a",
    hexEnd: "#1e293b",
    isLight: false,
    accent: "arcs",
    swatchBg: "bg-gradient-to-br from-slate-900 to-slate-700",
  },
  {
    id: "navy",
    label: "Royal Blue",
    grad: "from-[#1D4ED8] via-blue-700 to-blue-900",
    hexStart: "#1d4ed8",
    hexEnd: "#1e3a8a",
    isLight: false,
    accent: "rings",
    swatchBg: "bg-gradient-to-br from-[#1D4ED8] to-blue-900",
  },
  {
    id: "forest",
    label: "Emerald",
    grad: "from-emerald-800 via-emerald-700 to-teal-800",
    hexStart: "#065f46",
    hexEnd: "#115e59",
    isLight: false,
    accent: "arcs",
    swatchBg: "bg-gradient-to-br from-emerald-800 to-teal-700",
  },
  {
    id: "black_gold",
    label: "Gold Frame",
    grad: "from-neutral-950 via-zinc-900 to-neutral-900",
    hexStart: "#0a0a0a",
    hexEnd: "#27272a",
    isLight: false,
    accent: "gold_frame",
    titleColor: "text-amber-200",
    swatchBg: "bg-gradient-to-br from-neutral-950 to-zinc-800 ring-1 ring-inset ring-amber-400/80",
  },
  {
    id: "clean_light",
    label: "Paper",
    grad: "from-white via-slate-50 to-blue-50/50",
    hexStart: "#ffffff",
    hexEnd: "#f1f5f9",
    isLight: true,
    accent: "top_bar",
    swatchBg: "bg-white border-t-[3px] border-t-[#1D4ED8]",
  },
  {
    id: "split_duo",
    label: "Split Bar",
    grad: "from-white to-slate-50",
    hexStart: "#ffffff",
    hexEnd: "#f8fafc",
    isLight: true,
    accent: "left_bar",
    swatchBg: "bg-white border-l-[6px] border-l-[#1D4ED8]",
  },
  {
    id: "saffron",
    label: "Saffron",
    grad: "from-amber-700 via-orange-700 to-amber-900",
    hexStart: "#b45309",
    hexEnd: "#7c2d12",
    isLight: false,
    accent: "rings",
    swatchBg: "bg-gradient-to-br from-amber-600 to-orange-900",
  },
  {
    id: "burgundy",
    label: "Maroon",
    grad: "from-rose-900 via-rose-800 to-red-950",
    hexStart: "#881337",
    hexEnd: "#4c0519",
    isLight: false,
    accent: "inner_border",
    swatchBg: "bg-gradient-to-br from-rose-900 to-red-950",
  },
  {
    id: "teal",
    label: "Ocean Teal",
    grad: "from-cyan-700 via-teal-700 to-slate-900",
    hexStart: "#0e7490",
    hexEnd: "#134e4a",
    isLight: false,
    accent: "stripes",
    swatchBg: "bg-gradient-to-br from-cyan-600 to-teal-900",
  },
  {
    id: "plum",
    label: "Plum",
    grad: "from-indigo-900 via-purple-900 to-slate-900",
    hexStart: "#312e81",
    hexEnd: "#4c1d95",
    isLight: false,
    accent: "stripes",
    swatchBg: "bg-gradient-to-br from-indigo-800 to-purple-950",
  },
];

const dashboardTranslations = {
  en: {
    giveCredit: "Give Credit",
    getPayment: "Got Payment",
    quickActions: "Daily Shop Actions",
    smartSuite: "Shop Tools",
    recentActivity: "Recent Entries",
    all: "See all",
    followUpQueue: "Customers to Follow Up",
    daysPending: "days pending",
    lenaHai: "To Collect (Customer Credit)",
    needFollowUp: "need follow-up",
    expectedWeek: "Expected this week",
    collected: "Collected",
    vasooliRate: "Collection Rate",
    customers: "Customers",
    denaHai: "To Pay (Suppliers)",
    suppliers: "Suppliers",
    netBalance: "Net Shop Balance",
    dukaanReport: "Closing Report (WhatsApp)",
    totalCustomers: "Total Customers",
    dueToday: "Due Today",
    pinnedRegulars: "Pinned Regular Customers",
    promisedToday: "Promised Today",
    eveningReport: "Evening Report",
    cashbookLabel: "Cashbook",
    noteCounter: "Note Counter",
    shopCardLabel: "Shop Card",
    gstBillLabel: "GST Bill",
  },
  hi: {
    giveCredit: "उधार लिखें",
    getPayment: "पैसा मिला",
    quickActions: "दुकान के रोज़ के काम",
    smartSuite: "दुकान टूल्स",
    recentActivity: "हाल का हिसाब",
    all: "सभी देखें",
    followUpQueue: "तकादा ज़रूरी ग्राहक",
    daysPending: "दिन से बाकी",
    lenaHai: "लेना है (ग्राहक उधार)",
    needFollowUp: "को याद दिलाना है",
    expectedWeek: "इस हफ्ते आने वाला",
    collected: "वसूला गया",
    vasooliRate: "वसूली दर",
    customers: "ग्राहक",
    denaHai: "देना है (व्यापारी)",
    suppliers: "व्यापारी",
    netBalance: "शुद्ध दुकान बैलेंस",
    dukaanReport: "दुकान बंद रिपोर्ट (व्हाट्सएप)",
    totalCustomers: "कुल ग्राहक",
    dueToday: "आज देय",
    pinnedRegulars: "पिन किए गए नियमित ग्राहक",
    promisedToday: "आज वादा किया गया",
    eveningReport: "शाम की रिपोर्ट",
    cashbookLabel: "कैशबुक",
    noteCounter: "नोट काउंटर",
    shopCardLabel: "दुकान कार्ड",
    gstBillLabel: "जीएसटी बिल",
  },
  mr: {
    giveCredit: "उधार लिहा",
    getPayment: "पैसे जमा",
    quickActions: "दुकानाची रोजची कामे",
    smartSuite: "दुकान टूल्स",
    recentActivity: "अलीकडील नोंदी",
    all: "सर्व पहा",
    followUpQueue: "आठवण करून द्या",
    daysPending: "दिवस बाकी",
    lenaHai: "घेणे आहे (ग्राहक उधार)",
    needFollowUp: "आठवण करणे बाकी",
    expectedWeek: "या आठवड्यात येणे",
    collected: "वसूल केले",
    vasooliRate: "वसूली दर",
    customers: "ग्राहक",
    denaHai: "देणे आहे (व्यापारी)",
    suppliers: "व्यापारी",
    netBalance: "निव्वळ दुकान शिल्लक",
    dukaanReport: "दुकान बंद अहवाल (व्हाट्सएप)",
    totalCustomers: "एकूण ग्राहक",
    dueToday: "आज देय",
    pinnedRegulars: "पिन केलेले नियमित ग्राहक",
    promisedToday: "आज देण्याचे वचन",
    eveningReport: "संध्याकाळचा अहवाल",
    cashbookLabel: "कॅशबुक",
    noteCounter: "नोट काउंटर",
    shopCardLabel: "दुकान कार्ड",
    gstBillLabel: "जीएसटी बिल",
  },
  gu: {
    giveCredit: "ઉધાર લખો",
    getPayment: "પૈસા મળ્યા",
    quickActions: "રોજના દુકાન કામ",
    smartSuite: "દુકાન ટૂલ્સ",
    recentActivity: "તાજેતરનો હિસાબ",
    all: "બધા જુઓ",
    followUpQueue: "યાદ અપાવવાના ગ્રાહકો",
    daysPending: "દિવસ બાકી",
    lenaHai: "લેવાના છે (ગ્રાહક ઉધાર)",
    needFollowUp: "યાદ અપાવવાનું બાકી",
    expectedWeek: "આ અઠવાડિયે અપેક્ષિત",
    collected: "વસૂલ્યા",
    vasooliRate: "વસૂલાત દર",
    customers: "ગ્રાહકો",
    denaHai: "દેવાના છે (વેપારી)",
    suppliers: "વેપારી",
    netBalance: "ચોખ્ખું દુકાન બેલેન્સ",
    dukaanReport: "દુકાન બંધ રિપોર્ટ (WhatsApp)",
    totalCustomers: "કુલ ગ્રાહકો",
    dueToday: "આજે બાકી",
    pinnedRegulars: "પિન કરેલા નિયમિત ગ્રાહકો",
    promisedToday: "આજે વચન આપેલ",
    eveningReport: "સાંજનો રિપોર્ટ",
    cashbookLabel: "કેશબુક",
    noteCounter: "નોટ કાઉન્ટર",
    shopCardLabel: "દુકાન કાર્ડ",
    gstBillLabel: "જીએસટી બિલ",
  },
  bn: {
    giveCredit: "বাকি লিখুন",
    getPayment: "টাকা জমা",
    quickActions: "দোকানের দৈনন্দিন কাজ",
    smartSuite: "দোকান টুলস",
    recentActivity: "সাম্প্রতিক হিসাব",
    all: "সব দেখুন",
    followUpQueue: "যাদের তাগাদা দিতে হবে",
    daysPending: "দিন বাকি",
    lenaHai: "পাওনা আছে (বাকি খাতা)",
    needFollowUp: "তাগাদা দরকার",
    expectedWeek: "এই সপ্তাহে আসবে",
    collected: "আদায়",
    vasooliRate: "আদায় হার",
    customers: "ক্রেতা",
    denaHai: "দেনাদার (মহাজন)",
    suppliers: "মহাজন",
    netBalance: "নিট দোকান ব্যালেন্স",
    dukaanReport: "দোকান বন্ধ রিপোর্ট (হোয়াটসঅ্যাপ)",
    totalCustomers: "মোট গ্রাহক",
    dueToday: "আজ বকেয়া",
    pinnedRegulars: "পিন করা নিয়মিত গ্রাহক",
    promisedToday: "আজ দেওয়ার কথা",
    eveningReport: "সন্ধ্যার রিপোর্ট",
    cashbookLabel: "ক্যাশ বুক",
    noteCounter: "নোট কাউন্টার",
    shopCardLabel: "দোকান কার্ড",
    gstBillLabel: "জিএসটি বিল",
  },
  te: {
    giveCredit: "అప్పు రాయండి",
    getPayment: "చెల్లింపు వచ్చింది",
    quickActions: "రోజువారీ పనులు",
    smartSuite: "దుకాణ సాధనాలు",
    recentActivity: "సமீபத்திய கணக்கு",
    all: "అన్నీ చూడండి",
    followUpQueue: "గుర్తుచేయాల్సిన కస్టమర్లు",
    daysPending: "రోజులు బాకీ",
    lenaHai: "రావాల్సింది (కస్టమర్ అప్పు)",
    needFollowUp: "ఫాలో-అప్ అవసరం",
    expectedWeek: "ఈ వారం రావలసింది",
    collected: "వసూలైనది",
    vasooliRate: "వసూలు రేటు",
    customers: "కస్టమర్లు",
    denaHai: "ఇవ్వాల్సింది (సప్లయర్స్)",
    suppliers: "సప్లయర్స్",
    netBalance: "నికర దుకాణ నిల్వ",
    dukaanReport: "దుకాణ ముగింపు నివేదిక (WhatsApp)",
    totalCustomers: "మొత్తం కస్టమర్లు",
    dueToday: "ఈరోజు బాకీ",
    pinnedRegulars: "పిన్ చేసిన రెగ్యులర్ కస్టమర్లు",
    promisedToday: "ఈరోజు ఇస్తామన్న వారు",
    eveningReport: "సాయంత్రం నివేదిక",
    cashbookLabel: "క్యాష్ బుక్",
    noteCounter: "నోట్ కౌంటర్",
    shopCardLabel: "దుకాణ కార్డ్",
    gstBillLabel: "జిఎస్టి బిల్లు",
  },
  ta: {
    giveCredit: "கடன் எழுது",
    getPayment: "பணம் வரவு",
    quickActions: "தினசரி கடை வேலைகள்",
    smartSuite: "கடை கருவிகள்",
    recentActivity: "சமீபத்திய கணக்கு",
    all: "அனைத்தும்",
    followUpQueue: "நினைவூட்ட வேண்டியவர்கள்",
    daysPending: "நாட்கள் பாக்கி",
    lenaHai: "வர வேண்டியது (வாடிக்கையாளர் கடன்)",
    needFollowUp: "நினைவூட்ட வேண்டும்",
    expectedWeek: "இந்த வாரம் வர வேண்டியது",
    collected: "வசூலிக்கப்பட்டது",
    vasooliRate: "வசூல் விகிதம்",
    customers: "வாடிக்கையாளர்கள்",
    denaHai: "செலுத்த வேண்டியது (சப்ளையர்கள்)",
    suppliers: "சப்ளையர்கள்",
    netBalance: "நிகர கடை இருப்பு",
    dukaanReport: "கடை மூடும் அறிக்கை (WhatsApp)",
    totalCustomers: "மொத்த வாடிக்கையாளர்கள்",
    dueToday: "இன்று பாக்கி",
    pinnedRegulars: "பின் செய்யப்பட்ட வாடிக்கையாளர்கள்",
    promisedToday: "இன்று தருவதாக வாக்கு",
    eveningReport: "மாலை அறிக்கை",
    cashbookLabel: "கொசுப் புத்தகம்",
    noteCounter: "நோட் கவுண்டர்",
    shopCardLabel: "கடை கார்டு",
    gstBillLabel: "ஜிஎஸ்டி பில்",
  },
  kn: {
    giveCredit: "ಸಾಲ ಬರೆಯಿರಿ",
    getPayment: "ಪಾವತಿ ಬಂದಿದೆ",
    quickActions: "ದಿನದ ಅಂಗಡಿ ಕೆಲಸಗಳು",
    smartSuite: "ಅಂಗಡಿ ಉಪಕರಣಗಳು",
    recentActivity: "ಇತ್ತೀಚಿನ ದಾಖಲೆಗಳು",
    all: "ಎಲ್ಲವನ್ನು ನೋಡಿ",
    followUpQueue: "ನೆನಪಿಸಬೇಕಾದ ಗ್ರಾಹಕರು",
    daysPending: "ದಿನಗಳು ಬಾಕಿ",
    lenaHai: "ಬರಬೇಕಿದೆ (ಗ್ರಾಹಕರ ಸಾಲ)",
    needFollowUp: "ಫಾಲೋ-ಅಪ್ ಅಗತ್ಯವಿದೆ",
    expectedWeek: "ಈ ವಾರ ಬರಬೇಕಾದ್ದು",
    collected: "ಸಂಗ್ರಹಿಸಲಾಗಿದೆ",
    vasooliRate: "ವಸೂಲಿ ದರ",
    customers: "ಗ್ರಾಹಕರು",
    denaHai: "ಕೊಡಬೇಕಿದೆ (ವ್ಯಾಪಾರಿಗಳು)",
    suppliers: "ವ್ಯಾಪಾರಿಗಳು",
    netBalance: "ನಿವ್ವಳ ಅಂಗಡಿ ಬಾಕಿ",
    dukaanReport: "ಅಂಗಡಿ ಮುಚ್ಚುವ ವರದಿ (WhatsApp)",
    totalCustomers: "ಒಟ್ಟು ಗ್ರಾಹಕರು",
    dueToday: "ಇಂದಿನ ಬಾಕಿ",
    pinnedRegulars: "ಪಿನ್ ಮಾಡಲಾದ ಗ್ರಾಹಕರು",
    promisedToday: "ಇಂದು ಭರವಸೆ ನೀಡಿದವರು",
    eveningReport: "ಸಂಜೆ ವರದಿ",
    cashbookLabel: "ಕ್ಯಾಶ್‌ಬುಕ್",
    noteCounter: "ನೋಟ್ ಕೌಂಟರ್",
    shopCardLabel: "ಅಂಗಡಿ ಕಾರ್ಡ್",
    gstBillLabel: "ಜಿಎಸ್‌ಟಿ ಬಿಲ್",
  },
  pa: {
    giveCredit: "ਉਧਾਰ ਲਿਖੋ",
    getPayment: "ਪੈਸਾ ਮਿਲਿਆ",
    quickActions: "ਰੋਜ਼ਾਨਾ ਦੁਕਾਨ ਕੰਮ",
    smartSuite: "ਦੁਕਾਨ ਟੂਲਸ",
    recentActivity: "ਤਾਜ਼ਾ ਹਿਸਾਬ",
    all: "ਸਾਰੇ ਦੇਖੋ",
    followUpQueue: "ਯਾਦ ਕਰਵਾਉਣ ਵਾਲੇ ਗਾਹਕ",
    daysPending: "ਦिन ਬਾਕੀ",
    lenaHai: "ਲੈਣਾ ਹੈ (ਗਾਹਕ ਉਧਾਰ)",
    needFollowUp: "ਯਾਦ ਕਰਵਾਉਣਾ ਜ਼ਰూरी",
    expectedWeek: "ਇਸ ਹਫ਼ਤੇ ਆਉਣ ਵਾਲਾ",
    collected: "ਵਸੂਲ",
    vasooliRate: "ਵਸੂਲੀ ਦਰ",
    customers: "ਗਾਹਕ",
    denaHai: "ਦੇਣਾ ਹੈ (ਵਪਾਰੀ)",
    suppliers: "ਵਪਾਰੀ",
    netBalance: "ਸ਼ੁੱਧ ਦੁਕਾਨ ਬੈਲੇਂਸ",
    dukaanReport: "ਦੁਕਾਨ ਬੰਦ ਰਿਪੋਰਟ (WhatsApp)",
    totalCustomers: "ਕੁੱਲ ਗਾਹਕ",
    dueToday: "ਅੱਜ ਬਕਾਇਆ",
    pinnedRegulars: "ਪિન ਕੀਤੇ ਨਿਯਮਤ ਗਾਹਕ",
    promisedToday: "ਅੱਜ ਵਾਅਦਾ ਕੀਤਾ",
    eveningReport: "ਸ਼ਾਮ ਦੀ ਰਿਪੋਰਟ",
    cashbookLabel: "ਕੈਸ਼ਬੁੱਕ",
    noteCounter: "ਨੋਟ ਕਾਊਂਟਰ",
    shopCardLabel: "ਦੁਕਾਨ ਕਾਰਡ",
    gstBillLabel: "ਜੀਐਸਟੀ ਬਿਲ",
  },
  ml: {
    giveCredit: "കടം എഴുതുക",
    getPayment: "പണം ലഭിച്ചു",
    quickActions: "ദിവസേനയുള്ള ജോലികൾ",
    smartSuite: "കട ഉപകരണങ്ങൾ",
    recentActivity: "സമീപകാല എൻട്രികൾ",
    all: "എല്ലാം കാണുക",
    followUpQueue: "ഓർമ്മിപ്പിക്കേണ്ടവർ",
    daysPending: "ദിവസങ്ങൾ ബാക്കി",
    lenaHai: "ലഭിക്കാനുള്ളത് (ഉപഭോക്തൃ കടം)",
    needFollowUp: "ഫോളോ-അപ്പ് വേണം",
    expectedWeek: "ഈ ആഴ്ച പ്രതീക്ഷിക്കുന്നത്",
    collected: "ശേഖരിച്ചത്",
    vasooliRate: "ശേഖരണ നിരക്ക്",
    customers: "ഉപഭോക്താക്കൾ",
    denaHai: "നൽകാനുള്ളത് (വിതരണക്കാർ)",
    suppliers: "വിതരണക്കാർ",
    netBalance: "അറ്റ കട ബാലൻസ്",
    dukaanReport: "കട ക്ലോസിങ് റിപ്പോർട്ട് (WhatsApp)",
    totalCustomers: "ആകെ ഉപഭോക്താക്കൾ",
    dueToday: "ഇന്ന് നൽകേണ്ടത്",
    pinnedRegulars: "പിൻ ചെയ്ത ഉപഭോക്താക്കൾ",
    promisedToday: "ഇന്ന് വാഗ്ദാനം ചെയ്തത്",
    eveningReport: "വൈകുന്നേരത്തെ റിപ്പോർട്ട്",
    cashbookLabel: "കാഷ് ബുക്ക്",
    noteCounter: "നോട്ട് കൗണ്ടർ",
    shopCardLabel: "കട കാർഡ്",
    gstBillLabel: "ജിഎസ്ടി ബില്ല്",
  },
  bho: {
    giveCredit: "उधार लिखीं",
    getPayment: "पइसा मिलल",
    quickActions: "दोकान के रोज़ के काम",
    smartSuite: "दोकान टूल्स",
    recentActivity: "नया हिसाब",
    all: "सब देखीं",
    followUpQueue: "याद करावे वाला ग्राहक",
    daysPending: "दिन से बाकी",
    lenaHai: "लेना बा (ग्राहक उधार)",
    needFollowUp: "तकादा बाकी",
    expectedWeek: "ई हफ्ता आवे वाला",
    collected: "वसूल भइल",
    vasooliRate: "वसूली दर",
    customers: "ग्राहक",
    denaHai: "देना बा (व्यापारी)",
    suppliers: "व्यापारी",
    netBalance: "शुद्ध दोकान बैलेंस",
    dukaanReport: "दोकान बन्द रिपोर्ट (WhatsApp)",
    totalCustomers: "कुल ग्राहक",
    dueToday: "आज देय",
    pinnedRegulars: "पिन कइल नियमित ग्राहक",
    promisedToday: "आज वादा कइल गइल",
    eveningReport: "सांझ के रिपोर्ट",
    cashbookLabel: "कैशबुक",
    noteCounter: "नोट काउंटर",
    shopCardLabel: "दोकान कार्ड",
    gstBillLabel: "जीएसटी बिल",
  },
  or: {
    giveCredit: "ଉଧାର ଲେଖନ୍ତୁ",
    getPayment: "ଟଙ୍କା ମିଳିଲା",
    quickActions: "ଦୋକାନର ଦୈନିକ କାମ",
    smartSuite: "ଦୋକାନ ଟୁଲ୍ସ",
    recentActivity: "ନୂଆ ହିସାବ",
    all: "ସବୁ ଦେଖନ୍ତୁ",
    followUpQueue: "ମନେ ପକାଇବା ଗ୍ରାହକ",
    daysPending: "ଦିନ ହେଲା ବାକି",
    lenaHai: "ଆଦାୟ ହେବ (ଗ୍ରାହକ ଉଧାର)",
    needFollowUp: "ମନେ ପକାନ୍ତୁ",
    expectedWeek: "ଏହି ସପ୍ତାହରେ ଆଶା",
    collected: "ଆଦାୟ ହେଲା",
    vasooliRate: "ଆଦାୟ ହାର",
    customers: "ଗ୍ରାହକ",
    denaHai: "ଦେବାକୁ ଅଛି (ବେପାରୀ)",
    suppliers: "ବେପାରୀ",
    netBalance: "ନିଟ୍ ଦୋକାନ ବାଲାନ୍ସ",
    dukaanReport: "ଦୋକାନ ବନ୍ଦ ରିପୋର୍ଟ (WhatsApp)",
    totalCustomers: "ମୋଟ ଗ୍ରାହକ",
    dueToday: "ଆଜି ଦେୟ",
    pinnedRegulars: "ପିନ୍ ଥିବା ନିୟମିତ ଗ୍ରାହକ",
    promisedToday: "ଆଜି କଥା ଦେଇଛନ୍ତି",
    eveningReport: "ସନ୍ଧ୍ୟା ରିପୋର୍ଟ",
    cashbookLabel: "କ୍ୟାଶବୁକ୍",
    noteCounter: "ନୋଟ୍ ଗଣନା",
    shopCardLabel: "ଦୋକାନ କାର୍ଡ",
    gstBillLabel: "GST ବିଲ୍",
  },
};

export default function Dashboard() {
  const router = useRouter();
  const { user, activeStaff, activeBranchId, loading: authLoading } = useAuth();
  const rawLang = user?.language || "en";
  const lang = dashboardTranslations[rawLang] ? rawLang : "en";
  const t = dashboardTranslations[lang];
  const { t: tr } = useT();
  const langMeta = getLanguageMeta(rawLang);
  const dashSeqRef = useRef(0);
  const lastLoadedAtRef = useRef(0);
  const hasHydratedDataRef = useRef(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [syncError, setSyncError] = useState("");
  const [totalPending, setTotalPending] = useState(0);
  const [totalCollected, setTotalCollected] = useState(0);
  const [collectionRate, setCollectionRate] = useState(0);
  const [totalCustomersCount, setTotalCustomersCount] = useState(0);
  const [overdueCustomersCount, setOverdueCustomersCount] = useState(0);
  const [followUpCount, setFollowUpCount] = useState(0);
  const [recentActivityList, setRecentActivityList] = useState([]);
  const [followUpCustomers, setFollowUpCustomers] = useState([]);
  const [pinnedCustomers, setPinnedCustomers] = useState([]);
  const [promisedCustomers, setPromisedCustomers] = useState([]);
  const [quickBusyId, setQuickBusyId] = useState(null);
  const [quickToast, setQuickToast] = useState("");
  const [supplierPayable, setSupplierPayable] = useState(0);
  const [shopOverview, setShopOverview] = useState(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportDigest, setReportDigest] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportCopied, setReportCopied] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  const [merchantProfile, setMerchantProfile] = useState({
    shopName: "",
    ownerName: "",
    phone: "",
    email: "",
    upiId: "",
    profilePhoto: "",
  });

  const [cardAddress, setCardAddress] = useState("");
  const [cardTagline, setCardTagline] = useState("");
  const [activeTool, setActiveTool] = useState(null);
  const [feedbackMessage, setFeedbackMessage] = useState("");

  useEffect(() => {
    if (feedbackMessage) {
      const timer = setTimeout(() => setFeedbackMessage(""), 3000);
      return () => clearTimeout(timer);
    }
  }, [feedbackMessage]);

  const [cashbookEntries, setCashbookEntries] = useState([]);
  const [cashAmount, setCashAmount] = useState("");
  const [cashNote, setCashNote] = useState("");
  const [cashType, setCashType] = useState("in");

  const [qty500, setQty500] = useState("");
  const [qty200, setQty200] = useState("");
  const [qty100, setQty100] = useState("");
  const [qty50, setQty50] = useState("");
  const [qty20, setQty20] = useState("");
  const [qty10, setQty10] = useState("");
  const [qty5Coin, setQty5Coin] = useState("");
  const [qty2Coin, setQty2Coin] = useState("");
  const [qty1Coin, setQty1Coin] = useState("");
  const [showAudit, setShowAudit] = useState(false);

  const resetGalla = () => {
    setQty500(""); setQty200(""); setQty100(""); setQty50("");
    setQty20(""); setQty10(""); setQty5Coin(""); setQty2Coin(""); setQty1Coin("");
    setShowAudit(false);
  };

  const [cardTheme, setCardTheme] = useState("classic_dark");
  const [cardCategory, setCardCategory] = useState("");

  useEffect(() => {
    if (typeof window !== "undefined") {
      const savedTheme = localStorage.getItem("visiting_card_theme");
      if (savedTheme) setCardTheme(savedTheme);
      const savedCategory = localStorage.getItem("visiting_card_category");
      if (savedCategory !== null) setCardCategory(savedCategory);
      const savedTagline = localStorage.getItem("visiting_card_tagline");
      if (savedTagline !== null) setCardTagline(savedTagline);
      const savedAddress = localStorage.getItem("visiting_card_address");
      if (savedAddress !== null) setCardAddress(savedAddress);
    }
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem("visiting_card_theme", cardTheme);
      localStorage.setItem("visiting_card_category", cardCategory);
      localStorage.setItem("visiting_card_tagline", cardTagline);
      localStorage.setItem("visiting_card_address", cardAddress);
    }
  }, [cardTheme, cardCategory, cardTagline, cardAddress]);

  const handleDownloadCard = () => {
    const canvas = document.createElement("canvas");
    canvas.width = 600;
    canvas.height = 360;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const design = SHOP_CARD_DESIGNS.find((d) => d.id === cardTheme) || SHOP_CARD_DESIGNS[0];
    const isLight = Boolean(design.isLight);
    const isGold = design.accent === "gold_frame";

    const grad = ctx.createLinearGradient(0, 0, 600, 360);
    grad.addColorStop(0, design.hexStart);
    grad.addColorStop(1, design.hexEnd);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 600, 360);

    // Subtle design-specific decorations
    const contentX = design.accent === "left_bar" ? 64 : 40;
    if (design.accent === "gold_frame") {
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 3;
      ctx.strokeRect(14, 14, 572, 332);
      ctx.strokeStyle = "rgba(251, 191, 36, 0.35)";
      ctx.lineWidth = 1;
      ctx.strokeRect(22, 22, 556, 316);
    } else if (design.accent === "inner_border") {
      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(18, 18, 564, 324);
    } else if (design.accent === "top_bar") {
      ctx.fillStyle = "#1d4ed8";
      ctx.fillRect(0, 0, 600, 10);
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, 598, 358);
    } else if (design.accent === "left_bar") {
      const sideGrad = ctx.createLinearGradient(0, 0, 0, 360);
      sideGrad.addColorStop(0, "#1d4ed8");
      sideGrad.addColorStop(1, "#1e3a8a");
      ctx.fillStyle = sideGrad;
      ctx.fillRect(0, 0, 36, 360);
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, 598, 358);
    } else if (design.accent === "stripes") {
      ctx.fillStyle = "rgba(255,255,255,0.06)";
      ctx.save();
      ctx.translate(420, -40);
      ctx.rotate(Math.PI / 6);
      ctx.fillRect(0, 0, 48, 480);
      ctx.fillRect(72, 0, 22, 480);
      ctx.restore();
    } else {
      ctx.strokeStyle = "rgba(255,255,255,0.1)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(540, 40, 110, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.05)";
      ctx.beginPath();
      ctx.arc(40, 330, 90, 0, Math.PI * 2);
      ctx.fill();
    }

    const primaryText = isLight ? "#0f172a" : isGold ? "#fef3c7" : "#ffffff";
    const secondaryText = isLight ? "#475569" : isGold ? "rgba(253,230,138,0.75)" : "rgba(255,255,255,0.75)";
    const labelText = isLight ? "#64748b" : isGold ? "rgba(251,191,36,0.7)" : "rgba(255,255,255,0.55)";
    const dividerColor = isLight ? "#e2e8f0" : isGold ? "rgba(251,191,36,0.28)" : "rgba(255,255,255,0.18)";

    // Shop initial badge
    const shopInitial = (merchantProfile.shopName || "S").trim().charAt(0).toUpperCase();
    ctx.fillStyle = isLight ? "#eff6ff" : isGold ? "rgba(251,191,36,0.16)" : "rgba(255,255,255,0.15)";
    ctx.fillRect(508, 36, 52, 52);
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.fillStyle = isLight ? "#1d4ed8" : isGold ? "#fde68a" : "#ffffff";
    ctx.font = "bold 24px sans-serif";
    ctx.fillText(shopInitial, 534, 62);
    ctx.textAlign = "left";
    ctx.textBaseline = "top";

    ctx.fillStyle = primaryText;
    ctx.font = "bold 28px sans-serif";
    ctx.fillText(merchantProfile.shopName || "My Shop", contentX, 40);

    let taglineOffset = 0;
    if (cardTagline) {
      ctx.fillStyle = secondaryText;
      ctx.font = "15px sans-serif";
      ctx.fillText(cardTagline, contentX, 78);
      taglineOffset = 24;
    }

    if (cardCategory) {
      ctx.fillStyle = isLight ? "#1d4ed8" : isGold ? "#fcd34d" : "#ffffff";
      ctx.font = "bold 12px sans-serif";
      ctx.fillText(cardCategory.toUpperCase(), contentX, 84 + taglineOffset);
    }

    ctx.strokeStyle = dividerColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(contentX, 134 + taglineOffset);
    ctx.lineTo(560, 134 + taglineOffset);
    ctx.stroke();

    const detailsY = 154 + taglineOffset;
    ctx.fillStyle = labelText;
    ctx.font = "bold 11px sans-serif";
    ctx.fillText("OWNER", contentX, detailsY);
    ctx.fillStyle = primaryText;
    ctx.font = "bold 18px sans-serif";
    ctx.fillText(merchantProfile.ownerName || "Owner", contentX, detailsY + 18);

    if (merchantProfile.phone) {
      ctx.fillStyle = labelText;
      ctx.font = "bold 11px sans-serif";
      ctx.textAlign = "right";
      ctx.fillText("MOBILE", 560, detailsY);
      ctx.fillStyle = primaryText;
      ctx.font = "bold 18px sans-serif";
      ctx.fillText(merchantProfile.phone, 560, detailsY + 18);
      ctx.textAlign = "left";
    }

    const bottomY = detailsY + 68;
    if (merchantProfile.upiId) {
      ctx.fillStyle = labelText;
      ctx.font = "bold 11px sans-serif";
      ctx.fillText("UPI PAY", contentX, bottomY);
      ctx.fillStyle = primaryText;
      ctx.font = "bold 14px sans-serif";
      ctx.fillText(merchantProfile.upiId, contentX, bottomY + 18);
    }
    if (cardAddress) {
      ctx.fillStyle = labelText;
      ctx.font = "bold 11px sans-serif";
      ctx.textAlign = merchantProfile.upiId ? "right" : "left";
      ctx.fillText("ADDRESS", merchantProfile.upiId ? 560 : contentX, bottomY);
      ctx.fillStyle = secondaryText;
      ctx.font = "bold 13px sans-serif";
      ctx.fillText(cardAddress, merchantProfile.upiId ? 560 : contentX, bottomY + 18);
      ctx.textAlign = "left";
    }

    ctx.textAlign = "center";
    ctx.fillStyle = isLight ? "#94a3b8" : "rgba(255,255,255,0.35)";
    ctx.font = "bold 11px sans-serif";
    ctx.fillText("SRUTIK", 300, 332);

    const link = document.createElement("a");
    link.download = `${(merchantProfile.shopName || "shop").toLowerCase().replace(/\s+/g, "_")}_card.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
    setFeedbackMessage("Shop card saved.");
  };

  const handleDownloadBill = (baseVal, splitTax, finalVal, rate) => {
    const canvas = document.createElement("canvas");
    canvas.width = 400;
    canvas.height = 450;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 400, 450);
    ctx.fillStyle = "#1c1917";
    ctx.fillRect(0, 0, 400, 90);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 24px sans-serif";
    ctx.fillText(merchantProfile.shopName || "GST BILL", 30, 50);

    ctx.fillStyle = "#1c1917";
    ctx.font = "18px sans-serif";
    ctx.fillText("Item Price:", 30, 150);
    ctx.fillText(`₹${baseVal.toFixed(2)}`, 250, 150);
    ctx.fillText(`CGST (${rate / 2}%):`, 30, 200);
    ctx.fillText(`₹${splitTax.toFixed(2)}`, 250, 200);
    ctx.fillText(`SGST (${rate / 2}%):`, 30, 250);
    ctx.fillText(`₹${splitTax.toFixed(2)}`, 250, 250);

    ctx.strokeStyle = "#d6d3d1";
    ctx.beginPath();
    ctx.moveTo(30, 290);
    ctx.lineTo(370, 290);
    ctx.stroke();

    ctx.font = "bold 22px sans-serif";
    ctx.fillStyle = "#1D4ED8";
    ctx.fillText("Total Bill:", 30, 340);
    ctx.fillText(`₹${finalVal.toFixed(2)}`, 250, 340);

    ctx.font = "italic 13px sans-serif";
    ctx.fillStyle = "#78716c";
    ctx.textAlign = "center";
    ctx.fillText("Thank you for shopping with us!", 200, 400);
    ctx.fillText("Sent via Srutik", 200, 420);

    const link = document.createElement("a");
    link.download = `Bill_${Date.now()}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
    setFeedbackMessage("GST bill image saved.");
  };

  const [gstBasePrice, setGstBasePrice] = useState("");
  const [gstRate, setGstRate] = useState(18);
  const [gstType, setGstType] = useState("exclusive");

  useEffect(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("merchant_profile");
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          setMerchantProfile({
            shopName: parsed.shopName || "My Store",
            ownerName: parsed.name || "Owner",
            phone: parsed.phone || "",
            email: parsed.email || "",
            profilePhoto: parsed.profilePhoto || "",
            upiId: parsed.upiId || localStorage.getItem("srutik_upi_id") || "",
          });
        } catch {}
      }
      const savedCashbook = localStorage.getItem("cashbook_entries");
      if (savedCashbook) {
        try {
          setCashbookEntries(JSON.parse(savedCashbook));
        } catch {}
      }
    }

    if (authLoading || !user) return;

    const uid = user._id || user.id || user.phone || user.email || "merchant";
    const cacheKey = `srutik_dashboard_cache_${uid}_${activeBranchId || "all"}`;
    let snapshot = {
      totalPending: 0,
      totalCollected: 0,
      collectionRate: 0,
      totalCustomersCount: 0,
      overdueCustomersCount: 0,
      followUpCount: 0,
      recentActivityList: [],
      followUpCustomers: [],
      pinnedCustomers: [],
      promisedCustomers: [],
      supplierPayable: 0,
      shopOverview: null,
    };

    let hydratedFromCache = false;
    if (typeof window !== "undefined") {
      try {
        const rawCache = localStorage.getItem(cacheKey);
        if (rawCache) {
          const parsed = JSON.parse(rawCache);
          if (parsed && typeof parsed === "object") {
            snapshot = { ...snapshot, ...parsed };
            hydratedFromCache = true;
          }
        }
      } catch {
        // ignore corrupted cache
      }
    }

    const applySnapshot = (data) => {
      setTotalPending(Number(data.totalPending || 0));
      setTotalCollected(Number(data.totalCollected || 0));
      setCollectionRate(Number(data.collectionRate || 0));
      setTotalCustomersCount(Number(data.totalCustomersCount || 0));
      setOverdueCustomersCount(Number(data.overdueCustomersCount || 0));
      setFollowUpCount(Number(data.followUpCount || 0));
      setRecentActivityList(Array.isArray(data.recentActivityList) ? data.recentActivityList : []);
      setFollowUpCustomers(Array.isArray(data.followUpCustomers) ? data.followUpCustomers : []);
      setPinnedCustomers(Array.isArray(data.pinnedCustomers) ? data.pinnedCustomers : []);
      setPromisedCustomers(Array.isArray(data.promisedCustomers) ? data.promisedCustomers : []);
      setSupplierPayable(Number(data.supplierPayable || 0));
      setShopOverview(data.shopOverview || null);
    };

    const persistSnapshot = (patch) => {
      snapshot = { ...snapshot, ...patch, updatedAt: Date.now() };
      hasHydratedDataRef.current = true;
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem(cacheKey, JSON.stringify(snapshot));
        } catch {
          // ignore storage quota errors
        }
      }
    };

    applySnapshot(snapshot);
    hasHydratedDataRef.current = hydratedFromCache;
    setSyncError("");

    // Unblock dashboard immediately when branch cache exists, and cap first-ever wait
    // at 900ms so cold-start or post-update deploys never hide the dashboard screen.
    let revealTimer = null;
    if (hydratedFromCache) {
      setLoading(false);
    } else {
      revealTimer = setTimeout(() => {
        setLoading(false);
      }, 900);
    }

    async function loadDashboard({ force = false } = {}) {
      if (!force && Date.now() - lastLoadedAtRef.current < 8_000) return;
      const seq = ++dashSeqRef.current;
      setRefreshing(true);

      const summaryPromise = apiClient
        .getDashboardSummary()
        .then((response) => {
          if (seq !== dashSeqRef.current) return false;
          if (response?.success && response?.data) {
            const {
              totalPending: pending,
              totalCollected: collected,
              collectionRate: rate,
              highRiskCount: highRisk,
              overdueCustomers: overdue,
              totalCustomers: totalCust,
              recentActivity: activity,
            } = response.data;
            const patch = {
              totalPending: pending || 0,
              totalCollected: collected || 0,
              collectionRate: rate || 0,
              totalCustomersCount: totalCust || 0,
              overdueCustomersCount: overdue || 0,
              followUpCount: highRisk || 0,
              recentActivityList: activity || [],
            };
            setTotalPending(patch.totalPending);
            setTotalCollected(patch.totalCollected);
            setCollectionRate(patch.collectionRate);
            setTotalCustomersCount(patch.totalCustomersCount);
            setOverdueCustomersCount(patch.overdueCustomersCount);
            setFollowUpCount(patch.followUpCount);
            setRecentActivityList(patch.recentActivityList);
            persistSnapshot(patch);
            setSyncError("");
            lastLoadedAtRef.current = Date.now();
            setLoading(false);
            return true;
          }
          return false;
        })
        .catch(() => false);

      const suppliersPromise = apiClient
        .getSuppliers()
        .then((supRes) => {
          if (seq !== dashSeqRef.current) return;
          if (supRes?.success && supRes?.data) {
            const items = supRes.data.items || [];
            const payable = supRes.data.totalPayable ?? items.reduce((s, x) => s + Number(x.totalPayable || 0), 0);
            setSupplierPayable(payable);
            persistSnapshot({ supplierPayable: payable });
          }
        })
        .catch(() => null);

      const overviewPromise = apiClient
        .getMLOverview()
        .then((overviewRes) => {
          if (seq !== dashSeqRef.current) return;
          if (overviewRes?.success && overviewRes?.data) {
            setShopOverview(overviewRes.data);
            persistSnapshot({ shopOverview: overviewRes.data });
          }
        })
        .catch(() => null);

      const customersPromise = apiClient
        .getCustomers()
        .then((custResponse) => {
          if (seq !== dashSeqRef.current) return;
          if (custResponse?.success && custResponse.data && custResponse.data.items) {
            const allItems = custResponse.data.items;
            const todayStr = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
            const makeInitials = (name) =>
              String(name || "?")
                .split(" ")
                .map((n) => n[0])
                .join("")
                .toUpperCase()
                .substring(0, 2);

            const followUps = allItems
              .filter((c) => c.riskScore === "high")
              .map((c) => ({
                id: c._id,
                name: c.name,
                avatar: makeInitials(c.name),
                color: "from-red-500 to-rose-600",
                pending: c.totalOwed,
                daysOverdue: Number(c.daysOverdue || 0),
              }));

            const pinned = allItems
              .filter((c) => c.pinned)
              .map((c) => ({
                id: c._id,
                name: c.name,
                avatar: makeInitials(c.name),
                pending: Number(c.totalOwed || 0),
              }));

            const promised = allItems
              .filter((c) => c.promiseDate && c.promiseDate <= todayStr && Number(c.totalOwed || 0) > 0)
              .map((c) => ({
                id: c._id,
                name: c.name,
                avatar: makeInitials(c.name),
                pending: Number(c.totalOwed || 0),
                promiseDate: c.promiseDate,
                promiseNote: c.promiseNote || "",
              }));

            setFollowUpCustomers(followUps);
            setPinnedCustomers(pinned);
            setPromisedCustomers(promised);
            persistSnapshot({
              followUpCustomers: followUps,
              pinnedCustomers: pinned,
              promisedCustomers: promised,
            });
          }
        })
        .catch(() => null);

      try {
        const [summaryOk] = await Promise.all([summaryPromise, suppliersPromise, overviewPromise, customersPromise]);
        if (seq !== dashSeqRef.current) return;
        if (!summaryOk) {
          setSyncError(
            hasHydratedDataRef.current
              ? "Showing saved shop balances — server is waking up."
              : "Server is waking up — could not load latest balances yet."
          );
        }
      } finally {
        if (revealTimer) clearTimeout(revealTimer);
        if (seq === dashSeqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    }

    loadDashboard({ force: true });
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") loadDashboard();
    };
    const handleFocus = () => loadDashboard();
    const handleForceRefresh = () => loadDashboard({ force: true });
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleFocus);
    window.addEventListener("srutik:branch-changed", handleForceRefresh);
    window.addEventListener("srutik:ledger-updated", handleForceRefresh);
    return () => {
      if (revealTimer) clearTimeout(revealTimer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("srutik:branch-changed", handleForceRefresh);
      window.removeEventListener("srutik:ledger-updated", handleForceRefresh);
    };
  }, [authLoading, user?.id, user?._id, activeBranchId, reloadTick]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F8FB] dark:bg-[#0D1117] pb-28">
        <div className="max-w-6xl mx-auto px-5 pt-10 pb-4 space-y-4">
          <div className="h-4 w-36 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
          <div className="h-7 w-52 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pt-2">
            <div className="lg:col-span-2 h-44 bg-white border border-slate-200 rounded-2xl animate-pulse" />
            <div className="h-44 bg-white border border-slate-200 rounded-2xl animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  const handleOpenReport = async () => {
    setReportOpen(true);
    setReportLoading(true);
    try {
      const res = await apiClient.getEodDigest();
      if (res?.success && res?.data) setReportDigest(res.data);
    } finally {
      setReportLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8FB] pb-28 lg:pb-12 relative">
      <FloatingBlobs />
      <div className="max-w-6xl mx-auto">
        {/* Clean Shop Header */}
        <div className="relative z-30 px-4 sm:px-5 pt-6 pb-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-slate-500 font-medium truncate">
                {activeStaff?.role === "munim" && activeStaff?.name
                  ? `${activeStaff.name} · Counter Active`
                  : user?.name && user.name !== "Merchant"
                  ? `${user.name} · ${langMeta.nativeLabel}`
                  : activeStaff?.name && activeStaff.name !== "Merchant"
                  ? `${activeStaff.name} · Counter Active`
                  : `Digital Khata · ${langMeta.nativeLabel}`}
              </p>
              <h1 className="text-xl lg:text-2xl font-bold text-slate-900 tracking-tight font-display mt-0.5 leading-tight truncate">
                {merchantProfile.shopName || user?.shopName || "Srutik Store"}
              </h1>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleOpenReport}
                className="hidden sm:inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                <MessageSquareText size={14} /> {t.eveningReport}
              </button>
              <motion.button
                whileTap={{ scale: 0.95 }}
                onClick={() => router.push("/reminders")}
                aria-label="Open Payment Reminders"
                className="w-10 h-10 bg-white rounded-xl border border-slate-200 hover:border-slate-300 flex items-center justify-center cursor-pointer transition-colors shrink-0"
              >
                <Bell size={17} className="text-slate-600" />
              </motion.button>
            </div>
          </div>
          <div className="lg:hidden mt-3">
            <BranchSwitcher compact />
          </div>
          <ExpiryDashboardChip router={router} user={user} authLoading={authLoading} activeBranchId={activeBranchId} />
          {(syncError || (refreshing && !hasHydratedDataRef.current)) && (
            <div
              className={`mt-3 flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-semibold ${
                syncError
                  ? "bg-amber-50 border-amber-200 text-amber-900"
                  : "bg-blue-50 border-blue-200 text-[#1D4ED8]"
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <AlertCircle size={14} className="shrink-0" />
                {syncError || "Syncing latest shop balances..."}
              </span>
              {syncError && (
                <button
                  type="button"
                  onClick={() => setReloadTick((v) => v + 1)}
                  className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 font-bold shrink-0 cursor-pointer hover:bg-amber-100"
                >
                  Retry
                </button>
              )}
            </div>
          )}
        </div>

        {/* Main To Collect / To Pay Cash Ledger */}
        <div className="relative z-10 px-4 sm:px-5 mb-5 grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-2 bg-white border border-slate-200/90 rounded-2xl p-5 flex flex-col justify-between"
          >
            <div>
              {/* Clean single-line header row */}
              <div className="flex items-center justify-between gap-3 mb-3">
                <span className="text-[13px] font-medium text-slate-500 truncate">
                  {rawLang === "en" ? "To collect" : t.lenaHai}
                </span>
                <span
                  className={`text-xs font-semibold tabular-nums whitespace-nowrap shrink-0 ${
                    followUpCount > 0 ? "text-red-600" : "text-slate-500"
                  }`}
                >
                  {followUpCount} {rawLang === "en" ? (followUpCount === 1 ? "follow-up" : "follow-ups") : t.needFollowUp}
                </span>
              </div>

              {/* Primary Balance + Expected inflow cleanly aligned */}
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <h2 className="text-4xl font-bold text-slate-900 font-display tracking-tight leading-none tabular-nums">
                  ₹{totalPending.toLocaleString("en-IN")}
                </h2>
                {shopOverview?.cashflow7d && (
                  <button
                    type="button"
                    onClick={() => router.push("/insights")}
                    className="self-start sm:self-auto text-[13px] font-semibold text-[#1D4ED8] hover:underline tabular-nums whitespace-nowrap cursor-pointer"
                  >
                    {t.expectedWeek}: ₹{Number(shopOverview.cashflow7d.predictedInflowTotal || 0).toLocaleString("en-IN")} →
                  </button>
                )}
              </div>
            </div>

            {/* Baseline-locked 3-column metrics strip */}
            <div className="grid grid-cols-3 divide-x divide-slate-100 mt-6 pt-4 border-t border-slate-100">
              <div className="pr-3 flex flex-col justify-between gap-1.5 min-w-0">
                <p className="text-xs font-medium text-slate-500 whitespace-nowrap truncate">{t.collected}</p>
                <p className="text-base sm:text-lg font-semibold text-emerald-700 leading-none tabular-nums">
                  ₹{totalCollected.toLocaleString("en-IN")}
                </p>
              </div>
              <div className="px-3 flex flex-col justify-between gap-1.5 min-w-0">
                <p className="text-xs font-medium text-slate-500 whitespace-nowrap truncate">
                  {rawLang === "en" ? "Rate" : t.vasooliRate}
                </p>
                <p className="text-base sm:text-lg font-semibold text-emerald-700 leading-none tabular-nums">
                  {collectionRate}%
                </p>
              </div>
              <div className="pl-3 flex flex-col justify-between gap-1.5 min-w-0">
                <p className="text-xs font-medium text-slate-500 whitespace-nowrap truncate">{t.customers}</p>
                <p className="text-base sm:text-lg font-semibold text-slate-900 leading-none tabular-nums">
                  {totalCustomersCount}
                </p>
              </div>
            </div>
          </motion.div>

          {/* Suppliers Payable + Evening Report */}
          <div className="bg-white border border-slate-200/90 rounded-2xl p-5 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-slate-500 truncate">
                  {rawLang === "en" ? "To pay suppliers" : t.denaHai}
                </p>
                <p
                  className={`text-3xl font-bold font-display leading-none tracking-tight tabular-nums mt-2.5 ${
                    supplierPayable > 0 ? "text-red-600" : "text-slate-900"
                  }`}
                >
                  ₹{supplierPayable.toLocaleString("en-IN")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => router.push("/suppliers")}
                className="h-9 px-3.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                {t.suppliers}
              </button>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-[13px]">
                <span className="font-medium text-slate-500">{t.netBalance}</span>
                <span
                  className={`font-semibold tabular-nums whitespace-nowrap ${
                    totalPending - supplierPayable >= 0 ? "text-emerald-700" : "text-red-600"
                  }`}
                >
                  {totalPending - supplierPayable >= 0 ? "+" : "-"}₹{Math.abs(totalPending - supplierPayable).toLocaleString("en-IN")}
                </span>
              </div>

              <button
                type="button"
                onClick={handleOpenReport}
                className="w-full h-11 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap transition-colors"
              >
                <MessageSquareText size={15} /> {t.dukaanReport}
              </button>
            </div>
          </div>
        </div>

        {/* Summary Counters */}
        <div className="relative z-10 px-4 sm:px-5 mb-6">
          <div className="grid grid-cols-2 gap-3 items-stretch">
            <StatsCard label={t.totalCustomers} value={totalCustomersCount} icon={<Users size={16} />} color="blue" />
            <StatsCard label={t.dueToday} value={overdueCustomersCount} icon={<Clock size={16} />} color={overdueCustomersCount > 0 ? "red" : "slate"} />
          </div>
        </div>

        {/* Daily Shop Actions */}
        <div className="relative z-10 px-4 sm:px-5 mb-6">
          <SectionHeader title={t.quickActions} />
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
            {[
              { label: t.giveCredit, icon: ArrowUpRight, color: "text-red-600 bg-red-50 border-red-100", action: "/confirm?manual=true&type=credit" },
              { label: t.getPayment, icon: ArrowDownLeft, color: "text-emerald-700 bg-emerald-50 border-emerald-100", action: "/confirm?manual=true&type=payment" },
              { label: t.billPhoto || tr("billPhoto", "Bill Photo"), icon: Camera, color: "text-[#1D4ED8] bg-blue-50 border-blue-100", action: "/confirm?scan=1" },
              { label: t.suppliers || tr("navSuppliers", "Suppliers"), icon: Truck, color: "text-slate-700 bg-slate-100 border-slate-200", action: "/suppliers" },
              { label: t.rateList || tr("rateList", "Rate List"), icon: BookMarked, color: "text-slate-700 bg-slate-100 border-slate-200", action: "/catalog" },
              { label: tr("dailyCashDrawer", "Daily Cash"), icon: Calculator, color: "text-slate-700 bg-slate-100 border-slate-200", action: "/galla" },
            ].map(({ label, icon: Icon, color, action }) => (
              <motion.button
                key={action}
                whileTap={{ scale: 0.97 }}
                onClick={() => router.push(action)}
                className="flex flex-col items-center justify-center gap-2 bg-white rounded-2xl p-3 min-h-[92px] border border-slate-200/90 hover:border-slate-300 cursor-pointer transition-colors"
              >
                <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${color}`}>
                  <Icon size={17} />
                </div>
                <span className="text-xs font-semibold text-slate-800 text-center leading-snug line-clamp-1">
                  {label}
                </span>
              </motion.button>
            ))}
          </div>
        </div>

        {/* Pinned Regulars 1-Tap Quick Udhaar */}
        {pinnedCustomers.length > 0 && (
          <div className="relative z-10 px-5 mb-6">
            <div className="flex items-center justify-between mb-2.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 dark:text-slate-400 tracking-normal">
                <Star size={12} className="text-[#1D4ED8] fill-[#1D4ED8]" /> {t.pinnedRegulars}
              </span>
              {quickToast && (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                  <CheckCircle2 size={12} /> {quickToast}
                </span>
              )}
            </div>
            <div className="flex gap-2.5 overflow-x-auto pb-1 no-scrollbar">
              {pinnedCustomers.map((pc) => (
                <div
                  key={pc.id}
                  className="shrink-0 w-52 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 space-y-2.5"
                >
                  <button
                    onClick={() => router.push(`/customers/${pc.id}`)}
                    className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Avatar initials={pc.avatar} size="sm" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">{pc.name}</p>
                        <p className="text-[11px] font-semibold tabular-nums text-red-600">
                          Due ₹{pc.pending.toLocaleString("en-IN")}
                        </p>
                      </div>
                    </div>
                    <ChevronRight size={13} className="text-slate-400 shrink-0" />
                  </button>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[100, 200, 500].map((amt) => {
                      const busy = quickBusyId === `${pc.id}-${amt}`;
                      return (
                        <button
                          key={amt}
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            setQuickBusyId(`${pc.id}-${amt}`);
                            try {
                              const res = await apiClient.createEntry({
                                customerId: pc.id,
                                amount: amt,
                                type: "credit",
                                note: `Quick credit +₹${amt}`,
                              });
                              if (res?.success) {
                                setPinnedCustomers((prev) =>
                                  prev.map((x) => (x.id === pc.id ? { ...x, pending: x.pending + amt } : x))
                                );
                                setTotalPending((p) => p + amt);
                                setQuickToast(`+₹${amt} added for ${pc.name}`);
                                setTimeout(() => setQuickToast(""), 2400);
                              }
                            } finally {
                              setQuickBusyId(null);
                            }
                          }}
                          className="py-1.5 rounded-lg bg-red-50 hover:bg-red-100  text-red-700 text-[11px] font-bold tabular-nums border border-red-200 cursor-pointer disabled:opacity-50"
                        >
                          {busy ? "..." : `+₹${amt}`}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Promised Today */}
        {promisedCustomers.length > 0 && (
          <div className="relative z-10 px-5 mb-6">
            <div className="bg-blue-50/70 border border-blue-200 dark:bg-blue-950/20 dark:border-blue-900/40 rounded-2xl p-4">
              <div className="flex items-center justify-between mb-3">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1D4ED8] dark:text-blue-400">
                  <CalendarClock size={14} /> {t.promisedToday} ({promisedCustomers.length})
                </span>
                <button
                  onClick={() => router.push("/reminders")}
                  className="text-xs font-bold text-[#1D4ED8] dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Open Reminders
                </button>
              </div>
              <div className="space-y-2">
                {promisedCustomers.map((c) => (
                  <div
                    key={c.id}
                    onClick={() => router.push(`/customers/${c.id}`)}
                    className="flex items-center justify-between py-2 border-b border-blue-200/50 dark:border-blue-900/30 last:border-0 cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar initials={c.avatar} size="sm" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">{c.name}</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {c.promiseDate} {c.promiseNote ? `· ${c.promiseNote}` : ""}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-bold tabular-nums text-[#1D4ED8] dark:text-blue-400">
                      ₹{c.pending.toLocaleString("en-IN")}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Shop Tools (clean 4-tile grid) */}
        <div className="relative z-10 px-5 mb-6">
          <SectionHeader title={t.smartSuite} />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {[
              { label: t.cashbookLabel, icon: BookOpen, sub: tr("cashbookSub", "Daily Cash In/Out"), type: "cashbook", colorClass: "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400" },
              { label: t.noteCounter, icon: IndianRupee, sub: tr("noteCounterSub", "Count Drawer Cash"), type: "galla_calc", colorClass: "bg-blue-50 text-[#1D4ED8]" },
              { label: t.shopCardLabel, icon: CreditCard, sub: tr("shopCardSub", "Share on WhatsApp"), type: "visiting_card", colorClass: "bg-blue-50 dark:bg-blue-950/30 text-[#1D4ED8] dark:text-blue-400" },
              { label: t.gstBillLabel, icon: Calculator, sub: tr("gstBillSub", "Instant GST Math"), type: "gst_calc", colorClass: "bg-blue-50 text-[#1D4ED8]" },
            ].map(({ label, icon: Icon, sub, type, colorClass }) => (
              <motion.button
                key={type}
                whileTap={{ scale: 0.97 }}
                onClick={() => {
                  setCashAmount("");
                  setCashNote("");
                  setGstBasePrice("");
                  resetGalla();
                  setActiveTool(type);
                }}
                className="flex items-center gap-3 text-left p-3.5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 cursor-pointer transition-colors"
              >
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${colorClass}`}>
                  <Icon size={16} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">{label}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">{sub}</p>
                </div>
              </motion.button>
            ))}
          </div>
        </div>

        {/* Customers Needing Follow-Up */}
        {followUpCustomers.length > 0 && (
          <div className="relative z-10 px-5 mb-6">
            <div className="bg-red-50/60 border border-red-200 dark:bg-red-950/20 dark:border-red-900/40 rounded-2xl p-4">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <AlertCircle size={15} className="text-red-600" />
                  <span className="text-xs font-bold text-red-700 dark:text-red-400 tracking-normal">
                    {t.followUpQueue}
                  </span>
                </div>
                <button
                  onClick={() => router.push("/reminders")}
                  className="text-xs font-bold text-red-700 dark:text-red-400 hover:underline cursor-pointer"
                >
                  Send Reminders
                </button>
              </div>
              {followUpCustomers.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between py-2.5 border-b border-red-200/50 dark:border-red-900/30 last:border-0 cursor-pointer"
                  onClick={() => router.push(`/customers/${c.id}`)}
                >
                  <div className="flex items-center gap-2.5">
                    <Avatar initials={c.avatar} color={c.color} size="sm" />
                    <div>
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-100">{c.name}</p>
                      <p className="text-[11px] text-red-600 dark:text-red-400">
                        {c.daysOverdue > 0 ? `${c.daysOverdue} ${t.daysPending}` : t.needFollowUp}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-bold tabular-nums text-red-700 dark:text-red-400">
                    ₹{Number(c.pending || 0).toLocaleString("en-IN")}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Recent Entries */}
        <div className="relative z-10 px-5">
          <SectionHeader title={t.recentActivity} action={() => router.push("/history")} actionLabel={t.all} />
          <Card className="p-4">
            {recentActivityList.length === 0 ? (
              <div className="text-center py-8 text-slate-400 dark:text-slate-500">
                <BookOpen size={24} className="mx-auto mb-3 opacity-40" />
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">No entries yet</p>
                <p className="text-xs text-slate-500 mt-1 max-w-[260px] mx-auto">
                  Tap the mic button or Give Udhaar above to write your first entry.
                </p>
              </div>
            ) : (
              recentActivityList.map((tx, i) => <TransactionCard key={tx.id || i} tx={tx} i={i} />)
            )}
          </Card>
        </div>

        {/* Shop Tool Drawers */}
        <AnimatePresence>
          {activeTool !== null && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 0.4 }}
                exit={{ opacity: 0 }}
                onClick={() => setActiveTool(null)}
                className="fixed inset-0 bg-slate-950 z-50"
              />
              <motion.div
                initial={{ y: "100%" }}
                animate={{ y: 0 }}
                exit={{ y: "100%" }}
                transition={{ type: "spring", damping: 30, stiffness: 260 }}
                className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-white dark:bg-slate-900 rounded-t-3xl p-5 pb-28 z-50 shadow-2xl border-t border-slate-200 dark:border-slate-800 max-h-[85vh] overflow-y-auto"
              >
                <div className="w-12 h-1 bg-slate-200 dark:bg-slate-700 rounded-full mx-auto mb-5" />

                {feedbackMessage && (
                  <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-xs font-bold p-3 rounded-xl mb-4 text-center">
                    {feedbackMessage}
                  </div>
                )}

                {/* 1. CASHBOOK */}
                {activeTool === "cashbook" && (() => {
                  const totalIn = cashbookEntries.filter((e) => e.type === "in").reduce((s, e) => s + Number(e.amount || 0), 0);
                  const totalOut = cashbookEntries.filter((e) => e.type === "out").reduce((s, e) => s + Number(e.amount || 0), 0);
                  const balance = totalIn - totalOut;
                  const quickAmounts = [100, 500, 1000, 2000];
                  const quickNotes =
                    cashType === "in"
                      ? ["Counter Sale", "Morning Cash", "Cash Payment"]
                      : ["Tea / Snacks", "Transport", "Shop Rent"];

                  const handleSaveCash = () => {
                    const amt = parseFloat(cashAmount);
                    if (isNaN(amt) || amt <= 0) return;
                    const newEntry = {
                      id: Date.now(),
                      type: cashType,
                      amount: amt,
                      note: cashNote.trim() || (cashType === "in" ? "Cash In" : "Cash Out"),
                      date: new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }),
                    };
                    const updated = [newEntry, ...cashbookEntries];
                    setCashbookEntries(updated);
                    localStorage.setItem("cashbook_entries", JSON.stringify(updated));
                    setCashAmount("");
                    setCashNote("");
                    setFeedbackMessage(cashType === "in" ? "Cash In entry saved" : "Cash Out entry saved");
                  };

                  const handleDeleteCash = (id) => {
                    const updated = cashbookEntries.filter((entry) => entry.id !== id);
                    setCashbookEntries(updated);
                    localStorage.setItem("cashbook_entries", JSON.stringify(updated));
                  };

                  return (
                    <div className="space-y-4">
                      {/* Header */}
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-100 flex items-center justify-center shrink-0">
                            <BookOpen size={18} />
                          </div>
                          <div>
                            <h3 className="text-base font-bold text-slate-900 font-display leading-tight">Shop Cashbook</h3>
                            <p className="text-xs text-slate-500 mt-0.5">Daily cash sales &amp; shop expenses</p>
                          </div>
                        </div>
                        <button
                          onClick={() => setActiveTool(null)}
                          className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer transition-colors"
                          aria-label="Close Cashbook"
                        >
                          <X size={15} />
                        </button>
                      </div>

                      {/* Balance Summary Card */}
                      <div className="rounded-2xl bg-slate-900 text-white p-4">
                        <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-white/10">
                          <span className="text-xs font-medium text-slate-300">Cash in Hand</span>
                          <span className={`text-2xl font-bold font-display tabular-nums ${balance < 0 ? "text-rose-300" : "text-white"}`}>
                            {balance < 0 ? "-" : ""}₹{Math.abs(balance).toLocaleString("en-IN")}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-3 pt-3">
                          <div className="flex items-center gap-2.5 bg-white/5 rounded-xl px-3 py-2">
                            <div className="w-7 h-7 rounded-lg bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                              <ArrowDownLeft size={14} />
                            </div>
                            <div className="min-w-0">
                              <p className="text-[11px] text-slate-300">Cash In</p>
                              <p className="text-sm font-bold text-emerald-300 tabular-nums truncate">
                                ₹{totalIn.toLocaleString("en-IN")}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2.5 bg-white/5 rounded-xl px-3 py-2">
                            <div className="w-7 h-7 rounded-lg bg-rose-500/20 text-rose-300 flex items-center justify-center shrink-0">
                              <ArrowUpRight size={14} />
                            </div>
                            <div className="min-w-0">
                              <p className="text-[11px] text-slate-300">Cash Out</p>
                              <p className="text-sm font-bold text-rose-300 tabular-nums truncate">
                                ₹{totalOut.toLocaleString("en-IN")}
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Add Entry Card */}
                      <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 space-y-3">
                        <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-200/70 rounded-xl">
                          {[
                            { id: "in", label: "Cash In", icon: ArrowDownLeft },
                            { id: "out", label: "Cash Out", icon: ArrowUpRight },
                          ].map((mode) => {
                            const Icon = mode.icon;
                            const active = cashType === mode.id;
                            return (
                              <button
                                key={mode.id}
                                onClick={() => setCashType(mode.id)}
                                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                  active
                                    ? mode.id === "in"
                                      ? "bg-white text-emerald-700 shadow-sm"
                                      : "bg-white text-rose-600 shadow-sm"
                                    : "text-slate-600 hover:text-slate-800"
                                }`}
                              >
                                <Icon size={14} />
                                {mode.label}
                              </button>
                            );
                          })}
                        </div>

                        <div className="relative">
                          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-base">₹</span>
                          <input
                            type="number"
                            value={cashAmount}
                            onChange={(e) => setCashAmount(e.target.value)}
                            placeholder="0"
                            className="w-full pl-8 pr-4 py-3 bg-white border border-slate-200 rounded-xl text-slate-900 text-lg font-bold tabular-nums outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-100 transition-all"
                          />
                        </div>

                        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                          {quickAmounts.map((amt) => (
                            <button
                              key={amt}
                              type="button"
                              onClick={() => setCashAmount(String((parseFloat(cashAmount) || 0) + amt))}
                              className="px-2.5 py-1 rounded-lg bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-200 text-[11px] font-semibold text-slate-700 hover:text-[#1D4ED8] tabular-nums shrink-0 cursor-pointer transition-colors"
                            >
                              +₹{amt.toLocaleString("en-IN")}
                            </button>
                          ))}
                        </div>

                        <input
                          type="text"
                          value={cashNote}
                          onChange={(e) => setCashNote(e.target.value)}
                          placeholder={cashType === "in" ? "Note (e.g. Morning sales)" : "Note (e.g. Tea, Rent, Petrol)"}
                          className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 text-xs font-medium outline-none focus:border-[#1D4ED8] transition-colors"
                        />

                        <div className="flex items-center gap-1.5 flex-wrap">
                          {quickNotes.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setCashNote(preset)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border cursor-pointer transition-colors ${
                                cashNote === preset
                                  ? "bg-slate-800 text-white border-slate-800"
                                  : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"
                              }`}
                            >
                              {preset}
                            </button>
                          ))}
                        </div>

                        <button
                          onClick={handleSaveCash}
                          disabled={!cashAmount || parseFloat(cashAmount) <= 0}
                          className={`w-full py-3 text-white font-bold text-xs rounded-xl cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 ${
                            cashType === "in"
                              ? "bg-emerald-600 hover:bg-emerald-700"
                              : "bg-rose-600 hover:bg-rose-700"
                          }`}
                        >
                          <Plus size={14} />
                          {cashType === "in" ? "Save Cash In" : "Save Cash Out"}
                        </button>
                      </div>

                      {/* Entries List */}
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <p className="text-xs font-bold text-slate-700">Recent Entries</p>
                          <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                            {cashbookEntries.length} {cashbookEntries.length === 1 ? "entry" : "entries"}
                          </span>
                        </div>
                        <div className="space-y-2 max-h-[190px] overflow-y-auto pr-0.5">
                          {cashbookEntries.length === 0 ? (
                            <div className="py-7 px-4 text-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/60">
                              <BookOpen size={20} className="mx-auto text-slate-300 mb-1.5" />
                              <p className="text-xs font-semibold text-slate-500">No cash entries yet</p>
                              <p className="text-[11px] text-slate-400 mt-0.5">Record your first Cash In or Expense above</p>
                            </div>
                          ) : (
                            cashbookEntries.map((e) => (
                              <div
                                key={e.id}
                                className="flex items-center gap-3 p-3 bg-white rounded-xl border border-slate-200 hover:border-slate-300 transition-colors"
                              >
                                <div
                                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                    e.type === "in"
                                      ? "bg-emerald-50 text-emerald-700"
                                      : "bg-rose-50 text-rose-600"
                                  }`}
                                >
                                  {e.type === "in" ? <ArrowDownLeft size={14} /> : <ArrowUpRight size={14} />}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <p className="text-xs font-bold text-slate-800 truncate">{e.note}</p>
                                  <p className="text-[11px] text-slate-400 mt-0.5">{e.date}</p>
                                </div>
                                <span
                                  className={`text-xs font-bold tabular-nums shrink-0 ${
                                    e.type === "in" ? "text-emerald-700" : "text-rose-600"
                                  }`}
                                >
                                  {e.type === "in" ? "+" : "-"}₹{Number(e.amount || 0).toLocaleString("en-IN")}
                                </span>
                                <button
                                  onClick={() => handleDeleteCash(e.id)}
                                  className="p-1.5 rounded-lg text-slate-300 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                  aria-label="Delete cash entry"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* 2. VISITING CARD */}
                {activeTool === "visiting_card" && (() => {
                  const activeThemeObj = SHOP_CARD_DESIGNS.find((th) => th.id === cardTheme) || SHOP_CARD_DESIGNS[0];
                  const isLight = Boolean(activeThemeObj.isLight);
                  const isGold = activeThemeObj.accent === "gold_frame";
                  const shopInitial = (merchantProfile.shopName || "S").trim().charAt(0).toUpperCase();

                  return (
                    <div className="space-y-4">
                      {/* Header */}
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#1D4ED8] border border-blue-100 flex items-center justify-center shrink-0">
                            <CreditCard size={18} />
                          </div>
                          <div>
                            <h3 className="text-base font-bold text-slate-900 font-display leading-tight">Digital Shop Card</h3>
                            <p className="text-xs text-slate-500 mt-0.5">10 designs · Share shop &amp; UPI on WhatsApp</p>
                          </div>
                        </div>
                        <button
                          onClick={() => setActiveTool(null)}
                          className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer transition-colors"
                          aria-label="Close Shop Card"
                        >
                          <X size={15} />
                        </button>
                      </div>

                      {/* Live Card Preview */}
                      <div
                        className={`relative overflow-hidden w-full rounded-2xl p-5 bg-gradient-to-br ${activeThemeObj.grad} shadow-lg transition-all duration-300 ${
                          isLight ? "text-slate-900 border border-slate-200" : "text-white"
                        } ${activeThemeObj.accent === "top_bar" ? "border-t-4 border-t-[#1D4ED8]" : ""}`}
                        style={{ minHeight: 186 }}
                      >
                        {/* Design-specific decorative accents */}
                        {activeThemeObj.accent === "gold_frame" && (
                          <>
                            <div aria-hidden="true" className="pointer-events-none absolute inset-2 rounded-xl border border-amber-400/70" />
                            <div aria-hidden="true" className="pointer-events-none absolute inset-3 rounded-lg border border-amber-300/25" />
                          </>
                        )}
                        {activeThemeObj.accent === "inner_border" && (
                          <div aria-hidden="true" className="pointer-events-none absolute inset-2.5 rounded-xl border border-white/20" />
                        )}
                        {activeThemeObj.accent === "left_bar" && (
                          <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-3 bg-gradient-to-b from-[#1D4ED8] to-blue-900" />
                        )}
                        {activeThemeObj.accent === "stripes" && (
                          <>
                            <div aria-hidden="true" className="pointer-events-none absolute -top-10 right-14 w-8 h-72 bg-white/10 rotate-[24deg]" />
                            <div aria-hidden="true" className="pointer-events-none absolute -top-10 right-6 w-3 h-72 bg-white/5 rotate-[24deg]" />
                          </>
                        )}
                        {activeThemeObj.accent === "rings" && (
                          <>
                            <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 w-40 h-40 rounded-full border-2 border-white/15" />
                            <div aria-hidden="true" className="pointer-events-none absolute -right-2 -top-2 w-24 h-24 rounded-full border border-white/10" />
                          </>
                        )}
                        {(activeThemeObj.accent === "arcs" || activeThemeObj.accent === "top_bar") && !isLight && (
                          <>
                            <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 w-36 h-36 rounded-full border border-white/10" />
                            <div aria-hidden="true" className="pointer-events-none absolute -left-8 -bottom-10 w-32 h-32 rounded-full bg-white/5" />
                          </>
                        )}

                        <div className={`relative z-10 flex flex-col justify-between h-full min-h-[146px] ${activeThemeObj.accent === "left_bar" ? "pl-3" : ""}`}>
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              {cardCategory && (
                                <span
                                  className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wide mb-1.5 ${
                                    isLight
                                      ? "bg-blue-50 text-[#1D4ED8] border border-blue-100"
                                      : isGold
                                      ? "bg-amber-400/15 text-amber-200 border border-amber-400/30"
                                      : "bg-white/15 text-white/90"
                                  }`}
                                >
                                  {cardCategory}
                                </span>
                              )}
                              <h4 className={`text-lg font-bold font-display leading-snug truncate ${activeThemeObj.titleColor || (isLight ? "text-slate-900" : "text-white")}`}>
                                {merchantProfile.shopName || "Your Shop Name"}
                              </h4>
                              {cardTagline && (
                                <p className={`text-xs mt-0.5 line-clamp-1 ${isLight ? "text-slate-500" : isGold ? "text-amber-100/75" : "text-white/75"}`}>
                                  {cardTagline}
                                </p>
                              )}
                            </div>
                            <div
                              className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold font-display text-base shrink-0 border ${
                                isLight
                                  ? "bg-blue-50 border-blue-100 text-[#1D4ED8]"
                                  : isGold
                                  ? "bg-amber-400/15 border-amber-300/40 text-amber-200"
                                  : "bg-white/15 border-white/20 text-white"
                              }`}
                            >
                              {shopInitial}
                            </div>
                          </div>

                          <div className={`pt-4 mt-4 border-t space-y-2 ${isLight ? "border-slate-200" : isGold ? "border-amber-400/25" : "border-white/15"}`}>
                            <div className="flex items-end justify-between gap-2 text-xs">
                              <div>
                                <p className={`text-[10px] font-medium ${isLight ? "text-slate-400" : isGold ? "text-amber-200/60" : "text-white/60"}`}>Owner</p>
                                <p className={`font-bold ${isLight ? "text-slate-900" : "text-white/95"}`}>{merchantProfile.ownerName || "Owner"}</p>
                              </div>
                              {merchantProfile.phone && (
                                <div className="text-right">
                                  <p className={`text-[10px] font-medium ${isLight ? "text-slate-400" : isGold ? "text-amber-200/60" : "text-white/60"}`}>Mobile</p>
                                  <p className={`font-bold tabular-nums flex items-center gap-1 justify-end ${isLight ? "text-slate-900" : "text-white/95"}`}>
                                    <Phone size={11} className={isLight ? "text-[#1D4ED8]" : "text-white/70"} />
                                    {merchantProfile.phone}
                                  </p>
                                </div>
                              )}
                            </div>
                            {(merchantProfile.upiId || cardAddress) && (
                              <div className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] ${isLight ? "text-slate-600" : "text-white/75"}`}>
                                {merchantProfile.upiId && (
                                  <span className={`font-mono px-2 py-0.5 rounded-md truncate max-w-[60%] ${isLight ? "bg-slate-100 text-slate-700" : "bg-white/10 text-white"}`}>
                                    UPI: {merchantProfile.upiId}
                                  </span>
                                )}
                                {cardAddress && (
                                  <span className="flex items-center gap-1 truncate max-w-full">
                                    <MapPin size={10} className={`shrink-0 ${isLight ? "text-slate-400" : "text-white/60"}`} />
                                    {cardAddress}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* 10 Mini-Card Style Picker */}
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <p className="text-[11px] font-bold text-slate-600">Choose Card Design</p>
                          <span className="text-[10px] font-semibold text-slate-400">{activeThemeObj.label}</span>
                        </div>
                        <div className="grid grid-cols-5 gap-2">
                          {SHOP_CARD_DESIGNS.map((th) => {
                            const selected = cardTheme === th.id;
                            return (
                              <button
                                key={th.id}
                                onClick={() => setCardTheme(th.id)}
                                className={`group flex flex-col items-center gap-1 p-1.5 rounded-xl border text-[10px] font-semibold cursor-pointer transition-all ${
                                  selected
                                    ? "border-[#1D4ED8] bg-blue-50 text-[#1D4ED8] shadow-xs"
                                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                                }`}
                              >
                                <span className={`relative w-full h-7 rounded-md border border-slate-200/70 ${th.swatchBg} flex items-center justify-center shadow-xs`}>
                                  {selected && (
                                    <span className={`w-4 h-4 rounded-full flex items-center justify-center ${th.isLight ? "bg-[#1D4ED8] text-white" : "bg-white/25 text-white"}`}>
                                      <Check size={10} />
                                    </span>
                                  )}
                                </span>
                                <span className="truncate max-w-full leading-tight">{th.label.split(" ")[0]}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Form Fields */}
                      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Shop Type</label>
                            <input
                              type="text"
                              value={cardCategory}
                              onChange={(e) => setCardCategory(e.target.value)}
                              placeholder="e.g. Kirana Store"
                              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 outline-none focus:border-[#1D4ED8]"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Tagline</label>
                            <input
                              type="text"
                              value={cardTagline}
                              onChange={(e) => setCardTagline(e.target.value)}
                              placeholder="Quality & Trust"
                              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 outline-none focus:border-[#1D4ED8]"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Shop Address</label>
                          <input
                            type="text"
                            value={cardAddress}
                            onChange={(e) => setCardAddress(e.target.value)}
                            placeholder="Street, Area, City"
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 outline-none focus:border-[#1D4ED8]"
                          />
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          onClick={() => {
                            const lines = [
                              `*${merchantProfile.shopName || "My Shop"}*`,
                              cardTagline || "",
                              `Owner: *${merchantProfile.ownerName || "Owner"}*`,
                              merchantProfile.phone ? `Phone: ${merchantProfile.phone}` : "",
                              merchantProfile.upiId ? `UPI Pay: ${merchantProfile.upiId}` : "",
                              cardAddress ? `Address: ${cardAddress}` : "",
                            ].filter(Boolean).join("\n");
                            window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(lines)}`, "_blank");
                          }}
                          className="py-3 bg-[#25D366] hover:bg-[#1fba59] text-white font-bold text-xs rounded-xl cursor-pointer flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Share2 size={14} /> Share WhatsApp
                        </button>
                        <button
                          onClick={handleDownloadCard}
                          className="py-3 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-bold text-xs rounded-xl cursor-pointer flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Download size={14} /> Save Card
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {/* 3. GST BILL CALCULATOR */}
                {activeTool === "gst_calc" && (() => {
                  const price = parseFloat(gstBasePrice) || 0;
                  let taxVal = 0, baseVal = price, finalVal = price;
                  if (gstType === "exclusive") {
                    taxVal = price * (gstRate / 100);
                    finalVal = price + taxVal;
                  } else {
                    baseVal = price / (1 + gstRate / 100);
                    taxVal = price - baseVal;
                  }
                  const splitTax = taxVal / 2;
                  const basePct = finalVal > 0 ? Math.max(0, Math.min(100, (baseVal / finalVal) * 100)) : 100;
                  const presetPrices = [500, 1000, 2500, 5000];

                  return (
                    <div className="space-y-4">
                      {/* Header */}
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#1D4ED8] border border-blue-100 flex items-center justify-center shrink-0">
                            <Receipt size={18} />
                          </div>
                          <div>
                            <h3 className="text-base font-bold text-slate-900 font-display leading-tight">GST Bill Calculator</h3>
                            <p className="text-xs text-slate-500 mt-0.5">Instant CGST, SGST &amp; total bill math</p>
                          </div>
                        </div>
                        <button
                          onClick={() => setActiveTool(null)}
                          className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer transition-colors"
                          aria-label="Close GST Calculator"
                        >
                          <X size={15} />
                        </button>
                      </div>

                      {/* Segmented Mode Toggle */}
                      <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200/80">
                        {[
                          { id: "exclusive", label: "Add GST Extra" },
                          { id: "inclusive", label: "GST Included" },
                        ].map((mode) => (
                          <button
                            key={mode.id}
                            onClick={() => setGstType(mode.id)}
                            className={`py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                              gstType === mode.id
                                ? "bg-white text-[#1D4ED8] shadow-sm"
                                : "text-slate-600 hover:text-slate-900"
                            }`}
                          >
                            {mode.label}
                          </button>
                        ))}
                      </div>

                      {/* Amount Input & Presets */}
                      <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 space-y-3">
                        <label className="block text-[11px] font-bold text-slate-600">
                          {gstType === "exclusive" ? "Taxable Amount (Before GST)" : "Total Amount (GST Included)"}
                        </label>
                        <div className="relative">
                          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-lg">₹</span>
                          <input
                            type="number"
                            value={gstBasePrice}
                            onChange={(e) => setGstBasePrice(e.target.value)}
                            placeholder="0"
                            className="w-full pl-9 pr-4 py-3 bg-white border border-slate-200 rounded-xl text-2xl font-bold font-display text-slate-900 tabular-nums outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-100 transition-all"
                          />
                        </div>
                        <div className="grid grid-cols-4 gap-1.5">
                          {presetPrices.map((p) => (
                            <button
                              key={p}
                              type="button"
                              onClick={() => setGstBasePrice(String(p))}
                              className="py-1.5 rounded-lg bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-200 text-[11px] font-semibold text-slate-700 hover:text-[#1D4ED8] tabular-nums cursor-pointer transition-colors"
                            >
                              ₹{p.toLocaleString("en-IN")}
                            </button>
                          ))}
                        </div>

                        {/* Rate Slab Grid */}
                        <div className="pt-1">
                          <p className="text-[11px] font-bold text-slate-600 mb-2">GST Rate Slab</p>
                          <div className="grid grid-cols-4 gap-2">
                            {[5, 12, 18, 28].map((r) => {
                              const active = gstRate === r;
                              return (
                                <button
                                  key={r}
                                  onClick={() => setGstRate(r)}
                                  className={`py-2.5 rounded-xl border text-center cursor-pointer transition-all ${
                                    active
                                      ? "bg-[#1D4ED8] text-white border-[#1D4ED8] shadow-sm"
                                      : "bg-white text-slate-700 border-slate-200 hover:border-slate-300"
                                  }`}
                                >
                                  <span className="block text-sm font-bold tabular-nums">{r}%</span>
                                  <span className={`block text-[10px] mt-0.5 tabular-nums ${active ? "text-blue-100" : "text-slate-400"}`}>
                                    {r / 2}+{r / 2}%
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {/* Receipt Breakdown */}
                      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs">
                        {/* Split Bar */}
                        <div>
                          <div className="flex h-2 w-full rounded-full overflow-hidden bg-slate-100">
                            <div className="bg-slate-800 transition-all duration-300" style={{ width: `${basePct}%` }} />
                            <div className="bg-[#1D4ED8] transition-all duration-300" style={{ width: `${100 - basePct}%` }} />
                          </div>
                          <div className="flex items-center justify-between text-[10px] font-semibold text-slate-500 mt-1.5">
                            <span className="flex items-center gap-1">
                              <span className="w-2 h-2 rounded-full bg-slate-800" />
                              Item ({basePct.toFixed(0)}%)
                            </span>
                            <span className="flex items-center gap-1">
                              <span className="w-2 h-2 rounded-full bg-[#1D4ED8]" />
                              GST ({(100 - basePct).toFixed(0)}%)
                            </span>
                          </div>
                        </div>

                        <div className="space-y-2 pt-2 border-t border-dashed border-slate-200 text-xs">
                          <div className="flex justify-between">
                            <span className="text-slate-500">Taxable Value</span>
                            <span className="font-bold text-slate-800 tabular-nums">₹{baseVal.toFixed(2)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-500">CGST ({gstRate / 2}%)</span>
                            <span className="font-semibold text-slate-700 tabular-nums">₹{splitTax.toFixed(2)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-500">SGST ({gstRate / 2}%)</span>
                            <span className="font-semibold text-slate-700 tabular-nums">₹{splitTax.toFixed(2)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-500">Total GST ({gstRate}%)</span>
                            <span className="font-bold text-[#1D4ED8] tabular-nums">₹{taxVal.toFixed(2)}</span>
                          </div>
                        </div>

                        <div className="flex items-baseline justify-between pt-3 border-t border-dashed border-slate-300">
                          <span className="text-xs font-bold text-slate-900">Final Total Bill</span>
                          <span className="text-xl font-bold font-display text-[#1D4ED8] tabular-nums">
                            ₹{finalVal.toFixed(2)}
                          </span>
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          onClick={() => {
                            const msg = `*${merchantProfile.shopName || "Bill"}*\nTaxable Value: ₹${baseVal.toFixed(2)}\nCGST (${gstRate / 2}%): ₹${splitTax.toFixed(2)}\nSGST (${gstRate / 2}%): ₹${splitTax.toFixed(2)}\n*Total Bill: ₹${finalVal.toFixed(2)}*`;
                            window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`, "_blank");
                          }}
                          className="py-3 bg-[#25D366] hover:bg-[#1fba59] text-white font-bold text-xs rounded-xl cursor-pointer flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Share2 size={14} /> Send WhatsApp
                        </button>
                        <button
                          onClick={() => handleDownloadBill(baseVal, splitTax, finalVal, gstRate)}
                          className="py-3 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-bold text-xs rounded-xl cursor-pointer flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Download size={14} /> Save Bill
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {/* 4. NOTE COUNTER */}
                {activeTool === "galla_calc" && (() => {
                  const notes = [
                    { label: "₹500", state: qty500, setter: setQty500, value: 500, tint: "bg-stone-100 text-stone-700 border-stone-200" },
                    { label: "₹200", state: qty200, setter: setQty200, value: 200, tint: "bg-amber-50 text-amber-800 border-amber-200" },
                    { label: "₹100", state: qty100, setter: setQty100, value: 100, tint: "bg-violet-50 text-violet-700 border-violet-200" },
                    { label: "₹50", state: qty50, setter: setQty50, value: 50, tint: "bg-sky-50 text-sky-700 border-sky-200" },
                    { label: "₹20", state: qty20, setter: setQty20, value: 20, tint: "bg-lime-50 text-lime-800 border-lime-200" },
                    { label: "₹10", state: qty10, setter: setQty10, value: 10, tint: "bg-orange-50 text-orange-800 border-orange-200" },
                  ];
                  const coins = [
                    { label: "₹5", state: qty5Coin, setter: setQty5Coin, value: 5, tint: "bg-slate-100 text-slate-700 border-slate-200" },
                    { label: "₹2", state: qty2Coin, setter: setQty2Coin, value: 2, tint: "bg-slate-100 text-slate-700 border-slate-200" },
                    { label: "₹1", state: qty1Coin, setter: setQty1Coin, value: 1, tint: "bg-slate-100 text-slate-700 border-slate-200" },
                  ];
                  const notePieces = notes.reduce((s, n) => s + (parseInt(n.state) || 0), 0);
                  const coinPieces = coins.reduce((s, c) => s + (parseInt(c.state) || 0), 0);
                  const total = [...notes, ...coins].reduce((s, i) => s + (parseInt(i.state) || 0) * i.value, 0);

                  const bump = (setter, current, delta) => {
                    const next = Math.max(0, (parseInt(current) || 0) + delta);
                    setter(next === 0 ? "" : String(next));
                  };

                  const renderRow = (item) => {
                    const qty = parseInt(item.state) || 0;
                    const subtotal = qty * item.value;
                    return (
                      <div
                        key={item.label}
                        className={`flex items-center justify-between gap-2.5 p-2 rounded-xl border transition-colors ${
                          qty > 0 ? "bg-white border-blue-200 shadow-xs" : "bg-white border-slate-200/80"
                        }`}
                      >
                        <span className={`w-14 py-1.5 rounded-lg border text-xs font-bold text-center tabular-nums shrink-0 ${item.tint}`}>
                          {item.label}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => bump(item.setter, item.state, -1)}
                            disabled={qty === 0}
                            className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 flex items-center justify-center cursor-pointer transition-colors"
                            aria-label={`Decrease ${item.label}`}
                          >
                            <Minus size={12} />
                          </button>
                          <input
                            type="number"
                            value={item.state}
                            onChange={(e) => {
                              const v = e.target.value;
                              if (v === "" || (!isNaN(parseInt(v)) && parseInt(v) >= 0)) item.setter(v);
                            }}
                            placeholder="0"
                            className="w-12 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 text-center tabular-nums outline-none focus:border-[#1D4ED8]"
                          />
                          <button
                            type="button"
                            onClick={() => bump(item.setter, item.state, 1)}
                            className="w-7 h-7 rounded-lg bg-blue-50 hover:bg-blue-100 text-[#1D4ED8] flex items-center justify-center cursor-pointer transition-colors"
                            aria-label={`Increase ${item.label}`}
                          >
                            <Plus size={12} />
                          </button>
                        </div>
                        <span className={`w-20 text-right text-xs font-bold tabular-nums shrink-0 ${qty > 0 ? "text-slate-900" : "text-slate-300"}`}>
                          ₹{subtotal.toLocaleString("en-IN")}
                        </span>
                      </div>
                    );
                  };

                  const todayDateStr = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
                  const todayCashIn = cashbookEntries
                    .filter((e) => e.type === "in" && e.date.startsWith(todayDateStr))
                    .reduce((s, e) => s + Number(e.amount || 0), 0);
                  const diff = total - todayCashIn;

                  return (
                    <div className="space-y-4">
                      {/* Header */}
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center shrink-0">
                            <Banknote size={18} />
                          </div>
                          <div>
                            <h3 className="text-base font-bold text-slate-900 font-display leading-tight">Note Counter</h3>
                            <p className="text-xs text-slate-500 mt-0.5">Count drawer cash &amp; match cashbook</p>
                          </div>
                        </div>
                        <button
                          onClick={() => setActiveTool(null)}
                          className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer transition-colors"
                          aria-label="Close Note Counter"
                        >
                          <X size={15} />
                        </button>
                      </div>

                      {/* Hero Counted Total */}
                      <div className="bg-slate-900 text-white p-4 rounded-2xl">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <span className="text-[11px] text-slate-300 font-medium">Total Cash Counted</span>
                            <h4 className="text-3xl font-bold font-display tabular-nums mt-0.5 leading-none">
                              ₹{total.toLocaleString("en-IN")}
                            </h4>
                          </div>
                          <div className="text-right space-y-1 text-[11px] font-semibold">
                            <div className="px-2.5 py-1 rounded-lg bg-white/10 text-slate-200 tabular-nums">
                              {notePieces} notes
                            </div>
                            <div className="px-2.5 py-1 rounded-lg bg-white/10 text-slate-200 tabular-nums">
                              {coinPieces} coins
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Notes Group */}
                      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2">
                        <p className="text-[11px] font-bold text-slate-600 px-1">Currency Notes</p>
                        {notes.map(renderRow)}
                      </div>

                      {/* Coins Group */}
                      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2">
                        <p className="text-[11px] font-bold text-slate-600 px-1">Coins</p>
                        {coins.map(renderRow)}
                      </div>

                      {/* Audit Comparison */}
                      {showAudit && (
                        <div className="bg-white border border-slate-200 p-4 rounded-2xl space-y-2.5 text-xs">
                          <div className="flex justify-between">
                            <span className="text-slate-500">Counted Drawer Cash</span>
                            <span className="font-bold text-slate-900 tabular-nums">₹{total.toLocaleString("en-IN")}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-500">Today&apos;s Cashbook In</span>
                            <span className="font-bold text-slate-900 tabular-nums">₹{todayCashIn.toLocaleString("en-IN")}</span>
                          </div>
                          <div
                            className={`flex items-center justify-center gap-1.5 py-2 rounded-xl font-bold tabular-nums ${
                              diff === 0
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : diff > 0
                                ? "bg-blue-50 text-[#1D4ED8] border border-blue-200"
                                : "bg-rose-50 text-rose-600 border border-rose-200"
                            }`}
                          >
                            {diff === 0 ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
                            {diff === 0
                              ? "Drawer matched exactly"
                              : diff > 0
                              ? `Extra ₹${diff.toLocaleString("en-IN")} in drawer`
                              : `Short by ₹${Math.abs(diff).toLocaleString("en-IN")}`}
                          </div>
                        </div>
                      )}

                      {/* Footer Actions */}
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          onClick={resetGalla}
                          className="py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <RotateCcw size={13} /> Clear All
                        </button>
                        <button
                          onClick={() => setShowAudit(true)}
                          className="py-3 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-bold text-xs rounded-xl cursor-pointer flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <CheckCircle2 size={14} /> Match Cashbook
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </motion.div>
            </>
          )}
        </AnimatePresence>

        {/* Evening Shop Report Modal */}
        <AnimatePresence>
          {reportOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 0.45 }}
                exit={{ opacity: 0 }}
                onClick={() => setReportOpen(false)}
                className="fixed inset-0 bg-slate-950 z-[80]"
              />
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 12 }}
                className="fixed inset-x-4 top-1/2 -translate-y-1/2 max-w-md mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-2xl z-[80] space-y-4"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
                      <MessageSquareText size={16} />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">Evening Shop Report</h3>
                      <p className="text-xs text-slate-500">Share today&apos;s closing hisab on WhatsApp</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReportOpen(false)}
                    className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center cursor-pointer"
                  >
                    <X size={15} />
                  </button>
                </div>

                {reportLoading ? (
                  <div className="py-10 text-center text-xs text-slate-500">Preparing today&apos;s report...</div>
                ) : (
                  <>
                    <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 max-h-64 overflow-y-auto">
                      <pre className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap font-sans leading-relaxed">
                        {reportDigest?.message || reportDigest?.digestText || "No summary available yet."}
                      </pre>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          const txt = reportDigest?.message || reportDigest?.digestText || "";
                          if (txt && navigator.clipboard) {
                            navigator.clipboard.writeText(txt);
                            setReportCopied(true);
                            setTimeout(() => setReportCopied(false), 2000);
                          }
                        }}
                        className="py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Copy size={14} /> {reportCopied ? "Copied!" : "Copy Text"}
                      </button>
                      <a
                        href={reportDigest?.whatsappUrl || `https://wa.me/?text=${encodeURIComponent(reportDigest?.message || reportDigest?.digestText || "")}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Send size={14} /> Send WhatsApp
                      </a>
                    </div>
                  </>
                )}
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function ExpiryDashboardChip({ router, user, authLoading, activeBranchId }) {
  const [counts, setCounts] = useState({ expired: 0, expiring: 0 });

  useEffect(() => {
    if (authLoading || !user) return;
    let active = true;
    const load = () => {
      apiClient
        .getCatalog()
        .then((res) => {
          if (!active) return;
          const items = res?.data?.items || [];
          const todayMs = Date.parse(`${toISTDateKey(new Date())}T00:00:00Z`);
          let expired = 0;
          let expiring = 0;
          for (const it of items) {
            if (!it.expiryDate || !/^\d{4}-\d{2}-\d{2}$/.test(it.expiryDate)) continue;
            const days = Math.round((Date.parse(`${it.expiryDate}T00:00:00Z`) - todayMs) / 86_400_000);
            const win = Math.max(1, Number(it.expiryAlertDays) || 30);
            if (days < 0) expired += 1;
            else if (days <= win) expiring += 1;
          }
          setCounts({ expired, expiring });
        })
        .catch(() => {});
    };
    load();
    window.addEventListener("srutik:branch-changed", load);
    return () => {
      active = false;
      window.removeEventListener("srutik:branch-changed", load);
    };
  }, [authLoading, user?.id, user?._id, activeBranchId]);

  if (counts.expired === 0 && counts.expiring === 0) return null;

  return (
    <button
      type="button"
      onClick={() => router.push("/catalog")}
      className={`mt-3 w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
        counts.expired > 0
          ? "bg-rose-50 border-rose-200 text-rose-800"
          : "bg-amber-50 border-amber-200 text-amber-800"
      }`}
    >
      <span className="flex items-center gap-2 truncate">
        <CalendarClock size={15} className="shrink-0" />
        {counts.expired > 0
          ? `${counts.expired} expired item${counts.expired > 1 ? "s" : ""}`
          : ""}
        {counts.expired > 0 && counts.expiring > 0 ? " · " : ""}
        {counts.expiring > 0
          ? `${counts.expiring} expiring soon`
          : ""}
      </span>
      <span className="text-[11px] font-bold shrink-0">View Stock →</span>
    </button>
  );
}
