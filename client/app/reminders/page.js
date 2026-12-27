"use client";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import { MessageCircle, Check, CheckCheck, Clock, Send, Bell, Zap, Plus, X, Edit3, ArrowRight, User, Trash2, SkipForward, ListChecks } from "lucide-react";
import { Avatar, FloatingBlobs } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { apiClient } from "@/lib/apiClient";
import { getMultilingualReminder, normalizeLangCode } from "@/lib/languages";
import { toISTDateKey } from "@/lib/istDate";
import { useT } from "@/lib/i18n";

const TEMPLATE_TONES = [
  { id: "polite", label: "Polite" },
  { id: "reminder", label: "Reminder" },
  { id: "firm", label: "Firm" },
];

const REMINDERS_COPY = {
  en: {
    sentToday: "Sent Today",
    delivered: "Delivered",
    pendingStat: "Pending",
    reminderSingular: "reminder sent",
    reminderPlural: "reminders sent",
    newReminder: "New Reminder",
    followUpQueue: "Follow-Up Queue",
    queueSub: "Sorted by payment promise date & pending amount",
    close: "Close",
    startQueue: "Start Queue",
    customerOf: "Customer {i} of {n}",
    promiseDue: "Promise Due",
    followUp: "Follow Up",
    watch: "Watch",
    regular: "Regular",
    skip: "Skip",
    sendNext: "Send & Next",
    sendFinish: "Send & Finish",
    loadingHistory: "Loading history...",
    noReminders: "No reminders sent yet",
    noRemindersSub: "Send a gentle WhatsApp reminder from above or customer khata.",
    dOverdue: "d overdue",
    resend: "Resend",
    editSend: "Edit & Send",
    deleteLog: "Delete Reminder Log",
    unknown: "Unknown",
    whatsapp: "WhatsApp",
    statusSent: "Sent",
    statusDelivered: "Delivered",
    statusRead: "Read",
    statusPending: "Pending",
    newModalTitle: "New WhatsApp Reminder",
    newModalSub: "Choose customer, message style & text before sending.",
    selectCustomer: "Select Customer",
    selectCustomerOpt: "-- Select Customer --",
    pendingWord: "Pending",
    zeroDueBanner: "{name} has ₹0 pending balance. Payment reminders can only be sent when a balance is due.",
    enterAmtBanner: "Enter a reminder amount greater than ₹0 to send a payment reminder.",
    zeroDueErr: "{name} has ₹0 pending balance.",
    amtGtZeroErr: "Reminder amount must be greater than ₹0.",
    sendFailedErr: "Failed to send reminder.",
    editFailedErr: "Failed to update and send reminder.",
    remindAmount: "Remind Amount (₹)",
    enterAmount: "Enter amount",
    remMsgEditable: "Reminder Message (Editable)",
    cancel: "Cancel",
    sendSave: "Send & Save",
    editModalTitle: "Edit & Resend Reminder",
    editModalSub: "Modify the reminder text manually before resending.",
    customerLabel: "Customer",
  },
  hi: {
    sentToday: "आज भेजे गए",
    delivered: "पहुँच गए",
    pendingStat: "बाकी",
    reminderSingular: "रिमाइंडर भेजा गया",
    reminderPlural: "रिमाइंडर भेजे गए",
    newReminder: "नया रिमाइंडर",
    followUpQueue: "फॉलो-अप सूची",
    queueSub: "वादा तारीख और बकाया राशि के अनुसार क्रमबद्ध",
    close: "बंद करें",
    startQueue: "सूची शुरू करें",
    customerOf: "ग्राहक {i} / {n}",
    promiseDue: "वादा पूरा हुआ",
    followUp: "फॉलो-अप",
    watch: "ध्यान दें",
    regular: "नियमित",
    skip: "छोड़ें",
    sendNext: "भेजें और अगला",
    sendFinish: "भेजें और पूरा करें",
    loadingHistory: "इतिहास लोड हो रहा है...",
    noReminders: "अभी तक कोई रिमाइंडर नहीं भेजा गया",
    noRemindersSub: "ऊपर से या ग्राहक खाते से WhatsApp रिमाइंडर भेजें।",
    dOverdue: "दिन बाकी",
    resend: "फिर भेजें",
    editSend: "बदलें और भेजें",
    deleteLog: "रिमाइंडर लॉग हटाएँ",
    unknown: "अज्ञात",
    whatsapp: "व्हाट्सऐप",
    statusSent: "भेजा गया",
    statusDelivered: "पहुँच गया",
    statusRead: "पढ़ा गया",
    statusPending: "बाकी",
    newModalTitle: "नया WhatsApp रिमाइंडर",
    newModalSub: "भेजने से पहले ग्राहक, शैली और संदेश चुनें।",
    selectCustomer: "ग्राहक चुनें",
    selectCustomerOpt: "-- ग्राहक चुनें --",
    pendingWord: "बकाया",
    zeroDueBanner: "{name} का बकाया ₹0 है। रिमाइंडर केवल बकाया होने पर ही भेजा जा सकता है।",
    enterAmtBanner: "रिमाइंडर भेजने के लिए ₹0 से अधिक राशि दर्ज करें।",
    zeroDueErr: "{name} का बकाया ₹0 है।",
    amtGtZeroErr: "रिमाइंडर राशि ₹0 से अधिक होनी चाहिए।",
    sendFailedErr: "रिमाइंडर भेजने में समस्या आई।",
    editFailedErr: "रिमाइंडर अपडेट करके भेजने में समस्या आई।",
    remindAmount: "रिमाइंडर राशि (₹)",
    enterAmount: "राशि दर्ज करें",
    remMsgEditable: "रिमाइंडर संदेश (बदल सकते हैं)",
    cancel: "रद्द करें",
    sendSave: "भेजें और सेव करें",
    editModalTitle: "रिमाइंडर बदलें और फिर भेजें",
    editModalSub: "दोबारा भेजने से पहले संदेश को बदलें।",
    customerLabel: "ग्राहक",
  },
  mr: {
    sentToday: "आज पाठवलेले",
    delivered: "पोहोचलेले",
    pendingStat: "प्रलंबित",
    reminderSingular: "रिमाइंडर पाठवला",
    reminderPlural: "रिमाइंडर्स पाठवले",
    newReminder: "नवीन रिमाइंडर",
    followUpQueue: "फॉलो-अप रांग",
    queueSub: "दिलेली तारीख आणि बाकी रकमेनुसार क्रमवारी",
    close: "बंद करा",
    startQueue: "रांग सुरू करा",
    customerOf: "ग्राहक {i} / {n}",
    promiseDue: "दिलेली तारीख आली",
    followUp: "फॉलो-अप",
    watch: "लक्ष ठेवा",
    regular: "नियमित",
    skip: "पुढे जा",
    sendNext: "पाठवा आणि पुढे",
    sendFinish: "पाठवा आणि पूर्ण",
    loadingHistory: "इतिहास लोड होत आहे...",
    noReminders: "अजून कोणतेही रिमाइंडर पाठवले नाहीत",
    noRemindersSub: "वरून किंवा ग्राहक खात्यातून सौम्य WhatsApp रिमाइंडर पाठवा.",
    dOverdue: "दिवस बाकी",
    resend: "पुन्हा पाठवा",
    editSend: "बदला आणि पाठवा",
    deleteLog: "रिमाइंडर लॉग हटवा",
    unknown: "अज्ञात",
    whatsapp: "व्हॉट्सॲप",
    statusSent: "पाठवले",
    statusDelivered: "पोहोचले",
    statusRead: "वाचले",
    statusPending: "प्रलंबित",
    newModalTitle: "नवीन WhatsApp रिमाइंडर",
    newModalSub: "पाठवण्यापूर्वी ग्राहक, शैली आणि संदेश निवडा.",
    selectCustomer: "ग्राहक निवडा",
    selectCustomerOpt: "-- ग्राहक निवडा --",
    pendingWord: "बाकी",
    zeroDueBanner: "{name} यांची बाकी ₹0 आहे. पेमेंट रिमाइंडर फक्त बाकी असतानाच पाठवता येते.",
    enterAmtBanner: "पेमेंट रिमाइंडर पाठवण्यासाठी ₹0 पेक्षा जास्त रक्कम टाका.",
    zeroDueErr: "{name} यांची बाकी ₹0 आहे.",
    amtGtZeroErr: "रिमाइंडर रक्कम ₹0 पेक्षा जास्त असावी.",
    sendFailedErr: "रिमाइंडर पाठवता आला नाही.",
    editFailedErr: "रिमाइंडर बदलून पाठवता आला नाही.",
    remindAmount: "रिमाइंडर रक्कम (₹)",
    enterAmount: "रक्कम टाका",
    remMsgEditable: "रिमाइंडर संदेश (बदलता येतो)",
    cancel: "रद्द करा",
    sendSave: "पाठवा आणि जतन करा",
    editModalTitle: "रिमाइंडर बदला आणि पुन्हा पाठवा",
    editModalSub: "पुन्हा पाठवण्यापूर्वी मजकूर तपासा किंवा बदला.",
    customerLabel: "ग्राहक",
  },
  gu: {
    sentToday: "આજે મોકલેલા",
    delivered: "પહોંચેલા",
    pendingStat: "બાકી",
    reminderSingular: "રિમાઇન્ડર મોકલ્યો",
    reminderPlural: "રિમાઇન્ડર મોકલ્યા",
    newReminder: "નવો રિમાઇન્ડર",
    followUpQueue: "ફોલો-અપ કતાર",
    queueSub: "ચુકવણીની તારીખ અને બાકી રકમ મુજબ ક્રમ",
    close: "બંધ કરો",
    startQueue: "કતાર શરૂ કરો",
    customerOf: "ગ્રાહક {i} / {n}",
    promiseDue: "આપેલી તારીખ આવી",
    followUp: "ફોલો-અપ",
    watch: "ધ્યાન રાખો",
    regular: "નિયમિત",
    skip: "છોડો",
    sendNext: "મોકલો અને આગળ",
    sendFinish: "મોકલો અને પૂર્ણ",
    loadingHistory: "ઇતિહાસ લોડ થઈ રહ્યો છે...",
    noReminders: "હજી કોઈ રિમાઇન્ડર મોકલ્યો નથી",
    noRemindersSub: "ઉપરથી અથવા ગ્રાહક ખાતામાંથી WhatsApp રિમાઇન્ડર મોકલો.",
    dOverdue: "દિવસ બાકી",
    resend: "ફરી મોકલો",
    editSend: "ફેરફાર કરી મોકલો",
    deleteLog: "રિમાઇન્ડર લોગ કાઢી નાખો",
    unknown: "અજાણ્યું",
    whatsapp: "વોટ્સએપ",
    statusSent: "મોકલેલ",
    statusDelivered: "પહોંચેલ",
    statusRead: "વાંચેલ",
    statusPending: "બાકી",
    newModalTitle: "નવો WhatsApp રિમાઇન્ડર",
    newModalSub: "મોકલતા પહેલા ગ્રાહક, શૈલી અને સંદેશ પસંદ કરો.",
    selectCustomer: "ગ્રાહક પસંદ કરો",
    selectCustomerOpt: "-- ગ્રાહક પસંદ કરો --",
    pendingWord: "બાકી",
    zeroDueBanner: "{name} ની બાકી રકમ ₹0 છે. બાકી હોય ત્યારે જ રિમાઇન્ડર મોકલી શકાય.",
    enterAmtBanner: "રિમાઇન્ડર મોકલવા ₹0 થી વધુ રકમ દાખલ કરો.",
    zeroDueErr: "{name} ની બાકી ₹0 છે.",
    amtGtZeroErr: "રિમાઇન્ડર રકમ ₹0 થી વધુ હોવી જોઈએ.",
    sendFailedErr: "રિમાઇન્ડર મોકલવામાં નિષ્ફળ.",
    editFailedErr: "રિમાઇન્ડર સુધારીને મોકલવામાં નિષ્ફળ.",
    remindAmount: "રિમાઇન્ડર રકમ (₹)",
    enterAmount: "રકમ દાખલ કરો",
    remMsgEditable: "રિમાઇન્ડર સંદેશ (ફેરફાર કરી શકાય)",
    cancel: "રદ કરો",
    sendSave: "મોકલો અને સેવ કરો",
    editModalTitle: "રિમાઇન્ડર સુધારીને ફરી મોકલો",
    editModalSub: "ફરી મોકલતા પહેલા સંદેશ સુધારો.",
    customerLabel: "ગ્રાહક",
  },
  bn: {
    sentToday: "আজ পাঠানো হয়েছে",
    delivered: "পৌঁছেছে",
    pendingStat: "বাকি",
    reminderSingular: "রিমাইন্ডার পাঠানো হয়েছে",
    reminderPlural: "রিমাইন্ডার পাঠানো হয়েছে",
    newReminder: "নতুন রিমাইন্ডার",
    followUpQueue: "ফলো-আপ তালিকা",
    queueSub: "কথা দেওয়া তারিখ ও বাকি টাকা অনুযায়ী সাজানো",
    close: "বন্ধ করুন",
    startQueue: "তালিকা শুরু করুন",
    customerOf: "গ্রাহক {i} / {n}",
    promiseDue: "তারিখ এসেছে",
    followUp: "ফলো-আপ",
    watch: "নজরে রাখুন",
    regular: "নিয়মিত",
    skip: "এড়িয়ে যান",
    sendNext: "পাঠান ও পরেরটি",
    sendFinish: "পাঠান ও শেষ",
    loadingHistory: "ইতিহাস লোড হচ্ছে...",
    noReminders: "এখনও কোনো রিমাইন্ডার পাঠানো হয়নি",
    noRemindersSub: "উপর থেকে বা গ্রাহকের খাতা থেকে WhatsApp রিমাইন্ডার পাঠান।",
    dOverdue: "দিন বাকি",
    resend: "আবার পাঠান",
    editSend: "বদলে পাঠান",
    deleteLog: "রিমাইন্ডার মুছুন",
    unknown: "অজানা",
    whatsapp: "হোয়াটসঅ্যাপ",
    statusSent: "পাঠানো হয়েছে",
    statusDelivered: "পৌঁছেছে",
    statusRead: "পড়া হয়েছে",
    statusPending: "বাকি",
    newModalTitle: "নতুন WhatsApp রিমাইন্ডার",
    newModalSub: "পাঠানোর আগে গ্রাহক, ধরন ও বার্তা বেছে নিন।",
    selectCustomer: "গ্রাহক বেছে নিন",
    selectCustomerOpt: "-- গ্রাহক বেছে নিন --",
    pendingWord: "বাকি",
    zeroDueBanner: "{name}-এর বাকি ₹0। কেবল বাকি থাকলে তবেই পেমেন্ট রিমাইন্ডার পাঠানো যায়।",
    enterAmtBanner: "রিমাইন্ডার পাঠাতে ₹0-এর বেশি টাকা লিখুন।",
    zeroDueErr: "{name}-এর বাকি ₹0।",
    amtGtZeroErr: "রিমাইন্ডারের টাকা ₹0-এর বেশি হতে হবে।",
    sendFailedErr: "রিমাইন্ডার পাঠানো যায়নি।",
    editFailedErr: "রিমাইন্ডার বদলে পাঠানো যায়নি।",
    remindAmount: "রিমাইন্ডার টাকা (₹)",
    enterAmount: "টাকা লিখুন",
    remMsgEditable: "রিমাইন্ডার বার্তা (বদলানো যাবে)",
    cancel: "বাতিল",
    sendSave: "পাঠান ও সেভ করুন",
    editModalTitle: "বদলে আবার পাঠান",
    editModalSub: "আবার পাঠানোর আগে বার্তা পরিবর্তন করুন।",
    customerLabel: "গ্রাহক",
  },
  te: {
    sentToday: "ఈరోజు పంపినవి",
    delivered: "చేరినవి",
    pendingStat: "బాకీ",
    reminderSingular: "రిమైండర్ పంపబడింది",
    reminderPlural: "రిమైండర్లు పంపబడ్డాయి",
    newReminder: "కొత్త రిమైండర్",
    followUpQueue: "ఫాలో-అప్ వరుస",
    queueSub: "చెల్లింపు తేదీ మరియు బాకీ మొత్తం ప్రకారం",
    close: "మూసివేయండి",
    startQueue: "వరుస ప్రారంభించండి",
    customerOf: "కస్టమర్ {i} / {n}",
    promiseDue: "గడువు వచ్చింది",
    followUp: "ఫాలో-అప్",
    watch: "గమనించండి",
    regular: "క్రమం తప్పని",
    skip: "దాటవేయి",
    sendNext: "పంపి తదుపరి",
    sendFinish: "పంపి ముగించు",
    loadingHistory: "చరిత్ర లోడ్ అవుతోంది...",
    noReminders: "ఇంకా రిమైండర్లు పంపలేదు",
    noRemindersSub: "పై నుండి లేదా కస్టమర్ ఖాతా నుండి WhatsApp రిమైండర్ పంపండి.",
    dOverdue: "రోజులు దాటింది",
    resend: "మళ్ళీ పంపండి",
    editSend: "మార్చి పంపండి",
    deleteLog: "లాగ్ తొలగించు",
    unknown: "తెలియదు",
    whatsapp: "వాట్సాప్",
    statusSent: "పంపబడింది",
    statusDelivered: "చేరింది",
    statusRead: "చదివారు",
    statusPending: "బాకీ",
    newModalTitle: "కొత్త WhatsApp రిమైండర్",
    newModalSub: "పంపే ముందు కస్టమర్, శైలి & సందేశం ఎంచుకోండి.",
    selectCustomer: "కస్టమర్ ఎంచుకోండి",
    selectCustomerOpt: "-- కస్టమర్ ఎంచుకోండి --",
    pendingWord: "బాకీ",
    zeroDueBanner: "{name} బాకీ ₹0. బాకీ ఉన్నప్పుడు మాత్రమే రిమైండర్ పంపగలరు.",
    enterAmtBanner: "రిమైండర్ పంపడానికి ₹0 కంటే ఎక్కువ మొత్తం నమోదు చేయండి.",
    zeroDueErr: "{name} బాకీ ₹0.",
    amtGtZeroErr: "రిమైండర్ మొత్తం ₹0 కంటే ఎక్కువ ఉండాలి.",
    sendFailedErr: "రిమైండర్ పంపడం విఫలమైంది.",
    editFailedErr: "రిమైండర్ మార్చి పంపడం విఫలమైంది.",
    remindAmount: "రిమైండర్ మొత్తం (₹)",
    enterAmount: "మొత్తం నమోదు చేయండి",
    remMsgEditable: "రిమైండర్ సందేశం (మార్చవచ్చు)",
    cancel: "రద్దు చేయండి",
    sendSave: "పంపి సేవ్ చేయండి",
    editModalTitle: "రిమైండర్ మార్చి మళ్ళీ పంపండి",
    editModalSub: "మళ్ళీ పంపే ముందు సందేశాన్ని మార్చండి.",
    customerLabel: "కస్టమర్",
  },
  ta: {
    sentToday: "இன்று அனுப்பியது",
    delivered: "சென்றடைந்தது",
    pendingStat: "பாக்கி",
    reminderSingular: "நினைவூட்டல் அனுப்பப்பட்டது",
    reminderPlural: "நினைவூட்டல்கள் அனுப்பப்பட்டன",
    newReminder: "புதிய நினைவூட்டல்",
    followUpQueue: "தொடர் வரிசை",
    queueSub: "உறுதி தேதி & பாக்கித் தொகை அடிப்படையில்",
    close: "மூடு",
    startQueue: "வரிசையைத் தொடங்கு",
    customerOf: "வாடிக்கையாளர் {i} / {n}",
    promiseDue: "தேதி வந்தது",
    followUp: "தொடர்பு கொள்",
    watch: "கவனி",
    regular: "நம்பகமான",
    skip: "தவிர்",
    sendNext: "அனுப்பி அடுத்து",
    sendFinish: "அனுப்பி முடி",
    loadingHistory: "வரலாறு ஏற்றப்படுகிறது...",
    noReminders: "இன்னும் நினைவூட்டல் அனுப்பவில்லை",
    noRemindersSub: "மேலே இருந்து அல்லது வாடிக்கையாளர் கணக்கிலிருந்து WhatsApp நினைவூட்டல் அனுப்பவும்.",
    dOverdue: "நாட்கள் தாமதம்",
    resend: "மீண்டும் அனுப்பு",
    editSend: "மாற்றி அனுப்பு",
    deleteLog: "பதிவை நீக்கு",
    unknown: "தெரியாதவர்",
    whatsapp: "வாட்ஸ்அப்",
    statusSent: "அனுப்பியது",
    statusDelivered: "சென்றடைந்தது",
    statusRead: "படித்தது",
    statusPending: "பாக்கி",
    newModalTitle: "புதிய WhatsApp நினைவூட்டல்",
    newModalSub: "அனுப்பும் முன் வாடிக்கையாளர், நடை & செய்தியைத் தேர்ந்தெடுக்கவும்.",
    selectCustomer: "வாடிக்கையாளரைத் தேர்ந்தெடு",
    selectCustomerOpt: "-- வாடிக்கையாளரைத் தேர்ந்தெடு --",
    pendingWord: "பாக்கி",
    zeroDueBanner: "{name} பாக்கி ₹0. பாக்கி இருக்கும்போது மட்டுமே நினைவூட்டல் அனுப்ப முடியும்.",
    enterAmtBanner: "நினைவூட்டல் அனுப்ப ₹0 க்கு மேல் தொகையை உள்ளிடவும்.",
    zeroDueErr: "{name} பாக்கி ₹0.",
    amtGtZeroErr: "நினைவூட்டல் தொகை ₹0 க்கு மேல் இருக்க வேண்டும்.",
    sendFailedErr: "நினைவூட்டல் அனுப்ப முடியவில்லை.",
    editFailedErr: "நினைவூட்டலை மாற்றி அனுப்ப முடியவில்லை.",
    remindAmount: "நினைவூட்டல் தொகை (₹)",
    enterAmount: "தொகையை உள்ளிடவும்",
    remMsgEditable: "நினைவூட்டல் செய்தி (திருத்தலாம்)",
    cancel: "ரத்து",
    sendSave: "அனுப்பி சேமி",
    editModalTitle: "நினைவூட்டலைத் திருத்தி மீண்டும் அனுப்பு",
    editModalSub: "மீண்டும் அனுப்பும் முன் செய்தியைத் திருத்தவும்.",
    customerLabel: "வாடிக்கையாளர்",
  },
  kn: {
    sentToday: "ಇಂದು ಕಳುಹಿಸಿದ್ದು",
    delivered: "ತಲುಪಿದೆ",
    pendingStat: "ಬಾಕಿ",
    reminderSingular: "ರಿಮೈಂಡರ್ ಕಳುಹಿಸಲಾಗಿದೆ",
    reminderPlural: "ರಿಮೈಂಡರ್‌ಗಳು ಕಳುಹಿಸಲಾಗಿದೆ",
    newReminder: "ಹೊಸ ರಿಮೈಂಡರ್",
    followUpQueue: "ಫಾಲೋ-ಅಪ್ ಸಾಲು",
    queueSub: "ಮಾತಿನ ದಿನಾಂಕ ಮತ್ತು ಬಾಕಿ ಮೊತ್ತದ ಪ್ರಕಾರ",
    close: "ಮುಚ್ಚಿ",
    startQueue: "ಸಾಲು ಪ್ರಾರಂಭಿಸಿ",
    customerOf: "ಗ್ರಾಹಕ {i} / {n}",
    promiseDue: "ದಿನಾಂಕ ಬಂದಿದೆ",
    followUp: "ಫಾಲೋ-ಅಪ್",
    watch: "ಗಮನಿಸಿ",
    regular: "ನಿಯಮಿತ",
    skip: "ಬಿಡಿ",
    sendNext: "ಕಳುಹಿಸಿ ಮತ್ತು ಮುಂದೆ",
    sendFinish: "ಕಳುಹಿಸಿ ಮತ್ತು ಮುಗಿಸಿ",
    loadingHistory: "ಇತಿಹಾಸ ಲೋಡ್ ಆಗುತ್ತಿದೆ...",
    noReminders: "ಇನ್ನೂ ಯಾವುದೇ ರಿಮೈಂಡರ್ ಕಳುಹಿಸಿಲ್ಲ",
    noRemindersSub: "ಮೇಲಿನಿಂದ ಅಥವಾ ಗ್ರಾಹಕರ ಖಾತೆಯಿಂದ WhatsApp ರಿಮೈಂಡರ್ ಕಳುಹಿಸಿ.",
    dOverdue: "ದಿನ ಬಾಕಿ",
    resend: "ಮತ್ತೆ ಕಳುಹಿಸಿ",
    editSend: "ತಿದ್ದುಪಡಿ ಮಾಡಿ ಕಳುಹಿಸಿ",
    deleteLog: "ಲಾಗ್ ಅಳಿಸಿ",
    unknown: "ತಿಳಿದಿಲ್ಲ",
    whatsapp: "ವಾಟ್ಸಾಪ್",
    statusSent: "ಕಳುಹಿಸಲಾಗಿದೆ",
    statusDelivered: "ತಲುಪಿದೆ",
    statusRead: "ಓದಲಾಗಿದೆ",
    statusPending: "ಬಾಕಿ",
    newModalTitle: "ಹೊಸ WhatsApp ರಿಮೈಂಡರ್",
    newModalSub: "ಕಳುಹಿಸುವ ಮೊದಲು ಗ್ರಾಹಕರು, ಶೈಲಿ ಮತ್ತು ಸಂದೇಶ ಆಯ್ಕೆಮಾಡಿ.",
    selectCustomer: "ಗ್ರಾಹಕರನ್ನು ಆಯ್ಕೆಮಾಡಿ",
    selectCustomerOpt: "-- ಗ್ರಾಹಕರನ್ನು ಆಯ್ಕೆಮಾಡಿ --",
    pendingWord: "ಬಾಕಿ",
    zeroDueBanner: "{name} ಅವರ ಬಾಕಿ ₹0 ಇದೆ. ಬಾಕಿ ಇದ್ದಾಗ ಮಾತ್ರ ರಿಮೈಂಡರ್ ಕಳುಹಿಸಬಹುದು.",
    enterAmtBanner: "ರಿಮೈಂಡರ್ ಕಳುಹಿಸಲು ₹0 ಕ್ಕಿಂತ ಹೆಚ್ಚಿನ ಮೊತ್ತ ನಮೂದಿಸಿ.",
    zeroDueErr: "{name} ಬಾಕಿ ₹0.",
    amtGtZeroErr: "ರಿಮೈಂಡರ್ ಮೊತ್ತ ₹0 ಕ್ಕಿಂತ ಹೆಚ್ಚಿರಬೇಕು.",
    sendFailedErr: "ರಿಮೈಂಡರ್ ಕಳುಹಿಸಲು ವಿಫಲವಾಗಿದೆ.",
    editFailedErr: "ರಿಮೈಂಡರ್ ತಿದ್ದುಪಡಿ ಮಾಡಿ ಕಳುಹಿಸಲು ವಿಫಲವಾಗಿದೆ.",
    remindAmount: "ರಿಮೈಂಡರ್ ಮೊತ್ತ (₹)",
    enterAmount: "ಮೊತ್ತ ನಮೂದಿಸಿ",
    remMsgEditable: "ರಿಮೈಂಡರ್ ಸಂದೇಶ (ತಿದ್ದುಪಡಿ ಮಾಡಬಹುದು)",
    cancel: "ರದ್ದು",
    sendSave: "ಕಳುಹಿಸಿ ಮತ್ತು ಉಳಿಸಿ",
    editModalTitle: "ತಿದ್ದುಪಡಿ ಮಾಡಿ ಮತ್ತೆ ಕಳುಹಿಸಿ",
    editModalSub: "ಮತ್ತೆ ಕಳುಹಿಸುವ ಮೊದಲು ಸಂದೇಶವನ್ನು ಬದಲಾಯಿಸಿ.",
    customerLabel: "ಗ್ರಾಹಕ",
  },
  pa: {
    sentToday: "ਅੱਜ ਭੇਜੇ",
    delivered: "ਪਹੁੰਚੇ",
    pendingStat: "ਬਕਾਇਆ",
    reminderSingular: "ਰਿਮਾਈਂਡਰ ਭੇਜਿਆ ਗਿਆ",
    reminderPlural: "ਰਿਮਾਈਂਡਰ ਭੇਜੇ ਗਏ",
    newReminder: "ਨਵਾਂ ਰਿਮਾਈਂਡਰ",
    followUpQueue: "ਫਾਲੋ-ਅੱਪ ਲਾਈਨ",
    queueSub: "ਵਾਅਦੇ ਦੀ ਤਾਰੀਖ਼ ਤੇ ਬਕਾਇਆ ਰਕਮ ਅਨੁਸਾਰ",
    close: "ਬੰਦ ਕਰੋ",
    startQueue: "ਲਾਈਨ ਸ਼ੁਰੂ ਕਰੋ",
    customerOf: "ਗਾਹਕ {i} / {n}",
    promiseDue: "ਵਾਅਦੇ ਦਾ ਦਿਨ",
    followUp: "ਫਾਲੋ-ਅੱਪ",
    watch: "ਧਿਆਨ ਦਿਓ",
    regular: "ਨਿਯਮਤ",
    skip: "ਛੱਡੋ",
    sendNext: "ਭੇਜੋ ਤੇ ਅਗਲਾ",
    sendFinish: "ਭੇਜੋ ਤੇ ਮੁਕਾਓ",
    loadingHistory: "ਇਤਿਹਾਸ ਲੋਡ ਹੋ ਰਿਹਾ ਹੈ...",
    noReminders: "ਅਜੇ ਕੋਈ ਰਿਮਾਈਂਡਰ ਨਹੀਂ ਭੇਜਿਆ",
    noRemindersSub: "ਉੱਪਰੋਂ ਜਾਂ ਗਾਹਕ ਖਾਤੇ ਤੋਂ WhatsApp ਰਿਮਾਈਂਡਰ ਭੇਜੋ।",
    dOverdue: "ਦਿਨ ਬਕਾਇਆ",
    resend: "ਮੁੜ ਭੇਜੋ",
    editSend: "ਬਦਲ ਕੇ ਭੇਜੋ",
    deleteLog: "ਲੌਗ ਹਟਾਓ",
    unknown: "ਅਣਜਾਣ",
    whatsapp: "ਵਟਸਐਪ",
    statusSent: "ਭੇਜਿਆ",
    statusDelivered: "ਪਹੁੰਚਿਆ",
    statusRead: "ਪੜ੍ਹਿਆ",
    statusPending: "ਬਕਾਇਆ",
    newModalTitle: "ਨਵਾਂ WhatsApp ਰਿਮਾਈਂਡਰ",
    newModalSub: "ਭੇਜਣ ਤੋਂ ਪਹਿਲਾਂ ਗਾਹਕ, ਅੰਦਾਜ਼ ਤੇ ਸੁਨੇਹਾ ਚੁਣੋ।",
    selectCustomer: "ਗਾਹਕ ਚੁਣੋ",
    selectCustomerOpt: "-- ਗਾਹਕ ਚੁਣੋ --",
    pendingWord: "ਬਕਾਇਆ",
    zeroDueBanner: "{name} ਦਾ ਬਕਾਇਆ ₹0 ਹੈ। ਰਿਮਾਈਂਡਰ ਸਿਰਫ਼ ਬਕਾਇਆ ਹੋਣ ਤੇ ਹੀ ਭੇਜਿਆ ਜਾ ਸਕਦਾ ਹੈ।",
    enterAmtBanner: "ਰਿਮਾਈਂਡਰ ਭੇਜਣ ਲਈ ₹0 ਤੋਂ ਵੱਧ ਰਕਮ ਲਿਖੋ।",
    zeroDueErr: "{name} ਦਾ ਬਕਾਇਆ ₹0 ਹੈ।",
    amtGtZeroErr: "ਰਿਮਾਈਂਡਰ ਰਕਮ ₹0 ਤੋਂ ਵੱਧ ਹੋਣੀ ਚਾਹੀਦੀ ਹੈ।",
    sendFailedErr: "ਰਿਮਾਈਂਡਰ ਭੇਜਣ ਵਿੱਚ ਗਲਤੀ ਆਈ।",
    editFailedErr: "ਰਿਮਾਈਂਡਰ ਬਦਲ ਕੇ ਭੇਜਣ ਵਿੱਚ ਗਲਤੀ ਆਈ।",
    remindAmount: "ਰਿਮਾਈਂਡਰ ਰਕਮ (₹)",
    enterAmount: "ਰਕਮ ਲਿਖੋ",
    remMsgEditable: "ਰਿਮਾਈਂਡਰ ਸੁਨੇਹਾ (ਬਦਲ ਸਕਦੇ ਹੋ)",
    cancel: "ਰੱਦ ਕਰੋ",
    sendSave: "ਭੇਜੋ ਤੇ ਸੇਵ ਕਰੋ",
    editModalTitle: "ਬਦਲ ਕੇ ਮੁੜ ਭੇਜੋ",
    editModalSub: "ਮੁੜ ਭੇਜਣ ਤੋਂ ਪਹਿਲਾਂ ਸੁਨੇਹਾ ਬਦਲੋ।",
    customerLabel: "ਗਾਹਕ",
  },
  ml: {
    sentToday: "ഇന്ന് അയച്ചത്",
    delivered: "എത്തിയത്",
    pendingStat: "ബാക്കി",
    reminderSingular: "റിമൈൻഡർ അയച്ചു",
    reminderPlural: "റിമൈൻഡറുകൾ അയച്ചു",
    newReminder: "പുതിയ റിമൈൻഡർ",
    followUpQueue: "ഫോളോ-അപ്പ് നിര",
    queueSub: "വാഗ്ദാന തീയതിയും ബാക്കി തുകയും അനുസരിച്ച്",
    close: "അടയ്ക്കുക",
    startQueue: "നിര തുടങ്ങുക",
    customerOf: "ഉപഭോക്താവ് {i} / {n}",
    promiseDue: "തീയതി എത്തി",
    followUp: "ഫോളോ-അപ്പ്",
    watch: "ശ്രദ്ധിക്കുക",
    regular: "കൃത്യമായ",
    skip: "ഒഴിവാക്കുക",
    sendNext: "അയച്ച് അടുത്തത്",
    sendFinish: "അയച്ച് പൂർത്തിയാക്കുക",
    loadingHistory: "ചരിത്രം ലോഡ് ചെയ്യുന്നു...",
    noReminders: "ഇതുവരെ റിമൈൻഡറുകൾ അയച്ചിട്ടില്ല",
    noRemindersSub: "മുകളിൽ നിന്നോ ഉപഭോക്തൃ അക്കൗണ്ടിൽ നിന്നോ WhatsApp റിമൈൻഡർ അയയ്ക്കുക.",
    dOverdue: "ദിവസം വൈകി",
    resend: "വീണ്ടും അയയ്ക്കുക",
    editSend: "തിരുത്തി അയയ്ക്കുക",
    deleteLog: "ലോഗ് മായ്ക്കുക",
    unknown: "അജ്ഞാതം",
    whatsapp: "വാട്ട്സ്ആപ്പ്",
    statusSent: "അയച്ചു",
    statusDelivered: "എത്തി",
    statusRead: "വായിച്ചു",
    statusPending: "ബാക്കി",
    newModalTitle: "പുതിയ WhatsApp റിമൈൻഡർ",
    newModalSub: "അയയ്ക്കുന്നതിന് മുമ്പ് ഉപഭോക്താവും ശൈലിയും സന്ദേശവും തിരഞ്ഞെടുക്കുക.",
    selectCustomer: "ഉപഭോക്താവിനെ തിരഞ്ഞെടുക്കുക",
    selectCustomerOpt: "-- ഉപഭോക്താവിനെ തിരഞ്ഞെടുക്കുക --",
    pendingWord: "ബാക്കി",
    zeroDueBanner: "{name}-ന് ₹0 ബാക്കിയാണ്. ബാക്കിയുണ്ടെങ്കിൽ മാത്രമേ റിമൈൻഡർ അയയ്ക്കാനാകൂ.",
    enterAmtBanner: "റിമൈൻഡർ അയയ്ക്കാൻ ₹0-നേക്കാൾ കൂടുതൽ തുക നൽകുക.",
    zeroDueErr: "{name}-ന് ₹0 ബാക്കിയാണ്.",
    amtGtZeroErr: "റിമൈൻഡർ തുക ₹0-നേക്കാൾ കൂടുതലായിരിക്കണം.",
    sendFailedErr: "റിമൈൻഡർ അയയ്ക്കാനായില്ല.",
    editFailedErr: "റിമൈൻഡർ തിരുത്തി അയയ്ക്കാനായില്ല.",
    remindAmount: "റിമൈൻഡർ തുക (₹)",
    enterAmount: "തുക നൽകുക",
    remMsgEditable: "റിമൈൻഡർ സന്ദേശം (തിരുത്താം)",
    cancel: "റദ്ദാക്കുക",
    sendSave: "അയച്ച് സേവ് ചെയ്യുക",
    editModalTitle: "തിരുത്തി വീണ്ടും അയയ്ക്കുക",
    editModalSub: "വീണ്ടും അയയ്ക്കുന്നതിന് മുമ്പ് സന്ദേശം മാറ്റുക.",
    customerLabel: "ഉപഭോക്താവ്",
  },
  bho: {
    sentToday: "आज भेजल गइल",
    delivered: "पहुंच गइल",
    pendingStat: "बाकी",
    reminderSingular: "रिमाइंडर भेजल गइल",
    reminderPlural: "रिमाइंडर भेजल गइल",
    newReminder: "नया रिमाइंडर",
    followUpQueue: "फॉलो-अप लाइन",
    queueSub: "वादा तारीख आ बाकी पइसा के हिसाब से",
    close: "बंद करीं",
    startQueue: "लाइन शुरू करीं",
    customerOf: "ग्राहक {i} / {n}",
    promiseDue: "वादा तारीख आइल",
    followUp: "फॉलो-अप",
    watch: "ध्यान दीं",
    regular: "नियमित",
    skip: "छोड़ीं",
    sendNext: "भेजीं आ अगिला",
    sendFinish: "भेजीं आ पूरा करीं",
    loadingHistory: "रिकॉर्ड खुल रहल बा...",
    noReminders: "अभिन कवनो रिमाइंडर नइखे भेजल गइल",
    noRemindersSub: "ऊपर से चाहे ग्राहक खाता से WhatsApp रिमाइंडर भेजीं।",
    dOverdue: "दिन बाकी",
    resend: "फेर भेजीं",
    editSend: "बदल के भेजीं",
    deleteLog: "रिमाइंडर हटाईं",
    unknown: "अज्ञात",
    whatsapp: "व्हाट्सऐप",
    statusSent: "भेजल",
    statusDelivered: "पहुंचल",
    statusRead: "पढ़ल",
    statusPending: "बाकी",
    newModalTitle: "नया WhatsApp रिमाइंडर",
    newModalSub: "भेजे से पहिले ग्राहक, तरीका आ संदेश चुनीं।",
    selectCustomer: "ग्राहक चुनीं",
    selectCustomerOpt: "-- ग्राहक चुनीं --",
    pendingWord: "बाकी",
    zeroDueBanner: "{name} के बाकी ₹0 बा। बाकी रहला पर ही रिमाइंडर भेजल जा सकेला।",
    enterAmtBanner: "रिमाइंडर भेजे खातिर ₹0 से बेसी पइसा लिखीं।",
    zeroDueErr: "{name} के बाकी ₹0 बा।",
    amtGtZeroErr: "रिमाइंडर पइसा ₹0 से बेसी होखे के चाहीं।",
    sendFailedErr: "रिमाइंडर भेजे में दिक्कत आइल।",
    editFailedErr: "रिमाइंडर बदल के भेजे में दिक्कत आइल।",
    remindAmount: "रिमाइंडर पइसा (₹)",
    enterAmount: "पइसा लिखीं",
    remMsgEditable: "रिमाइंडर संदेश (बदल सकेनी)",
    cancel: "रद्द करीं",
    sendSave: "भेजीं आ सेव करीं",
    editModalTitle: "संदेश बदल के फेर भेजीं",
    editModalSub: "फेर भेजे से पहिले संदेश ठीक कर लीं।",
    customerLabel: "ग्राहक",
  },
  or: {
    sentToday: "ଆଜି ପଠାଯାଇଛି",
    delivered: "ପହଞ୍ଚିଛି",
    pendingStat: "ବାକି",
    reminderSingular: "ରିମାଇଣ୍ଡର ପଠାଯାଇଛି",
    reminderPlural: "ରିମାଇଣ୍ଡର ପଠାଯାଇଛି",
    newReminder: "ନୂଆ ରିମାଇଣ୍ଡର",
    followUpQueue: "ଫଲୋ-ଅପ୍ ତାଲିକା",
    queueSub: "କଥା ଦେଇଥିବା ତାରିଖ ଓ ବାକି ଟଙ୍କା ଅନୁଯାୟୀ",
    close: "ବନ୍ଦ କରନ୍ତୁ",
    startQueue: "ତାଲିକା ଆରମ୍ଭ କରନ୍ତୁ",
    customerOf: "ଗ୍ରାହକ {i} / {n}",
    promiseDue: "ତାରିଖ ଆସିଲା",
    followUp: "ଫଲୋ-ଅପ୍",
    watch: "ଧ୍ୟାନ ଦିଅନ୍ତୁ",
    regular: "ନିୟମିତ",
    skip: "ଛାଡ଼ନ୍ତୁ",
    sendNext: "ପଠାନ୍ତୁ ଓ ପରବର୍ତ୍ତୀ",
    sendFinish: "ପଠାନ୍ତୁ ଓ ଶେଷ",
    loadingHistory: "ଇତିହାସ ଲୋଡ୍ ହେଉଛି...",
    noReminders: "ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ରିମାଇଣ୍ଡର ପଠାଯାଇନାହିଁ",
    noRemindersSub: "ଉପରୁ କିମ୍ବା ଗ୍ରାହକ ଖାତାରୁ WhatsApp ରିମାଇଣ୍ଡର ପଠାନ୍ତୁ।",
    dOverdue: "ଦିନ ବାକି",
    resend: "ପୁଣି ପଠାନ୍ତୁ",
    editSend: "ବଦଳାଇ ପଠାନ୍ତୁ",
    deleteLog: "ଲଗ୍ ହଟାନ୍ତୁ",
    unknown: "ଅଜଣା",
    whatsapp: "ହ୍ୱାଟ୍ସଆପ୍",
    statusSent: "ପଠାଯାଇଛି",
    statusDelivered: "ପହଞ୍ଚିଛି",
    statusRead: "ପଢ଼ାଯାଇଛି",
    statusPending: "ବାକି",
    newModalTitle: "ନୂଆ WhatsApp ରିମାଇଣ୍ଡର",
    newModalSub: "ପଠାଇବା ପୂର୍ବରୁ ଗ୍ରାହକ, ଶୈଳୀ ଓ ବାର୍ତ୍ତା ବାଛନ୍ତୁ।",
    selectCustomer: "ଗ୍ରାହକ ବାଛନ୍ତୁ",
    selectCustomerOpt: "-- ଗ୍ରାହକ ବାଛନ୍ତୁ --",
    pendingWord: "ବାକି",
    zeroDueBanner: "{name} ଙ୍କ ବାକି ₹0 ଅଛି। ବାକି ଥିଲେ ହିଁ ରିମାଇଣ୍ଡର ପଠାଯାଇପାରିବ।",
    enterAmtBanner: "ରିମାଇଣ୍ଡର ପଠାଇବାକୁ ₹0 ରୁ ଅଧିକ ଟଙ୍କା ଲେଖନ୍ତୁ।",
    zeroDueErr: "{name} ଙ୍କ ବାକି ₹0।",
    amtGtZeroErr: "ରିମାଇଣ୍ଡର ଟଙ୍କା ₹0 ରୁ ଅଧିକ ହେବା ଉଚିତ।",
    sendFailedErr: "ରିମାଇଣ୍ଡର ପଠାଇବା ବିଫଳ ହେଲା।",
    editFailedErr: "ରିମାଇଣ୍ଡର ବଦଳାଇ ପଠାଇବା ବିଫଳ ହେଲା।",
    remindAmount: "ରିମାଇଣ୍ଡର ଟଙ୍କା (₹)",
    enterAmount: "ଟଙ୍କା ଲେଖନ୍ତୁ",
    remMsgEditable: "ରିମାଇଣ୍ଡର ବାର୍ତ୍ତା (ବଦଳାଇ ପାରିବେ)",
    cancel: "ବାତିଲ୍",
    sendSave: "ପଠାନ୍ତୁ ଓ ସେଭ୍ କରନ୍ତୁ",
    editModalTitle: "ବଦଳାଇ ପୁଣି ପଠାନ୍ତୁ",
    editModalSub: "ପୁଣି ପଠାଇବା ପୂର୍ବରୁ ବାର୍ତ୍ତା ବଦଳାନ୍ତୁ।",
    customerLabel: "ଗ୍ରାହକ",
  },
};

function StatusIcon({ status }) {
  if (status === "delivered") return <CheckCheck size={13} className="text-blue-400" />;
  if (status === "read") return <CheckCheck size={13} className="text-emerald-500" />;
  if (status === "sent") return <Check size={13} className="text-slate-400" />;
  return <Clock size={13} className="text-slate-500" />;
}

function ReminderCard({ r, i, onEdit, onRefresh, onDelete, copy }) {
  const statusDot = {
    delivered: "bg-blue-500",
    read: "bg-emerald-500",
    sent: "bg-slate-400",
    pending: "bg-slate-500",
  };
  const statusLabelMap = {
    delivered: copy.statusDelivered,
    read: copy.statusRead,
    sent: copy.statusSent,
    pending: copy.statusPending,
  };

  const handleResend = async () => {
    try {
      if (r.customerId) {
        const response = await apiClient.sendReminder(r.customerId, r.entryId, r.tone || "friendly", r.message);
        if (response.success && response.data && response.data.whatsappLink) {
          window.open(response.data.whatsappLink, '_blank');
          if (onRefresh) onRefresh();
        }
      }
    } catch (err) {
      console.warn("Could not resend live reminder.");
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: i * 0.05 }}
      className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200/80 dark:border-slate-800 overflow-hidden mb-3"
    >
      <div className="p-4">
        <div className="flex items-start gap-3">
          <Avatar initials={r.avatar} size="sm" />
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between mb-1">
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{r.customer}</p>
              <div className="flex items-center gap-1.5">
                <span className={`w-1.5 h-1.5 rounded-full ${statusDot[r.status] || "bg-slate-400"}`} />
                <StatusIcon status={r.status} />
                <span className="text-[10px] text-slate-400 dark:text-slate-500 font-semibold">{statusLabelMap[r.status] || r.status}</span>
              </div>
            </div>
            <div className="flex items-center gap-2 mb-2">
              <span className="text-xs font-bold tabular-nums text-red-600">₹{r.amount.toLocaleString("en-IN")}</span>
              <span className="text-[10px] text-slate-300 dark:text-slate-700">•</span>
              <span className="text-[10px] text-rose-500 dark:text-rose-400 font-medium tabular-nums">{r.daysOverdue} {copy.dOverdue}</span>
              <span className="text-[10px] text-slate-300 dark:text-slate-700">•</span>
              <div className="flex items-center gap-1">
                <MessageCircle size={9} className="text-emerald-500 dark:text-emerald-400" />
                <span className="text-[10px] text-slate-400 dark:text-slate-500">{r.channel === "WhatsApp" ? copy.whatsapp : r.channel}</span>
              </div>
            </div>

            {/* WhatsApp-style bubble */}
            <div className="bg-green-50/50 dark:bg-emerald-950/20 rounded-2xl rounded-tl-sm p-3 mb-2 border border-green-50/30 dark:border-emerald-900/10">
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">{r.message}</p>
              <div className="flex items-center justify-end gap-1 mt-1">
                <span className="text-[9px] text-slate-400 dark:text-slate-500">{r.sentAt}</span>
                <StatusIcon status={r.status} />
              </div>
            </div>

            <div className="flex gap-2">
              <button 
                onClick={handleResend} 
                className="flex-[2] py-2 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer transition-colors outline-none"
              >
                <img src="/whatsapp-logo.webp" alt="WhatsApp" className="w-3.5 h-3.5 object-contain" /> {r.resendLabel || copy.resend}
              </button>
              <button 
                onClick={() => onEdit(r)} 
                className="flex-[2] py-2 text-[11px] font-bold text-[#1D4ED8] bg-blue-50 hover:bg-blue-100 rounded-xl flex items-center justify-center gap-1 cursor-pointer transition-colors outline-none"
              >
                <Edit3 size={11} /> {r.editSendLabel || copy.editSend}
              </button>
              <button 
                onClick={() => onDelete(r.id)} 
                className="flex-[0.6] py-2 text-[11px] font-bold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-900/40 rounded-xl flex items-center justify-center cursor-pointer transition-colors border-0 outline-none"
                title={copy.deleteLog}
              >
                <Trash2 size={12} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

export default function RemindersPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { t, lang: appLang } = useT();
  const [reminders, setReminders] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);

  const activeLang = normalizeLangCode(appLang || user?.language || "en");
  const rc = REMINDERS_COPY[activeLang] || REMINDERS_COPY.en;

  // Manual Creation States
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedCust, setSelectedCust] = useState(null);
  const [custBalance, setCustBalance] = useState(0);
  const [createTone, setCreateTone] = useState("polite");
  const createLang = activeLang;
  const [createMsg, setCreateMsg] = useState("");
  const [createError, setCreateError] = useState("");

  // Follow-Up Queue Stepper
  const [queueOpen, setQueueOpen] = useState(false);
  const [queueIndex, setQueueIndex] = useState(0);
  const queueLang = activeLang;
  const [queueTone, setQueueTone] = useState("polite");
  const [queueDraft, setQueueDraft] = useState("");

  // Manual Editing States
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editingReminder, setEditingReminder] = useState(null);
  const [editMsg, setEditMsg] = useState("");
  const [editError, setEditError] = useState("");

  const selectedCustHasDue = Boolean(
    selectedCust && Number(selectedCust.totalOwed || 0) > 0 && Number(custBalance || 0) > 0
  );

  async function loadReminders() {
    try {
      const response = await apiClient.getReminders();
      const items = response.data && response.data.items ? response.data.items : null;
      if (response.success && items) {
        const mapped = items.map(r => {
          const customerName = r.customerId ? r.customerId.name : rc.unknown;
          const initials = customerName.split(' ').filter(Boolean).map(n => n[0]).join('').toUpperCase().substring(0, 2);
          return {
            id: r._id,
            customerId: r.customerId ? r.customerId._id : null,
            entryId: r.entryId ? r.entryId._id : null,
            customer: customerName,
            avatar: initials,
            amount: r.snapshot && r.snapshot.amount !== null ? r.snapshot.amount : (r.customerId ? (r.customerId.totalOwed || 0) : 0),
            message: r.message,
            channel: r.channel || 'WhatsApp',
            sentAt: new Date(r.sentAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }),
            status: r.status || 'sent',
            tone: r.tone || 'friendly',
            daysOverdue: r.customerId && r.customerId.riskScore === 'high' ? 12 : 2
          };
        });
        setReminders(mapped);
      }
    } catch (err) {
      console.warn("Could not fetch sent reminders.");
    } finally {
      setLoading(false);
    }
  }

  async function loadCustomers() {
    try {
      const response = await apiClient.getCustomers();
      if (response.success && response.data) {
        const list = Array.isArray(response.data) ? response.data : (response.data.items || []);
        setCustomers(list.filter(c => c.isActive !== false));
      }
    } catch (err) {
      console.warn("Could not load customers for dropdown");
    }
  }

  useEffect(() => {
    if (authLoading || !user) return;
    loadReminders();
    loadCustomers();
  }, [authLoading, user?.id, user?._id]);

  // Smart Template Generator (12 Indian Languages)
  const generatePresetMessage = (customerName, amount, tone, lang = createLang) => {
    const shopName = user?.shopName || "Srutik Store";
    return getMultilingualReminder(lang, customerName, amount, shopName, tone);
  };

  // Prioritize Follow-Up Queue: promiseDate <= today, then risk score, then balance
  const todayIso = toISTDateKey(new Date());
  const riskWeight = { high: 3, medium: 2, low: 1 };
  const followUpQueue = [...customers]
    .filter((c) => Number(c.totalOwed || 0) > 0)
    .sort((a, b) => {
      const aProm = a.promiseDate && a.promiseDate <= todayIso ? 1 : 0;
      const bProm = b.promiseDate && b.promiseDate <= todayIso ? 1 : 0;
      if (aProm !== bProm) return bProm - aProm;
      const rDiff = (riskWeight[b.riskScore] || 1) - (riskWeight[a.riskScore] || 1);
      if (rDiff !== 0) return rDiff;
      return Number(b.totalOwed || 0) - Number(a.totalOwed || 0);
    });

  const activeQueueCust = followUpQueue[queueIndex] || null;

  useEffect(() => {
    if (queueOpen && activeQueueCust) {
      setQueueDraft(
        getMultilingualReminder(
          queueLang,
          activeQueueCust.name,
          activeQueueCust.totalOwed || 0,
          user?.shopName || "Srutik Store",
          queueTone
        )
      );
    }
  }, [queueOpen, queueIndex, queueLang, queueTone, activeQueueCust?._id, user?.shopName]);

  const handleQueueSendNext = async () => {
    if (!activeQueueCust) return;
    try {
      const res = await apiClient.sendReminder(activeQueueCust._id, null, queueTone, queueDraft, queueLang);
      if (res?.data?.whatsappLink) {
        window.open(res.data.whatsappLink, "_blank");
      }
      loadReminders();
    } catch {
      // continue stepping even if offline
    }
    if (queueIndex + 1 < followUpQueue.length) {
      setQueueIndex((i) => i + 1);
    } else {
      setQueueOpen(false);
      setQueueIndex(0);
    }
  };

  const handleSelectCustomer = (custId) => {
    setCreateError("");
    const cust = customers.find(c => c._id === custId);
    if (cust) {
      setSelectedCust(cust);
      setCustBalance(cust.totalOwed || 0);
      const initialMsg = generatePresetMessage(cust.name, cust.totalOwed || 0, createTone, createLang);
      setCreateMsg(initialMsg);
    } else {
      setSelectedCust(null);
      setCustBalance(0);
      setCreateMsg("");
    }
  };

  const handleToneChange = (tone) => {
    setCreateTone(tone);
    if (selectedCust) {
      setCreateMsg(generatePresetMessage(selectedCust.name, custBalance, tone, createLang));
    }
  };

  const handleCustomBalanceChange = (val) => {
    setCreateError("");
    const amountNum = parseFloat(val) || 0;
    setCustBalance(amountNum);
    if (selectedCust) {
      setCreateMsg(generatePresetMessage(selectedCust.name, amountNum, createTone, createLang));
    }
  };

  const handleCreateSubmit = async () => {
    if (!selectedCust) return;
    if (!selectedCustHasDue) {
      setCreateError(
        Number(selectedCust.totalOwed || 0) <= 0
          ? rc.zeroDueErr.replace("{name}", selectedCust.name)
          : rc.amtGtZeroErr
      );
      return;
    }
    setCreateError("");
    try {
      const response = await apiClient.sendReminder(selectedCust._id, null, createTone, createMsg, createLang);
      if (response.success && response.data) {
        if (response.data.whatsappLink) {
          window.open(response.data.whatsappLink, '_blank');
        }
        setIsCreateOpen(false);
        setSelectedCust(null);
        setCustBalance(0);
        setCreateMsg("");
        setCreateError("");
        loadReminders();
      }
    } catch (err) {
      setCreateError(err?.message || rc.sendFailedErr);
    }
  };

  const handleEditClick = (reminder) => {
    setEditingReminder(reminder);
    setEditMsg(reminder.message);
    setEditError("");
    setIsEditOpen(true);
  };

  const handleEditSubmit = async () => {
    if (!editingReminder) return;
    setEditError("");
    try {
      const response = await apiClient.sendReminder(
        editingReminder.customerId,
        editingReminder.entryId,
        editingReminder.tone,
        editMsg
      );
      if (response.success && response.data) {
        if (response.data.whatsappLink) {
          window.open(response.data.whatsappLink, '_blank');
        }
        setIsEditOpen(false);
        setEditingReminder(null);
        setEditMsg("");
        setEditError("");
        // Reload history
        loadReminders();
      }
    } catch (err) {
      setEditError(err?.message || rc.editFailedErr);
    }
  };

  const handleDeleteReminder = async (reminderId) => {
    try {
      const response = await apiClient.deleteReminder(reminderId);
      if (response.success) {
        loadReminders();
      }
    } catch (err) {
      console.error("Failed to delete reminder:", err.message);
    }
  };

  const stats = [
    { label: rc.sentToday, value: reminders.length, icon: Send, color: "text-blue-500 bg-blue-50 dark:bg-blue-950/30" },
    { label: rc.delivered, value: reminders.filter(r=>r.status==="delivered").length, icon: CheckCheck, color: "text-emerald-500 bg-emerald-50 dark:bg-emerald-950/30" },
    { label: rc.pendingStat, value: reminders.filter(r=>r.status==="pending").length, icon: Clock, color: "text-slate-600 bg-slate-100" },
  ];

  return (
    <div className="min-h-screen bg-[#F6F8FB] dark:bg-[#0D1117] pb-28 lg:pb-12 relative transition-colors duration-200">
      <FloatingBlobs />
      <div className="relative z-10 px-4 lg:px-8 pt-8 lg:pt-10 pb-4 max-w-4xl mx-auto">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight font-display">{t("remindersTitle", "Payment Reminders")}</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">{reminders.length} {reminders.length !== 1 ? rc.reminderPlural : rc.reminderSingular}</p>
          </div>
          <motion.button 
            whileTap={{ scale: 0.95 }}
            onClick={() => {
              setCreateError("");
              setIsCreateOpen(true);
            }}
            className="flex items-center gap-1.5 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-sm cursor-pointer border-0 outline-none"
          >
            <Plus size={14} /> {rc.newReminder}
          </motion.button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-3 mb-5">
          {stats.map(({ label, value, icon: Icon, color }) => (
            <div key={label} className="bg-white dark:bg-slate-900 rounded-2xl p-3.5 border border-slate-200 dark:border-slate-800 text-center">
              <div className={`w-8 h-8 rounded-xl ${color} flex items-center justify-center mx-auto mb-1.5`}>
                <Icon size={15} />
              </div>
              <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">{value}</p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 font-bold tracking-normal">{label}</p>
            </div>
          ))}
        </div>

        {/* Follow-Up Queue Stepper Launch Card */}
        {followUpQueue.length > 0 && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 mb-5 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 flex items-center justify-center shrink-0">
                  <ListChecks size={18} />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    {rc.followUpQueue} ({followUpQueue.length})
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {rc.queueSub}
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setQueueIndex(0);
                  setQueueOpen((v) => !v);
                }}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer shrink-0"
              >
                {queueOpen ? rc.close : rc.startQueue}
              </button>
            </div>

            {queueOpen && activeQueueCust && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[10px] font-bold tracking-normal text-slate-400">
                      {rc.customerOf.replace("{i}", queueIndex + 1).replace("{n}", followUpQueue.length)}
                      {activeQueueCust.promiseDate && activeQueueCust.promiseDate <= todayIso ? ` · ${rc.promiseDue}` : ""}
                    </p>
                    <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                      {activeQueueCust.name}: ₹{Number(activeQueueCust.totalOwed || 0).toLocaleString("en-IN")}
                    </p>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                    {activeQueueCust.riskScore === "high" ? rc.followUp : activeQueueCust.riskScore === "medium" ? rc.watch : rc.regular}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {TEMPLATE_TONES.map((tn) => (
                    <button
                      key={tn.id}
                      type="button"
                      onClick={() => setQueueTone(tn.id)}
                      className={`py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                        queueTone === tn.id
                          ? "bg-slate-900 text-white border-transparent"
                          : "bg-[#F6F8FB] text-slate-600 border-slate-200"
                      }`}
                    >
                      {tn.id === "polite" ? t("tonePolite", "Polite") : tn.id === "firm" ? t("toneFirm", "Firm") : t("toneFriendly", tn.label)}
                    </button>
                  ))}
                </div>

                <textarea
                  rows={4}
                  value={queueDraft}
                  onChange={(e) => setQueueDraft(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F6F8FB] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-100 resize-none focus:outline-none focus:border-[#1D4ED8]"
                />

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (queueIndex + 1 < followUpQueue.length) setQueueIndex((i) => i + 1);
                      else setQueueOpen(false);
                    }}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-500 flex items-center gap-1 cursor-pointer"
                  >
                    <SkipForward size={13} /> {rc.skip}
                  </button>
                  <button
                    type="button"
                    onClick={handleQueueSendNext}
                    className="flex-1 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <img src="/whatsapp-logo.webp" alt="WhatsApp" className="w-3.5 h-3.5 object-contain" />
                    {queueIndex + 1 < followUpQueue.length ? rc.sendNext : rc.sendFinish}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Reminder list with zero-state checker */}
        {loading ? (
          <div className="text-center py-16">
            <Clock size={28} className="mx-auto mb-3 animate-spin text-slate-400" />
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">{rc.loadingHistory}</p>
          </div>
        ) : reminders.length === 0 ? (
          <div className="text-center py-16 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 mb-5">
            <Bell size={32} className="mx-auto mb-3 opacity-30 text-slate-400" />
            <p className="text-xs font-bold text-slate-700 dark:text-slate-200">{rc.noReminders}</p>
            <p className="text-[11px] text-slate-500 mt-1 max-w-[220px] mx-auto leading-relaxed">{rc.noRemindersSub}</p>
          </div>
        ) : (
          reminders.map((r, i) => (
            <ReminderCard 
              key={r.id || i} 
              r={r} 
              i={i} 
              onEdit={handleEditClick} 
              onRefresh={loadReminders} 
              onDelete={handleDeleteReminder}
              copy={rc}
            />
          ))
        )}
      </div>

      {/* Slide-Up Drawer for Create Reminder */}
      <AnimatePresence>
        {isCreateOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.5 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsCreateOpen(false)}
              className="fixed inset-0 bg-black/60 z-[80]"
            />
            <div className="fixed inset-0 z-[81] flex items-end sm:items-center justify-center p-0 sm:p-4 pointer-events-none">
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 220 }}
              className="pointer-events-auto w-full max-w-lg bg-white dark:bg-slate-900 rounded-t-[32px] sm:rounded-2xl p-6 pb-10 sm:pb-6 shadow-2xl border-t sm:border border-slate-200 dark:border-slate-800 max-h-[90vh] overflow-y-auto"
            >
              <div className="w-12 h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full mx-auto mb-6" />
              <div className="flex justify-between items-center mb-1">
                <h3 className="text-lg font-bold text-slate-800 dark:text-white">{rc.newModalTitle}</h3>
                <button 
                  onClick={() => setIsCreateOpen(false)}
                  aria-label={rc.close}
                  className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 cursor-pointer border-0"
                >
                  <X size={16} />
                </button>
              </div>
              <p className="text-xs text-slate-500 mb-6 font-medium">{rc.newModalSub}</p>

              <div className="space-y-4 mb-6">
                <div>
                  <label htmlFor="rem-customer" className="text-[10px] font-bold text-slate-500 tracking-normal block mb-1.5">{rc.selectCustomer}</label>
                  <select
                    id="rem-customer"
                    onChange={(e) => handleSelectCustomer(e.target.value)}
                    value={selectedCust?._id || ""}
                    className="w-full px-4 py-3 bg-[#F6F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-white text-sm font-semibold outline-none focus:border-[#1D4ED8] cursor-pointer"
                  >
                    <option value="" disabled className="bg-white dark:bg-slate-900 text-slate-400">{rc.selectCustomerOpt}</option>
                    {customers.map(c => (
                      <option key={c._id} value={c._id} className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200">
                        {c.name} {c.phone ? `(${c.phone})` : ""} - {rc.pendingWord}: ₹{(c.totalOwed || 0).toLocaleString()}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedCust && !selectedCustHasDue && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800/60 px-3.5 py-2.5 text-xs font-semibold text-amber-800 dark:text-amber-200">
                    {Number(selectedCust.totalOwed || 0) <= 0
                      ? rc.zeroDueBanner.replace("{name}", selectedCust.name)
                      : rc.enterAmtBanner}
                  </div>
                )}

                {createError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 dark:border-rose-800/60 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
                    {createError}
                  </div>
                )}

                {selectedCust && (
                  <>
                    <div>
                      <label htmlFor="rem-amount" className="text-[10px] font-bold text-slate-500 tracking-normal block mb-1.5">{rc.remindAmount}</label>
                      <input
                        id="rem-amount"
                        type="number"
                        value={custBalance}
                        onChange={(e) => handleCustomBalanceChange(e.target.value)}
                        placeholder={rc.enterAmount}
                        className="w-full px-4 py-3 bg-[#F6F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-white text-sm font-semibold outline-none focus:border-[#1D4ED8]"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-slate-500 tracking-normal block mb-1.5">{t("reminderMsgStyle", "Message Style")}</label>
                      <div className="flex gap-2">
                        {TEMPLATE_TONES.map((tn) => (
                          <button
                            key={tn.id}
                            type="button"
                            onClick={() => handleToneChange(tn.id)}
                            className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition-all border cursor-pointer ${
                              createTone === tn.id
                                ? "bg-[#1D4ED8] text-white border-transparent shadow-sm"
                                : "bg-[#F6F8FB] text-slate-600 border-slate-200"
                            }`}
                          >
                            {tn.id === "polite" ? t("tonePolite", "Polite") : tn.id === "firm" ? t("toneFirm", "Firm") : t("toneFriendly", tn.label)}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Editable Custom Message */}
                    <div>
                      <label htmlFor="rem-msg" className="text-[10px] font-bold text-slate-400 dark:text-slate-500 tracking-normal block mb-1.5">{rc.remMsgEditable}</label>
                      <textarea
                        id="rem-msg"
                        rows={6}
                        value={createMsg}
                        onChange={(e) => setCreateMsg(e.target.value)}
                        className="w-full px-4 py-3 bg-[#F6F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-white text-xs font-semibold outline-none focus:border-[#1D4ED8] transition-colors resize-none leading-relaxed font-sans"
                      />
                    </div>
                  </>
                )}
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => setIsCreateOpen(false)}
                  className="flex-1 py-3.5 border border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 font-bold text-xs rounded-xl shadow-sm cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors bg-transparent border-solid outline-none"
                >
                  {rc.cancel}
                </button>
                <button
                  onClick={handleCreateSubmit}
                  disabled={!selectedCustHasDue}
                  className={`flex-1 py-3.5 font-bold text-xs rounded-xl shadow-md flex items-center justify-center gap-1.5 cursor-pointer transition-all border-0 outline-none focus:outline-none ${
                    selectedCustHasDue
                      ? "bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-100 dark:shadow-none"
                      : "bg-slate-200 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 border border-slate-300 dark:border-slate-800/60 shadow-none cursor-not-allowed"
                  }`}
                >
                  <img src="/whatsapp-logo.webp" alt="WhatsApp" className="w-3.5 h-3.5 object-contain" /> {rc.sendSave}
                </button>
              </div>
            </motion.div>
            </div>
          </>
        )}
      </AnimatePresence>

      {/* Slide-Up Drawer for Edit Reminder */}
      <AnimatePresence>
        {isEditOpen && editingReminder && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.5 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsEditOpen(false)}
              className="fixed inset-0 bg-black/60 z-[80]"
            />
            <div className="fixed inset-0 z-[81] flex items-end sm:items-center justify-center p-0 sm:p-4 pointer-events-none">
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 220 }}
              className="pointer-events-auto w-full max-w-lg bg-white dark:bg-slate-900 rounded-t-[32px] sm:rounded-2xl p-6 pb-10 sm:pb-6 shadow-2xl border-t sm:border border-slate-200 dark:border-slate-800 max-h-[90vh] overflow-y-auto"
            >
              <div className="w-12 h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full mx-auto mb-6" />
              <div className="flex justify-between items-center mb-1">
                <h3 className="text-lg font-bold text-slate-800 dark:text-white">{rc.editModalTitle}</h3>
                <button 
                  onClick={() => setIsEditOpen(false)}
                  aria-label={rc.close}
                  className="w-8 h-8 rounded-full bg-slate-50 dark:bg-slate-800 flex items-center justify-center text-slate-400 dark:text-slate-500 cursor-pointer border-0"
                >
                  <X size={16} />
                </button>
              </div>
              <p className="text-xs text-slate-400 dark:text-slate-500 mb-6 font-medium">{rc.editModalSub}</p>

              <div className="space-y-4 mb-6">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 tracking-normal block mb-1">{rc.customerLabel}</span>
                  <p className="text-sm font-bold text-slate-800 dark:text-white flex items-center gap-1.5 bg-[#F6F8FB] dark:bg-slate-800 px-4 py-3.5 rounded-xl border border-slate-200 dark:border-slate-800">
                    <User size={14} className="text-slate-400" /> {editingReminder.customer} ({rc.pendingWord}: ₹{editingReminder.amount.toLocaleString()})
                  </p>
                </div>

                {editError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 dark:border-rose-800/60 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
                    {editError}
                  </div>
                )}

                <div>
                  <label htmlFor="rem-edit-msg" className="text-[10px] font-bold text-slate-400 dark:text-slate-500 tracking-normal block mb-1.5">{rc.remMsgEditable}</label>
                  <textarea
                    id="rem-edit-msg"
                    rows={6}
                    value={editMsg}
                    onChange={(e) => setEditMsg(e.target.value)}
                    className="w-full px-4 py-3 bg-[#F6F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700/80 rounded-xl text-slate-800 dark:text-white text-xs font-semibold outline-none focus:border-[#1D4ED8] transition-colors resize-none leading-relaxed font-sans"
                  />
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => setIsEditOpen(false)}
                  className="flex-1 py-3.5 border border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 font-bold text-xs rounded-xl shadow-sm cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors bg-transparent border-solid outline-none"
                >
                  {rc.cancel}
                </button>
                <button
                  onClick={handleEditSubmit}
                  className="flex-1 py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-md shadow-emerald-100 dark:shadow-none flex items-center justify-center gap-1.5 cursor-pointer border-0 outline-none focus:outline-none"
                >
                  <img src="/whatsapp-logo.webp" alt="WhatsApp" className="w-3.5 h-3.5 object-contain" /> {rc.sendSave}
                </button>
              </div>
            </motion.div>
            </div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
