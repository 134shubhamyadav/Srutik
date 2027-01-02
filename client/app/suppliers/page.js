"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { Truck, Plus, ArrowUpRight, ArrowDownLeft, X, CheckCircle2, Phone, Search, Pencil } from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { PageHeader, Card, StatsCard, Loader } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { useAuth } from "@/context/AuthContext";
import OwnerLockGate from "@/components/security/OwnerLockGate";

const SUPPLIER_COPY = {
  en: {
    lockTitle: "Suppliers Ledger Locked",
    lockSub: "Unlock Owner Desk to view wholesaler bills and payable balances.",
    subtitle: "Track wholesaler stock bills & payments you need to give",
    searchPh: "Search wholesalers by name, category, or phone...",
    noSuppliers: "No suppliers added yet.",
    noMatch: "No matching wholesalers found.",
    duePrefix: "Due",
    loadingLedger: "Loading supplier ledger...",
    selectPrompt: "Select a wholesaler to view bills and payments.",
    amountPh: "Amount ₹",
    billNotePh: "Bill No. / Note",
    addModalTitle: "Add Wholesaler / Supplier",
    editModalTitle: "Edit Wholesaler / Supplier",
    agencyName: "Wholesaler / Agency Name",
    category: "Category",
    categoryPh: "Category (e.g. Grains, Dairy, Kirana)",
    phoneLabel: "Phone",
    phonePh: "10-digit mobile number",
    phone10Opt: "10-digit Phone (optional)",
    saveSupplier: "Save Supplier",
    toastAdded: "Supplier added.",
    errAdd: "Could not add supplier.",
    toastUpdated: "Supplier updated.",
    errUpdate: "Could not update supplier.",
    toastBillSaved: "Stock bill saved.",
    toastPaySaved: "Supplier payment saved.",
    errSaveEntry: "Could not save entry.",
  },
  hi: {
    lockTitle: "व्यापारी खाता लॉक है",
    lockSub: "व्यापारी बिल और बकाया देखने के लिए मालिक डेस्क अनलॉक करें।",
    subtitle: "व्यापारी के माल के बिल और दिए गए भुगतान का हिसाब रखें",
    searchPh: "नाम, श्रेणी या फ़ोन से व्यापारी खोजें...",
    noSuppliers: "अभी कोई व्यापारी नहीं जोड़ा गया है।",
    noMatch: "कोई मिलता-जुलता व्यापारी नहीं मिला।",
    duePrefix: "देय",
    loadingLedger: "व्यापारी खाता लोड हो रहा है...",
    selectPrompt: "बिल और भुगतान देखने के लिए व्यापारी चुनें।",
    amountPh: "राशि ₹",
    billNotePh: "बिल नं. / नोट",
    addModalTitle: "नया व्यापारी जोड़ें",
    editModalTitle: "व्यापारी विवरण बदलें",
    agencyName: "व्यापारी / एजेंसी का नाम",
    category: "श्रेणी",
    categoryPh: "श्रेणी (जैसे अनाज, डेयरी, किराना)",
    phoneLabel: "फ़ोन",
    phonePh: "10 अंकों का मोबाइल नंबर",
    phone10Opt: "10 अंकों का फ़ोन (वैकल्पिक)",
    saveSupplier: "व्यापारी सेव करें",
    toastAdded: "व्यापारी जुड़ गया।",
    errAdd: "व्यापारी जोड़ा नहीं जा सका।",
    toastUpdated: "व्यापारी अपडेट हुआ।",
    errUpdate: "व्यापारी अपडेट नहीं हो सका।",
    toastBillSaved: "माल का बिल सेव हो गया।",
    toastPaySaved: "व्यापारी भुगतान सेव हो गया।",
    errSaveEntry: "एंट्री सेव नहीं हो सकी।",
  },
  mr: {
    lockTitle: "व्यापारी खाते लॉक आहे",
    lockSub: "व्यापारी बिले आणि देय रक्कम पाहण्यासाठी मालक डेस्क अनलॉक करा.",
    subtitle: "होलसेल माल बिले व देय पेमेंटचा हिशोब ठेवा",
    searchPh: "नाव, प्रकार किंवा फोनने व्यापारी शोधा...",
    noSuppliers: "अद्याप कोणताही व्यापारी जोडलेला नाही.",
    noMatch: "जुळणारा व्यापारी सापडला नाही.",
    duePrefix: "देय",
    loadingLedger: "व्यापारी खाते लोड होत आहे...",
    selectPrompt: "बिले आणि पेमेंट पाहण्यासाठी व्यापारी निवडा.",
    amountPh: "रक्कम ₹",
    billNotePh: "बिल क्र. / नोंद",
    addModalTitle: "नवीन व्यापारी जोडा",
    editModalTitle: "व्यापारी तपशील बदला",
    agencyName: "व्यापारी / एजन्सीचे नाव",
    category: "प्रकार",
    categoryPh: "प्रकार (उदा. धान्य, डेअरी, किराणा)",
    phoneLabel: "फोन",
    phonePh: "10 अंकी मोबाइल नंबर",
    phone10Opt: "10 अंकी फोन (ऐच्छिक)",
    saveSupplier: "व्यापारी सेव्ह करा",
    toastAdded: "व्यापारी जोडला.",
    errAdd: "व्यापारी जोडता आला नाही.",
    toastUpdated: "व्यापारी अपडेट झाला.",
    errUpdate: "व्यापारी अपडेट करता आला नाही.",
    toastBillSaved: "माल बिल सेव्ह झाले.",
    toastPaySaved: "व्यापारी पेमेंट सेव्ह झाले.",
    errSaveEntry: "नोंद सेव्ह करता आली नाही.",
  },
  gu: {
    lockTitle: "વેપારી ખાતું લૉક છે",
    lockSub: "વેપારી બિલ અને બાકી રકમ જોવા માટે માલિક ડેસ્ક અનલૉક કરો.",
    subtitle: "હોલસેલ માલ બિલ અને ચૂકવણીનો હિસાબ રાખો",
    searchPh: "નામ, વર્ગ અથવા ફોનથી વેપારી શોધો...",
    noSuppliers: "હજુ સુધી કોઈ વેપારી ઉમેરાયો નથી.",
    noMatch: "કોઈ મળતો વેપારી મળ્યો નથી.",
    duePrefix: "બાકી",
    loadingLedger: "વેપારી ખાતું લોડ થઈ રહ્યું છે...",
    selectPrompt: "બિલ અને ચુકવણી જોવા માટે વેપારી પસંદ કરો.",
    amountPh: "રકમ ₹",
    billNotePh: "બિલ નં. / નોંધ",
    addModalTitle: "વેપારી ઉમેરો",
    editModalTitle: "વેપારીની વિગતો બદલો",
    agencyName: "વેપારી / એજન્સીનું નામ",
    category: "વર્ગ",
    categoryPh: "વર્ગ (દા.ત. અનાજ, ડેરી, કરિયાણું)",
    phoneLabel: "ફોન",
    phonePh: "10 અંકનો મોબાઇલ નંબર",
    phone10Opt: "10 અંકનો ફોન (વૈકલ્પિક)",
    saveSupplier: "વેપારી સાચવો",
    toastAdded: "વેપારી ઉમેરાયો.",
    errAdd: "વેપારી ઉમેરી શકાયો નહીં.",
    toastUpdated: "વેપારી અપડેટ થયો.",
    errUpdate: "વેપારી અપડેટ થઈ શક્યો નહીં.",
    toastBillSaved: "સ્ટોક બિલ સાચવ્યું.",
    toastPaySaved: "વેપારી ચુકવણી સાચવી.",
    errSaveEntry: "એન્ટ્રી સાચવી શકાઈ નહીં.",
  },
  bn: {
    lockTitle: "মহাজন খাতা লক করা আছে",
    lockSub: "মহাজনের বিল ও পাওনা দেখতে মালিক ডেস্ক আনলক করুন।",
    subtitle: "পাইকারি মালের বিল ও পরিশোধের হিসাব রাখুন",
    searchPh: "নাম, বিভাগ বা ফোন দিয়ে মহাজন খুঁজুন...",
    noSuppliers: "এখনও কোনো মহাজন যোগ করা হয়নি।",
    noMatch: "কোনো মিল থাকা মহাজন পাওয়া যায়নি।",
    duePrefix: "বাকি",
    loadingLedger: "মহাজন খাতা লোড হচ্ছে...",
    selectPrompt: "বিল ও পেমেন্ট দেখতে একজন মহাজন বেছে নিন।",
    amountPh: "টাকা ₹",
    billNotePh: "বিল নং / নোট",
    addModalTitle: "নতুন মহাজন যোগ করুন",
    editModalTitle: "মহাজনের তথ্য বদলান",
    agencyName: "মহাজন / এজেন্সির নাম",
    category: "বিভাগ",
    categoryPh: "বিভাগ (যেমন: শস্য, দুগ্ধ, মুদি)",
    phoneLabel: "ফোন",
    phonePh: "১০ সংখ্যার মোবাইল নম্বর",
    phone10Opt: "১০ সংখ্যার ফোন (ঐচ্ছিক)",
    saveSupplier: "মহাজন সেভ করুন",
    toastAdded: "মহাজন যোগ হয়েছে।",
    errAdd: "মহাজন যোগ করা যায়নি।",
    toastUpdated: "মহাজন আপডেট হয়েছে।",
    errUpdate: "মহাজন আপডেট করা যায়নি।",
    toastBillSaved: "মালের বিল সেভ হয়েছে।",
    toastPaySaved: "মহাজন পেমেন্ট সেভ হয়েছে।",
    errSaveEntry: "এন্ট্রি সেভ করা যায়নি।",
  },
  te: {
    lockTitle: "సప్లయర్ ఖాతా లాక్ చేయబడింది",
    lockSub: "సప్లయర్ బిల్లులు మరియు బాకీలు చూడటానికి ఓనర్ డెస్క్ అన్‌లాక్ చేయండి.",
    subtitle: "హోల్‌సేల్ సరుకు బిల్లులు మరియు చెల్లింపుల లెక్క ఉంచండి",
    searchPh: "పేరు, విభాగం లేదా ఫోన్‌తో సప్లయర్‌ను వెతకండి...",
    noSuppliers: "ఇంకా సప్లయర్లు చేర్చబడలేదు.",
    noMatch: "సరిపోయే సప్లయర్లు దొరకలేదు.",
    duePrefix: "గడువు",
    loadingLedger: "సప్లయర్ ఖాతా లోడ్ అవుతోంది...",
    selectPrompt: "బిల్లులు మరియు చెల్లింపులు చూడటానికి సప్లయర్‌ను ఎంచుకోండి.",
    amountPh: "మొత్తం ₹",
    billNotePh: "బిల్లు నం. / గమనిక",
    addModalTitle: "సప్లయర్‌ను చేర్చండి",
    editModalTitle: "సప్లయర్ వివరాలను మార్చండి",
    agencyName: "సప్లయర్ / ఏజెన్సీ పేరు",
    category: "విభాగం",
    categoryPh: "విభాగం (ఉదా. ధాన్యాలు, డైరీ, కిరాణా)",
    phoneLabel: "ఫోన్",
    phonePh: "10 అంకెల మొబైల్ నంబర్",
    phone10Opt: "10 అంకెల ఫోన్ (ఐచ్ఛికం)",
    saveSupplier: "సప్లయర్‌ను సేవ్ చేయండి",
    toastAdded: "సప్లయర్ చేర్చబడ్డారు.",
    errAdd: "సప్లయర్‌ను చేర్చలేకపోయాము.",
    toastUpdated: "సప్లయర్ అప్‌డేట్ అయ్యారు.",
    errUpdate: "సప్లయర్‌ను అప్‌డేట్ చేయలేకపోయాము.",
    toastBillSaved: "సరుకు బిల్లు సేవ్ అయింది.",
    toastPaySaved: "సప్లయర్ చెల్లింపు సేవ్ అయింది.",
    errSaveEntry: "ఎంట్రీ సేవ్ కాలేదు.",
  },
  ta: {
    lockTitle: "சப்ளையர் கணக்கு பூட்டப்பட்டுள்ளது",
    lockSub: "சப்ளையர் பில்கள் மற்றும் நிலுவையைப் பார்க்க உரிமையாளர் பகுதியைத் திறக்கவும்.",
    subtitle: "மொத்த வியாபாரி சரக்கு பில்கள் மற்றும் செலுத்திய பணத்தைக் கண்காணிக்கவும்",
    searchPh: "பெயர், வகை அல்லது போன் மூலம் சப்ளையரைத் தேடுங்கள்...",
    noSuppliers: "இன்னும் சப்ளையர்கள் சேர்க்கப்படவில்லை.",
    noMatch: "பொருந்தும் சப்ளையர் இல்லை.",
    duePrefix: "நிலுவை",
    loadingLedger: "சப்ளையர் கணக்கு ஏற்றப்படுகிறது...",
    selectPrompt: "பில்கள் மற்றும் வரவுகளைப் பார்க்க சப்ளையரைத் தேர்ந்தெடுக்கவும்.",
    amountPh: "தொகை ₹",
    billNotePh: "பில் எண் / குறிப்பு",
    addModalTitle: "சப்ளையரைச் சேர்க்கவும்",
    editModalTitle: "சப்ளையர் விவரத்தை மாற்றவும்",
    agencyName: "சப்ளையர் / ஏஜென்சி பெயர்",
    category: "வகை",
    categoryPh: "வகை (உ.ம். தானியங்கள், பால், மளிகை)",
    phoneLabel: "போன்",
    phonePh: "10 இலக்க மொபைல் எண்",
    phone10Opt: "10 இலக்க போன் (விருப்பம்)",
    saveSupplier: "சப்ளையரைச் சேமி",
    toastAdded: "சப்ளையர் சேர்க்கப்பட்டார்.",
    errAdd: "சப்ளையரைச் சேர்க்க முடியவில்லை.",
    toastUpdated: "சப்ளையர் புதுப்பிக்கப்பட்டார்.",
    errUpdate: "சப்ளையரைப் புதுப்பிக்க முடியவில்லை.",
    toastBillSaved: "சரக்கு பில் சேமிக்கப்பட்டது.",
    toastPaySaved: "சப்ளையர் கட்டணம் சேமிக்கப்பட்டது.",
    errSaveEntry: "பதிவைச் சேமிக்க முடியவில்லை.",
  },
  kn: {
    lockTitle: "ವ್ಯಾಪಾರಿ ಖಾತೆ ಲಾಕ್ ಆಗಿದೆ",
    lockSub: "ವ್ಯಾಪಾರಿ ಬಿಲ್‌ಗಳು ಮತ್ತು ಬಾಕಿ ನೋಡಲು ಮಾಲೀಕರ ಡೆಸ್ಕ್ ಅನ್‌ಲಾಕ್ ಮಾಡಿ.",
    subtitle: "ಹೋಲ್‌ಸೇಲ್ ಸರಕು ಬಿಲ್‌ಗಳು ಮತ್ತು ಪಾವತಿಗಳನ್ನು ನಿರ್ವಹಿಸಿ",
    searchPh: "ಹೆಸರು, ವರ್ಗ ಅಥವಾ ಫೋನ್‌ನಿಂದ ವ್ಯಾಪಾರಿಯನ್ನು ಹುಡುಕಿ...",
    noSuppliers: "ಇನ್ನೂ ಯಾವುದೇ ವ್ಯಾಪಾರಿಯನ್ನು ಸೇರಿಸಲಾಗಿಲ್ಲ.",
    noMatch: "ಹೊಂದಾಣಿಕೆಯ ವ್ಯಾಪಾರಿ ಕಂಡುಬಂದಿಲ್ಲ.",
    duePrefix: "ಬಾಕಿ",
    loadingLedger: "ವ್ಯಾಪಾರಿ ಖಾತೆ ಲೋಡ್ ಆಗುತ್ತಿದೆ...",
    selectPrompt: "ಬಿಲ್ ಮತ್ತು ಪಾವತಿಗಳನ್ನು ನೋಡಲು ವ್ಯಾಪಾರಿಯನ್ನು ಆಯ್ಕೆಮಾಡಿ.",
    amountPh: "ಮೊತ್ತ ₹",
    billNotePh: "ಬಿಲ್ ಸಂಖ್ಯೆ / ಟಿಪ್ಪಣಿ",
    addModalTitle: "ವ್ಯಾಪಾರಿಯನ್ನು ಸೇರಿಸಿ",
    editModalTitle: "ವ್ಯಾಪಾರಿ ವಿವರ ತಿದ್ದುಪಡಿ",
    agencyName: "ವ್ಯಾಪಾರಿ / ಏಜೆನ್ಸಿ ಹೆಸರು",
    category: "ವರ್ಗ",
    categoryPh: "ವರ್ಗ (ಉದಾ. ಧಾನ್ಯ, ಡೈರಿ, ಕಿರಾಣಿ)",
    phoneLabel: "ಫೋನ್",
    phonePh: "10 ಅಂಕಿಯ ಮೊಬೈಲ್ ಸಂಖ್ಯೆ",
    phone10Opt: "10 ಅಂಕಿಯ ಫೋನ್ (ಐಚ್ಛಿಕ)",
    saveSupplier: "ವ್ಯಾಪಾರಿಯನ್ನು ಉಳಿಸಿ",
    toastAdded: "ವ್ಯಾಪಾರಿಯನ್ನು ಸೇರಿಸಲಾಗಿದೆ.",
    errAdd: "ವ್ಯಾಪಾರಿಯನ್ನು ಸೇರಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.",
    toastUpdated: "ವ್ಯಾಪಾರಿ ನವೀಕರಿಸಲಾಗಿದೆ.",
    errUpdate: "ವ್ಯಾಪಾರಿಯನ್ನು ನವೀಕರಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.",
    toastBillSaved: "ಸರಕು ಬಿಲ್ ಉಳಿಸಲಾಗಿದೆ.",
    toastPaySaved: "ವ್ಯಾಪಾರಿ ಪಾವತಿ ಉಳಿಸಲಾಗಿದೆ.",
    errSaveEntry: "ದಾಖಲೆಯನ್ನು ಉಳಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.",
  },
  pa: {
    lockTitle: "ਵਪਾਰੀ ਖਾਤਾ ਲੌਕ ਹੈ",
    lockSub: "ਵਪਾਰੀ ਬਿੱਲ ਅਤੇ ਬਕਾਇਆ ਦੇਖਣ ਲਈ ਮਾਲਕ ਡੈਸਕ ਖੋਲ੍ਹੋ।",
    subtitle: "ਥੋਕ ਮਾਲ ਦੇ ਬਿੱਲਾਂ ਅਤੇ ਦਿੱਤੇ ਭੁਗਤਾਨਾਂ ਦਾ ਹਿਸਾਬ ਰੱਖੋ",
    searchPh: "ਨਾਮ, ਸ਼੍ਰੇਣੀ ਜਾਂ ਫ਼ੋਨ ਨਾਲ ਵਪਾਰੀ ਲੱਭੋ...",
    noSuppliers: "ਅਜੇ ਕੋਈ ਵਪਾਰੀ ਸ਼ਾਮਲ ਨਹੀਂ ਕੀਤਾ ਗਿਆ।",
    noMatch: "ਕੋਈ ਮਿਲਦਾ ਵਪਾਰੀ ਨਹੀਂ ਮਿਲਿਆ।",
    duePrefix: "ਬਕਾਇਆ",
    loadingLedger: "ਵਪਾਰੀ ਖਾਤਾ ਲੋਡ ਹੋ ਰਿਹਾ ਹੈ...",
    selectPrompt: "ਬਿੱਲ ਅਤੇ ਭੁਗਤਾਨ ਦੇਖਣ ਲਈ ਵਪਾਰੀ ਚੁਣੋ।",
    amountPh: "ਰਕਮ ₹",
    billNotePh: "ਬਿੱਲ ਨੰ. / ਨੋਟ",
    addModalTitle: "ਨਵਾਂ ਵਪਾਰੀ ਸ਼ਾਮਲ ਕਰੋ",
    editModalTitle: "ਵਪਾਰੀ ਵੇਰਵੇ ਬਦਲੋ",
    agencyName: "ਵਪਾਰੀ / ਏਜੰਸੀ ਦਾ ਨਾਮ",
    category: "ਸ਼੍ਰੇਣੀ",
    categoryPh: "ਸ਼੍ਰੇਣੀ (ਜਿਵੇਂ ਅਨਾਜ, ਡੇਅਰੀ, ਕਰਿਆਨਾ)",
    phoneLabel: "ਫ਼ੋਨ",
    phonePh: "10 ਅੰਕਾਂ ਦਾ ਮੋਬਾਈਲ ਨੰਬਰ",
    phone10Opt: "10 ਅੰਕਾਂ ਦਾ ਫ਼ੋਨ (ਵਿਕਲਪਿਕ)",
    saveSupplier: "ਵਪਾਰੀ ਸੇਵ ਕਰੋ",
    toastAdded: "ਵਪਾਰੀ ਸ਼ਾਮਲ ਹੋ ਗਿਆ।",
    errAdd: "ਵਪਾਰੀ ਸ਼ਾਮਲ ਨਹੀਂ ਹੋ ਸਕਿਆ।",
    toastUpdated: "ਵਪਾਰੀ ਅੱਪਡੇਟ ਹੋ ਗਿਆ।",
    errUpdate: "ਵਪਾਰੀ ਅੱਪਡੇਟ ਨਹੀਂ ਹੋ ਸਕਿਆ।",
    toastBillSaved: "ਮਾਲ ਦਾ ਬਿੱਲ ਸੇਵ ਹੋ ਗਿਆ।",
    toastPaySaved: "ਵਪਾਰੀ ਭੁਗਤਾਨ ਸੇਵ ਹੋ ਗਿਆ।",
    errSaveEntry: "ਐਂਟਰੀ ਸੇਵ ਨਹੀਂ ਹੋ ਸਕੀ।",
  },
  ml: {
    lockTitle: "വിതരണക്കാരുടെ കണക്ക് ലോക്കാണ്",
    lockSub: "ബില്ലുകളും നൽകാനുള്ള തുകയും കാണാൻ ഉടമ ഡെസ്ക് അൺലോക്ക് ചെയ്യുക.",
    subtitle: "മൊത്തവ്യാപാര ബില്ലുകളും പേയ്‌മെന്റുകളും സൂക്ഷിക്കുക",
    searchPh: "പേര്, വിഭാഗം അല്ലെങ്കിൽ ഫോൺ വഴി തിരയുക...",
    noSuppliers: "ഇതുവരെ വിതരണക്കാരെ ചേർത്തിട്ടില്ല.",
    noMatch: "പൊരുത്തപ്പെടുന്ന വിതരണക്കാരെ കണ്ടെത്തിയില്ല.",
    duePrefix: "ബാക്കി",
    loadingLedger: "കണക്ക് ലോഡ് ചെയ്യുന്നു...",
    selectPrompt: "ബില്ലുകൾ കാണാൻ ഒരു വിതരണക്കാരനെ തിരഞ്ഞെടുക്കുക.",
    amountPh: "തുക ₹",
    billNotePh: "ബിൽ നമ്പർ / കുറിപ്പ്",
    addModalTitle: "വിതരണക്കാരനെ ചേർക്കുക",
    editModalTitle: "വിതരണക്കാരന്റെ വിവരങ്ങൾ മാറ്റുക",
    agencyName: "വിതരണക്കാരൻ / ഏജൻസി പേര്",
    category: "വിഭാഗം",
    categoryPh: "വിഭാഗം (ഉദാ. പലചരക്ക്, പാൽ)",
    phoneLabel: "ഫോൺ",
    phonePh: "10 അക്ക മൊബൈൽ നമ്പർ",
    phone10Opt: "10 അക്ക ഫോൺ (ഐച്ഛികം)",
    saveSupplier: "സേവ് ചെയ്യുക",
    toastAdded: "വിതരണക്കാരനെ ചേർത്തു.",
    errAdd: "ചേർക്കാൻ കഴിഞ്ഞില്ല.",
    toastUpdated: "വിവരങ്ങൾ അപ്ഡേറ്റ് ചെയ്തു.",
    errUpdate: "അപ്ഡേറ്റ് ചെയ്യാൻ കഴിഞ്ഞില്ല.",
    toastBillSaved: "സ്റ്റോക്ക് ബിൽ സേവ് ചെയ്തു.",
    toastPaySaved: "പേയ്‌മെന്റ് സേവ് ചെയ്തു.",
    errSaveEntry: "എൻട്രി സേവ് ചെയ്യാനായില്ല.",
  },
  bho: {
    lockTitle: "व्यापारी खाता लॉक बा",
    lockSub: "व्यापारी बिल आ बाकी देखे खातिर मालिक डेस्क अनलॉक करीं।",
    subtitle: "थोक माल बिल आ देवे वाला भुगतान के हिसाब रखीं",
    searchPh: "नाम, श्रेणी भा फोन से व्यापारी खोजीं...",
    noSuppliers: "अभी कवनो व्यापारी नइखे जोड़ल।",
    noMatch: "कवनो मिलत-जुलत व्यापारी ना मिलल।",
    duePrefix: "देय",
    loadingLedger: "व्यापारी खाता लोड हो रहल बा...",
    selectPrompt: "बिल आ भुगतान देखे खातिर व्यापारी चुनीं।",
    amountPh: "राशि ₹",
    billNotePh: "बिल नं. / नोट",
    addModalTitle: "नया व्यापारी जोड़ीं",
    editModalTitle: "व्यापारी विवरण बदलीं",
    agencyName: "व्यापारी / एजेंसी के नाम",
    category: "श्रेणी",
    categoryPh: "श्रेणी (जइसे अनाज, डेयरी, किराना)",
    phoneLabel: "फोन",
    phonePh: "10 अंक के मोबाइल नंबर",
    phone10Opt: "10 अंक के फोन (वैकल्पिक)",
    saveSupplier: "व्यापारी सेव करीं",
    toastAdded: "व्यापारी जुड़ गइल।",
    errAdd: "व्यापारी ना जुड़ सकल।",
    toastUpdated: "व्यापारी अपडेट भइल।",
    errUpdate: "व्यापारी अपडेट ना हो सकल।",
    toastBillSaved: "माल बिल सेव भइल।",
    toastPaySaved: "व्यापारी भुगतान सेव भइल।",
    errSaveEntry: "एंट्री सेव ना हो सकल।",
  },
  or: {
    lockTitle: "ବେପାରୀ ଖାତା ଲକ୍ ଅଛି",
    lockSub: "ବେପାରୀ ବିଲ୍ ଓ ବାକି ଦେଖିବା ପାଇଁ ମାଲିକ ଡେସ୍କ ଅନଲକ୍ କରନ୍ତୁ।",
    subtitle: "ହୋଲସେଲ ମାଲ ବିଲ୍ ଓ ଦେୟ ଟଙ୍କାର ହିସାବ ରଖନ୍ତୁ",
    searchPh: "ନାମ, ଶ୍ରେଣୀ କିମ୍ବା ଫୋନ୍ ଦ୍ୱାରା ବେପାରୀ ଖୋଜନ୍ତୁ...",
    noSuppliers: "ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ବେପାରୀ ଯୋଡ଼ା ଯାଇନାହିଁ।",
    noMatch: "କୌଣସି ମେଳ ଖାଉଥିବା ବେପାରୀ ମିଳିଲେ ନାହିଁ।",
    duePrefix: "ଦେୟ",
    loadingLedger: "ବେପାରୀ ଖାତା ଲୋଡ୍ ହେଉଛି...",
    selectPrompt: "ବିଲ୍ ଓ ପେମେଣ୍ଟ ଦେଖିବାକୁ ବେପାରୀ ବାଛନ୍ତୁ।",
    amountPh: "ଟଙ୍କା ₹",
    billNotePh: "ବିଲ୍ ନଂ / ନୋଟ୍",
    addModalTitle: "ନୂଆ ବେପାରୀ ଯୋଡ଼ନ୍ତୁ",
    editModalTitle: "ବେପାରୀ ବିବରଣୀ ବଦଳାନ୍ତୁ",
    agencyName: "ବେପାରୀ / ଏଜେନ୍ସି ନାମ",
    category: "ଶ୍ରେଣୀ",
    categoryPh: "ଶ୍ରେଣୀ (ଯଥା: ଶସ୍ୟ, କ୍ଷୀର, କିରାଣା)",
    phoneLabel: "ଫୋନ୍",
    phonePh: "10 ଅଙ୍କ ବିଶିଷ୍ଟ ମୋବାଇଲ୍ ନମ୍ବର",
    phone10Opt: "10 ଅଙ୍କ ଫୋନ୍ (ଇଚ୍ଛାଧୀନ)",
    saveSupplier: "ବେପାରୀ ସେଭ୍ କରନ୍ତୁ",
    toastAdded: "ବେପାରୀ ଯୋଡ଼ାଗଲା।",
    errAdd: "ବେପାରୀ ଯୋଡ଼ିହେଲା ନାହିଁ।",
    toastUpdated: "ବେପାରୀ ଅପଡେଟ୍ ହେଲା।",
    errUpdate: "ବେପାରୀ ଅପଡେଟ୍ ହେଲା ନାହିଁ।",
    toastBillSaved: "ମାଲ ବିଲ୍ ସେଭ୍ ହେଲା।",
    toastPaySaved: "ବେପାରୀ ପେମେଣ୍ଟ ସେଭ୍ ହେଲା।",
    errSaveEntry: "ଏଣ୍ଟ୍ରି ସେଭ୍ ହେଲା ନାହିଁ।",
  },
};

export default function SuppliersPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { t, lang } = useT();
  const L = SUPPLIER_COPY[lang] || SUPPLIER_COPY.en;
  const [suppliers, setSuppliers] = useState([]);
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [newSup, setNewSup] = useState({ name: "", phone: "", category: "Wholesale", dueDate: "" });
  const [editingSup, setEditingSup] = useState(null);
  const [editError, setEditError] = useState("");
  const [formError, setFormError] = useState("");
  const [entryError, setEntryError] = useState("");
  const [entryForm, setEntryForm] = useState({ type: "purchase", amount: "", note: "", invoiceRef: "", paymentMode: "cash" });
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  const [loadError, setLoadError] = useState("");
  const selectSeqRef = useRef(0);

  const loadSuppliers = async (preserveId) => {
    const seq = ++selectSeqRef.current;
    try {
      const res = await apiClient.getSuppliers();
      if (seq !== selectSeqRef.current) return;
      setLoadError("");
      const items = res?.data?.items || [];
      setSuppliers(items);
      const target = preserveId || selectedId || items[0]?._id;
      if (target) {
        setSelectedId(target);
        setDetailLoading(true);
        const det = await apiClient.getSupplierDetails(target);
        if (seq !== selectSeqRef.current) return;
        if (det?.success) setDetail(det.data);
      } else {
        setDetail(null);
      }
    } catch (err) {
      if (seq === selectSeqRef.current) {
        setLoadError(err?.message || t("dashWakingYet", "Server is waking up — could not load suppliers yet."));
      }
    } finally {
      if (seq === selectSeqRef.current) {
        setLoading(false);
        setDetailLoading(false);
      }
    }
  };

  useEffect(() => {
    if (authLoading || !user) return;
    loadSuppliers();
  }, [authLoading, user?.id, user?._id]);

  const filteredSuppliers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      (s) =>
        String(s.name || "").toLowerCase().includes(q) ||
        String(s.category || "").toLowerCase().includes(q) ||
        String(s.phone || "").toLowerCase().includes(q)
    );
  }, [suppliers, search]);

  const selectSupplier = async (id) => {
    const seq = ++selectSeqRef.current;
    setSelectedId(id);
    setDetail(null);
    setEntryError("");
    setDetailLoading(true);
    try {
      const det = await apiClient.getSupplierDetails(id);
      if (seq !== selectSeqRef.current) return;
      if (det?.success) setDetail(det.data);
    } finally {
      if (seq === selectSeqRef.current) setDetailLoading(false);
    }
  };

  const handleCreateSupplier = async (e) => {
    e.preventDefault();
    if (!newSup.name.trim() || busy) return;
    if (newSup.phone.trim() && !/^[6-9]\d{9}$/.test(newSup.phone.trim())) {
      setFormError(t("errInvalidPhone10", "Enter a valid 10-digit Indian mobile number."));
      return;
    }
    setFormError("");
    setBusy(true);
    try {
      const res = await apiClient.createSupplier(newSup);
      if (res?.success) {
        setShowAdd(false);
        setNewSup({ name: "", phone: "", category: "Wholesale", dueDate: "" });
        setToast(L.toastAdded);
        setTimeout(() => setToast(""), 2500);
        await loadSuppliers(res.data._id);
      } else {
        setFormError(res?.message || L.errAdd);
      }
    } catch (err) {
      setFormError(err.message || L.errAdd);
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateSupplier = async (e) => {
    e.preventDefault();
    if (!editingSup || !editingSup.name.trim() || busy) return;
    if (editingSup.phone.trim() && !/^[6-9]\d{9}$/.test(editingSup.phone.trim())) {
      setEditError(t("errInvalidPhone10", "Enter a valid 10-digit Indian mobile number."));
      return;
    }
    setEditError("");
    setBusy(true);
    try {
      const res = await apiClient.updateSupplier(editingSup._id, {
        name: editingSup.name.trim(),
        phone: editingSup.phone.trim() || null,
        category: editingSup.category.trim() || "Wholesale",
        dueDate: editingSup.dueDate || null,
      });
      if (res?.success) {
        setEditingSup(null);
        setToast(L.toastUpdated);
        setTimeout(() => setToast(""), 2500);
        await loadSuppliers(editingSup._id);
      } else {
        setEditError(res?.message || L.errUpdate);
      }
    } catch (err) {
      setEditError(err.message || L.errUpdate);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSupplier = async (sup) => {
    if (!sup?._id || busy) return;
    if (typeof window !== "undefined" && !window.confirm(t("confirmDeleteSupplier", `Delete supplier "${sup.name}" and its ledger entries?`))) {
      return;
    }
    setEditError("");
    setBusy(true);
    try {
      const res = await apiClient.deleteSupplier(sup._id);
      if (res?.success) {
        setEditingSup(null);
        setSuppliers((prev) => prev.filter((s) => s._id !== sup._id));
        if (selectedId === sup._id) {
          setSelectedId(null);
          setDetail(null);
        }
        setToast(t("supplierDeletedToast", "Supplier deleted."));
        setTimeout(() => setToast(""), 2500);
        await loadSuppliers();
      } else {
        setEditError(res?.message || L.errUpdate);
      }
    } catch (err) {
      setEditError(err?.message || L.errUpdate);
    } finally {
      setBusy(false);
    }
  };

  const handleAddEntry = async (e) => {
    e.preventDefault();
    if (!selectedId || !Number(entryForm.amount) || busy) return;
    setEntryError("");
    setBusy(true);
    try {
      const payload = {
        type: entryForm.type,
        amount: Number(entryForm.amount),
        note: entryForm.note,
        invoiceRef: entryForm.invoiceRef,
        paymentMode: entryForm.type === "payment" ? entryForm.paymentMode || "cash" : undefined,
      };
      const res = await apiClient.addSupplierEntry(selectedId, payload);
      if (res?.success) {
        const updatedSup = res.data?.supplier;
        const createdEntry = res.data?.entry;
        if (updatedSup) {
          setSuppliers((prev) =>
            prev.map((s) => (s._id === updatedSup._id ? { ...s, ...updatedSup } : s))
          );
          setDetail((prev) =>
            prev && prev.supplier?._id === updatedSup._id
              ? {
                  ...prev,
                  supplier: { ...prev.supplier, ...updatedSup },
                  entries: createdEntry ? [createdEntry, ...(prev.entries || [])] : prev.entries,
                }
              : prev
          );
        }
        setEntryForm((prev) => ({ type: "purchase", amount: "", note: "", invoiceRef: "", paymentMode: prev.paymentMode || "cash" }));
        setToast(entryForm.type === "purchase" ? L.toastBillSaved : L.toastPaySaved);
        setTimeout(() => setToast(""), 2500);
        await loadSuppliers(selectedId);
      } else {
        setEntryError(res?.message || L.errSaveEntry);
      }
    } catch (err) {
      setEntryError(err?.message || L.errSaveEntry);
    } finally {
      setBusy(false);
    }
  };

  const totalPayable = suppliers.reduce((s, sp) => s + Number(sp.totalPayable || 0), 0);

  return (
    <OwnerLockGate title={L.lockTitle} subtitle={L.lockSub}>
    <div className="min-h-screen bg-[#F4F9FD] dark:bg-[#0D1117] pb-28 lg:pb-12 pt-6 px-4 sm:px-6">
      <div className="max-w-5xl mx-auto space-y-5">
        <PageHeader
          title={t("navSuppliers", "Suppliers")}
          subtitle={t("supSubtitle", L.subtitle)}
          back={() => {
            if (typeof window !== "undefined" && window.history.length > 1) {
              router.back();
            } else {
              router.push("/dashboard");
            }
          }}
          action={
            <button
              onClick={() => {
                setFormError("");
                setShowAdd(true);
              }}
              className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#1579E6] hover:bg-[#0D3E7C] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <Plus size={15} /> {t("addSupplier", "Add Supplier")}
            </button>
          }
        />

        {toast && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-700 flex items-center gap-2">
            <CheckCircle2 size={15} /> {toast}
          </div>
        )}

        {loadError && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900 flex items-center justify-between gap-2">
            <span className="truncate">{loadError}</span>
            <button
              type="button"
              onClick={() => {
                setLoadError("");
                setLoading(true);
                loadSuppliers();
              }}
              className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 font-bold shrink-0 cursor-pointer hover:bg-amber-100"
            >
              {t("retry", "Retry")}
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          <div className="col-span-2 md:col-span-1">
            <StatsCard
              label={t("toPayTitle", "To Pay (Suppliers)")}
              value={`₹${totalPayable.toLocaleString("en-IN")}`}
              color="orange"
              icon={<Truck size={18} />}
            />
          </div>
          <StatsCard
            label={t("wholesalersLabel", "Wholesalers")}
            value={suppliers.length}
            color="blue"
            icon={<Truck size={18} />}
          />
          <StatsCard
            label={t("settledAccountsLabel", "Settled Accounts")}
            value={suppliers.filter((s) => Number(s.totalPayable || 0) === 0).length}
            color="green"
            icon={<CheckCircle2 size={18} />}
          />
        </div>

        <div className="relative">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={L.searchPh}
            className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl py-2.5 pl-10 pr-4 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1579E6]"
          />
        </div>

        {loading ? (
          <Loader />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left Supplier List */}
            <div className="lg:col-span-5 space-y-2.5">
              {filteredSuppliers.length === 0 ? (
                <Card className="p-6 text-center text-xs text-slate-500">
                  {suppliers.length === 0 ? L.noSuppliers : L.noMatch}
                </Card>
              ) : (
                filteredSuppliers.map((sp) => (
                  <Card
                    key={sp._id}
                    onClick={() => selectSupplier(sp._id)}
                    className={`p-4 transition-all ${
                      selectedId === sp._id
                        ? "ring-2 ring-[#1579E6]/50 border-[#1579E6]"
                        : "hover:border-slate-300 dark:hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{sp.name}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          {sp.category || t("wholesalersLabel", "Wholesale")} {sp.dueDate ? `· ${L.duePrefix} ${sp.dueDate}` : ""}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p
                          className={`text-sm font-bold tabular-nums ${
                            sp.totalPayable > 0
                              ? "text-red-600"
                              : "text-emerald-700 dark:text-emerald-400"
                          }`}
                        >
                          ₹{Number(sp.totalPayable || 0).toLocaleString("en-IN")}
                        </p>
                        <p className="text-[11px] text-slate-500">{sp.totalPayable > 0 ? t("toPayShort", "To Pay") : t("settledLabel", "Settled")}</p>
                      </div>
                    </div>
                  </Card>
                ))
              )}
            </div>

            {/* Right Ledger + Entry Creator */}
            <Card className="lg:col-span-7 p-5 space-y-5">
              {detailLoading ? (
                <div className="py-12 text-center text-xs font-semibold text-slate-500">
                  {L.loadingLedger}
                </div>
              ) : detail?.supplier ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h2 className="text-base font-bold text-slate-900 dark:text-white break-words [overflow-wrap:anywhere]">
                          {detail.supplier.name}
                        </h2>
                        <button
                          type="button"
                          onClick={() => {
                            setEditError("");
                            setEditingSup({
                              _id: detail.supplier._id,
                              name: detail.supplier.name || "",
                              category: detail.supplier.category || "Wholesale",
                              phone: detail.supplier.phone || "",
                              dueDate: detail.supplier.dueDate || "",
                            });
                          }}
                          aria-label="Edit supplier"
                          className="min-w-[44px] min-h-[44px] -my-2 rounded-xl text-slate-600 dark:text-slate-300 hover:text-[#1579E6] hover:bg-blue-50 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer transition-colors"
                        >
                          <Pencil size={16} />
                        </button>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 mt-0.5">
                        {detail.supplier.category}
                        {detail.supplier.phone && (
                          <span className="inline-flex items-center gap-1">
                            <Phone size={11} /> {detail.supplier.phone}
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-slate-500 dark:text-slate-400">{t("toPayTitle", "Net To Pay")}</p>
                      <p className={`text-xl font-bold tabular-nums ${Number(detail.supplier.totalPayable || 0) > 0 ? "text-red-600" : "text-[#2E5D2C]"}`}>
                        ₹{Number(detail.supplier.totalPayable || 0).toLocaleString("en-IN")}
                      </p>
                    </div>
                  </div>

                  <form
                    onSubmit={handleAddEntry}
                    className="space-y-3 bg-[#F4F9FD] dark:bg-slate-800/50 p-4 rounded-2xl border border-slate-200 dark:border-slate-800"
                  >
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setEntryForm((f) => ({ ...f, type: "purchase" }))}
                        className={`flex-1 min-h-[44px] py-2.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                          entryForm.type === "purchase"
                            ? "bg-red-600 text-white"
                            : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        {t("stockBillBtn", "+ Stock Bill")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEntryForm((f) => ({ ...f, type: "payment" }))}
                        className={`flex-1 min-h-[44px] py-2.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                          entryForm.type === "payment"
                            ? "bg-emerald-600 text-white"
                            : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        {t("paymentGivenBtn", "- Payment")}
                      </button>
                    </div>

                    {entryForm.type === "payment" && (
                      <div>
                        <span className="block text-[10px] font-bold text-slate-500 mb-1.5">{t("paymentModeLabel", "Payment Mode")}</span>
                        <div className="grid grid-cols-3 gap-2">
                          {[
                            { id: "cash", label: t("modeCash", "Cash") },
                            { id: "upi", label: t("modeUpi", "UPI") },
                            { id: "bank", label: t("modeBank", "Bank") },
                          ].map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => setEntryForm((f) => ({ ...f, paymentMode: m.id }))}
                              className={`min-h-[44px] py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                                entryForm.paymentMode === m.id
                                  ? "bg-[#1579E6] text-white border-[#1579E6]"
                                  : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                              }`}
                            >
                              {m.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {entryError && (
                      <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-600">
                        {entryError}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="number"
                        aria-label={L.amountPh}
                        required
                        min="1"
                        placeholder={L.amountPh}
                        value={entryForm.amount}
                        onChange={(e) => setEntryForm((f) => ({ ...f, amount: e.target.value }))}
                        className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:border-[#1579E6]"
                      />
                      <input
                        type="text"
                        aria-label={L.billNotePh}
                        placeholder={L.billNotePh}
                        value={entryForm.note}
                        onChange={(e) => setEntryForm((f) => ({ ...f, note: e.target.value }))}
                        className="sm:col-span-2 px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#1579E6]"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full min-h-[44px] py-3 rounded-xl bg-[#1579E6] hover:bg-[#0D3E7C] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {t("saveEntryBtn", "Save Entry")}
                    </button>
                  </form>

                  <div className="space-y-2">
                    <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 tracking-normal">
                      {t("billPayHistory", "Bill & Payment History")}
                    </h3>
                    {(detail.entries || []).map((tx) => {
                      const isPurchase = tx.type === "purchase";
                      return (
                        <div
                          key={tx._id}
                          className="flex items-center justify-between py-2.5 border-b border-slate-100 dark:border-slate-800 last:border-0"
                        >
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{tx.note}</p>
                              {!isPurchase && tx.paymentMode && (
                                <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-blue-50 text-[#1579E6] border border-blue-200">
                                  {tx.paymentMode === "upi" ? t("modeUpi", "UPI") : tx.paymentMode === "bank" ? t("modeBank", "Bank") : t("modeCash", "Cash")}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {new Date(tx.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} ·{" "}
                              {tx.recordedBy && tx.recordedBy !== "Owner Desk" ? tx.recordedBy : t("ownerDesk", "Owner Desk")}
                            </p>
                          </div>
                          <span
                            className={`text-sm font-bold tabular-nums flex items-center gap-1 ${
                              isPurchase
                                ? "text-red-600"
                                : "text-emerald-700 dark:text-emerald-400"
                            }`}
                          >
                            {isPurchase ? <ArrowUpRight size={14} /> : <ArrowDownLeft size={14} />}
                            ₹{Number(tx.amount).toLocaleString("en-IN")}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                <p className="text-sm text-slate-500">{L.selectPrompt}</p>
              )}
            </Card>
          </div>
        )}
      </div>

      {/* Add Supplier Modal */}
      {showAdd && (
        <div
          onClick={() => setShowAdd(false)}
          className="fixed inset-0 z-[80] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateSupplier}
            className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">{L.addModalTitle}</h3>
              <button type="button" onClick={() => setShowAdd(false)} aria-label={t("close", "Close")} className="p-1.5 text-slate-400 cursor-pointer">
                <X size={16} />
              </button>
            </div>
            {formError && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-600">
                {formError}
              </div>
            )}
            <div>
              <label htmlFor="add-sup-name" className="block text-[10px] font-bold text-slate-500 mb-1">{L.agencyName}</label>
              <input
                id="add-sup-name"
                type="text"
                required
                placeholder={L.agencyName}
                value={newSup.name}
                onChange={(e) => setNewSup((s) => ({ ...s, name: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F9FD] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="add-sup-cat" className="block text-[10px] font-bold text-slate-500 mb-1">{L.category}</label>
              <input
                id="add-sup-cat"
                type="text"
                placeholder={L.categoryPh}
                value={newSup.category}
                onChange={(e) => setNewSup((s) => ({ ...s, category: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F9FD] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="add-sup-phone" className="block text-[10px] font-bold text-slate-500 mb-1">{L.phoneLabel}</label>
              <input
                id="add-sup-phone"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                placeholder={L.phonePh}
                value={newSup.phone}
                onChange={(e) => setNewSup((s) => ({ ...s, phone: e.target.value.replace(/\D/g, "").slice(0, 10) }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F9FD] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 rounded-xl bg-[#1579E6] hover:bg-[#0D3E7C] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {L.saveSupplier}
            </button>
          </form>
        </div>
      )}

      {/* Edit Supplier Modal */}
      {editingSup && (
        <div
          onClick={() => setEditingSup(null)}
          className="fixed inset-0 z-[80] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleUpdateSupplier}
            className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">{L.editModalTitle}</h3>
              <button type="button" onClick={() => setEditingSup(null)} aria-label={t("close", "Close")} className="p-1.5 text-slate-400 cursor-pointer">
                <X size={16} />
              </button>
            </div>
            {editError && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-600">
                {editError}
              </div>
            )}
            <div>
              <label htmlFor="edit-sup-name" className="block text-[10px] font-bold text-slate-500 mb-1">{L.agencyName}</label>
              <input
                id="edit-sup-name"
                type="text"
                required
                placeholder={L.agencyName}
                value={editingSup.name}
                onChange={(e) => setEditingSup((s) => ({ ...s, name: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F9FD] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="edit-sup-cat" className="block text-[10px] font-bold text-slate-500 mb-1">{L.category}</label>
              <input
                id="edit-sup-cat"
                type="text"
                placeholder={L.category}
                value={editingSup.category}
                onChange={(e) => setEditingSup((s) => ({ ...s, category: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F9FD] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="edit-sup-phone" className="block text-[10px] font-bold text-slate-500 mb-1">{L.phone10Opt}</label>
              <input
                id="edit-sup-phone"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                placeholder={L.phone10Opt}
                value={editingSup.phone}
                onChange={(e) => setEditingSup((s) => ({ ...s, phone: e.target.value.replace(/\D/g, "").slice(0, 10) }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F9FD] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[44px] py-3 rounded-xl bg-[#1579E6] hover:bg-[#0D3E7C] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {busy ? t("savingText", "Saving...") : t("saveChangesBtn", "Save Changes")}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleDeleteSupplier(editingSup)}
                className="w-full min-h-[44px] py-2.5 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 text-rose-700 dark:text-rose-300 text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {t("deleteSupplierBtn", "Delete Supplier")}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
    </OwnerLockGate>
  );
}
