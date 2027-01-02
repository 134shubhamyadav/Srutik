"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Calculator,
  Printer,
  CheckCircle2,
  Banknote,
  Smartphone,
  Landmark,
  TrendingDown,
  Save,
  History,
  Share2,
  X,
  Copy,
  Check,
} from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { useAuth } from "@/context/AuthContext";
import { Card } from "@/components/ui";
import { toISTDateKey } from "@/lib/istDate";
import { useT } from "@/lib/i18n";
import OwnerLockGate from "@/components/security/OwnerLockGate";
import BranchSwitcher from "@/components/layout/BranchSwitcher";

const DENOMINATIONS = [500, 200, 100, 50, 20, 10, 5, 2, 1];
const SNAPSHOT_KEY = "srutik_galla_closes";

const GALLA_COPY = {
  en: {
    lockTitle: "Daily Cash Close Locked",
    lockSub: "Unlock Owner Desk to reconcile the cash drawer and closing totals.",
    counter: "Counter",
    preparing: "Preparing...",
    cashIn: "Cash In",
    cashSalesPlus: "+ Cash sales",
    upiReceived: "UPI Received",
    upiApps: "PhonePe / GPay / Paytm",
    bankTransfer: "Bank Transfer",
    other: "Other",
    cheque: "Cheque",
    creditGiven: "Credit Given",
    expenses: "Expenses",
    cashMatch: "Cash Drawer Match",
    clearCounts: "Clear counts",
    openingLabel: "Opening Drawer Cash (₹)",
    cashJamaCustomers: "+ Cash Received (Customers)",
    cashSales: "+ Cash Sales",
    shopExpenses: "− Shop Expenses",
    exactMatch: "Exact Match",
    countedNotes: "Counted Notes",
    expectedShort: "Expected",
    closingNotePh: "Closing note (optional)",
    txOn: "Transactions on",
    loadingTx: "Loading transactions...",
    noEntries: "No entries recorded on this date.",
    custNoteCol: "Customer / Note",
    typeCol: "Type",
    modeCol: "Mode",
    amountCol: "Amount",
    shopCashbook: "Shop Cashbook",
    unspecified: "Unspecified",
    countedShort: "Counted",
    exactShort: "Exact",
    eodTitle: "Evening Shop Report (WhatsApp)",
    copied: "Copied",
    copy: "Copy",
    sendWa: "Send on WhatsApp",
    types: { credit: "Credit", payment: "Payment", cashbook_in: "Cash In", cashbook_out: "Expense" },
  },
  hi: {
    lockTitle: "दैनिक गल्ला लॉक है",
    lockSub: "गल्ले के नकद और क्लोजिंग हिसाब को देखने के लिए मालिक डेस्क अनलॉक करें।",
    counter: "काउंटर",
    preparing: "तैयार हो रहा है...",
    cashIn: "नकद आवक",
    cashSalesPlus: "+ नकद बिक्री",
    upiReceived: "UPI प्राप्त",
    upiApps: "PhonePe / GPay / Paytm",
    bankTransfer: "बैंक ट्रांसफर",
    other: "अन्य",
    cheque: "चेक",
    creditGiven: "दिया गया उधार",
    expenses: "खर्च",
    cashMatch: "गल्ला नकद मिलान",
    clearCounts: "गिनती साफ़ करें",
    openingLabel: "सुबह का गल्ला / ओपनिंग कैश (₹)",
    cashJamaCustomers: "+ नकद जमा (ग्राहक)",
    cashSales: "+ नकद बिक्री",
    shopExpenses: "− दुकान खर्च",
    exactMatch: "बिल्कुल सही मिलान",
    countedNotes: "गिने गए नोट",
    expectedShort: "अपेक्षित",
    closingNotePh: "क्लोजिंग नोट (वैकल्पिक)",
    txOn: "इस तारीख के लेन-देन:",
    loadingTx: "लेन-देन लोड हो रहे हैं...",
    noEntries: "इस तारीख पर कोई एंट्री दर्ज नहीं है।",
    custNoteCol: "ग्राहक / नोट",
    typeCol: "प्रकार",
    modeCol: "माध्यम",
    amountCol: "राशि",
    shopCashbook: "दुकान कैशबुक",
    unspecified: "अनिर्दिष्ट",
    countedShort: "गिना गया",
    exactShort: "सही",
    eodTitle: "शाम की दुकान रिपोर्ट (व्हाट्सएप)",
    copied: "कॉपी हो गया",
    copy: "कॉपी करें",
    sendWa: "व्हाट्सएप पर भेजें",
    types: { credit: "उधार", payment: "जमा", cashbook_in: "नकद आवक", cashbook_out: "खर्च" },
  },
  mr: {
    lockTitle: "दैनिक गल्ला लॉक आहे",
    lockSub: "रोख ड्रॉवर आणि क्लोजिंग हिशेब पाहण्यासाठी मालक डेस्क अनलॉक करा.",
    counter: "काउंटर",
    preparing: "तयार होत आहे...",
    cashIn: "रोख आवक",
    cashSalesPlus: "+ रोख विक्री",
    upiReceived: "UPI प्राप्त",
    upiApps: "PhonePe / GPay / Paytm",
    bankTransfer: "बँक ट्रान्सफर",
    other: "इतर",
    cheque: "चेक",
    creditGiven: "दिलेले उधार",
    expenses: "खर्च",
    cashMatch: "गल्ला रोख जुळवणी",
    clearCounts: "मोजणी साफ करा",
    openingLabel: "सकाळचा गल्ला / ओपनिंग कॅश (₹)",
    cashJamaCustomers: "+ रोख जमा (ग्राहक)",
    cashSales: "+ रोख विक्री",
    shopExpenses: "− दुकान खर्च",
    exactMatch: "अचूक जुळले",
    countedNotes: "मोजलेल्या नोटा",
    expectedShort: "अपेक्षित",
    closingNotePh: "क्लोजिंग टीप (ऐच्छिक)",
    txOn: "या तारखेचे व्यवहार:",
    loadingTx: "व्यवहार लोड होत आहेत...",
    noEntries: "या तारखेला कोणतीही नोंद नाही.",
    custNoteCol: "ग्राहक / टीप",
    typeCol: "प्रकार",
    modeCol: "माध्यम",
    amountCol: "रक्कम",
    shopCashbook: "दुकान कॅशबुक",
    unspecified: "अनिर्दिष्ट",
    countedShort: "मोजलेले",
    exactShort: "अचूक",
    eodTitle: "संध्याकाळचा दुकान अहवाल (व्हाट्सएप)",
    copied: "कॉपी केले",
    copy: "कॉपी करा",
    sendWa: "व्हाट्सएपवर पाठवा",
    types: { credit: "उधार", payment: "जमा", cashbook_in: "रोख आवक", cashbook_out: "खर्च" },
  },
  gu: {
    lockTitle: "દૈનિક ગલ્લો લોક છે",
    lockSub: "રોકડ અને ક્લોઝિંગ હિસાબ જોવા માલિક ડેસ્ક અનલોક કરો.",
    counter: "કાઉન્ટર",
    preparing: "તૈયાર થઈ રહ્યું છે...",
    cashIn: "રોકડ આવક",
    cashSalesPlus: "+ રોકડ વેચાણ",
    upiReceived: "UPI મળ્યા",
    upiApps: "PhonePe / GPay / Paytm",
    bankTransfer: "બેંક ટ્રાન્સફર",
    other: "અન્ય",
    cheque: "ચેક",
    creditGiven: "આપેલ ઉધાર",
    expenses: "ખર્ચ",
    cashMatch: "ગલ્લો રોકડ મેચ",
    clearCounts: "ગણતરી સાફ કરો",
    openingLabel: "સવારનો ગલ્લો / ઓપનિંગ કેશ (₹)",
    cashJamaCustomers: "+ રોકડ જમા (ગ્રાહક)",
    cashSales: "+ રોકડ વેચાણ",
    shopExpenses: "− દુકાન ખર્ચ",
    exactMatch: "બરાબર મેચ",
    countedNotes: "ગણેલી નોટો",
    expectedShort: "અપેક્ષિત",
    closingNotePh: "ક્લોઝિંગ નોટ (વૈકલ્પિક)",
    txOn: "આ તારીખના વ્યવહારો:",
    loadingTx: "વ્યવહારો લોડ થઈ રહ્યા છે...",
    noEntries: "આ તારીખે કોઈ નોંધ નથી.",
    custNoteCol: "ગ્રાહક / નોટ",
    typeCol: "પ્રકાર",
    modeCol: "માધ્યમ",
    amountCol: "રકમ",
    shopCashbook: "દુકાન કેશબુક",
    unspecified: "અનિશ્ચિત",
    countedShort: "ગણેલ",
    exactShort: "બરાબર",
    eodTitle: "સાંજનો દુકાન રિપોર્ટ (WhatsApp)",
    copied: "કોપી થયું",
    copy: "કોપી કરો",
    sendWa: "WhatsApp પર મોકલો",
    types: { credit: "ઉધાર", payment: "જમા", cashbook_in: "રોકડ આવક", cashbook_out: "ખર્ચ" },
  },
  bn: {
    lockTitle: "দৈনিক ক্যাশ লক করা",
    lockSub: "ক্যাশ ড্রয়ার ও ক্লোজিং হিসাব দেখতে মালিক ডেস্ক আনলক করুন।",
    counter: "কাউন্টার",
    preparing: "প্রস্তুত হচ্ছে...",
    cashIn: "নগদ জমা",
    cashSalesPlus: "+ নগদ বিক্রি",
    upiReceived: "UPI প্রাপ্ত",
    upiApps: "PhonePe / GPay / Paytm",
    bankTransfer: "ব্যাংক ট্রান্সফার",
    other: "অন্যান্য",
    cheque: "চেক",
    creditGiven: "দেওয়া বাকি",
    expenses: "খরচ",
    cashMatch: "ক্যাশ ড্রয়ার মিল",
    clearCounts: "গণনা মুছুন",
    openingLabel: "সকালের ওপেনিং ক্যাশ (₹)",
    cashJamaCustomers: "+ নগদ জমা (গ্রাহক)",
    cashSales: "+ নগদ বিক্রি",
    shopExpenses: "− দোকানের খরচ",
    exactMatch: "সঠিক মিল",
    countedNotes: "গোনা নোট",
    expectedShort: "প্রত্যাশিত",
    closingNotePh: "ক্লোজিং নোট (ঐচ্ছিক)",
    txOn: "এই তারিখের লেনদেন:",
    loadingTx: "লেনদেন লোড হচ্ছে...",
    noEntries: "এই তারিখে কোনো এন্ট্রি নেই।",
    custNoteCol: "গ্রাহক / নোট",
    typeCol: "ধরন",
    modeCol: "মাধ্যম",
    amountCol: "পরিমাণ",
    shopCashbook: "দোকান ক্যাশবুক",
    unspecified: "অনির্দিষ্ট",
    countedShort: "গোনা হয়েছে",
    exactShort: "সঠিক",
    eodTitle: "সন্ধ্যার দোকান রিপোর্ট (WhatsApp)",
    copied: "কপি হয়েছে",
    copy: "কপি করুন",
    sendWa: "WhatsApp-এ পাঠান",
    types: { credit: "বাকি", payment: "জমা", cashbook_in: "নগদ আয়", cashbook_out: "খরচ" },
  },
  te: {
    lockTitle: "రోజువారీ క్యాష్ లాక్ చేయబడింది",
    lockSub: "క్యాష్ డ్రాయర్ మరియు క్లోజింగ్ లెక్కలు చూడటానికి ఓనర్ డెస్క్ అన్‌లాక్ చేయండి.",
    counter: "కౌంటర్",
    preparing: "సిద్ధమవుతోంది...",
    cashIn: "నగదు రాబడి",
    cashSalesPlus: "+ నగదు అమ్మకాలు",
    upiReceived: "UPI వచ్చింది",
    upiApps: "PhonePe / GPay / Paytm",
    bankTransfer: "బ్యాంక్ బదిలీ",
    other: "ఇతర",
    cheque: "చెక్",
    creditGiven: "ఇచ్చిన అప్పు",
    expenses: "ఖర్చులు",
    cashMatch: "క్యాష్ డ్రాయర్ సరిపోలిక",
    clearCounts: "లెక్కలు క్లియర్ చేయండి",
    openingLabel: "ప్రారంభ నగదు / ఓపెనింగ్ క్యాష్ (₹)",
    cashJamaCustomers: "+ నగదు జమ (కస్టమర్లు)",
    cashSales: "+ నగదు అమ్మకాలు",
    shopExpenses: "− దుకాణ ఖర్చులు",
    exactMatch: "సరిగ్గా సరిపోయింది",
    countedNotes: "లెక్కించిన నోట్లు",
    expectedShort: "అంచనా",
    closingNotePh: "క్లోజింగ్ నోట్ (ఐచ్ఛికం)",
    txOn: "ఈ తేదీ లావాదేవీలు:",
    loadingTx: "లావాదేవీలు లోడ్ అవుతున్నాయి...",
    noEntries: "ఈ తేదీన ఎంట్రీలు లేవు.",
    custNoteCol: "కస్టమర్ / నోట్",
    typeCol: "రకం",
    modeCol: "విధానం",
    amountCol: "మొత్తం",
    shopCashbook: "షాప్ క్యాష్‌బుక్",
    unspecified: "పేర్కొననిది",
    countedShort: "లెక్కించినది",
    exactShort: "సరిగ్గా",
    eodTitle: "సాయంత్రం షాప్ రిపోర్ట్ (WhatsApp)",
    copied: "కాపీ అయింది",
    copy: "కాపీ",
    sendWa: "WhatsApp లో పంపండి",
    types: { credit: "అప్పు", payment: "చెల్లింపు", cashbook_in: "నగదు", cashbook_out: "ఖర్చు" },
  },
  ta: {
    lockTitle: "தினசரி பணப்பெட்டி பூட்டப்பட்டது",
    lockSub: "பணப்பெட்டி மற்றும் இறுதி கணக்கை பார்க்க உரிமையாளர் பகுதியை திறக்கவும்.",
    counter: "கவுண்டர்",
    preparing: "தயாராகிறது...",
    cashIn: "ரொக்க வரவு",
    cashSalesPlus: "+ ரொக்க விற்பனை",
    upiReceived: "UPI வரவு",
    upiApps: "PhonePe / GPay / Paytm",
    bankTransfer: "வங்கி பரிமாற்றம்",
    other: "மற்றவை",
    cheque: "காசோலை",
    creditGiven: "கொடுத்த கடன்",
    expenses: "செலவுகள்",
    cashMatch: "பணப்பெட்டி சரிபார்ப்பு",
    clearCounts: "எண்ணிக்கையை அழி",
    openingLabel: "காலை தொடக்க ரொக்கம் (₹)",
    cashJamaCustomers: "+ ரொக்க வரவு (வாடிக்கையாளர்)",
    cashSales: "+ ரொக்க விற்பனை",
    shopExpenses: "− கடை செலவு",
    exactMatch: "சரியாக பொருந்தியது",
    countedNotes: "எண்ணிய நோட்டுகள்",
    expectedShort: "எதிர்பார்த்தது",
    closingNotePh: "இறுதி குறிப்பு (விருப்பம்)",
    txOn: "பரிவர்த்தனைகள்:",
    loadingTx: "பரிவர்த்தனைகள் ஏற்றப்படுகின்றன...",
    noEntries: "இந்த தேதியில் பதிவுகள் இல்லை.",
    custNoteCol: "வாடிக்கையாளர் / குறிப்பு",
    typeCol: "வகை",
    modeCol: "முறை",
    amountCol: "தொகை",
    shopCashbook: "கடை ரொக்கப் புத்தகம்",
    unspecified: "குறிப்பிடவில்லை",
    countedShort: "எண்ணியது",
    exactShort: "சரி",
    eodTitle: "மாலை கடை அறிக்கை (WhatsApp)",
    copied: "நகலெடுக்கப்பட்டது",
    copy: "நகலெடு",
    sendWa: "WhatsApp-இல் அனுப்பு",
    types: { credit: "கடன்", payment: "வரவு", cashbook_in: "ரொக்க வரவு", cashbook_out: "செலவு" },
  },
  kn: {
    lockTitle: "ದೈನಂದಿನ ನಗದು ಲಾಕ್ ಆಗಿದೆ",
    lockSub: "ನಗದು ಡ್ರಾಯರ್ ಮತ್ತು ಮುಚ್ಚುವ ಮೊತ್ತವನ್ನು ನೋಡಲು ಮಾಲೀಕ ಡೆಸ್ಕ್ ಅನ್‌ಲಾಕ್ ಮಾಡಿ.",
    counter: "ಕೌಂಟರ್",
    preparing: "ಸಿದ್ಧವಾಗುತ್ತಿದೆ...",
    cashIn: "ನಗದು ಒಳಹರಿವು",
    cashSalesPlus: "+ ನಗದು ಮಾರಾಟ",
    upiReceived: "UPI ಬಂದಿದೆ",
    upiApps: "PhonePe / GPay / Paytm",
    bankTransfer: "ಬ್ಯಾಂಕ್ ವರ್ಗಾವಣೆ",
    other: "ಇತರೆ",
    cheque: "ಚೆಕ್",
    creditGiven: "ಕೊಟ್ಟ ಸಾಲ",
    expenses: "ಖರ್ಚುಗಳು",
    cashMatch: "ನಗದು ಡ್ರಾಯರ್ ಹೊಂದಾಣಿಕೆ",
    clearCounts: "ಎಣಿಕೆ ತೆರವುಗೊಳಿಸಿ",
    openingLabel: "ಬೆಳಗಿನ ಆರಂಭಿಕ ನಗದು (₹)",
    cashJamaCustomers: "+ ನಗದು ಜಮಾ (ಗ್ರಾಹಕರು)",
    cashSales: "+ ನಗದು ಮಾರಾಟ",
    shopExpenses: "− ಅಂಗಡಿ ಖರ್ಚು",
    exactMatch: "ಸರಿಯಾದ ಹೊಂದಾಣಿಕೆ",
    countedNotes: "ಎಣಿಸಿದ ನೋಟುಗಳು",
    expectedShort: "ನಿರೀಕ್ಷಿತ",
    closingNotePh: "ಮುಚ್ಚುವ ಟಿಪ್ಪಣಿ (ಐಚ್ಛಿಕ)",
    txOn: "ದಿನಾಂಕದ ವಹಿವಾಟುಗಳು:",
    loadingTx: "ವಹಿವಾಟುಗಳು ಲೋಡ್ ಆಗುತ್ತಿವೆ...",
    noEntries: "ಈ ದಿನಾಂಕದಂದು ಯಾವುದೇ ದಾಖಲೆಗಳಿಲ್ಲ.",
    custNoteCol: "ಗ್ರಾಹಕ / ಟಿಪ್ಪಣಿ",
    typeCol: "ವಿಧ",
    modeCol: "ವಿಧಾನ",
    amountCol: "ಮೊತ್ತ",
    shopCashbook: "ಅಂಗಡಿ ಕ್ಯಾಶ್‌ಬುಕ್",
    unspecified: "ನಿರ್ದಿಷ್ಟಪಡಿಸಿಲ್ಲ",
    countedShort: "ಎಣಿಸಿದ",
    exactShort: "ಸರಿ",
    eodTitle: "ಸಂಜೆ ಅಂಗಡಿ ವರದಿ (WhatsApp)",
    copied: "ನಕಲಿಸಲಾಗಿದೆ",
    copy: "ನಕಲಿಸಿ",
    sendWa: "WhatsApp ನಲ್ಲಿ ಕಳುಹಿಸಿ",
    types: { credit: "ಸಾಲ", payment: "ಪಾವತಿ", cashbook_in: "ನಗದು", cashbook_out: "ಖರ್ಚು" },
  },
  pa: {
    lockTitle: "ਰੋਜ਼ਾਨਾ ਗੱਲਾ ਲੌਕ ਹੈ",
    lockSub: "ਕੈਸ਼ ਦਰਾਜ਼ ਅਤੇ ਕਲੋਜ਼ਿੰਗ ਹਿਸਾਬ ਦੇਖਣ ਲਈ ਮਾਲਕ ਡੈਸਕ ਅਨਲੌਕ ਕਰੋ।",
    counter: "ਕਾਊਂਟਰ",
    preparing: "ਤਿਆਰ ਹੋ ਰਿਹਾ ਹੈ...",
    cashIn: "ਨਕਦ ਆਮਦ",
    cashSalesPlus: "+ ਨਕਦ ਵਿਕਰੀ",
    upiReceived: "UPI ਮਿਲਿਆ",
    upiApps: "PhonePe / GPay / Paytm",
    bankTransfer: "ਬੈਂਕ ਟ੍ਰਾਂਸਫਰ",
    other: "ਹੋਰ",
    cheque: "ਚੈੱਕ",
    creditGiven: "ਦਿੱਤਾ ਉਧਾਰ",
    expenses: "ਖਰਚੇ",
    cashMatch: "ਗੱਲਾ ਨਕਦ ਮਿਲਾਣ",
    clearCounts: "ਗਿਣਤੀ ਸਾਫ਼ ਕਰੋ",
    openingLabel: "ਸਵੇਰ ਦਾ ਓਪਨਿੰਗ ਕੈਸ਼ (₹)",
    cashJamaCustomers: "+ ਨਕਦ ਜਮ੍ਹਾਂ (ਗਾਹਕ)",
    cashSales: "+ ਨਕਦ ਵਿਕਰੀ",
    shopExpenses: "− ਦੁਕਾਨ ਖਰਚਾ",
    exactMatch: "ਬਿਲਕੁਲ ਸਹੀ ਮਿਲਾਣ",
    countedNotes: "ਗਿਣੇ ਗਏ ਨੋਟ",
    expectedShort: "ਉਮੀਦ",
    closingNotePh: "ਕਲੋਜ਼ਿੰਗ ਨੋਟ (ਵਿਕਲਪਿਕ)",
    txOn: "ਇਸ ਮਿਤੀ ਦੇ ਲੈਣ-ਦੇਣ:",
    loadingTx: "ਲੈਣ-ਦੇਣ ਲੋਡ ਹੋ ਰਹੇ ਹਨ...",
    noEntries: "ਇਸ ਮਿਤੀ ਤੇ ਕੋਈ ਐਂਟਰੀ ਨਹੀਂ ਹੈ।",
    custNoteCol: "ਗਾਹਕ / ਨੋਟ",
    typeCol: "ਕਿਸਮ",
    modeCol: "ਤਰੀਕਾ",
    amountCol: "ਰਕਮ",
    shopCashbook: "ਦੁਕਾਨ ਕੈਸ਼ਬੁੱਕ",
    unspecified: "ਅਣ-ਨਿਰਧਾਰਤ",
    countedShort: "ਗਿਣਿਆ",
    exactShort: "ਸਹੀ",
    eodTitle: "ਸ਼ਾਮ ਦੀ ਦੁਕਾਨ ਰਿਪੋਰਟ (WhatsApp)",
    copied: "ਕਾਪੀ ਹੋਇਆ",
    copy: "ਕਾਪੀ",
    sendWa: "WhatsApp ਤੇ ਭੇਜੋ",
    types: { credit: "ਉਧਾਰ", payment: "ਜਮ੍ਹਾਂ", cashbook_in: "ਨਕਦ ਆਮਦ", cashbook_out: "ਖਰਚ" },
  },
  ml: {
    lockTitle: "പ്രതിദിന ക്യാഷ് ലോക്ക് ആണ്",
    lockSub: "ക്യാഷ് ഡ്രോയറും ക്ലോസിങ് കണക്കുകളും കാണാൻ ഓണർ ഡെസ്ക് അൺലോക്ക് ചെയ്യുക.",
    counter: "കൗണ്ടർ",
    preparing: "തയ്യാറാക്കുന്നു...",
    cashIn: "പണവരവ്",
    cashSalesPlus: "+ പണവില്പന",
    upiReceived: "UPI ലഭിച്ചു",
    upiApps: "PhonePe / GPay / Paytm",
    bankTransfer: "ബാങ്ക് ട്രാൻസ്ഫർ",
    other: "മറ്റുള്ളവ",
    cheque: "ചെക്ക്",
    creditGiven: "നൽകിയ കടം",
    expenses: "ചെലവുകൾ",
    cashMatch: "ക്യാഷ് ഡ്രോയർ ഒത്തുനോക്കൽ",
    clearCounts: "എണ്ണം മായ്ക്കുക",
    openingLabel: "രാവിലത്തെ ഓപ്പണിങ് ക്യാഷ് (₹)",
    cashJamaCustomers: "+ പണം ലഭിച്ചത് (ഉപഭോക്താക്കൾ)",
    cashSales: "+ പണവില്പന",
    shopExpenses: "− കട ചെലവ്",
    exactMatch: "കൃത്യമായി ഒത്തുചേർന്നു",
    countedNotes: "എണ്ണിയ നോട്ടുകൾ",
    expectedShort: "പ്രതീക്ഷിക്കുന്നത്",
    closingNotePh: "ക്ലോസിങ് കുറിപ്പ് (ഐച്ഛികം)",
    txOn: "ഇടപാടുകൾ:",
    loadingTx: "ഇടപാടുകൾ ലോഡ് ചെയ്യുന്നു...",
    noEntries: "ഈ തീയതിയിൽ എൻട്രികളൊന്നുമില്ല.",
    custNoteCol: "ഉപഭോക്താവ് / കുറിപ്പ്",
    typeCol: "തരം",
    modeCol: "രീതി",
    amountCol: "തുക",
    shopCashbook: "കട കാഷ് ബുക്ക്",
    unspecified: "വ്യക്തമാക്കിയിട്ടില്ല",
    countedShort: "എണ്ണിയത്",
    exactShort: "കൃത്യം",
    eodTitle: "വൈകുന്നേരത്തെ കട റിപ്പോർട്ട് (WhatsApp)",
    copied: "പകർത്തി",
    copy: "പകർത്തുക",
    sendWa: "WhatsApp-ൽ അയയ്ക്കുക",
    types: { credit: "കടം", payment: "പേയ്മെന്റ്", cashbook_in: "പണവരവ്", cashbook_out: "ചെലവ്" },
  },
  bho: {
    lockTitle: "रोज के गल्ला लॉक बा",
    lockSub: "गल्ला के नगद आ क्लोजिंग हिसाब देखे खातिर मालिक डेस्क अनलॉक करीं।",
    counter: "काउंटर",
    preparing: "तैयार हो रहल बा...",
    cashIn: "नगद आवक",
    cashSalesPlus: "+ नगद बिक्री",
    upiReceived: "UPI मिलल",
    upiApps: "PhonePe / GPay / Paytm",
    bankTransfer: "बैंक ट्रांसफर",
    other: "अउरी",
    cheque: "चेक",
    creditGiven: "दिहल उधार",
    expenses: "खर्चा",
    cashMatch: "गल्ला नगद मिलान",
    clearCounts: "गिनती साफ करीं",
    openingLabel: "सुबह के गल्ला / ओपनिंग कैश (₹)",
    cashJamaCustomers: "+ नगद जमा (ग्राहक)",
    cashSales: "+ नगद बिक्री",
    shopExpenses: "− दोकान खर्चा",
    exactMatch: "एकदम सही मिलान",
    countedNotes: "गिनल नोट",
    expectedShort: "उम्मीद",
    closingNotePh: "क्लोजिंग नोट (वैकल्पिक)",
    txOn: "एह तारीख के लेन-देन:",
    loadingTx: "लेन-देन लोड हो रहल बा...",
    noEntries: "एह तारीख पर कवनो एंट्री नइखे।",
    custNoteCol: "ग्राहक / नोट",
    typeCol: "प्रकार",
    modeCol: "माध्यम",
    amountCol: "राशि",
    shopCashbook: "दोकान कैशबुक",
    unspecified: "अनिश्चित",
    countedShort: "गिनल गइल",
    exactShort: "सही",
    eodTitle: "सांझ के दोकान रिपोर्ट (WhatsApp)",
    copied: "कॉपी भइल",
    copy: "कॉपी करीं",
    sendWa: "WhatsApp पर भेजीं",
    types: { credit: "उधार", payment: "जमा", cashbook_in: "नगद आवक", cashbook_out: "खर्चा" },
  },
  or: {
    lockTitle: "ଦୈନିକ କ୍ୟାଶ ଲକ୍ ଅଛି",
    lockSub: "କ୍ୟାଶ ଡ୍ରୟର ଓ କ୍ଲୋଜିଂ ହିସାବ ଦେଖିବା ପାଇଁ ମାଲିକ ଡେସ୍କ ଅନଲକ୍ କରନ୍ତୁ।",
    counter: "କାଉଣ୍ଟର",
    preparing: "ପ୍ରସ୍ତୁତ ହେଉଛି...",
    cashIn: "ନଗଦ ଆୟ",
    cashSalesPlus: "+ ନଗଦ ବିକ୍ରି",
    upiReceived: "UPI ମିଳିଲା",
    upiApps: "PhonePe / GPay / Paytm",
    bankTransfer: "ବ୍ୟାଙ୍କ ଟ୍ରାନ୍ସଫର",
    other: "ଅନ୍ୟାନ୍ୟ",
    cheque: "ଚେକ୍",
    creditGiven: "ଦିଆଯାଇଥିବା ଉଧାର",
    expenses: "ଖର୍ଚ୍ଚ",
    cashMatch: "କ୍ୟାଶ ଡ୍ରୟର ମେଳ",
    clearCounts: "ଗଣନା ସଫା କରନ୍ତୁ",
    openingLabel: "ସକାଳର ଓପନିଂ କ୍ୟାଶ (₹)",
    cashJamaCustomers: "+ ନଗଦ ଜମା (ଗ୍ରାହକ)",
    cashSales: "+ ନଗଦ ବିକ୍ରି",
    shopExpenses: "− ଦୋକାନ ଖର୍ଚ୍ଚ",
    exactMatch: "ଠିକ୍ ମେଳ ହେଲା",
    countedNotes: "ଗଣା ନୋଟ୍",
    expectedShort: "ଆଶା କରାଯାଉଥିବା",
    closingNotePh: "କ୍ଲୋଜିଂ ନୋଟ୍ (ବୈକଳ୍ପିକ)",
    txOn: "ଏହି ତାରିଖର କାରବାର:",
    loadingTx: "କାରବାର ଲୋଡ୍ ହେଉଛି...",
    noEntries: "ଏହି ତାରିଖରେ କୌଣସି ଏଣ୍ଟ୍ରି ନାହିଁ।",
    custNoteCol: "ଗ୍ରାହକ / ନୋଟ୍",
    typeCol: "ପ୍ରକାର",
    modeCol: "ମାଧ୍ୟମ",
    amountCol: "ପରିମାଣ",
    shopCashbook: "ଦୋକାନ କ୍ୟାଶବୁକ୍",
    unspecified: "ଅନିର୍ଦ୍ଦିଷ୍ଟ",
    countedShort: "ଗଣାଗଲା",
    exactShort: "ଠିକ୍",
    eodTitle: "ସନ୍ଧ୍ୟା ଦୋକାନ ରିପୋର୍ଟ (WhatsApp)",
    copied: "କପି ହେଲା",
    copy: "କପି କରନ୍ତୁ",
    sendWa: "WhatsApp ରେ ପଠାନ୍ତୁ",
    types: { credit: "ଉଧାର", payment: "ଜମା", cashbook_in: "ନଗଦ ଆୟ", cashbook_out: "ଖର୍ଚ୍ଚ" },
  },
};

function getTodayIso() {
  return toISTDateKey(new Date());
}

export default function GallaClosePage() {
  const router = useRouter();
  const { activeStaff, user, loading: authLoading, activeBranchId, activeBranch, refreshBranches } = useAuth();
  const { t, lang } = useT();
  const c = GALLA_COPY[lang] || GALLA_COPY.en;
  const [date, setDate] = useState(getTodayIso());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [openingFloat, setOpeningFloat] = useState("0");
  const [notes, setNotes] = useState("");
  const [counts, setCounts] = useState(() =>
    DENOMINATIONS.reduce((acc, d) => ({ ...acc, [d]: "" }), {})
  );
  const [snapshots, setSnapshots] = useState([]);
  const [savedNotice, setSavedNotice] = useState(false);
  const [eodDigest, setEodDigest] = useState(null);
  const [digestBusy, setDigestBusy] = useState(false);
  const [copiedDigest, setCopiedDigest] = useState(false);

  const loadDay = useCallback(async (selectedDate) => {
    setLoading(true);
    try {
      const res = await apiClient.getGallaClose(selectedDate);
      if (res?.success && res?.data) {
        setData(res.data);
        const snap = res.data.snapshot;
        const savedOpening = snap?.openingCash ?? (snap?.openingCashPaise ? snap.openingCashPaise / 100 : res.data.openingCash);
        setOpeningFloat(savedOpening !== undefined && savedOpening !== null ? String(savedOpening) : "0");
        setNotes(snap?.note || snap?.notes || "");
      }
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading || !user) return;
    loadDay(date);
  }, [date, loadDay, authLoading, user?.id, user?._id, activeBranchId]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onBranch = () => loadDay(date);
    window.addEventListener("srutik:branch-changed", onBranch);
    return () => window.removeEventListener("srutik:branch-changed", onBranch);
  }, [date, loadDay]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem(SNAPSHOT_KEY);
        if (raw) setSnapshots(JSON.parse(raw));
      } catch {
        setSnapshots([]);
      }
    }
  }, []);

  const physicalTotal = useMemo(
    () =>
      DENOMINATIONS.reduce(
        (sum, d) => sum + d * (parseInt(counts[d], 10) || 0),
        0
      ),
    [counts]
  );

  const openingNum = Math.max(0, parseFloat(openingFloat) || 0);
  const expectedClosing =
    openingNum +
    Number(data?.cashReceived || 0) +
    Number(data?.cashbookIn || 0) -
    Number(data?.cashbookOut || 0);
  const variance = physicalTotal - expectedClosing;

  const handleSaveSnapshot = async () => {
    const snap = {
      id: `${date}-${Date.now()}`,
      date,
      savedAt: new Date().toISOString(),
      openingFloat: openingNum,
      expectedClosing,
      physicalTotal,
      variance,
      cashReceived: Number(data?.cashReceived || 0),
      upiReceived: Number(data?.upiReceived || 0),
      bankReceived: Number(data?.bankReceived || 0),
      creditGiven: Number(data?.udhaarGiven ?? data?.creditGiven ?? 0),
      cashbookIn: Number(data?.cashbookIn || 0),
      cashbookOut: Number(data?.cashbookOut || 0),
      notes: notes.trim(),
    };
    try {
      if (typeof apiClient.saveGallaSnapshot === "function") {
        await apiClient.saveGallaSnapshot({
          date,
          branchId: activeBranchId !== "all" ? activeBranchId : undefined,
          openingCash: openingNum,
          countedDrawerCash: physicalTotal,
          countedCash: physicalTotal,
          expectedDrawerCash: expectedClosing,
          denominations: counts,
          note: notes.trim() || undefined,
        });
        refreshBranches?.();
      }
    } catch {
      // Keep local snapshot cache if offline
    }
    const next = [snap, ...snapshots.filter((s) => s.date !== date)].slice(0, 30);
    setSnapshots(next);
    if (typeof window !== "undefined") {
      localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(next));
    }
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const resetCounts = () => {
    setCounts(DENOMINATIONS.reduce((acc, d) => ({ ...acc, [d]: "" }), {}));
  };

  const handleOpenDigest = async () => {
    setDigestBusy(true);
    try {
      const res = await apiClient.getEodDigest(date);
      if (res?.success && res.data) {
        setEodDigest(res.data);
      }
    } finally {
      setDigestBusy(false);
    }
  };

  return (
    <OwnerLockGate title={c.lockTitle} subtitle={c.lockSub}>
    <div className="min-h-screen bg-[#F4F9FD] dark:bg-[#0D1117] pb-28 lg:pb-12 px-4 sm:px-6 pt-8">
      <div className="max-w-4xl mx-auto space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-3">
            <button
              onClick={() => router.back()}
              aria-label={t("back", "Go back")}
              className="w-10 h-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-600 cursor-pointer"
            >
              <ArrowLeft size={16} />
            </button>
            <div>
              <h1 className="text-xl font-bold font-display text-slate-900 dark:text-white">
                {t("dailyCashDrawer", "Daily Cash Close")}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {activeBranch?.name || t("allShops", "All Shops")} · {c.counter}: {activeStaff?.name || t("ownerDesk", "Owner Desk")}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <BranchSwitcher compact />
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#1579E6]"
            />
            <button
              onClick={handleOpenDigest}
              disabled={digestBusy}
              className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#2E5D2C] hover:bg-[#1B3B1A] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors"
            >
              <Share2 size={14} /> {digestBusy ? c.preparing : t("gallaCloseReport", "Evening WhatsApp Report")}
            </button>
            <button
              onClick={() => window.print()}
              className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0A1F44] hover:bg-[#0D3E7C] dark:bg-white text-white dark:text-[#0A1F44] text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Printer size={14} /> {t("gallaPrint", "Print")}
            </button>
          </div>
        </div>

        <div className="print-sheet space-y-5">
          {/* KPI Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Card className="p-4">
              <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-normal text-emerald-700">
                <Banknote size={13} /> {c.cashIn}
              </div>
              <p className="text-xl font-bold tabular-nums text-slate-900 dark:text-white mt-1.5">
                ₹{Number(data?.cashReceived || 0).toLocaleString("en-IN")}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {c.cashSalesPlus} ₹{Number(data?.cashbookIn || 0).toLocaleString("en-IN")}
              </p>
            </Card>
            <Card className="p-4">
              <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-normal text-[#1579E6]">
                <Smartphone size={13} /> {c.upiReceived}
              </div>
              <p className="text-xl font-bold tabular-nums text-slate-900 dark:text-white mt-1.5">
                ₹{Number(data?.upiReceived || 0).toLocaleString("en-IN")}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">{c.upiApps}</p>
            </Card>
            <Card className="p-4">
              <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-normal text-blue-600">
                <Landmark size={13} /> {c.bankTransfer}
              </div>
              <p className="text-xl font-bold tabular-nums text-slate-900 dark:text-white mt-1.5">
                ₹{Number(data?.bankReceived || 0).toLocaleString("en-IN")}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {Number(data?.otherReceived || 0) > 0
                  ? `NEFT / IMPS · +${c.other} ₹${Number(data.otherReceived).toLocaleString("en-IN")}`
                  : `NEFT / IMPS / ${c.cheque}`}
              </p>
            </Card>
            <Card className="p-4">
              <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-normal text-slate-600">
                <TrendingDown size={13} /> {c.creditGiven}
              </div>
              <p className="text-xl font-bold tabular-nums text-slate-900 dark:text-white mt-1.5">
                ₹{Number(data?.udhaarGiven ?? data?.creditGiven ?? 0).toLocaleString("en-IN")}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {c.expenses} ₹{Number(data?.cashbookOut || 0).toLocaleString("en-IN")}
              </p>
            </Card>
          </div>

          {/* Expected Drawer & Physical Count */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Calculator size={16} className="text-[#1579E6]" /> {c.cashMatch}
                </h2>
                <button
                  onClick={resetCounts}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-700 cursor-pointer print:hidden"
                >
                  {c.clearCounts}
                </button>
              </div>

              <div>
                <label className="text-[10px] font-bold tracking-normal text-slate-500 block mb-1">
                  {c.openingLabel}
                </label>
                <input
                  type="number"
                  value={openingFloat}
                  onChange={(e) => setOpeningFloat(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F9FD] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-bold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-[#1579E6]"
                />
              </div>

              <div className="space-y-2 text-xs border-t border-slate-100 dark:border-slate-800 pt-3">
                <div className="flex justify-between">
                  <span className="text-slate-500">{t("gallaOpening", "Opening Cash")}</span>
                  <span className="font-bold tabular-nums">₹{openingNum.toLocaleString("en-IN")}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">{c.cashJamaCustomers}</span>
                  <span className="font-bold tabular-nums text-emerald-700">
                    +₹{Number(data?.cashReceived || 0).toLocaleString("en-IN")}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">{c.cashSales}</span>
                  <span className="font-bold tabular-nums text-emerald-700">
                    +₹{Number(data?.cashbookIn || 0).toLocaleString("en-IN")}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">{c.shopExpenses}</span>
                  <span className="font-bold tabular-nums text-rose-600">
                    −₹{Number(data?.cashbookOut || 0).toLocaleString("en-IN")}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-800 text-sm">
                  <span className="font-bold text-slate-900 dark:text-white">{t("gallaExpected", "Expected Drawer Cash")}</span>
                  <span className="font-bold tabular-nums text-[#1579E6]">
                    ₹{expectedClosing.toLocaleString("en-IN")}
                  </span>
                </div>
              </div>

              {/* Physical vs Expected Variance */}
              <div
                className={`p-3.5 rounded-xl border ${
                  variance === 0
                    ? "bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/30 dark:border-emerald-900/40 dark:text-emerald-300"
                    : variance > 0
                    ? "bg-blue-50 border-blue-200 text-blue-800 dark:bg-blue-950/30 dark:border-blue-900/40 dark:text-blue-300"
                    : "bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/30 dark:border-rose-900/40 dark:text-rose-300"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold tracking-normal">
                    {variance === 0 ? c.exactMatch : variance > 0 ? t("gallaExcess", "Excess Cash") : t("gallaShort", "Short Cash")}
                  </span>
                  <span className="text-base font-bold tabular-nums">
                    {variance > 0 ? "+" : ""}₹{variance.toLocaleString("en-IN")}
                  </span>
                </div>
                <p className="text-[11px] opacity-85 mt-0.5 tabular-nums">
                  {c.countedNotes}: ₹{physicalTotal.toLocaleString("en-IN")} · {c.expectedShort}: ₹{expectedClosing.toLocaleString("en-IN")}
                </p>
              </div>

              <div className="space-y-2 print:hidden">
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={c.closingNotePh}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F4F9FD] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-100 focus:outline-none"
                />
                <button
                  onClick={handleSaveSnapshot}
                  className="w-full min-h-[44px] py-3 rounded-xl bg-[#1579E6] hover:bg-[#0D3E7C] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  {savedNotice ? <CheckCircle2 size={15} /> : <Save size={15} />}
                  {savedNotice ? `${t("dailyCashDrawer", "Daily Cash")}: ${t("entrySaved", "Saved!")}` : `${t("save", "Save")} ${t("dailyCashDrawer", "Daily Cash")}`}
                </button>
              </div>
            </Card>

            {/* Denomination Counter */}
            <Card className="p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {t("gallaCashCounter", "Physical Cash Counter")}
                </h2>
                <span className="text-sm font-bold tabular-nums text-emerald-700">
                  ₹{physicalTotal.toLocaleString("en-IN")}
                </span>
              </div>
              <div className="space-y-2">
                {DENOMINATIONS.map((denom) => {
                  const qty = parseInt(counts[denom], 10) || 0;
                  return (
                    <div key={denom} className="grid grid-cols-12 items-center gap-2 text-xs">
                      <span className="col-span-3 font-bold tabular-nums text-slate-700 dark:text-slate-200">
                        ₹{denom}
                      </span>
                      <span className="col-span-1 text-center text-slate-400">×</span>
                      <input
                        type="number"
                        min="0"
                        value={counts[denom]}
                        onChange={(e) =>
                          setCounts((prev) => ({ ...prev, [denom]: e.target.value }))
                        }
                        placeholder="0"
                        className="col-span-4 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-[#4285F4]"
                      />
                      <span className="col-span-4 text-right font-bold tabular-nums text-slate-700 dark:text-slate-200">
                        ₹{(denom * qty).toLocaleString("en-IN")}
                      </span>
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>

          {/* Day's Transactions */}
          <Card className="p-5">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
              {c.txOn} {date} ({data?.entries?.length || 0})
            </h2>
            {loading ? (
              <p className="text-xs text-slate-400 py-6 text-center">{c.loadingTx}</p>
            ) : !data?.entries?.length ? (
              <p className="text-xs text-slate-400 py-6 text-center">{c.noEntries}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold tracking-normal text-slate-400">
                      <th className="py-2 pr-3">{c.custNoteCol}</th>
                      <th className="py-2 px-2">{c.typeCol}</th>
                      <th className="py-2 px-2">{c.modeCol}</th>
                      <th className="py-2 pl-2 text-right">{c.amountCol}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.entries.map((entry) => {
                      const rawMode = entry.paymentMethod || entry.paymentMode || c.unspecified;
                      const modeDisplay =
                        rawMode.toLowerCase() === "cash"
                          ? t("modeCash", "Cash")
                          : rawMode.toLowerCase() === "upi"
                          ? t("modeUpi", "UPI")
                          : rawMode.toLowerCase() === "bank"
                          ? t("modeBank", "Bank")
                          : rawMode;
                      return (
                      <tr key={entry._id} className="border-b border-slate-100 dark:border-slate-800/70 last:border-0">
                        <td className="py-2.5 pr-3">
                          <p className="font-bold text-slate-800 dark:text-slate-100">
                            {entry.customerId?.name || c.shopCashbook}
                          </p>
                          <p className="text-[11px] text-slate-400">{entry.note || "-"}</p>
                        </td>
                        <td className="py-2.5 px-2 text-[10px] font-bold text-slate-500">
                          {c.types[entry.type] || entry.type}
                        </td>
                        <td className="py-2.5 px-2 text-[10px] font-bold text-[#4285F4]">
                          {entry.type === "credit" ? "-" : modeDisplay}
                        </td>
                        <td
                          className={`py-2.5 pl-2 text-right font-bold tabular-nums ${
                            entry.type === "credit" || entry.type === "cashbook_out"
                              ? "text-red-600"
                              : "text-emerald-700"
                          }`}
                        >
                          ₹{Number(entry.amount).toLocaleString("en-IN")}
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* Saved Snapshots */}
          {snapshots.length > 0 && (
            <Card className="p-5 print:hidden">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-3">
                <History size={15} className="text-[#4285F4]" /> {t("gallaSavedSnapshots", "Saved Cash Snapshots")}
              </h2>
              <div className="space-y-2">
                {snapshots.slice(0, 7).map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 text-xs"
                  >
                    <div>
                      <p className="font-bold text-slate-800 dark:text-slate-100">{s.date}</p>
                      <p className="text-[11px] text-slate-400">
                        {c.expectedShort} ₹{s.expectedClosing.toLocaleString("en-IN")} · {c.countedShort} ₹{s.physicalTotal.toLocaleString("en-IN")}
                      </p>
                    </div>
                    <span
                      className={`font-bold tabular-nums ${
                        s.variance === 0
                          ? "text-emerald-700"
                          : s.variance > 0
                          ? "text-[#4285F4]"
                          : "text-rose-500"
                      }`}
                    >
                      {s.variance === 0 ? c.exactShort : `${s.variance > 0 ? "+" : ""}₹${s.variance.toLocaleString("en-IN")}`}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>

      {eodDigest && (
        <div
          onClick={() => setEodDigest(null)}
          className="fixed inset-0 z-[80] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {c.eodTitle}
              </h3>
              <button
                onClick={() => setEodDigest(null)}
                aria-label={t("close", "Close")}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <pre className="p-3.5 rounded-xl bg-[#F4F9FD] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap font-sans leading-relaxed max-h-72 overflow-y-auto">
              {eodDigest.message || eodDigest.digestText}
            </pre>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(eodDigest.message || eodDigest.digestText || "");
                  setCopiedDigest(true);
                  setTimeout(() => setCopiedDigest(false), 2000);
                }}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
              >
                {copiedDigest ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
                {copiedDigest ? c.copied : c.copy}
              </button>
              <a
                href={eodDigest.whatsappUrl || `https://api.whatsapp.com/send?text=${encodeURIComponent(eodDigest.message || eodDigest.digestText || "")}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <Share2 size={14} /> {c.sendWa}
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
    </OwnerLockGate>
  );
}
