"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Trash2,
  RotateCcw,
  History,
  AlertTriangle,
  Lock,
  ListChecks,
  Search,
} from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { useAuth } from "@/context/AuthContext";
import { useT } from "@/lib/i18n";
import { Card } from "@/components/ui";
import OwnerLockGate from "@/components/security/OwnerLockGate";

const HISTORY_COPY = {
  en: {
    lockTitle: "Transactions & Audit Locked",
    lockSub: "Unlock Owner Desk to view transactions, deleted bills, and edit logs.",
    subtitle: "All active ledger entries, deleted bills, and edit revisions",
    counter: "Counter",
    munimNotice: "Staff Counter mode: you can restore entries, while permanent delete stays locked to the Shop Owner.",
    restoreErr: "Could not restore entry.",
    deleteErr: "Only Owner Desk can permanently delete entries.",
    loading: "Loading history...",
    searchPh: "Search customer, note, or amount...",
    filters: { all: "All", credit: "Credit", payment: "Received", cashbook_in: "Cash In", cashbook_out: "Expense" },
    types: { credit: "Credit", payment: "Payment", cashbook_in: "Cash In", cashbook_out: "Expense" },
    noTxTitle: "No transactions found",
    noTxDesc: "Recorded credits, payments, and cashbook entries will appear here.",
    shopCashbook: "Shop Cashbook",
    creditNoteFallback: "Credit entry",
    paymentNoteFallback: "Payment received",
    trashEmptyTitle: "Trash is empty",
    trashEmptyDesc: "Deleted entries appear here so you can restore them anytime.",
    unknownCustomer: "Unknown Customer",
    byLabel: "By",
    deletedAt: "Deleted",
    ownerOnly: "Owner only",
    noEditsTitle: "No edits recorded yet",
    noEditsDesc: "Every transaction edit saves a before-and-after snapshot here.",
    customerFallback: "Customer",
    revOne: "revision",
    revMany: "revisions",
    statuses: { paid: "paid", pending: "pending", overdue: "overdue" },
  },
  hi: {
    lockTitle: "लेन-देन और ऑडिट लॉक है",
    lockSub: "सभी लेन-देन, हटाए गए बिल और बदलाव देखने के लिए मालिक डेस्क अनलॉक करें।",
    subtitle: "सभी सक्रिय खाता एंट्री, हटाए गए बिल और सुधार इतिहास",
    counter: "काउंटर",
    munimNotice: "स्टाफ काउंटर मोड: आप एंट्री वापस ला सकते हैं, लेकिन स्थायी रूप से हटाना केवल दुकान मालिक कर सकते हैं।",
    restoreErr: "एंट्री वापस नहीं लाई जा सकी।",
    deleteErr: "केवल मालिक डेस्क ही एंट्री स्थायी रूप से हटा सकता है।",
    loading: "इतिहास लोड हो रहा है...",
    searchPh: "ग्राहक, नोट या राशि खोजें...",
    filters: { all: "सभी", credit: "उधार", payment: "जमा", cashbook_in: "नकद आवक", cashbook_out: "खर्च" },
    types: { credit: "उधार", payment: "भुगतान", cashbook_in: "नकद आवक", cashbook_out: "खर्च" },
    noTxTitle: "कोई लेन-देन नहीं मिला",
    noTxDesc: "दर्ज किए गए उधार, भुगतान और कैशबुक एंट्री यहाँ दिखेंगी।",
    shopCashbook: "दुकान कैशबुक",
    creditNoteFallback: "उधार एंट्री",
    paymentNoteFallback: "भुगतान प्राप्त",
    trashEmptyTitle: "ट्रैश खाली है",
    trashEmptyDesc: "हटाई गई एंट्री यहाँ रहती हैं ताकि आप उन्हें कभी भी वापस ला सकें।",
    unknownCustomer: "अज्ञात ग्राहक",
    byLabel: "द्वारा",
    deletedAt: "हटाया गया",
    ownerOnly: "केवल मालिक",
    noEditsTitle: "अभी कोई बदलाव दर्ज नहीं है",
    noEditsDesc: "हर एंट्री बदलने पर पहले और बाद का रिकॉर्ड यहाँ सेव होता है।",
    customerFallback: "ग्राहक",
    revOne: "बदलाव",
    revMany: "बदलाव",
    statuses: { paid: "चुकता", pending: "बाकी", overdue: "देय" },
  },
  mr: {
    lockTitle: "व्यवहार व ऑडिट लॉक आहे",
    lockSub: "सर्व व्यवहार, हटवलेली बिले आणि बदल पाहण्यासाठी मालक डेस्क अनलॉक करा.",
    subtitle: "सर्व सक्रिय नोंदी, हटवलेली बिले आणि बदलांचा इतिहास",
    counter: "काउंटर",
    munimNotice: "स्टाफ काउंटर मोड: तुम्ही नोंद परत आणू शकता, पण कायमची हटवणे फक्त मालकच करू शकतात.",
    restoreErr: "नोंद परत आणता आली नाही.",
    deleteErr: "केवळ मालक डेस्क कायमस्वरूपी नोंदी हटवू शकतो.",
    loading: "इतिहास लोड होत आहे...",
    searchPh: "ग्राहक, टीप किंवा रक्कम शोधा...",
    filters: { all: "सर्व", credit: "उधार", payment: "जमा", cashbook_in: "रोख आवक", cashbook_out: "खर्च" },
    types: { credit: "उधार", payment: "जमा", cashbook_in: "रोख आवक", cashbook_out: "खर्च" },
    noTxTitle: "कोणतेही व्यवहार आढळले नाहीत",
    noTxDesc: "नोंदवलेले उधार, जमा आणि कॅशबुक व्यवहार येथे दिसतील.",
    shopCashbook: "दुकान कॅशबुक",
    creditNoteFallback: "उधार नोंद",
    paymentNoteFallback: "पैसे जमा",
    trashEmptyTitle: "कचरापेटी रिकामी आहे",
    trashEmptyDesc: "हटवलेल्या नोंदी येथे राहतात ज्यामुळे तुम्ही त्या कधीही परत आणू शकता.",
    unknownCustomer: "अज्ञात ग्राहक",
    byLabel: "द्वारे",
    deletedAt: "हटवले",
    ownerOnly: "फक्त मालक",
    noEditsTitle: "अद्याप कोणतेही बदल नाहीत",
    noEditsDesc: "प्रत्येक व्यवहार बदलापूर्वी व नंतरचा स्नॅपशॉट येथे जतन होतो.",
    customerFallback: "ग्राहक",
    revOne: "बदल",
    revMany: "बदल",
    statuses: { paid: "पूर्ण", pending: "बाकी", overdue: "मुदतबाह्य" },
  },
  gu: {
    lockTitle: "વ્યવહાર અને ઓડિટ લોક છે",
    lockSub: "વ્યવહારો, ડિલીટ કરેલા બિલ અને ફેરફારો જોવા માલિક ડેસ્ક અનલોક કરો.",
    subtitle: "બધી સક્રિય નોંધો, ડિલીટ કરેલા બિલ અને ફેરફાર ઇતિહાસ",
    counter: "કાઉન્ટર",
    munimNotice: "સ્ટાફ કાઉન્ટર મોડ: તમે નોંધ પાછી લાવી શકો છો, પરંતુ કાયમ માટે ડિલીટ માત્ર દુકાન માલિક કરી શકે.",
    restoreErr: "નોંધ પાછી લાવી શકાઈ નહીં.",
    deleteErr: "માત્ર માલિક ડેસ્ક જ કાયમ માટે નોંધ ડિલીટ કરી શકે છે.",
    loading: "ઇતિહાસ લોડ થઈ રહ્યો છે...",
    searchPh: "ગ્રાહક, નોટ અથવા રકમ શોધો...",
    filters: { all: "બધા", credit: "ઉધાર", payment: "જમા", cashbook_in: "રોકડ આવક", cashbook_out: "ખર્ચ" },
    types: { credit: "ઉધાર", payment: "ચુકવણી", cashbook_in: "રોકડ આવક", cashbook_out: "ખર્ચ" },
    noTxTitle: "કોઈ વ્યવહાર મળ્યો નથી",
    noTxDesc: "નોંધેલા ઉધાર, જમા અને કેશબુક વ્યવહારો અહીં દેખાશે.",
    shopCashbook: "દુકાન કેશબુક",
    creditNoteFallback: "ઉધાર નોંધ",
    paymentNoteFallback: "પૈસા મળ્યા",
    trashEmptyTitle: "ટ્રેશ ખાલી છે",
    trashEmptyDesc: "ડિલીટ કરેલી નોંધો અહીં રહે છે જેથી તમે ગમે ત્યારે પાછી લાવી શકો.",
    unknownCustomer: "અજાણ્યા ગ્રાહક",
    byLabel: "દ્વારા",
    deletedAt: "ડિલીટ કર્યું",
    ownerOnly: "માત્ર માલિક",
    noEditsTitle: "હજી કોઈ ફેરફાર નથી",
    noEditsDesc: "દરેક ફેરફાર પહેલાં અને પછીનો રેકોર્ડ અહીં સાચવાય છે.",
    customerFallback: "ગ્રાહક",
    revOne: "ફેરફાર",
    revMany: "ફેરફારો",
    statuses: { paid: "ચૂકવેલ", pending: "બાકી", overdue: "બાકી મુદત" },
  },
  bn: {
    lockTitle: "লেনদেন ও অডিট লক করা",
    lockSub: "লেনদেন, মুছে ফেলা বিল ও সম্পাদনার ইতিহাস দেখতে মালিক ডেস্ক আনলক করুন।",
    subtitle: "সক্রিয় খাতার এন্ট্রি, মুছে ফেলা বিল ও সংশোধনের তালিকা",
    counter: "কাউন্টার",
    munimNotice: "স্টাফ কাউন্টার মোড: আপনি এন্ট্রি পুনরুদ্ধার করতে পারবেন, স্থায়ীভাবে মোছা শুধু দোকানের মালিকের জন্য।",
    restoreErr: "এন্ট্রি পুনরুদ্ধার করা যায়নি।",
    deleteErr: "শুধু মালিক ডেস্ক স্থায়ীভাবে এন্ট্রি মুছতে পারে।",
    loading: "ইতিহাস লোড হচ্ছে...",
    searchPh: "গ্রাহক, নোট বা টাকা খুঁজুন...",
    filters: { all: "সব", credit: "বাকি", payment: "জমা", cashbook_in: "নগদ আয়", cashbook_out: "খরচ" },
    types: { credit: "বাকি", payment: "পেমেন্ট", cashbook_in: "নগদ আয়", cashbook_out: "খরচ" },
    noTxTitle: "কোনো লেনদেন পাওয়া যায়নি",
    noTxDesc: "নথিভুক্ত বাকি, পেমেন্ট ও ক্যাশবুক এন্ট্রি এখানে দেখা যাবে।",
    shopCashbook: "দোকান ক্যাশবুক",
    creditNoteFallback: "বাকির এন্ট্রি",
    paymentNoteFallback: "টাকা জমা",
    trashEmptyTitle: "ট্র্যাশ খালি",
    trashEmptyDesc: "মুছে ফেলা এন্ট্রি এখানে থাকে যাতে যেকোনো সময় ফিরিয়ে আনা যায়।",
    unknownCustomer: "অজানা গ্রাহক",
    byLabel: "দ্বারা",
    deletedAt: "মোছা হয়েছে",
    ownerOnly: "শুধু মালিক",
    noEditsTitle: "এখনও কোনো পরিবর্তন হয়নি",
    noEditsDesc: "প্রতিটি পরিবর্তনের আগের ও পরের হিসাব এখানে সংরক্ষিত থাকে।",
    customerFallback: "গ্রাহক",
    revOne: "সংশোধন",
    revMany: "সংশোধন",
    statuses: { paid: "পরিশোধিত", pending: "বাকি", overdue: "বকেয়া" },
  },
  te: {
    lockTitle: "లావాదేవీలు & ఆడిట్ లాక్ చేయబడ్డాయి",
    lockSub: "లావాదేవీలు, తొలగించిన బిల్లులు చూడటానికి ఓనర్ డెస్క్ అన్‌లాక్ చేయండి.",
    subtitle: "అన్ని యాక్టివ్ ఖాతా ఎంట్రీలు, తొలగించిన బిల్లులు మరియు మార్పుల చరిత్ర",
    counter: "కౌంటర్",
    munimNotice: "స్టాఫ్ కౌంటర్ మోడ్: మీరు ఎంట్రీలను పునరుద్ధరించవచ్చు, శాశ్వత తొలగింపు ఓనర్‌కు మాత్రమే పరిమితం.",
    restoreErr: "ఎంట్రీని పునరుద్ధరించలేకపోయాము.",
    deleteErr: "ఓనర్ డెస్క్ మాత్రమే శాశ్వతంగా తొలగించగలదు.",
    loading: "చరిత్ర లోడ్ అవుతోంది...",
    searchPh: "కస్టమర్, నోట్ లేదా మొత్తం వెతకండి...",
    filters: { all: "అన్నీ", credit: "అప్పు", payment: "జమ", cashbook_in: "నగదు", cashbook_out: "ఖర్చు" },
    types: { credit: "అప్పు", payment: "చెల్లింపు", cashbook_in: "నగదు", cashbook_out: "ఖర్చు" },
    noTxTitle: "లావాదేవీలు కనుగొనబడలేదు",
    noTxDesc: "నమోదైన అప్పులు, చెల్లింపులు మరియు క్యాష్‌బుక్ ఎంట్రీలు ఇక్కడ కనిపిస్తాయి.",
    shopCashbook: "షాప్ క్యాష్‌బుక్",
    creditNoteFallback: "అప్పు ఎంట్రీ",
    paymentNoteFallback: "చెల్లింపు అందింది",
    trashEmptyTitle: "ట్రాష్ ఖాళీగా ఉంది",
    trashEmptyDesc: "తొలగించిన ఎంట్రీలు ఇక్కడ ఉంటాయి, ఎప్పుడైనా తిరిగి పొందవచ్చు.",
    unknownCustomer: "తెలియని కస్టమర్",
    byLabel: "ద్వారా",
    deletedAt: "తొలగించబడింది",
    ownerOnly: "ఓనర్ మాత్రమే",
    noEditsTitle: "ఇంకా మార్పులు నమోదు కాలేదు",
    noEditsDesc: "ప్రతి లావాదేవీ మార్పు ముందు-తర్వాత వివరాలు ఇక్కడ సేవ్ అవుతాయి.",
    customerFallback: "కస్టమర్",
    revOne: "మార్పు",
    revMany: "మార్పులు",
    statuses: { paid: "చెల్లించబడింది", pending: "బాకీ", overdue: "గడువు మీరింది" },
  },
  ta: {
    lockTitle: "பரிவர்த்தனைகள் பூட்டப்பட்டுள்ளன",
    lockSub: "பரிவர்த்தனைகள், நீக்கப்பட்ட பில்கள், மாற்றங்களை பார்க்க உரிமையாளர் பகுதியை திறக்கவும்.",
    subtitle: "அனைத்து கணக்கு பதிவுகள், நீக்கப்பட்ட பில்கள் மற்றும் திருத்தங்கள்",
    counter: "கவுண்டர்",
    munimNotice: "பணியாளர் கவுண்டர் முறை: பதிவுகளை மீட்கலாம்; நிரந்தரமாக நீக்க உரிமையாளருக்கு மட்டுமே அனுமதி.",
    restoreErr: "பதிவை மீட்க முடியவில்லை.",
    deleteErr: "உரிமையாளர் மட்டுமே நிரந்தரமாக நீக்க முடியும்.",
    loading: "வரலாறு ஏற்றப்படுகிறது...",
    searchPh: "வாடிக்கையாளர், குறிப்பு அல்லது தொகையை தேடு...",
    filters: { all: "அனைத்தும்", credit: "கடன்", payment: "வரவு", cashbook_in: "ரொக்க வரவு", cashbook_out: "செலவு" },
    types: { credit: "கடன்", payment: "பணம் வரவு", cashbook_in: "ரொக்க வரவு", cashbook_out: "செலவு" },
    noTxTitle: "பரிவர்த்தனைகள் இல்லை",
    noTxDesc: "பதிவு செய்யப்பட்ட கடன், வரவு மற்றும் ரொக்கப் புத்தக பதிவுகள் இங்கே தோன்றும்.",
    shopCashbook: "கடை ரொக்கப் புத்தகம்",
    creditNoteFallback: "கடன் பதிவு",
    paymentNoteFallback: "பணம் கிடைத்தது",
    trashEmptyTitle: "குப்பைத் தொட்டி காலியாக உள்ளது",
    trashEmptyDesc: "நீக்கப்பட்ட பதிவுகள் இங்கே இருக்கும், எப்போது வேண்டுமானாலும் மீட்கலாம்.",
    unknownCustomer: "தெரியாத வாடிக்கையாளர்",
    byLabel: "மூலம்",
    deletedAt: "நீக்கப்பட்டது",
    ownerOnly: "உரிமையாளர் மட்டும்",
    noEditsTitle: "இன்னும் திருத்தங்கள் இல்லை",
    noEditsDesc: "ஒவ்வொரு திருத்தத்தின் முன்பும் பின்பும் உள்ள நிலை இங்கே சேமிக்கப்படும்.",
    customerFallback: "வாடிக்கையாளர்",
    revOne: "திருத்தம்",
    revMany: "திருத்தங்கள்",
    statuses: { paid: "செலுத்தப்பட்டது", pending: "நிலுவை", overdue: "காலதாமதம்" },
  },
  kn: {
    lockTitle: "ವಹಿವಾಟು ಮತ್ತು ಆಡಿಟ್ ಲಾಕ್ ಆಗಿದೆ",
    lockSub: "ವಹಿವಾಟುಗಳು, ಅಳಿಸಿದ ಬಿಲ್‌ಗಳು ಮತ್ತು ತಿದ್ದುಪಡಿಗಳನ್ನು ನೋಡಲು ಮಾಲೀಕ ಡೆಸ್ಕ್ ಅನ್‌ಲಾಕ್ ಮಾಡಿ.",
    subtitle: "ಎಲ್ಲಾ ಸಕ್ರಿಯ ಖಾತೆ ದಾಖಲೆಗಳು, ಅಳಿಸಿದ ಬಿಲ್‌ಗಳು ಮತ್ತು ತಿದ್ದುಪಡಿ ಇತಿಹಾಸ",
    counter: "ಕೌಂಟರ್",
    munimNotice: "ಸಿಬ್ಬಂದಿ ಕೌಂಟರ್ ಮೋಡ್: ನೀವು ದಾಖಲೆಗಳನ್ನು ಮರುಸ್ಥಾಪಿಸಬಹುದು, ಶಾಶ್ವತ ಅಳಿಸುವಿಕೆ ಮಾಲೀಕರಿಗೆ ಮಾತ್ರ.",
    restoreErr: "ದಾಖಲೆಯನ್ನು ಮರುಸ್ಥಾಪಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.",
    deleteErr: "ಮಾಲೀಕ ಡೆಸ್ಕ್ ಮಾತ್ರ ಶಾಶ್ವತವಾಗಿ ಅಳಿಸಬಹುದು.",
    loading: "ಇತಿಹಾಸ ಲೋಡ್ ಆಗುತ್ತಿದೆ...",
    searchPh: "ಗ್ರಾಹಕ, ಟಿಪ್ಪಣಿ ಅಥವಾ ಮೊತ್ತ ಹುಡುಕಿ...",
    filters: { all: "ಎಲ್ಲಾ", credit: "ಸಾಲ", payment: "ಜಮಾ", cashbook_in: "ನಗದು", cashbook_out: "ಖರ್ಚು" },
    types: { credit: "ಸಾಲ", payment: "ಪಾವತಿ", cashbook_in: "ನಗದು", cashbook_out: "ಖರ್ಚು" },
    noTxTitle: "ಯಾವುದೇ ವಹಿವಾಟು ಕಂಡುಬಂದಿಲ್ಲ",
    noTxDesc: "ದಾಖಲಿಸಿದ ಸಾಲ, ಪಾವತಿ ಮತ್ತು ಕ್ಯಾಶ್‌ಬುಕ್ ದಾಖಲೆಗಳು ಇಲ್ಲಿ ಕಾಣಿಸುತ್ತವೆ.",
    shopCashbook: "ಅಂಗಡಿ ಕ್ಯಾಶ್‌ಬುಕ್",
    creditNoteFallback: "ಸಾಲ ದಾಖಲೆ",
    paymentNoteFallback: "ಪಾವತಿ ಸ್ವೀಕರಿಸಲಾಗಿದೆ",
    trashEmptyTitle: "ಟ್ರ್ಯಾಶ್ ಖಾಲಿಯಾಗಿದೆ",
    trashEmptyDesc: "ಅಳಿಸಿದ ದಾಖಲೆಗಳು ಇಲ್ಲಿರುತ್ತವೆ, ನೀವು ಯಾವಾಗ ಬೇಕಾದರೂ ಮರುಸ್ಥಾಪಿಸಬಹುದು.",
    unknownCustomer: "ಅಜ್ಞಾತ ಗ್ರಾಹಕ",
    byLabel: "ಮೂಲಕ",
    deletedAt: "ಅಳಿಸಲಾಗಿದೆ",
    ownerOnly: "ಮಾಲೀಕರಿಗೆ ಮಾತ್ರ",
    noEditsTitle: "ಇನ್ನೂ ಯಾವುದೇ ತಿದ್ದುಪಡಿಗಳಿಲ್ಲ",
    noEditsDesc: "ಪ್ರತಿ ವಹಿವಾಟು ಬದಲಾವಣೆಯ ಹಿಂದಿನ ಮತ್ತು ನಂತರದ ವಿವರ ಇಲ್ಲಿ ಉಳಿಯುತ್ತದೆ.",
    customerFallback: "ಗ್ರಾಹಕ",
    revOne: "ತಿದ್ದುಪಡಿ",
    revMany: "ತಿದ್ದುಪಡಿಗಳು",
    statuses: { paid: "ಪಾವತಿಸಲಾಗಿದೆ", pending: "ಬಾಕಿ", overdue: "ಅವಧಿ ಮೀರಿದೆ" },
  },
  pa: {
    lockTitle: "ਲੈਣ-ਦੇਣ ਅਤੇ ਆਡਿਟ ਲੌਕ ਹੈ",
    lockSub: "ਸਾਰੇ ਲੈਣ-ਦੇਣ, ਡਿਲੀਟ ਕੀਤੇ ਬਿੱਲ ਤੇ ਤਬਦੀਲੀਆਂ ਦੇਖਣ ਲਈ ਮਾਲਕ ਡੈਸਕ ਅਨਲੌਕ ਕਰੋ।",
    subtitle: "ਸਾਰੀਆਂ ਸਰਗਰਮ ਐਂਟਰੀਆਂ, ਡਿਲੀਟ ਬਿੱਲ ਅਤੇ ਸੋਧ ਇਤਿਹਾਸ",
    counter: "ਕਾਊਂਟਰ",
    munimNotice: "ਸਟਾਫ਼ ਕਾਊਂਟਰ ਮੋਡ: ਤੁਸੀਂ ਐਂਟਰੀ ਵਾਪਸ ਲਿਆ ਸਕਦੇ ਹੋ, ਪਰ ਪੱਕੇ ਤੌਰ ਤੇ ਮਿਟਾਉਣਾ ਸਿਰਫ਼ ਮਾਲਕ ਕਰ ਸਕਦਾ ਹੈ।",
    restoreErr: "ਐਂਟਰੀ ਵਾਪਸ ਨਹੀਂ ਲਿਆਂਦੀ ਜਾ ਸਕੀ।",
    deleteErr: "ਸਿਰਫ਼ ਮਾਲਕ ਡੈਸਕ ਹੀ ਪੱਕੇ ਤੌਰ ਤੇ ਮਿਟਾ ਸਕਦਾ ਹੈ।",
    loading: "ਇਤਿਹਾਸ ਲੋਡ ਹੋ ਰਿਹਾ ਹੈ...",
    searchPh: "ਗਾਹਕ, ਨੋਟ ਜਾਂ ਰਕਮ ਖੋਜੋ...",
    filters: { all: "ਸਾਰੇ", credit: "ਉਧਾਰ", payment: "ਜਮ੍ਹਾਂ", cashbook_in: "ਨਕਦ ਆਮਦ", cashbook_out: "ਖਰਚ" },
    types: { credit: "ਉਧਾਰ", payment: "ਭੁਗਤਾਨ", cashbook_in: "ਨਕਦ ਆਮਦ", cashbook_out: "ਖਰਚ" },
    noTxTitle: "ਕੋਈ ਲੈਣ-ਦੇਣ ਨਹੀਂ ਮਿਲਿਆ",
    noTxDesc: "ਦਰਜ ਉਧਾਰ, ਭੁਗਤਾਨ ਅਤੇ ਕੈਸ਼ਬੁੱਕ ਐਂਟਰੀਆਂ ਇੱਥੇ ਦਿਸਣਗੀਆਂ।",
    shopCashbook: "ਦੁਕਾਨ ਕੈਸ਼ਬੁੱਕ",
    creditNoteFallback: "ਉਧਾਰ ਐਂਟਰੀ",
    paymentNoteFallback: "ਭੁਗਤਾਨ ਮਿਲਿਆ",
    trashEmptyTitle: "ਟ੍ਰੈਸ਼ ਖਾਲੀ ਹੈ",
    trashEmptyDesc: "ਡਿਲੀਟ ਕੀਤੀਆਂ ਐਂਟਰੀਆਂ ਇੱਥੇ ਰਹਿੰਦੀਆਂ ਹਨ ਤਾਂ ਜੋ ਕਦੇ ਵੀ ਵਾਪਸ ਲਿਆਂਦੀਆਂ ਜਾ ਸਕਣ।",
    unknownCustomer: "ਅਣਜਾਣ ਗਾਹਕ",
    byLabel: "ਦੁਆਰਾ",
    deletedAt: "ਮਿਟਾਇਆ ਗਿਆ",
    ownerOnly: "ਸਿਰਫ਼ ਮਾਲਕ",
    noEditsTitle: "ਹਾਲੇ ਕੋਈ ਸੋਧ ਦਰਜ ਨਹੀਂ",
    noEditsDesc: "ਹਰ ਤਬਦੀਲੀ ਤੋਂ ਪਹਿਲਾਂ ਅਤੇ ਬਾਅਦ ਦਾ ਰਿਕਾਰਡ ਇੱਥੇ ਸੇਵ ਹੁੰਦਾ ਹੈ।",
    customerFallback: "ਗਾਹਕ",
    revOne: "ਸੋਧ",
    revMany: "ਸੋਧਾਂ",
    statuses: { paid: "ਭੁਗਤਾਨ", pending: "ਬਾਕੀ", overdue: "ਮਿਆਦ ਲੰਘੀ" },
  },
  ml: {
    lockTitle: "ഇടപാടുകളും ഓഡിറ്റും ലോക്കാണ്",
    lockSub: "ഇടപാടുകളും നീക്കിയ ബില്ലുകളും തിരുത്തലുകളും കാണാൻ ഓണർ ഡെസ്ക് അൺലോക്ക് ചെയ്യുക.",
    subtitle: "സജീവ എൻട്രികൾ, നീക്കം ചെയ്ത ബില്ലുകൾ, തിരുത്തൽ ചരിത്രം",
    counter: "കൗണ്ടർ",
    munimNotice: "സ്റ്റാഫ് കൗണ്ടർ മോഡ്: നിങ്ങൾക്ക് എൻട്രികൾ പുനഃസ്ഥാപിക്കാം; സ്ഥിരമായി നീക്കാൻ ഉടമയ്ക്ക് മാത്രമേ അനുമതിയുള്ളൂ.",
    restoreErr: "എൻട്രി പുനഃസ്ഥാപിക്കാൻ കഴിഞ്ഞില്ല.",
    deleteErr: "ഓണർ ഡെസ്കിന് മാത്രമേ സ്ഥിരമായി നീക്കം ചെയ്യാൻ കഴിയൂ.",
    loading: "ചരിത്രം ലോഡ് ചെയ്യുന്നു...",
    searchPh: "ഉപഭോക്താവ്, കുറിപ്പ് അല്ലെങ്കിൽ തുക തിരയുക...",
    filters: { all: "എല്ലാം", credit: "കടം", payment: "ലഭിച്ചത്", cashbook_in: "പണവരവ്", cashbook_out: "ചെലവ്" },
    types: { credit: "കടം", payment: "പേയ്മെന്റ്", cashbook_in: "പണവരവ്", cashbook_out: "ചെലവ്" },
    noTxTitle: "ഇടപാടുകളൊന്നും കണ്ടെത്തിയില്ല",
    noTxDesc: "രേഖപ്പെടുത്തിയ കടം, പേയ്മെന്റ്, കാഷ് ബുക്ക് എൻട്രികൾ ഇവിടെ കാണാം.",
    shopCashbook: "കട കാഷ് ബുക്ക്",
    creditNoteFallback: "കടം എൻട്രി",
    paymentNoteFallback: "പണം ലഭിച്ചു",
    trashEmptyTitle: "ട്രാഷ് ശൂന്യമാണ്",
    trashEmptyDesc: "നീക്കം ചെയ്ത എൻട്രികൾ എപ്പോൾ വേണമെങ്കിലും പുനഃസ്ഥാപിക്കാൻ ഇവിടെ ഉണ്ടാകും.",
    unknownCustomer: "അജ്ഞാത ഉപഭോക്താവ്",
    byLabel: "ചെയ്തത്",
    deletedAt: "നീക്കം ചെയ്തു",
    ownerOnly: "ഉടമ മാത്രം",
    noEditsTitle: "തിരുത്തലുകളൊന്നും ഇതുവരെയില്ല",
    noEditsDesc: "ഓരോ ഇടപാട് തിരുത്തലിന്റെയും മുൻപും ശേഷവുമുള്ള വിവരം ഇവിടെ സൂക്ഷിക്കും.",
    customerFallback: "ഉപഭോക്താവ്",
    revOne: "തിരുത്തൽ",
    revMany: "തിരുത്തലുകൾ",
    statuses: { paid: "നൽകി", pending: "ബാക്കി", overdue: "കാലാവധി കഴിഞ്ഞു" },
  },
  bho: {
    lockTitle: "लेन-देन आ ऑडिट लॉक बा",
    lockSub: "सब लेन-देन, हटावल बिल आ बदलाव देखे खातिर मालिक डेस्क अनलॉक करीं।",
    subtitle: "सब सक्रिय खाता एंट्री, हटावल बिल आ सुधार इतिहास",
    counter: "काउंटर",
    munimNotice: "स्टाफ काउंटर मोड: रउआँ एंट्री वापस ला सकीला, बाकिर हमेशा खातिर हटावल खाली दोकान मालिक कर सकेला।",
    restoreErr: "एंट्री वापस ना आ सकल।",
    deleteErr: "खाली मालिक डेस्क ही हमेशा खातिर एंट्री हटा सकेला।",
    loading: "इतिहास लोड हो रहल बा...",
    searchPh: "ग्राहक, नोट भा राशि खोजीं...",
    filters: { all: "सब", credit: "उधार", payment: "जमा", cashbook_in: "नगद आवक", cashbook_out: "खर्चा" },
    types: { credit: "उधार", payment: "भुगतान", cashbook_in: "नगद आवक", cashbook_out: "खर्चा" },
    noTxTitle: "कवनो लेन-देन ना मिलल",
    noTxDesc: "लिखल गइल उधार, भुगतान आ कैशबुक एंट्री इहाँ लउकी।",
    shopCashbook: "दोकान कैशबुक",
    creditNoteFallback: "उधार एंट्री",
    paymentNoteFallback: "पइसा मिलल",
    trashEmptyTitle: "ट्रैश खाली बा",
    trashEmptyDesc: "हटावल एंट्री इहाँ रहेला ताकि रउआँ कबो वापस ला सकीं।",
    unknownCustomer: "अनजान ग्राहक",
    byLabel: "द्वारा",
    deletedAt: "हटावल गइल",
    ownerOnly: "खाली मालिक",
    noEditsTitle: "अभी कवनो बदलाव नइखे",
    noEditsDesc: "हर एंट्री बदलला पर पहिलका आ बाद के रिकॉर्ड इहाँ सेव होला।",
    customerFallback: "ग्राहक",
    revOne: "बदलाव",
    revMany: "बदलाव",
    statuses: { paid: "चुकता", pending: "बाकी", overdue: "देय" },
  },
  or: {
    lockTitle: "କାରବାର ଓ ଅଡିଟ୍ ଲକ୍ ଅଛି",
    lockSub: "ସମସ୍ତ କାରବାର, ବିଲୋପ ବିଲ୍ ଓ ପରିବର୍ତ୍ତନ ଦେଖିବା ପାଇଁ ମାଲିକ ଡେସ୍କ ଅନଲକ୍ କରନ୍ତୁ।",
    subtitle: "ସମସ୍ତ ସକ୍ରିୟ ଖାତା ଏଣ୍ଟ୍ରି, ବିଲୋପ ବିଲ୍ ଓ ସଂଶୋଧନ ଇତିହାସ",
    counter: "କାଉଣ୍ଟର",
    munimNotice: "ଷ୍ଟାଫ୍ କାଉଣ୍ଟର ମୋଡ୍: ଆପଣ ଏଣ୍ଟ୍ରି ଫେରାଇ ପାରିବେ, କିନ୍ତୁ ସ୍ଥାୟୀ ଭାବେ ବିଲୋପ କେବଳ ମାଲିକ କରିପାରିବେ।",
    restoreErr: "ଏଣ୍ଟ୍ରି ଫେରାଇ ଅଣାଯାଇ ପାରିଲା ନାହିଁ।",
    deleteErr: "କେବଳ ମାଲିକ ଡେସ୍କ ସ୍ଥାୟୀ ଭାବେ ଏଣ୍ଟ୍ରି ବିଲୋପ କରିପାରିବେ।",
    loading: "ଇତିହାସ ଲୋଡ୍ ହେଉଛି...",
    searchPh: "ଗ୍ରାହକ, ନୋଟ୍ କିମ୍ବା ପରିମାଣ ଖୋଜନ୍ତୁ...",
    filters: { all: "ସବୁ", credit: "ଉଧାର", payment: "ଜମା", cashbook_in: "ନଗଦ ଆୟ", cashbook_out: "ଖର୍ଚ୍ଚ" },
    types: { credit: "ଉଧାର", payment: "ପେମେଣ୍ଟ", cashbook_in: "ନଗଦ ଆୟ", cashbook_out: "ଖର୍ଚ୍ଚ" },
    noTxTitle: "କୌଣସି କାରବାର ମିଳିଲା ନାହିଁ",
    noTxDesc: "ଲିପିବଦ୍ଧ ଉଧାର, ପେମେଣ୍ଟ ଓ କ୍ୟାଶବୁକ୍ ଏଣ୍ଟ୍ରି ଏଠାରେ ଦେଖାଯିବ।",
    shopCashbook: "ଦୋକାନ କ୍ୟାଶବୁକ୍",
    creditNoteFallback: "ଉଧାର ଏଣ୍ଟ୍ରି",
    paymentNoteFallback: "ଟଙ୍କା ମିଳିଲା",
    trashEmptyTitle: "ଟ୍ରାଶ୍ ଖାଲି ଅଛି",
    trashEmptyDesc: "ବିଲୋପ ହୋଇଥିବା ଏଣ୍ଟ୍ରି ଏଠାରେ ରହେ ଯାହା ଦ୍ୱାରା ଆପଣ ଯେକୌଣସି ସମୟରେ ଫେରାଇ ପାରିବେ।",
    unknownCustomer: "ଅଜଣା ଗ୍ରାହକ",
    byLabel: "ଦ୍ୱାରା",
    deletedAt: "ବିଲୋପ ହୋଇଛି",
    ownerOnly: "କେବଳ ମାଲିକ",
    noEditsTitle: "ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ପରିବର୍ତ୍ତନ ନାହିଁ",
    noEditsDesc: "ପ୍ରତି ପରିବର୍ତ୍ତନର ପୂର୍ବ ଓ ପର ଅବସ୍ଥା ଏଠାରେ ସଞ୍ଚିତ ହୁଏ।",
    customerFallback: "ଗ୍ରାହକ",
    revOne: "ସଂଶୋଧନ",
    revMany: "ସଂଶୋଧନ",
    statuses: { paid: "ପୈଠ", pending: "ବାକି", overdue: "ଅତିବାହିତ" },
  },
};

export default function HistoryTrashPage() {
  const router = useRouter();
  const { activeStaff, user, loading: authLoading } = useAuth();
  const { t, lang } = useT();
  const h = HISTORY_COPY[lang] || HISTORY_COPY.en;
  const isMunim = activeStaff?.role === "munim";
  const [tab, setTab] = useState("all"); // "all" | "trash" | "edits"
  const [transactions, setTransactions] = useState([]);
  const [trash, setTrash] = useState([]);
  const [edits, setEdits] = useState([]);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState("");

  const typeFilters = useMemo(
    () => [
      { id: "all", label: h.filters.all },
      { id: "credit", label: h.filters.credit },
      { id: "payment", label: h.filters.payment },
      { id: "cashbook_in", label: h.filters.cashbook_in },
      { id: "cashbook_out", label: h.filters.cashbook_out },
    ],
    [h]
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [allRes, trashRes, editsRes] = await Promise.all([
        apiClient.getEntries({ limit: 100 }),
        apiClient.getTrashEntries(),
        apiClient.getEntries({ hasHistory: "true", limit: 100 }),
      ]);
      const allItems = allRes?.data?.items || allRes?.data?.entries || [];
      setTransactions(allRes?.success && Array.isArray(allItems) ? allItems : []);

      if (trashRes?.success && Array.isArray(trashRes.data?.items)) {
        setTrash(trashRes.data.items);
      } else {
        setTrash([]);
      }
      const editItems = editsRes?.data?.items || editsRes?.data?.entries || [];
      if (editsRes?.success && Array.isArray(editItems)) {
        setEdits(editItems);
      } else {
        setEdits([]);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading || !user) return;
    loadAll();
  }, [loadAll, authLoading, user?.id, user?._id]);

  const filteredTransactions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((entry) => {
      if (typeFilter !== "all" && entry.type !== typeFilter) return false;
      if (!q) return true;
      const custName = (entry.customerId?.name || entry.customerName || "Cashbook").toLowerCase();
      const note = (entry.note || "").toLowerCase();
      const amt = String(entry.amount || "");
      return custName.includes(q) || note.includes(q) || amt.includes(q);
    });
  }, [transactions, search, typeFilter]);

  const handleRestore = async (id) => {
    setActionError("");
    setBusyId(id);
    try {
      await apiClient.restoreEntry(id);
      await loadAll();
    } catch (err) {
      setActionError(err.message || h.restoreErr);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeletePermanent = async (id) => {
    if (isMunim) return;
    setActionError("");
    setBusyId(id);
    try {
      await apiClient.deleteEntryPermanent(id);
      await loadAll();
    } catch (err) {
      setActionError(err.message || h.deleteErr);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <OwnerLockGate title={h.lockTitle} subtitle={h.lockSub}>
    <div className="min-h-screen bg-[#F6F8FB] dark:bg-[#0D1117] pb-28 lg:pb-12 px-4 sm:px-6 pt-8">
      <div className="max-w-3xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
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
                {lang === "en" ? <>Transactions &amp; History</> : t("navHistory", "Bill History")}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {h.subtitle}
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            {h.counter}: {activeStaff?.name || t("ownerDesk", "Owner Desk")}
          </span>
        </div>

        {isMunim && (
          <div className="flex items-center gap-2.5 p-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-800">
            <Lock size={15} className="shrink-0" />
            <span>
              {h.munimNotice}
            </span>
          </div>
        )}

        {actionError && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/40 text-xs font-semibold text-rose-700 dark:text-rose-300">
            {actionError}
          </div>
        )}

        {/* Tabs */}
        <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-slate-200/80 dark:bg-slate-900">
          <button
            onClick={() => setTab("all")}
            className={`py-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              tab === "all"
                ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm"
                : "text-slate-600 dark:text-slate-400"
            }`}
          >
            <ListChecks size={14} /> {t("histAll", "All")} ({transactions.length})
          </button>
          <button
            onClick={() => setTab("trash")}
            className={`py-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              tab === "trash"
                ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm"
                : "text-slate-600 dark:text-slate-400"
            }`}
          >
            <Trash2 size={14} /> {t("histTrash", "Trash")} ({trash.length})
          </button>
          <button
            onClick={() => setTab("edits")}
            className={`py-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              tab === "edits"
                ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm"
                : "text-slate-600 dark:text-slate-400"
            }`}
          >
            <History size={14} /> {t("histEdits", "Edits")} ({edits.length})
          </button>
        </div>

        {loading ? (
          <Card className="p-8 text-center text-xs text-slate-400">{h.loading}</Card>
        ) : tab === "all" ? (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={h.searchPh}
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {typeFilters.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setTypeFilter(f.id)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      typeFilter === f.id
                        ? "bg-[#1D4ED8] text-white border-[#1D4ED8]"
                        : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredTransactions.length === 0 ? (
              <Card className="p-10 text-center">
                <ListChecks size={28} className="mx-auto mb-2.5 text-slate-300" />
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">{h.noTxTitle}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {h.noTxDesc}
                </p>
              </Card>
            ) : (
              <div className="space-y-2.5">
                {filteredTransactions.map((entry) => {
                  const isOut = entry.type === "credit" || entry.type === "cashbook_out";
                  const custId = entry.customerId?._id || (typeof entry.customerId === "string" ? entry.customerId : null);
                  return (
                    <Card
                      key={entry._id}
                      onClick={custId ? () => router.push(`/customers/${custId}`) : undefined}
                      className={`p-4 flex items-center justify-between gap-3 ${custId ? "cursor-pointer hover:border-blue-300" : ""}`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-bold text-slate-800 dark:text-slate-100 break-words [overflow-wrap:anywhere]">
                            {entry.customerId?.name || entry.customerName || h.shopCashbook}
                          </p>
                          <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                            {h.types[entry.type] || entry.type}
                          </span>
                          {entry.status && (
                            <span
                              className={`text-[10px] font-bold ${
                                entry.status === "overdue"
                                  ? "text-rose-600"
                                  : entry.status === "paid"
                                  ? "text-emerald-600"
                                  : "text-amber-600"
                              }`}
                            >
                              {h.statuses[entry.status] || entry.status}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 break-words">
                          {entry.note || (entry.type === "credit" ? h.creditNoteFallback : h.paymentNoteFallback)}
                        </p>
                        <p className="text-[10px] text-slate-400 mt-1">
                          {entry.createdAt
                            ? new Date(entry.createdAt).toLocaleString("en-IN", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                              })
                            : ""}
                          {entry.paymentMode || entry.paymentMethod ? ` · ${(entry.paymentMode || entry.paymentMethod).toUpperCase()}` : ""}
                        </p>
                      </div>
                      <span
                        className={`text-sm font-bold tabular-nums shrink-0 ${
                          isOut ? "text-rose-600 dark:text-rose-400" : "text-emerald-700 dark:text-emerald-400"
                        }`}
                      >
                        {isOut ? "−" : "+"}₹{Number(entry.amount || 0).toLocaleString("en-IN")}
                      </span>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        ) : tab === "trash" ? (
          trash.length === 0 ? (
            <Card className="p-10 text-center">
              <Trash2 size={28} className="mx-auto mb-2.5 text-slate-300" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">{h.trashEmptyTitle}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {h.trashEmptyDesc}
              </p>
            </Card>
          ) : (
            <div className="space-y-3">
              {trash.map((item) => (
                <Card key={item._id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-slate-800 dark:text-slate-100 break-words [overflow-wrap:anywhere]">
                        {item.customerId?.name || h.unknownCustomer}
                      </p>
                      <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                        {h.types[item.type] || item.type}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {item.note || "-"} {item.recordedBy ? `· ${h.byLabel} ${item.recordedBy}` : ""}
                    </p>
                    <p className="text-[10px] text-rose-500 mt-1">
                      {h.deletedAt} {item.deletedAt ? new Date(item.deletedAt).toLocaleString("en-IN") : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold tabular-nums text-slate-900 dark:text-white mr-2">
                      ₹{Number(item.amount || 0).toLocaleString("en-IN")}
                    </span>
                    <button
                      onClick={() => handleRestore(item._id)}
                      disabled={busyId === item._id}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw size={12} /> {t("histRestore", "Restore")}
                    </button>
                    {!isMunim ? (
                      <button
                        onClick={() => handleDeletePermanent(item._id)}
                        disabled={busyId === item._id}
                        className="px-3 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 border border-rose-200 dark:border-rose-900/40 text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <AlertTriangle size={12} /> {t("histDeleteForever", "Delete Forever")}
                      </button>
                    ) : (
                      <span className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[11px] font-semibold inline-flex items-center gap-1">
                        <Lock size={11} /> {h.ownerOnly}
                      </span>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )
        ) : edits.length === 0 ? (
          <Card className="p-10 text-center">
            <History size={28} className="mx-auto mb-2.5 text-slate-300" />
            <p className="text-sm font-bold text-slate-700 dark:text-slate-200">{h.noEditsTitle}</p>
            <p className="text-xs text-slate-400 mt-1">
              {h.noEditsDesc}
            </p>
          </Card>
        ) : (
          <div className="space-y-3">
            {edits.map((entry) => (
              <Card key={entry._id} className="p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-100 break-words [overflow-wrap:anywhere]">
                      {entry.customerId?.name || h.customerFallback}: ₹{Number(entry.amount || 0).toLocaleString("en-IN")}
                    </p>
                    <p className="text-xs text-slate-400 break-words">{entry.note}</p>
                  </div>
                  <span className="text-[10px] font-bold text-slate-600 shrink-0">
                    {entry.history?.length || 0} {entry.history?.length === 1 ? h.revOne : h.revMany}
                  </span>
                </div>
                <div className="space-y-1.5 border-t border-slate-100 dark:border-slate-800 pt-2.5">
                  {(entry.history || []).map((rev, idx) => (
                    <div
                      key={idx}
                      className="text-[11px] bg-slate-50 dark:bg-slate-950 rounded-lg px-3 py-2 border border-slate-100 dark:border-slate-800"
                    >
                      <span className="font-bold text-slate-500">
                        {new Date(rev.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                      </span>
                      <div className="mt-1 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        <span className="text-rose-600 dark:text-rose-400">
                          {t("histBefore", "Before")}: ₹{Number(rev.before?.amount || 0).toLocaleString("en-IN")} · {h.types[rev.before?.type] || rev.before?.type} · {rev.before?.note || "-"}
                        </span>
                        <span className="text-emerald-700 dark:text-emerald-400">
                          {t("histAfter", "After")}: ₹{Number(rev.after?.amount || 0).toLocaleString("en-IN")} · {h.types[rev.after?.type] || rev.after?.type} · {rev.after?.note || "-"}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
    </OwnerLockGate>
  );
}
