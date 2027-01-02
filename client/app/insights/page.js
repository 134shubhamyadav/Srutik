"use client";

import { useState, useEffect, useMemo } from "react";
import { motion } from "framer-motion";
import { TrendingUp, TrendingDown, AlertCircle, Target, BarChart2, Download, Sparkles, ShieldAlert, CalendarCheck } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { apiClient } from "@/lib/apiClient";
import { downloadCsv } from "@/lib/offlineQueue";
import { toISTDateKey } from "@/lib/istDate";
import { useAuth } from "@/context/AuthContext";
import OwnerLockGate from "@/components/security/OwnerLockGate";
import { useT } from "@/lib/i18n";

const CHART_COLORS = {
  collected: "#1D4ED8",
  pending: "#D97706",
};

const INSIGHTS_COPY = {
  en: {
    lockTitle: "Shop Report Locked",
    lockSub: "Unlock Owner Desk to view business analytics, customer risk, and cashflow forecasts.",
    title: "Shop Report",
    subtitle: "See expected weekly cash, overdue accounts, and customer payment habits",
    saveCsv: "Save Excel Sheet (CSV)",
    emptyTitle: "No shop records yet",
    emptySub: "Add customers and record credit or payments to see your weekly shop report.",
    totalToCollect: "Total To Collect",
    collectedSoFar: "Collected So Far",
    collectionRate: "Collection Rate",
    avgPayTime: "Avg Payment Time",
    daysUnit: "days",
    monthlyChart: "Monthly Collection vs Credit",
    collected: "Collected",
    pending: "Pending",
    agingChart: "How Old Are Pending Dues?",
    balance: "Balance",
    notDue: "Not Due",
    late1to7: "1-7 Days Late",
    late8to14: "8-14 Days Late",
    late15plus: "15+ Days Late",
    splitTitle: "Collected vs Still Pending",
    moneyCollected: "Money Collected",
    yetToCollect: "Yet To Collect",
    habitsTitle: "Customer Payment Habits",
    needFollowUp: "Need Follow-up Today",
    keepWatch: "Keep a Watch",
    regularTimely: "Regular & Timely",
    tipsTitle: "Helpful Shop Tips",
    biggestTitle: "Biggest Pending Accounts",
    needsFollowUp: "Needs follow-up",
    keepWatchShort: "Keep watch",
    regularCust: "Regular customer",
    weekSection: "This Week's Expected Cash & Checks",
    basedOn21: "Based on your last 21 days records",
    forecastTitle: "Next 7 Days Cash Forecast",
    expectedCashIn: "Expected cash coming in:",
    expectedCashInBar: "Expected Cash In",
    expectedExpenseBar: "Expected Expense",
    steady: "steady",
    attentionTitle: "Accounts Needing Attention",
    checksWord: "checks",
    allNormal: "Everything looks normal, no unusually large bills or crossed credit limits.",
    urgent: "Urgent",
    watchBadge: "Watch",
    shopAvgOnTime: "Shop avg: {pct}% on time",
    insufficientHistory: "Insufficient history",
    colCustomer: "Customer",
    colGroup: "Group",
    colTimelyChance: "Timely Chance",
    colExpectedWait: "Expected Wait",
    colBestTime: "Best Time to Remind",
  },
  hi: {
    lockTitle: "दुकान रिपोर्ट लॉक है",
    lockSub: "व्यापार विश्लेषण, जोखिम रैंकिंग और नकदी अनुमान देखने के लिए ओनर डेस्क अनलॉक करें।",
    title: "दुकान रिपोर्ट",
    subtitle: "इस हफ्ते आने वाला नकद, पुराना बकाया और ग्राहकों की भुगतान आदत देखें",
    saveCsv: "एक्सेल शीट सेव करें (CSV)",
    emptyTitle: "अभी कोई दुकान रिकॉर्ड नहीं है",
    emptySub: "साप्ताहिक दुकान रिपोर्ट देखने के लिए ग्राहक जोड़ें और उधार या भुगतान दर्ज करें।",
    totalToCollect: "कुल लेना है",
    collectedSoFar: "अब तक वसूली",
    collectionRate: "वसूली दर",
    avgPayTime: "औसत भुगतान समय",
    daysUnit: "दिन",
    monthlyChart: "मासिक वसूली बनाम उधार",
    collected: "वसूली",
    pending: "बकाया",
    agingChart: "बकाया उधार कितना पुराना है?",
    balance: "शेष राशि",
    notDue: "बकाया नहीं",
    late1to7: "1-7 दिन देर",
    late8to14: "8-14 दिन देर",
    late15plus: "15+ दिन देर",
    splitTitle: "वसूली बनाम अभी बकाया",
    moneyCollected: "प्राप्त राशि",
    yetToCollect: "लेना बाकी",
    habitsTitle: "ग्राहक भुगतान आदतें",
    needFollowUp: "आज फॉलो-अप ज़रूरी",
    keepWatch: "नज़र रखें",
    regularTimely: "नियमित और समय पर",
    tipsTitle: "उपयोगी दुकान सुझाव",
    biggestTitle: "सबसे बड़े बकाया खाते",
    needsFollowUp: "फॉलो-अप ज़रूरी",
    keepWatchShort: "नज़र रखें",
    regularCust: "नियमित ग्राहक",
    weekSection: "इस हफ्ते अनुमानित नकदी और जांच",
    basedOn21: "आपके पिछले 21 दिनों के रिकॉर्ड के आधार पर",
    forecastTitle: "आने वाले 7 दिनों का नकदी अनुमान",
    expectedCashIn: "अनुमानित आने वाली नकदी:",
    expectedCashInBar: "अनुमानित आवक",
    expectedExpenseBar: "अनुमानित खर्च",
    steady: "स्थिर",
    attentionTitle: "ध्यान देने योग्य खाते",
    checksWord: "जांच",
    allNormal: "सब सामान्य है, कोई बड़ा असामान्य बिल या उधार सीमा पार नहीं हुई है।",
    urgent: "तुरंत",
    watchBadge: "नज़र",
    shopAvgOnTime: "दुकान औसत: {pct}% समय पर",
    insufficientHistory: "पर्याप्त इतिहास नहीं",
    colCustomer: "ग्राहक",
    colGroup: "श्रेणी",
    colTimelyChance: "समय पर संभावना",
    colExpectedWait: "अनुमानित प्रतीक्षा",
    colBestTime: "रिमाइंडर का सही समय",
  },
  mr: {
    lockTitle: "दुकान अहवाल लॉक आहे",
    lockSub: "व्यवसाय विश्लेषण, जोखीम यादी आणि रोकड अंदाज पाहण्यासाठी ओनर डेस्क अनलॉक करा.",
    title: "दुकान अहवाल",
    subtitle: "या आठवड्यात येणारी रोकड, जुनी बाकी आणि ग्राहकांच्या पेमेंटच्या सवयी पहा",
    saveCsv: "एक्सेल शीट जतन करा (CSV)",
    emptyTitle: "अजून दुकान नोंदी नाहीत",
    emptySub: "साप्ताहिक दुकान अहवाल पाहण्यासाठी ग्राहक जोडा आणि उधार किंवा पेमेंट नोंदवा.",
    totalToCollect: "एकूण येणे बाकी",
    collectedSoFar: "आतापर्यंत जमा",
    collectionRate: "वसुली दर",
    avgPayTime: "सरासरी पेमेंट वेळ",
    daysUnit: "दिवस",
    monthlyChart: "मासिक वसुली वि. उधार",
    collected: "जमा",
    pending: "बाकी",
    agingChart: "बाकी उधार किती जुने आहे?",
    balance: "शिल्लक",
    notDue: "मुदत बाकी",
    late1to7: "1-7 दिवस उशीर",
    late8to14: "8-14 दिवस उशीर",
    late15plus: "15+ दिवस उशीर",
    splitTitle: "जमा वि. अजून बाकी",
    moneyCollected: "जमा झालेली रक्कम",
    yetToCollect: "येणे बाकी",
    habitsTitle: "ग्राहक पेमेंट सवयी",
    needFollowUp: "आज फॉलो-अप आवश्यक",
    keepWatch: "लक्ष ठेवा",
    regularTimely: "नियमित आणि वेळेवर",
    tipsTitle: "उपयुक्त दुकान टिप्स",
    biggestTitle: "सर्वात मोठी बाकी खाती",
    needsFollowUp: "फॉलो-अप आवश्यक",
    keepWatchShort: "लक्ष ठेवा",
    regularCust: "नियमित ग्राहक",
    weekSection: "या आठवड्याचा अपेक्षित रोकड आणि तपासणी",
    basedOn21: "मागील 21 दिवसांच्या नोंदींवर आधारित",
    forecastTitle: "पुढील 7 दिवसांचा रोकड अंदाज",
    expectedCashIn: "अपेक्षित येणारी रोकड:",
    expectedCashInBar: "अपेक्षित आवक",
    expectedExpenseBar: "अपेक्षित खर्च",
    steady: "स्थिर",
    attentionTitle: "लक्ष देण्याजोगी खाती",
    checksWord: "तपासणी",
    allNormal: "सर्व सामान्य आहे, कोणतेही मोठे बिल किंवा उधार मर्यादा ओलांडलेली नाही.",
    urgent: "तातडीचे",
    watchBadge: "लक्ष",
    shopAvgOnTime: "दुकान सरासरी: {pct}% वेळेवर",
    insufficientHistory: "पुरेसा इतिहास नाही",
    colCustomer: "ग्राहक",
    colGroup: "गट",
    colTimelyChance: "वेळेवर शक्यता",
    colExpectedWait: "अपेक्षित प्रतीक्षा",
    colBestTime: "रिमाइंडरची उत्तम वेळ",
  },
  gu: {
    lockTitle: "દુકાન રિપોર્ટ લૉક છે",
    lockSub: "વ્યાપાર વિશ્લેષણ અને રોકડ અંદાજ જોવા માટે ઓનર ડેસ્ક અનલૉક કરો.",
    title: "દુકાન રિપોર્ટ",
    subtitle: "આ અઠવાડિયે આવનારી રોકડ, જૂની બાકી અને ગ્રાહકોની ચુકવણી ટેવ જુઓ",
    saveCsv: "એક્સેલ શીટ સેવ કરો (CSV)",
    emptyTitle: "હજી કોઈ દુકાન નોંધ નથી",
    emptySub: "સાપ્તાહિક રિપોર્ટ જોવા ગ્રાહકો ઉમેરો અને ઉધાર કે ચુકવણી નોંધો.",
    totalToCollect: "કુલ લેવાના",
    collectedSoFar: "અત્યાર સુધી વસૂલ",
    collectionRate: "વસૂલાત દર",
    avgPayTime: "સરેરાશ ચુકવણી સમય",
    daysUnit: "દિવસ",
    monthlyChart: "માસિક વસૂલાત વિ. ઉધાર",
    collected: "વસૂલ",
    pending: "બાકી",
    agingChart: "બાકી ઉધાર કેટલું જૂનું છે?",
    balance: "બાકી",
    notDue: "મુદત બાકી",
    late1to7: "1-7 દિવસ મોડું",
    late8to14: "8-14 દિવસ મોડું",
    late15plus: "15+ દિવસ મોડું",
    splitTitle: "વસૂલ વિ. હજી બાકી",
    moneyCollected: "મળેલી રકમ",
    yetToCollect: "લેવાના બાકી",
    habitsTitle: "ગ્રાહક ચુકવણી ટેવો",
    needFollowUp: "આજે ફોલો-અપ જરૂરી",
    keepWatch: "ધ્યાન રાખો",
    regularTimely: "નિયમિત અને સમયસર",
    tipsTitle: "ઉપયોગી દુકાન ટિપ્સ",
    biggestTitle: "સૌથી મોટા બાકી ખાતા",
    needsFollowUp: "ફોલો-અપ જરૂરી",
    keepWatchShort: "ધ્યાન રાખો",
    regularCust: "નિયમિત ગ્રાહક",
    weekSection: "આ અઠવાડિયાની અપેક્ષિત રોકડ અને તપાસ",
    basedOn21: "છેલ્લા 21 દિવસની નોંધો પર આધારિત",
    forecastTitle: "આગલા 7 દિવસનો રોકડ અંદાજ",
    expectedCashIn: "અપેક્ષિત આવનારી રોકડ:",
    expectedCashInBar: "અપેક્ષિત આવક",
    expectedExpenseBar: "અપેક્ષિત ખર્ચ",
    steady: "સ્થિર",
    attentionTitle: "ધ્યાન આપવા જેવા ખાતા",
    checksWord: "તપાસ",
    allNormal: "બધું સામાન્ય છે, કોઈ મોટું બિલ કે ઉધાર મર્યાદા ઓળંગાઈ નથી.",
    urgent: "તાત્કાલિક",
    watchBadge: "ધ્યાન",
    shopAvgOnTime: "દુકાન સરેરાશ: {pct}% સમયસર",
    insufficientHistory: "પૂરતો ઇતિહાસ નથી",
    colCustomer: "ગ્રાહક",
    colGroup: "જૂથ",
    colTimelyChance: "સમયસર શક્યতা",
    colExpectedWait: "અપેક્ષિત રાહ",
    colBestTime: "રિમાઇન્ડરનો ઉત્તમ સમય",
  },
  bn: {
    lockTitle: "দোকানের রিপোর্ট লক করা",
    lockSub: "ব্যবসার হিসাব, ঝুঁকি তালিকা ও নগদের পূর্বাভাস দেখতে ওনার ডেস্ক আনলক করুন।",
    title: "দোকানের রিপোর্ট",
    subtitle: "এই সপ্তাহে কত টাকা আসবে, পুরনো বাকি ও গ্রাহকদের দেওয়ার অভ্যাস দেখুন",
    saveCsv: "এক্সেল শিট সেভ করুন (CSV)",
    emptyTitle: "এখনও কোনো হিসাব নেই",
    emptySub: "সাপ্তাহিক রিপোর্ট দেখতে গ্রাহক যোগ করুন ও বাকি বা জমা লিখুন।",
    totalToCollect: "মোট পাওনা",
    collectedSoFar: "এখন পর্যন্ত আদায়",
    collectionRate: "আদায়ের হার",
    avgPayTime: "গড় পরিশোধ সময়",
    daysUnit: "দিন",
    monthlyChart: "মাসিক আদায় বনাম বাকি",
    collected: "আদায়",
    pending: "বাকি",
    agingChart: "বাকি টাকা কত দিনের পুরনো?",
    balance: "ব্যালেন্স",
    notDue: "সময় আছে",
    late1to7: "1-7 দিন দেরি",
    late8to14: "8-14 দিন দেরি",
    late15plus: "15+ দিন দেরি",
    splitTitle: "আদায় বনাম এখনও বাকি",
    moneyCollected: "আদায় হওয়া টাকা",
    yetToCollect: "আদায় বাকি",
    habitsTitle: "গ্রাহকের দেওয়ার অভ্যাস",
    needFollowUp: "আজ ফলো-আপ দরকার",
    keepWatch: "নজরে রাখুন",
    regularTimely: "নিয়মিত ও সময়মতো",
    tipsTitle: "দোকানের দরকারি পরামর্শ",
    biggestTitle: "সবচেয়ে বড় বাকি খাতা",
    needsFollowUp: "ফলো-আপ দরকার",
    keepWatchShort: "নজরে রাখুন",
    regularCust: "নিয়মিত গ্রাহক",
    weekSection: "এই সপ্তাহের সম্ভাব্য নগদ ও যাচাই",
    basedOn21: "গত 21 দিনের হিসাবের ভিত্তিতে",
    forecastTitle: "আগামী 7 দিনের নগদ পূর্বাভাস",
    expectedCashIn: "সম্ভাব্য নগদ আগমন:",
    expectedCashInBar: "সম্ভাব্য আয়",
    expectedExpenseBar: "সম্ভাব্য খরচ",
    steady: "স্থির",
    attentionTitle: "নজর দেওয়ার মতো হিসাব",
    checksWord: "যাচাই",
    allNormal: "সব স্বাভাবিক আছে, কোনো বড় বিল বা বাকির সীমা ছাড়ায়নি।",
    urgent: "জরুরি",
    watchBadge: "নজর",
    shopAvgOnTime: "দোকানের গড়: {pct}% সময়মতো",
    insufficientHistory: "পর্যাপ্ত তথ্য নেই",
    colCustomer: "গ্রাহক",
    colGroup: "দল",
    colTimelyChance: "সময়মতো সম্ভাবনা",
    colExpectedWait: "সম্ভাব্য অপেক্ষা",
    colBestTime: "রিমাইন্ডারের সেরা সময়",
  },
  te: {
    lockTitle: "దుకాణం రిపోర్ట్ లాక్ అయింది",
    lockSub: "వ్యాపార విశ్లేషణ, రిస్క్ ర్యాంకింగ్ & నగదు అంచనాల కోసం ఓనర్ డెస్క్ అన్‌లాక్ చేయండి.",
    title: "దుకాణం రిపోర్ట్",
    subtitle: "ఈ వారం రావాల్సిన నగదు, పాత బాకీలు మరియు కస్టమర్ చెల్లింపు అలవాట్లు చూడండి",
    saveCsv: "ఎక్సెల్ షీట్ సేవ్ చేయండి (CSV)",
    emptyTitle: "ఇంకా దుకాణం లెక్కలు లేవు",
    emptySub: "వారపు రిపోర్ట్ చూడటానికి కస్టమర్లను చేర్చి అప్పు లేదా చెల్లింపులు నమోదు చేయండి.",
    totalToCollect: "మొత్తం రావాల్సినది",
    collectedSoFar: "ఇప్పటివరకు వసూలు",
    collectionRate: "వసూలు రేటు",
    avgPayTime: "సగటు చెల్లింపు సమయం",
    daysUnit: "రోజులు",
    monthlyChart: "నెలవారీ వసూలు vs అప్పు",
    collected: "వసూలు",
    pending: "బాకీ",
    agingChart: "బాకీ ఎంత పాతది?",
    balance: "బ్యాలెన్స్",
    notDue: "గడువు లోపు",
    late1to7: "1-7 రోజులు ఆలస్యం",
    late8to14: "8-14 రోజులు ఆలస్యం",
    late15plus: "15+ రోజులు ఆలస్యం",
    splitTitle: "వసూలు vs ఇంకా బాకీ",
    moneyCollected: "వసూలైన డబ్బు",
    yetToCollect: "రావాల్సిన బాకీ",
    habitsTitle: "కస్టమర్ చెల్లింపు అలవాట్లు",
    needFollowUp: "ఈరోజు ఫాలో-అప్ అవసరం",
    keepWatch: "గమనించండి",
    regularTimely: "క్రమం తప్పనివారు",
    tipsTitle: "ఉపయోగకరమైన దుకాణం సూచనలు",
    biggestTitle: "పెద్ద బాకీ ఖాతాలు",
    needsFollowUp: "ఫాలో-అప్ అవసరం",
    keepWatchShort: "గమనించండి",
    regularCust: "క్రమం తప్పని కస్టమర్",
    weekSection: "ఈ వారం అంచనా నగదు & తనిఖీలు",
    basedOn21: "గత 21 రోజుల రికార్డుల ఆధారంగా",
    forecastTitle: "వచ్చే 7 రోజుల నగదు అంచనా",
    expectedCashIn: "రాబోయే అంచనా నగదు:",
    expectedCashInBar: "అంచనా రాబడి",
    expectedExpenseBar: "అంచనా ఖర్చు",
    steady: "స్థిరం",
    attentionTitle: "శ్రద్ధ వహించాల్సిన ఖాతాలు",
    checksWord: "తనిఖీలు",
    allNormal: "అంతా సాధారణంగా ఉంది, అసాధారణ బిల్లులు లేవు.",
    urgent: "అత్యవసరం",
    watchBadge: "గమనించు",
    shopAvgOnTime: "సగటు: {pct}% సమయానికి",
    insufficientHistory: "సరిపడా చరిత్ర లేదు",
    colCustomer: "కస్టమర్",
    colGroup: "వర్గం",
    colTimelyChance: "సమయానికి అవకాశం",
    colExpectedWait: "అంచనా వేచి ఉండు",
    colBestTime: "గుర్తు చేయడానికి ఉత్తమ సమయం",
  },
  ta: {
    lockTitle: "கடை அறிக்கை பூட்டப்பட்டுள்ளது",
    lockSub: "வணிக பகுப்பாய்வு மற்றும் பண முன்னறிவிப்புகளைக் காண உரிமையாளர் மேசையைத் திறக்கவும்.",
    title: "கடை அறிக்கை",
    subtitle: "இந்த வாரம் வரவுள்ள பணம், பழைய பாக்கிகள் & வாடிக்கையாளர் பணம் தரும் பழக்கத்தைப் பார்க்கவும்",
    saveCsv: "எக்செல் தாளைச் சேமி (CSV)",
    emptyTitle: "இன்னும் கடை பதிவுகள் இல்லை",
    emptySub: "வாராந்திர அறிக்கையைக் காண வாடிக்கையாளர்களைச் சேர்த்து கடன் அல்லது வரவு பதிவு செய்யவும்.",
    totalToCollect: "மொத்த வரவேண்டியது",
    collectedSoFar: "இதுவரை வசூல்",
    collectionRate: "வசூல் விகிதம்",
    avgPayTime: "சராசரி செலுத்தும் நேரம்",
    daysUnit: "நாட்கள்",
    monthlyChart: "மாதாந்திர வசூல் எதிர் கடன்",
    collected: "வசூல்",
    pending: "பாக்கி",
    agingChart: "பாக்கி எவ்வளவு பழையது?",
    balance: "இருப்பு",
    notDue: "தாமதமில்லை",
    late1to7: "1-7 நாட்கள் தாமதம்",
    late8to14: "8-14 நாட்கள் தாமதம்",
    late15plus: "15+ நாட்கள் தாமதம்",
    splitTitle: "வசூல் எதிர் இன்னும் பாக்கி",
    moneyCollected: "வசூலான பணம்",
    yetToCollect: "வரவேண்டிய பாக்கி",
    habitsTitle: "வாடிக்கையாளர் பணம் தரும் பழக்கம்",
    needFollowUp: "இன்று தொடர்பு கொள்ள வேண்டும்",
    keepWatch: "கவனியுங்கள்",
    regularTimely: "சரியான நேரத்தில்",
    tipsTitle: "பயனுள்ள கடை குறிப்புகள்",
    biggestTitle: "பெரிய பாக்கி கணக்குகள்",
    needsFollowUp: "தொடர்பு தேவை",
    keepWatchShort: "கவனியுங்கள்",
    regularCust: "நம்பகமான வாடிக்கையாளர்",
    weekSection: "இந்த வார எதிர்பார்க்கப்படும் பணம் & சோதனைகள்",
    basedOn21: "கடந்த 21 நாட்கள் பதிவுகளின் அடிப்படையில்",
    forecastTitle: "அடுத்த 7 நாட்கள் பண முன்னறிவிப்பு",
    expectedCashIn: "எதிர்பார்க்கப்படும் வரவு:",
    expectedCashInBar: "எதிர்பார்க்கப்படும் வரவு",
    expectedExpenseBar: "எதிர்பார்க்கப்படும் செலவு",
    steady: "நிலையான",
    attentionTitle: "கவனம் தேவைப்படும் கணக்குகள்",
    checksWord: "சோதனைகள்",
    allNormal: "எல்லாம் இயல்பாக உள்ளது, கடன் வரம்பு மீறல் இல்லை.",
    urgent: "அவசரம்",
    watchBadge: "கவனி",
    shopAvgOnTime: "கடை சராசரி: {pct}% சரியான நேரம்",
    insufficientHistory: "போதுமான வரலாறு இல்லை",
    colCustomer: "வாடிக்கையாளர்",
    colGroup: "குழு",
    colTimelyChance: "நேரத்தில் தரும் வாய்ப்பு",
    colExpectedWait: "எதிர்பார்க்கும் காத்திருப்பு",
    colBestTime: "நினைவூட்ட சிறந்த நேரம்",
  },
  kn: {
    lockTitle: "ಅಂಗಡಿ ವರದಿ ಲಾಕ್ ಆಗಿದೆ",
    lockSub: "ವ್ಯಾಪಾರ ವಿಶ್ಲೇಷಣೆ ಮತ್ತು ನಗದು ಮುನ್ಸೂಚನೆ ನೋಡಲು ಮಾಲೀಕರ ಡೆಸ್ಕ್ ಅನ್‌ಲಾಕ್ ಮಾಡಿ.",
    title: "ಅಂಗಡಿ ವರದಿ",
    subtitle: "ಈ ವಾರ ಬರುವ ನಗದು, ಹಳೆಯ ಬಾಕಿ ಮತ್ತು ಗ್ರಾಹಕರ ಪಾವತಿ ಅಭ್ಯಾಸಗಳನ್ನು ನೋಡಿ",
    saveCsv: "ಎಕ್ಸೆಲ್ ಶೀಟ್ ಉಳಿಸಿ (CSV)",
    emptyTitle: "ಇನ್ನೂ ಅಂಗಡಿ ದಾಖಲೆಗಳಿಲ್ಲ",
    emptySub: "ವಾರದ ವರದಿ ನೋಡಲು ಗ್ರಾಹಕರನ್ನು ಸೇರಿಸಿ ಮತ್ತು ಉದ್ರಿ ಅಥವಾ ಪಾವತಿ ದಾಖಲಿಸಿ.",
    totalToCollect: "ಒಟ್ಟು ಬರಬೇಕಾದ್ದು",
    collectedSoFar: "ಇದುವರೆಗೆ ವಸೂಲಿ",
    collectionRate: "ವಸೂಲಿ ದರ",
    avgPayTime: "ಸರಾಸರಿ ಪಾವತಿ ಸಮಯ",
    daysUnit: "ದಿನಗಳು",
    monthlyChart: "ತಿಂಗಳ ವಸೂಲಿ ಮತ್ತು ಉದ್ರಿ",
    collected: "ವಸೂಲಿ",
    pending: "ಬಾಕಿ",
    agingChart: "ಬಾಕಿ ಎಷ್ಟು ಹಳೆಯದು?",
    balance: "ಬಾಕಿ ಮೊತ್ತ",
    notDue: "ಬಾಕಿ ಇಲ್ಲ",
    late1to7: "1-7 ದಿನ ತಡ",
    late8to14: "8-14 ದಿನ ತಡ",
    late15plus: "15+ ದಿನ ತಡ",
    splitTitle: "ವಸೂಲಿ vs ಇನ್ನೂ ಬಾಕಿ",
    moneyCollected: "ವಸೂಲಾದ ಹಣ",
    yetToCollect: "ಬರಬೇಕಾದ ಹಣ",
    habitsTitle: "ಗ್ರಾಹಕರ ಪಾವತಿ ಅಭ್ಯಾಸಗಳು",
    needFollowUp: "ಇಂದು ಫಾಲೋ-ಅಪ್ ಅಗತ್ಯ",
    keepWatch: "ಗಮನವಿಡಿ",
    regularTimely: "ನಿಯಮಿತ ಮತ್ತು ಸಮಯಕ್ಕೆ",
    tipsTitle: "ಉಪಯುಕ್ತ ಅಂಗಡಿ ಸಲಹೆಗಳು",
    biggestTitle: "ದೊಡ್ಡ ಬಾಕಿ ಖಾತೆಗಳು",
    needsFollowUp: "ಫಾಲೋ-ಅಪ್ ಅಗತ್ಯ",
    keepWatchShort: "ಗಮನವಿಡಿ",
    regularCust: "ನಿಯಮಿತ ಗ್ರಾಹಕ",
    weekSection: "ಈ ವಾರದ ನಿರೀಕ್ಷಿತ ನಗದು ಮತ್ತು ಪರಿಶೀಲನೆಗಳು",
    basedOn21: "ಕಳೆದ 21 ದಿನಗಳ ದಾಖಲೆಗಳ ಆಧಾರದ ಮೇಲೆ",
    forecastTitle: "ಮುಂದಿನ 7 ದಿನಗಳ ನಗದು ಮುನ್ಸೂಚನೆ",
    expectedCashIn: "ನಿರೀಕ್ಷಿತ ಬರುವ ನಗದು:",
    expectedCashInBar: "ನಿರೀಕ್ಷಿತ ಒಳಹರಿವು",
    expectedExpenseBar: "ನಿರೀಕ್ಷಿತ ಖರ್ಚು",
    steady: "ಸ್ಥಿರ",
    attentionTitle: "ಗಮನ ನೀಡಬೇಕಾದ ಖಾತೆಗಳು",
    checksWord: "ಪರಿಶೀಲನೆಗಳು",
    allNormal: "ಎಲ್ಲವೂ ಸಾಮಾನ್ಯವಾಗಿದೆ, ಯಾವುದೇ ಅಸಾಮಾನ್ಯ ಬಿಲ್‌ಗಳಿಲ್ಲ.",
    urgent: "ತುರ್ತು",
    watchBadge: "ಗಮನಿಸಿ",
    shopAvgOnTime: "ಅಂಗಡಿ ಸರಾಸರಿ: {pct}% ಸಮಯಕ್ಕೆ",
    insufficientHistory: "ಸಾಕಷ್ಟು ಇತಿಹಾಸವಿಲ್ಲ",
    colCustomer: "ಗ್ರಾಹಕ",
    colGroup: "ಗುಂಪು",
    colTimelyChance: "ಸಮಯದ ಸಾಧ್ಯತೆ",
    colExpectedWait: "ನಿರೀಕ್ಷಿತ ಕಾಯುವಿಕೆ",
    colBestTime: "ರಿಮೈಂಡ್ ಮಾಡಲು ಉತ್ತಮ ಸಮಯ",
  },
  pa: {
    lockTitle: "ਦੁਕਾਨ ਰਿਪੋਰਟ ਲੌਕ ਹੈ",
    lockSub: "ਕਾਰੋਬਾਰ ਵਿਸ਼ਲੇਸ਼ਣ ਤੇ ਨਕਦੀ ਅਨੁਮਾਨ ਦੇਖਣ ਲਈ ਮਾਲਕ ਡੈਸਕ ਖੋਲ੍ਹੋ।",
    title: "ਦੁਕਾਨ ਰਿਪੋਰਟ",
    subtitle: "ਇਸ ਹਫ਼ਤੇ ਆਉਣ ਵਾਲੀ ਨਕਦੀ, ਪੁਰਾਣਾ ਬਕਾਇਆ ਤੇ ਗਾਹਕਾਂ ਦੀ ਅਦਾਇਗੀ ਆਦਤ ਦੇਖੋ",
    saveCsv: "ਐਕਸਲ ਸ਼ੀਟ ਸੇਵ ਕਰੋ (CSV)",
    emptyTitle: "ਅਜੇ ਕੋਈ ਦੁਕਾਨ ਰਿਕਾਰਡ ਨਹੀਂ",
    emptySub: "ਹਫ਼ਤਾਵਾਰੀ ਰਿਪੋਰਟ ਦੇਖਣ ਲਈ ਗਾਹਕ ਜੋੜੋ ਤੇ ਉਧਾਰ ਜਾਂ ਭੁਗਤਾਨ ਦਰਜ ਕਰੋ।",
    totalToCollect: "ਕੁੱਲ ਲੈਣਾ ਹੈ",
    collectedSoFar: "ਹੁਣ ਤੱਕ ਵਸੂਲੀ",
    collectionRate: "ਵਸੂਲੀ ਦਰ",
    avgPayTime: "ਔਸਤ ਭੁਗਤਾਨ ਸਮਾਂ",
    daysUnit: "ਦਿਨ",
    monthlyChart: "ਮਹੀਨਾਵਾਰ ਵਸੂਲੀ ਬਨਾਮ ਉਧਾਰ",
    collected: "ਵਸੂਲੀ",
    pending: "ਬਕਾਇਆ",
    agingChart: "ਬਕਾਇਆ ਕਿੰਨਾ ਪੁਰਾਣਾ ਹੈ?",
    balance: "ਬਕਾਇਆ",
    notDue: "ਸਮੇਂ ਅੰਦਰ",
    late1to7: "1-7 ਦਿਨ ਲੇਟ",
    late8to14: "8-14 ਦਿਨ ਲੇਟ",
    late15plus: "15+ ਦਿਨ ਲੇਟ",
    splitTitle: "ਵਸੂਲੀ ਬਨਾਮ ਅਜੇ ਬਾਕੀ",
    moneyCollected: "ਆਇਆ ਪੈਸਾ",
    yetToCollect: "ਆਉਣਾ ਬਾਕੀ",
    habitsTitle: "ਗਾਹਕਾਂ ਦੀਆਂ ਭੁਗਤਾਨ ਆਦਤਾਂ",
    needFollowUp: "ਅੱਜ ਫਾਲੋ-ਅੱਪ ਜ਼ਰੂਰੀ",
    keepWatch: "ਧਿਆਨ ਰੱਖੋ",
    regularTimely: "ਨਿਯਮਤ ਤੇ ਸਮੇਂ ਸਿਰ",
    tipsTitle: "ਦੁਕਾਨ ਲਈ ਕੰਮ ਦੇ ਸੁਝਾਅ",
    biggestTitle: "ਸਭ ਤੋਂ ਵੱਡੇ ਬਕਾਇਆ ਖਾਤੇ",
    needsFollowUp: "ਫਾਲੋ-ਅੱਪ ਜ਼ਰੂਰੀ",
    keepWatchShort: "ਧਿਆਨ ਰੱਖੋ",
    regularCust: "ਨਿਯਮਤ ਗਾਹਕ",
    weekSection: "ਇਸ ਹਫ਼ਤੇ ਦੀ ਅੰਦਾਜ਼ਨ ਨਕਦੀ ਤੇ ਜਾਂਚ",
    basedOn21: "ਪਿਛਲੇ 21 ਦਿਨਾਂ ਦੇ ਰਿਕਾਰਡ ਅਨੁਸਾਰ",
    forecastTitle: "ਅਗਲੇ 7 ਦਿਨਾਂ ਦਾ ਨਕਦੀ ਅਨੁਮਾਨ",
    expectedCashIn: "ਅੰਦਾਜ਼ਨ ਆਉਣ ਵਾਲੀ ਨਕਦੀ:",
    expectedCashInBar: "ਅੰਦਾਜ਼ਨ ਆਮਦ",
    expectedExpenseBar: "ਅੰਦਾਜ਼ਨ ਖਰਚਾ",
    steady: "ਸਥਿਰ",
    attentionTitle: "ਧਿਆਨ ਦੇਣ ਵਾਲੇ ਖਾਤੇ",
    checksWord: "ਜਾਂਚਾਂ",
    allNormal: "ਸਭ ਠੀਕ ਹੈ, ਕੋਈ ਵੱਡਾ ਬਿੱਲ ਜਾਂ ਹੱਦ ਪਾਰ ਨਹੀਂ ਹੋਈ।",
    urgent: "ਤੁਰੰਤ",
    watchBadge: "ਨਜ਼ਰ",
    shopAvgOnTime: "ਦੁਕਾਨ ਔਸਤ: {pct}% ਸਮੇਂ ਸਿਰ",
    insufficientHistory: "ਪੂਰਾ ਰਿਕਾਰਡ ਨਹੀਂ",
    colCustomer: "ਗਾਹਕ",
    colGroup: "ਵਰਗ",
    colTimelyChance: "ਸਮੇਂ ਸਿਰ ਸੰਭਾਵਨਾ",
    colExpectedWait: "ਅੰਦਾਜ਼ਨ ਉਡੀਕ",
    colBestTime: "ਰਿਮਾਈਂਡਰ ਦਾ ਵਧੀਆ ਸਮਾਂ",
  },
  ml: {
    lockTitle: "കട റിപ്പോർട്ട് ലോക്കാണ്",
    lockSub: "ബിസിനസ് വിവരങ്ങളും പണ പ്രവചനവും കാണാൻ ഓണർ ഡെസ്ക് അൺലോക്ക് ചെയ്യുക.",
    title: "കട റിപ്പോർട്ട്",
    subtitle: "ഈ ആഴ്ച വരാനുള്ള പണവും പഴയ ബാക്കിയും ഉപഭോക്താക്കളുടെ രീതിയും കാണുക",
    saveCsv: "എക്സൽ ഷീറ്റ് സേവ് ചെയ്യുക (CSV)",
    emptyTitle: "ഇതുവരെ കണക്കുകളില്ല",
    emptySub: "റിപ്പോർട്ട് കാണാൻ ഉപഭോക്താക്കളെ ചേർത്ത് വരവും കടവും രേഖപ്പെടുത്തുക.",
    totalToCollect: "ആകെ കിട്ടാനുള്ളത്",
    collectedSoFar: "ഇതുവരെ കിട്ടിയത്",
    collectionRate: "പിരിവ് നിരക്ക്",
    avgPayTime: "ശരാശരി പെയ്മെന്റ് സമയം",
    daysUnit: "ദിവസം",
    monthlyChart: "മാസ പിരിവ് vs കടം",
    collected: "കിട്ടിയത്",
    pending: "ബാക്കി",
    agingChart: "ബാക്കി എത്ര പഴയതാണ്?",
    balance: "ബാക്കി",
    notDue: "കാലാവധി ഉണ്ട്",
    late1to7: "1-7 ദിവസം വൈകി",
    late8to14: "8-14 ദിവസം വൈകി",
    late15plus: "15+ ദിവസം വൈകി",
    splitTitle: "കിട്ടിയത് vs ഇനിയും ബാക്കി",
    moneyCollected: "കിട്ടിയ പണം",
    yetToCollect: "കിട്ടാനുള്ളത്",
    habitsTitle: "ഉപഭോക്താക്കളുടെ പെയ്മെന്റ് രീതി",
    needFollowUp: "ഇന്ന് ഫോളോ-അപ്പ് വേണം",
    keepWatch: "ശ്രദ്ധിക്കുക",
    regularTimely: "കൃത്യമായവ",
    tipsTitle: "കടയ്ക്കുള്ള നല്ല നിർദ്ദേശങ്ങൾ",
    biggestTitle: "വലിയ ബാക്കി അക്കൗണ്ടുകൾ",
    needsFollowUp: "ഫോളോ-അപ്പ് വേണം",
    keepWatchShort: "ശ്രദ്ധിക്കുക",
    regularCust: "കൃത്യമായ ഉപഭോക്താവ്",
    weekSection: "ഈ ആഴ്ച പ്രതീക്ഷിക്കുന്ന പണവും പരിശോധനകളും",
    basedOn21: "കഴിഞ്ഞ 21 ദിവസത്തെ കണക്ക് അനുസരിച്ച്",
    forecastTitle: "അടുത്ത 7 ദിവസത്തെ പണ പ്രവചനം",
    expectedCashIn: "പ്രതീക്ഷിക്കുന്ന വരവ്:",
    expectedCashInBar: "പ്രതീക്ഷിത വരവ്",
    expectedExpenseBar: "പ്രതീക്ഷിത ചെലവ്",
    steady: "സ്ഥിരം",
    attentionTitle: "ശ്രദ്ധിക്കേണ്ട അക്കൗണ്ടുകൾ",
    checksWord: "പരിശോധനകൾ",
    allNormal: "എല്ലാം സാധാരണമാണ്, വലിയ ബില്ലുകളോ പരിധി ലംഘനമോ ഇല്ല.",
    urgent: "അടിയന്തിരം",
    watchBadge: "ശ്രദ്ധ",
    shopAvgOnTime: "ശരാശരി: {pct}% കൃത്യസമയത്ത്",
    insufficientHistory: "മതിയായ വിവരങ്ങളില്ല",
    colCustomer: "ഉപഭോക്താവ്",
    colGroup: "വിഭാഗം",
    colTimelyChance: "കൃത്യസമയ സാധ്യത",
    colExpectedWait: "പ്രതീക്ഷിത കാത്തിരിപ്പ്",
    colBestTime: "ഓർമ്മിപ്പിക്കാൻ നല്ല സമയം",
  },
  bho: {
    lockTitle: "दोकान रिपोर्ट लॉक बा",
    lockSub: "व्यापार विश्लेषण आ नकदी अनुमान देखे खातिर ओनर डेस्क अनलॉक करीं।",
    title: "दोकान रिपोर्ट",
    subtitle: "एह हफ्ता आवे वाला नकदी, पुरान बाकी आ ग्राहक के देवे के आदत देखीं",
    saveCsv: "एक्सेल शीट सेव करीं (CSV)",
    emptyTitle: "अभिन दोकान के कवनो रिकॉर्ड नइखे",
    emptySub: "हफ्ता रिपोर्ट देखे खातिर ग्राहक जोड़ीं आ उधार भा भुगतान लिखीं।",
    totalToCollect: "कुल लेवे के बा",
    collectedSoFar: "अबहीं तक वसूली",
    collectionRate: "वसूली दर",
    avgPayTime: "औसत भुगतान समय",
    daysUnit: "दिन",
    monthlyChart: "महीना वसूली बनाम उधार",
    collected: "वसूली",
    pending: "बाकी",
    agingChart: "बाकी पइसा केतना पुरान बा?",
    balance: "शेष",
    notDue: "समय बा",
    late1to7: "1-7 दिन देर",
    late8to14: "8-14 दिन देर",
    late15plus: "15+ दिन देर",
    splitTitle: "वसूली बनाम अभी बाकी",
    moneyCollected: "मिलल पइसा",
    yetToCollect: "लेवे बाकी",
    habitsTitle: "ग्राहक के पइसा देवे के आदत",
    needFollowUp: "आज फॉलो-अप जरूरी",
    keepWatch: "नजर राखीं",
    regularTimely: "नियमित आ समय पर",
    tipsTitle: "दोकान खातिर जरूरी सलाह",
    biggestTitle: "सबसे बड़ बाकी खाता",
    needsFollowUp: "फॉलो-अप जरूरी",
    keepWatchShort: "नजर राखीं",
    regularCust: "नियमित ग्राहक",
    weekSection: "एह हफ्ता के अनुमानित नकदी आ जांच",
    basedOn21: "पिछला 21 दिन के हिसाब पर आधारित",
    forecastTitle: "आवे वाला 7 दिन के नकदी अनुमान",
    expectedCashIn: "अनुमानित आवे वाला नकदी:",
    expectedCashInBar: "अनुमानित आमद",
    expectedExpenseBar: "अनुमानित खर्चा",
    steady: "स्थिर",
    attentionTitle: "ध्यान देवे वाला खाता",
    checksWord: "जांच",
    allNormal: "सब ठीक बा, कवनो बड़ बिल भा सीमा पार नइखे भइल।",
    urgent: "तुरंत",
    watchBadge: "नजर",
    shopAvgOnTime: "दोकान औसत: {pct}% समय पर",
    insufficientHistory: "पूरा रिकॉर्ड नइखे",
    colCustomer: "ग्राहक",
    colGroup: "समूह",
    colTimelyChance: "समय पर उम्मीद",
    colExpectedWait: "अनुमानित इंतजार",
    colBestTime: "याद दिलावे के सही समय",
  },
  or: {
    lockTitle: "ଦୋକାନ ରିପୋର୍ଟ ଲକ୍ ଅଛି",
    lockSub: "ବ୍ୟବସାୟ ବିଶ୍ଳେଷଣ ଓ ନଗଦ ଆକଳନ ଦେଖିବାକୁ ଓନର ଡେସ୍କ ଅନଲକ୍ କରନ୍ତୁ।",
    title: "ଦୋକାନ ରିପୋର୍ଟ",
    subtitle: "ଏହି ସପ୍ତାହରେ ଆସିବାକୁ ଥିବା ନଗଦ, ପୁରୁଣା ବାକି ଓ ଗ୍ରାହକଙ୍କ ଦେବା ଅଭ୍ୟାସ ଦେଖନ୍ତୁ",
    saveCsv: "ଏକ୍ସେଲ୍ ସିଟ୍ ସେଭ୍ କରନ୍ତୁ (CSV)",
    emptyTitle: "ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ଦୋକାନ ହିସାବ ନାହିଁ",
    emptySub: "ସାପ୍ତାହିକ ରିପୋର୍ଟ ଦେଖିବାକୁ ଗ୍ରାହକ ଯୋଡ଼ନ୍ତୁ ଓ ବାକି କିମ୍ବା ପେମେଣ୍ଟ ଲେଖନ୍ତୁ।",
    totalToCollect: "ମୋଟ ଆଦାୟ ଯୋଗ୍ୟ",
    collectedSoFar: "ଏପର୍ଯ୍ୟନ୍ତ ଆଦାୟ",
    collectionRate: "ଆଦାୟ ହାର",
    avgPayTime: "ହାରାହାରି ପେମେଣ୍ଟ ସମୟ",
    daysUnit: "ଦିନ",
    monthlyChart: "ମାସିକ ଆଦାୟ ବନାମ ବାକି",
    collected: "ଆଦାୟ",
    pending: "ବାକି",
    agingChart: "ବାକି ଟଙ୍କା କେତେ ପୁରୁଣା?",
    balance: "ବାକି",
    notDue: "ସମୟ ଅଛି",
    late1to7: "1-7 ଦିନ ବିଳମ୍ବ",
    late8to14: "8-14 ଦିନ ବିଳମ୍ବ",
    late15plus: "15+ ଦିନ ବିଳମ୍ବ",
    splitTitle: "ଆଦାୟ ବନାମ ଏବେ ବି ବାକି",
    moneyCollected: "ଆଦାୟ ଟଙ୍କା",
    yetToCollect: "ଆଦାୟ ବାକି",
    habitsTitle: "ଗ୍ରାହକଙ୍କ ପେମେଣ୍ଟ ଅଭ୍ୟାସ",
    needFollowUp: "ଆଜି ଫଲୋ-ଅପ୍ ଦରକାର",
    keepWatch: "ନଜର ରଖନ୍ତୁ",
    regularTimely: "ନିୟମିତ ଓ ସମୟରେ",
    tipsTitle: "ଦରକାରୀ ଦୋକାନ ପରାମର୍ଶ",
    biggestTitle: "ସବୁଠୁ ବଡ଼ ବାକି ଖାତା",
    needsFollowUp: "ଫଲୋ-ଅପ୍ ଦରକାର",
    keepWatchShort: "ନଜର ରଖନ୍ତୁ",
    regularCust: "ନିୟମିତ ଗ୍ରାହକ",
    weekSection: "ଏହି ସପ୍ତାହର ଆଶାନୁରୂପ ନଗଦ ଓ ଯାଞ୍ଚ",
    basedOn21: "ଗତ 21 ଦିନର ହିସାବ ଆଧାରରେ",
    forecastTitle: "ଆଗାମୀ 7 ଦିନର ନଗଦ ଆକଳନ",
    expectedCashIn: "ଆଶାନୁରୂପ ନଗଦ ଆଗମନ:",
    expectedCashInBar: "ଆଶାନୁରୂପ ଆୟ",
    expectedExpenseBar: "ଆଶାନୁରୂପ ଖର୍ଚ୍ଚ",
    steady: "ସ୍ଥିର",
    attentionTitle: "ଧ୍ୟାନ ଦେବା ଯୋଗ୍ୟ ଖାତା",
    checksWord: "ଯାଞ୍ଚ",
    allNormal: "ସବୁ ସ୍ୱାଭାବିକ ଅଛି, କୌଣସି ବଡ଼ ବିଲ୍ କିମ୍ବା ସୀମା ପାର ହୋଇନାହିଁ।",
    urgent: "ଜରୁରୀ",
    watchBadge: "ନଜର",
    shopAvgOnTime: "ଦୋକାନ ହାରାହାରି: {pct}% ସମୟରେ",
    insufficientHistory: "ପର୍ଯ୍ୟାପ୍ତ ତଥ୍ୟ ନାହିଁ",
    colCustomer: "ଗ୍ରାହକ",
    colGroup: "ବର୍ଗ",
    colTimelyChance: "ସମୟରେ ସମ୍ଭାବନା",
    colExpectedWait: "ଆଶାନୁରୂପ ଅପେକ୍ଷା",
    colBestTime: "ମନେ ପକାଇବାର ସଠିକ ସମୟ",
  },
};

function CurrencyTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 shadow-lg text-xs">
      {label && <p className="font-semibold text-slate-700 dark:text-slate-200 mb-1">{label}</p>}
      {payload.map((entry) => (
        <div key={entry.name} className="flex items-center justify-between gap-4 py-0.5">
          <span className="text-slate-500 dark:text-slate-400 capitalize">{entry.name}</span>
          <span className="font-bold tabular-nums text-slate-900 dark:text-white">
            ₹{Number(entry.value || 0).toLocaleString("en-IN")}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function ShopReportPage() {
  const { user, loading: authLoading } = useAuth();
  const { lang } = useT();
  const ic = INSIGHTS_COPY[lang] || INSIGHTS_COPY.en;
  const [totalPending, setTotalPending] = useState(0);
  const [totalCollected, setTotalCollected] = useState(0);
  const [collectionRate, setCollectionRate] = useState(0);
  const [avgPaymentDelay, setAvgPaymentDelay] = useState(0);
  const [monthlyTrend, setMonthlyTrend] = useState([]);
  const [shopTips, setShopTips] = useState([]);
  const [topDueCustomers, setTopDueCustomers] = useState([]);
  const [allCustomers, setAllCustomers] = useState([]);
  const [agingRaw, setAgingRaw] = useState({ current: 0, d1_7: 0, d8_14: 0, d15: 0 });
  const [shopOverview, setShopOverview] = useState(null);
  const [loading, setLoading] = useState(true);

  const [followUpCount, setFollowUpCount] = useState(0);
  const [watchCount, setWatchCount] = useState(0);
  const [regularCount, setRegularCount] = useState(0);
  const [totalCustCount, setTotalCustCount] = useState(0);

  useEffect(() => {
    if (authLoading || !user) return;
    async function loadReport() {
      try {
        let pending = 0;
        let collected = 0;

        const [insightsRes, summaryRes, custRes, dashInsightsRes, entriesRes, overviewRes] = await Promise.all([
          apiClient.getInsights(),
          apiClient.getDashboardSummary(),
          apiClient.getCustomers(),
          apiClient.getDashboardInsights(),
          apiClient.getEntries({ limit: 100 }),
          apiClient.getMLOverview().catch(() => null),
        ]);
        if (overviewRes?.success && overviewRes?.data) {
          setShopOverview(overviewRes.data);
        }

        if (insightsRes?.success && insightsRes?.data) {
          pending = insightsRes.data.totalOutstanding || 0;
          setTotalPending(pending);
          setAvgPaymentDelay(insightsRes.data.avgPaymentDelay || 0);
          setTopDueCustomers(insightsRes.data.topRiskCustomers || []);
        }

        if (summaryRes?.success && summaryRes?.data) {
          collected = summaryRes.data.totalCollected || 0;
          setTotalCollected(collected);
          setCollectionRate(summaryRes.data.collectionRate || 0);
          setTotalCustCount(summaryRes.data.totalCustomers || 0);
        }

        if (custRes?.success && custRes?.data) {
          const items = Array.isArray(custRes.data) ? custRes.data : custRes.data.items || [];
          setAllCustomers(items);
          setFollowUpCount(items.filter((c) => c.riskScore === "high").length);
          setWatchCount(items.filter((c) => c.riskScore === "medium").length);
          setRegularCount(items.filter((c) => c.riskScore === "low").length);
          setTotalCustCount(items.length);
        }

        if (dashInsightsRes?.success && dashInsightsRes?.data) {
          setShopTips(dashInsightsRes.data.aiInsights || []);
        }

        const entryItems = entriesRes?.data?.items || [];
        const nowMs = Date.now();
        let current = 0;
        let days1to7 = 0;
        let days8to14 = 0;
        let days15plus = 0;

        for (const e of entryItems) {
          if (e.type !== "credit" || e.status === "paid") continue;
          const remaining = e.remainingAmount ?? e.amount;
          if (!e.dueDate) {
            current += remaining;
            continue;
          }
          const overdueDays = Math.floor((nowMs - new Date(e.dueDate).getTime()) / (1000 * 60 * 60 * 24));
          if (overdueDays <= 0) current += remaining;
          else if (overdueDays <= 7) days1to7 += remaining;
          else if (overdueDays <= 14) days8to14 += remaining;
          else days15plus += remaining;
        }

        setAgingRaw({
          current: Math.round(current),
          d1_7: Math.round(days1to7),
          d8_14: Math.round(days8to14),
          d15: Math.round(days15plus),
        });

        // Compute real 6-month IST buckets from actual ledger entries
        const nowIst = new Date();
        const buckets = [];
        const bucketMap = new Map();
        for (let i = 5; i >= 0; i--) {
          const d = new Date(nowIst.getFullYear(), nowIst.getMonth() - i, 1);
          const key = d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).slice(0, 7);
          const label = d.toLocaleDateString("en-IN", { month: "short", timeZone: "Asia/Kolkata" });
          const row = { month: label, collected: 0, pending: 0 };
          buckets.push(row);
          bucketMap.set(key, row);
        }
        for (const e of entryItems) {
          if (!e.createdAt || e.deletedAt) continue;
          const mKey = new Date(e.createdAt).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).slice(0, 7);
          const row = bucketMap.get(mKey);
          if (!row) continue;
          if (e.type === "payment") {
            row.collected += Number(e.amount || 0);
          } else if (e.type === "credit" && e.status !== "paid") {
            row.pending += Number(e.remainingAmount ?? e.amount ?? 0);
          }
        }
        setMonthlyTrend(
          buckets.map((b) => ({
            month: b.month,
            collected: Math.round(b.collected),
            pending: Math.round(b.pending),
          }))
        );
      } catch {
        setTotalPending(0);
        setTotalCollected(0);
        setCollectionRate(0);
        setAvgPaymentDelay(0);
        setMonthlyTrend([]);
        setShopTips([]);
        setFollowUpCount(0);
        setWatchCount(0);
        setRegularCount(0);
        setTotalCustCount(0);
      } finally {
        setLoading(false);
      }
    }
    loadReport();
    window.addEventListener("srutik:branch-changed", loadReport);
    return () => window.removeEventListener("srutik:branch-changed", loadReport);
  }, [authLoading, user?.id, user?._id]);

  const agingBuckets = useMemo(
    () => [
      { bucket: ic.notDue, amount: agingRaw.current },
      { bucket: ic.late1to7, amount: agingRaw.d1_7 },
      { bucket: ic.late8to14, amount: agingRaw.d8_14 },
      { bucket: ic.late15plus, amount: agingRaw.d15 },
    ],
    [agingRaw, ic]
  );

  const pieData = useMemo(
    () => [
      { name: ic.collected, value: totalCollected || 0 },
      { name: ic.pending, value: totalPending || 0 },
    ],
    [totalCollected, totalPending, ic]
  );

  const exportCsv = () => {
    downloadCsv(
      `srutik-shop-report-${toISTDateKey(new Date())}.csv`,
      ["Customer", "Phone", "Pending (INR)", "Status"],
      allCustomers.map((c) => [c.name, c.phone || "", c.totalOwed || 0, c.riskScore || "low"])
    );
  };

  const highPct = totalCustCount > 0 ? Math.round((followUpCount / totalCustCount) * 100) : 0;
  const medPct = totalCustCount > 0 ? Math.round((watchCount / totalCustCount) * 100) : 0;
  const lowPct = totalCustCount > 0 ? Math.round((regularCount / totalCustCount) * 100) : 0;

  return (
    <OwnerLockGate title={ic.lockTitle} subtitle={ic.lockSub}>
    <div className="min-h-screen bg-[#F6F8FB] dark:bg-[#0D1117] pb-28 lg:pb-12 px-4 lg:px-8 pt-8 text-slate-900 dark:text-white transition-colors">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl lg:text-3xl font-bold font-display tracking-tight">{ic.title}</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {ic.subtitle}
            </p>
          </div>
          <button
            onClick={exportCsv}
            disabled={allCustomers.length === 0}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Download size={14} /> {ic.saveCsv}
          </button>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((k) => (
              <div
                key={k}
                className="h-44 rounded-2xl bg-slate-200/60 dark:bg-slate-800/50 animate-pulse"
              />
            ))}
          </div>
        ) : totalCustCount === 0 ? (
          <div className="text-center py-16 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
            <BarChart2 size={36} className="mx-auto mb-3 text-[#1D4ED8] opacity-40" />
            <p className="text-base font-bold">{ic.emptyTitle}</p>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-2 max-w-sm mx-auto">
              {ic.emptySub}
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Simple Shop Summary Numbers */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4">
              {[
                { label: ic.totalToCollect, val: `₹${totalPending.toLocaleString("en-IN")}`, icon: TrendingDown, tint: "text-slate-600" },
                { label: ic.collectedSoFar, val: `₹${totalCollected.toLocaleString("en-IN")}`, icon: TrendingUp, tint: "text-[#1D4ED8]" },
                { label: ic.collectionRate, val: `${collectionRate}%`, icon: Target, tint: "text-emerald-700" },
                { label: ic.avgPayTime, val: `${avgPaymentDelay} ${ic.daysUnit}`, icon: AlertCircle, tint: "text-slate-500" },
              ].map(({ label, val, icon: Icon, tint }) => (
                <motion.div
                  key={label}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-white dark:bg-slate-900 rounded-2xl p-4 lg:p-5 border border-slate-200 dark:border-slate-800"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</span>
                    <Icon size={16} className={tint} />
                  </div>
                  <p className="text-xl lg:text-2xl font-bold font-display tabular-nums">{val}</p>
                </motion.div>
              ))}
            </div>

            {/* Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-base font-bold font-display">{ic.monthlyChart}</h2>
                  <div className="flex items-center gap-3 text-xs text-slate-500">
                    <span>{ic.collected}</span>
                    <span>·</span>
                    <span>{ic.pending}</span>
                  </div>
                </div>
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={monthlyTrend} margin={{ top: 6, right: 6, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(120,113,108,0.2)" vertical={false} />
                      <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#475569", fontWeight: 500 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: "#475569", fontWeight: 500 }} axisLine={false} tickLine={false} tickFormatter={(v) => `₹${v >= 1000 ? `${Math.round(v / 1000)}k` : v}`} />
                      <Tooltip content={<CurrencyTooltip />} />
                      <Bar dataKey="collected" name={ic.collected} fill={CHART_COLORS.collected} radius={[6, 6, 0, 0]} />
                      <Bar dataKey="pending" name={ic.pending} fill={CHART_COLORS.pending} radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800">
                <h2 className="text-base font-bold font-display mb-4">{ic.agingChart}</h2>
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={agingBuckets} margin={{ top: 6, right: 6, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(120,113,108,0.2)" vertical={false} />
                      <XAxis dataKey="bucket" tick={{ fontSize: 11, fill: "#475569", fontWeight: 500 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: "#475569", fontWeight: 500 }} axisLine={false} tickLine={false} tickFormatter={(v) => `₹${v >= 1000 ? `${Math.round(v / 1000)}k` : v}`} />
                      <Tooltip content={<CurrencyTooltip />} />
                      <Bar dataKey="amount" name={ic.balance} radius={[6, 6, 0, 0]}>
                        {agingBuckets.map((_, idx) => (
                          <Cell
                            key={idx}
                            fill={idx === 0 ? "#059669" : idx === 1 ? "#D97706" : idx === 2 ? "#EA580C" : "#DC2626"}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* Split & Customer Mix */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800">
                <h2 className="text-base font-bold font-display mb-4">{ic.splitTitle}</h2>
                <div className="flex items-center gap-6">
                  <div className="w-36 h-36 shrink-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={pieData}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={42}
                          outerRadius={60}
                          paddingAngle={3}
                          stroke="none"
                        >
                          <Cell fill={CHART_COLORS.collected} />
                          <Cell fill={CHART_COLORS.pending} />
                        </Pie>
                        <Tooltip content={<CurrencyTooltip />} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="space-y-3 flex-1">
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{ic.moneyCollected}</p>
                      <p className="text-lg font-bold tabular-nums text-[#1D4ED8] dark:text-blue-400">
                        ₹{totalCollected.toLocaleString("en-IN")}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{ic.yetToCollect}</p>
                      <p className="text-lg font-bold tabular-nums text-slate-600">
                        ₹{totalPending.toLocaleString("en-IN")}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800">
                <h2 className="text-base font-bold font-display mb-4">{ic.habitsTitle}</h2>
                <div className="space-y-4">
                  {[
                    { label: ic.needFollowUp, count: followUpCount, pct: highPct, color: "bg-red-500" },
                    { label: ic.keepWatch, count: watchCount, pct: medPct, color: "bg-slate-500" },
                    { label: ic.regularTimely, count: regularCount, pct: lowPct, color: "bg-emerald-500" },
                  ].map(({ label, count, pct, color }) => (
                    <div key={label}>
                      <div className="flex justify-between text-xs mb-1.5">
                        <span className="text-slate-600 dark:text-slate-400 font-medium">{label}</span>
                        <span className="font-bold tabular-nums text-slate-800 dark:text-slate-200">
                          {count} · {pct}%
                        </span>
                      </div>
                      <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div className={`h-full ${color} rounded-full transition-all duration-500`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Tips & Highest Pending */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800">
                <h2 className="text-base font-bold font-display mb-3">{ic.tipsTitle}</h2>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {shopTips.map((tip, i) => (
                    <p key={i} className="py-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {tip}
                    </p>
                  ))}
                </div>
              </div>

              {topDueCustomers.length > 0 && (
                <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800">
                  <h2 className="text-base font-bold font-display mb-3">{ic.biggestTitle}</h2>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {topDueCustomers.map((c, i) => (
                      <div key={i} className="py-3 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">{c.name}</p>
                          <p className="text-xs text-slate-500">
                            {c.riskScore === "high" ? ic.needsFollowUp : c.riskScore === "medium" ? ic.keepWatchShort : ic.regularCust}
                          </p>
                        </div>
                        <span className="text-sm font-bold tabular-nums text-red-600 dark:text-red-400">
                          ₹{Number(c.amount || 0).toLocaleString("en-IN")}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Weekly Cash Estimate & Account Checks (Plain Shopkeeper Copy) */}
            {shopOverview && (
              <div className="space-y-4 pt-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CalendarCheck size={18} className="text-[#1D4ED8]" />
                    <h2 className="text-lg font-bold font-display">{ic.weekSection}</h2>
                  </div>
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {ic.basedOn21}
                  </span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800">
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <h3 className="text-base font-bold font-display">{ic.forecastTitle}</h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {ic.expectedCashIn} ₹{Number(shopOverview.cashflow7d?.predictedInflowTotal || 0).toLocaleString("en-IN")}
                        </p>
                      </div>
                      <span className="text-xs font-bold capitalize text-[#1D4ED8] dark:text-blue-400">
                        {shopOverview.cashflow7d?.trendDirection || ic.steady}
                      </span>
                    </div>
                    <div className="h-56 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={shopOverview.cashflow7d?.daily || []} margin={{ top: 6, right: 6, left: -12, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(120,113,108,0.2)" vertical={false} />
                          <XAxis dataKey="day" tick={{ fontSize: 12, fill: "#475569", fontWeight: 500 }} axisLine={false} tickLine={false} />
                          <YAxis tick={{ fontSize: 11, fill: "#475569", fontWeight: 500 }} axisLine={false} tickLine={false} tickFormatter={(v) => `₹${v >= 1000 ? `${Math.round(v / 1000)}k` : v}`} />
                          <Tooltip content={<CurrencyTooltip />} />
                          <Bar dataKey="predictedInflow" name={ic.expectedCashInBar} fill="#1D4ED8" radius={[6, 6, 0, 0]} />
                          <Bar dataKey="predictedOutflow" name={ic.expectedExpenseBar} fill="#D97706" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Unusual Bills & Limit Checks */}
                  <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <ShieldAlert size={16} className="text-slate-600" />
                        <h3 className="text-base font-bold font-display">{ic.attentionTitle}</h3>
                      </div>
                      <span className="text-xs font-bold tabular-nums text-slate-500">
                        {(shopOverview.anomalies || []).length} {ic.checksWord}
                      </span>
                    </div>
                    {(shopOverview.anomalies || []).length === 0 ? (
                      <div className="py-10 text-center text-xs text-slate-500">
                        {ic.allNormal}
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
                        {shopOverview.anomalies.map((a) => (
                          <div key={a.id} className="py-2.5 flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-900 dark:text-white">{a.title}</p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{a.detail}</p>
                            </div>
                            <span className={`text-[10px] font-bold uppercase shrink-0 ${a.severity === "high" ? "text-red-600" : "text-slate-600"}`}>
                              {a.severity === "high" ? ic.urgent : ic.watchBadge}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Who Pays On Time Table */}
                {(shopOverview.customerScores || []).length > 0 && (
                  <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <Sparkles size={16} className="text-[#1D4ED8]" />
                        <h3 className="text-base font-bold font-display">{ic.habitsTitle}</h3>
                      </div>
                      <span className="text-xs font-bold tabular-nums text-slate-500">
                        {shopOverview.portfolioHealth?.avgRepaymentProbability !== null &&
                        shopOverview.portfolioHealth?.avgRepaymentProbability !== undefined
                          ? ic.shopAvgOnTime.replace("{pct}", shopOverview.portfolioHealth.avgRepaymentProbability)
                          : ic.insufficientHistory}
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-semibold">
                            <th className="py-2 pr-3 font-bold">{ic.colCustomer}</th>
                            <th className="py-2 px-3 font-bold">{ic.colGroup}</th>
                            <th className="py-2 px-3 font-bold text-right">{ic.colTimelyChance}</th>
                            <th className="py-2 px-3 font-bold text-right">{ic.colExpectedWait}</th>
                            <th className="py-2 pl-3 font-bold">{ic.colBestTime}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {shopOverview.customerScores.slice(0, 8).map((s) => (
                            <tr key={s.customerId}>
                              <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white">{s.customerName}</td>
                              <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">{s.segment}</td>
                              <td className={`py-2.5 px-3 text-right font-bold tabular-nums ${
                                s.onTimeProbability === null || s.onTimeProbability === undefined
                                  ? "text-slate-400"
                                  : s.onTimeProbability >= 72
                                  ? "text-emerald-700"
                                  : s.onTimeProbability >= 48
                                  ? "text-slate-600"
                                  : "text-red-600"
                              }`}>
                                {s.onTimeProbability !== null && s.onTimeProbability !== undefined
                                  ? `${s.onTimeProbability}%`
                                  : "—"}
                              </td>
                              <td className="py-2.5 px-3 text-right tabular-nums text-slate-600 dark:text-slate-300">
                                {s.expectedRecoveryDays !== null && s.expectedRecoveryDays !== undefined
                                  ? `${s.expectedRecoveryDays} ${ic.daysUnit}`
                                  : "—"}
                              </td>
                              <td className="py-2.5 pl-3 text-slate-600 dark:text-slate-300">{s.bestReminderWindow && s.bestReminderWindow !== "—" ? s.bestReminderWindow : lang === "hi" ? "2+ भुगतान चाहिए" : "2+ payments needed"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
    </OwnerLockGate>
  );
}
