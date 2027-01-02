"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { User, Globe, Bell, Mic, Shield, ChevronRight, Store, Phone, LogOut, Sun, Volume2, Download, Zap, CreditCard, Mail, X, Calculator, History, UserCheck, UserPlus, Trash2, Truck, Package, Sparkles, Lock, Fingerprint, Layers, Plus, CheckCircle2 } from "lucide-react";
import { Toggle, FloatingBlobs } from "@/components/ui";
import PWAInstallButton from "@/components/layout/PWAInstallButton";
import { useAuth } from "@/context/AuthContext";
import { apiClient } from "@/lib/apiClient";
import { downloadCsv } from "@/lib/offlineQueue";
import { SUPPORTED_LANGUAGES, normalizeLangCode } from "@/lib/languages";
import { toISTDateKey } from "@/lib/istDate";
import { useT } from "@/lib/i18n";
import { isPlatformBiometricAvailable, registerOwnerBiometric } from "@/lib/ownerLock";
import ShopCategoryPicker from "@/components/ShopCategoryPicker";
import {
  formatShopCategoryLabel,
  getLegacyBusinessType,
  getShopCategoryCopy,
  resolveInitialCategory,
} from "@/lib/shopCategories";

const SETTINGS_COPY = {
  en: {
    pin4to8Err: "PIN must be 4 to 8 digits.",
    addStaffErr: "Could not add staff member.",
    createBranchErr: "Could not create branch.",
    pin4to6Err: "Enter a 4 to 6 digit numeric PIN.",
    pinActiveMsg: "Owner Desk PIN lock is active.",
    savePinErr: "Could not save Owner PIN.",
    lockOffMsg: "Owner Desk lock turned off.",
    turnOffPinErr: "Enter your current PIN to turn off lock.",
    bioRemovedMsg: "Biometric unlock removed.",
    bioEnabledMsg: "Fingerprint / Face ID unlock enabled.",
    bioFailedErr: "Biometric setup failed.",
    switchRoleErr: "Could not switch counter role.",
    myStore: "My Store",
    tapEditContact: "Tap Edit to add contact",
    ownerDesk: "Owner Desk",
    counterAuditHint: "Every bill saves who wrote it. Munim staff cannot permanently delete bills.",
    removeStaffAria: "Remove staff",
    aiAssistantSub: "Ask questions in 12 Indian languages from your khata",
    suppliersSub: "Track wholesaler bills & payments you owe",
    catalogSub: "Shop item rates, low stock & daily delivery cards",
    gallaSub: "Match cash drawer, UPI, bank & evening WhatsApp report",
    historyTitle: "Bill History & Trash",
    historySub: "Restore deleted bills & see edit changes",
    allShopsCombined: "All Shops (Combined Cashflow)",
    mainTag: "(Main)",
    duePrefix: "Due:",
    cashTodayPrefix: "Cash today:",
    upiPrefix: "UPI:",
    removeBranchAria: "Remove branch",
    newBranchNamePh: "New branch name (e.g. Station Road)",
    branchAddressPh: "Address / Area (optional)",
    branchUpiPh: "Branch UPI ID (optional)",
    appLockEnabled: "App-Lock Enabled",
    protectPrivateData: "Protect Private Shop Data",
    appLockDesc: "Locks Reports, Suppliers, Cash Close & Audit History behind PIN / Fingerprint",
    lockNow: "Lock Now",
    currentPinPh: "Current PIN",
    newPinPh: "New 4-6 digit PIN",
    setPinPh: "Set 4-6 digit PIN",
    updatePinBtn: "Update PIN",
    enablePinBtn: "Enable PIN Lock",
    disableBioBtn: "Disable Fingerprint / Face ID",
    enableBioBtn: "Enable Fingerprint / Face ID",
    bioUnavailable: "Biometric Unavailable Here",
    turnOffLockBtn: "Turn Off Lock",
    exportCsvSub: "Download spreadsheet backup",
    installAppTitle: "Install Srutik App",
    installAppDesc: "Install Srutik on your phone or desktop for quick offline-ready counter access.",
    footerTag: "Srutik • Made with ❤️ for Bharat",
    editShopSub: "Update your shop info below.",
    enterShopNamePh: "Enter shop name",
    enterOwnerNamePh: "Enter owner name",
    enterPhonePh: "Enter 10-digit mobile number",
    shopPhotoLabel: "Shop Photo",
    removeBtn: "Remove",
    roleOwner: "owner",
    roleMunim: "munim",
    csvCols: ["Name", "Phone", "Pending (INR)", "Risk"],
  },
  hi: {
    pin4to8Err: "पिन 4 से 8 अंकों का होना चाहिए।",
    addStaffErr: "स्टाफ सदस्य नहीं जोड़ा जा सका।",
    createBranchErr: "नई शाखा नहीं बन सकी।",
    pin4to6Err: "4 से 6 अंकों का पिन दर्ज करें।",
    pinActiveMsg: "मालिक डेस्क पिन लॉक चालू है।",
    savePinErr: "मालिक पिन सेव नहीं हो सका।",
    lockOffMsg: "मालिक डेस्क लॉक बंद कर दिया गया।",
    turnOffPinErr: "लॉक बंद करने के लिए वर्तमान पिन दर्ज करें।",
    bioRemovedMsg: "बायोमेट्रिक अनलॉक हटा दिया गया।",
    bioEnabledMsg: "फिंगरप्रिंट / फेस आईडी अनलॉक चालू हो गया।",
    bioFailedErr: "बायोमेट्रिक सेटअप विफल रहा।",
    switchRoleErr: "काउंटर भूमिका नहीं बदली जा सकी।",
    myStore: "मेरी दुकान",
    tapEditContact: "संपर्क जोड़ने के लिए बदलें पर टैप करें",
    ownerDesk: "मालिक डेस्क",
    counterAuditHint: "हर बिल पर लिखने वाले का नाम सेव होता है। मुनीम स्टाफ बिल हमेशा के लिए नहीं हटा सकता।",
    removeStaffAria: "स्टाफ हटाएँ",
    aiAssistantSub: "अपने खाते से 12 भारतीय भाषाओं में सवाल पूछें",
    suppliersSub: "थोक व्यापारी के बिल और बकाया भुगतान ट्रैक करें",
    catalogSub: "दुकान के सामान के रेट, कम स्टॉक और रोज़ाना डिलीवरी कार्ड",
    gallaSub: "कैश ड्रॉअर, यूपीआई, बैंक और शाम की व्हाट्सएप रिपोर्ट मिलाएँ",
    historyTitle: "बिल इतिहास और ट्रैश",
    historySub: "हटाए गए बिल वापस लाएँ और बदलाव देखें",
    allShopsCombined: "सभी दुकानें (कुल नकद)",
    mainTag: "(मुख्य)",
    duePrefix: "बाकी:",
    cashTodayPrefix: "आज नकद:",
    upiPrefix: "यूपीआई:",
    removeBranchAria: "शाखा हटाएँ",
    newBranchNamePh: "नई शाखा का नाम (जैसे स्टेशन रोड)",
    branchAddressPh: "पता / इलाका (वैकल्पिक)",
    branchUpiPh: "शाखा यूपीआई आईडी (वैकल्पिक)",
    appLockEnabled: "ऐप-लॉक चालू है",
    protectPrivateData: "निजी दुकान डेटा सुरक्षित रखें",
    appLockDesc: "रिपोर्ट, व्यापारी, दैनिक नकद और ऑडिट इतिहास को पिन / फिंगरप्रिंट से लॉक करता है",
    lockNow: "अभी लॉक करें",
    currentPinPh: "वर्तमान पिन",
    newPinPh: "नया 4-6 अंक का पिन",
    setPinPh: "4-6 अंक का पिन सेट करें",
    updatePinBtn: "पिन बदलें",
    enablePinBtn: "पिन लॉक चालू करें",
    disableBioBtn: "फिंगरप्रिंट / फेस आईडी बंद करें",
    enableBioBtn: "फिंगरप्रिंट / फेस आईडी चालू करें",
    bioUnavailable: "यहाँ बायोमेट्रिक उपलब्ध नहीं है",
    turnOffLockBtn: "लॉक बंद करें",
    exportCsvSub: "एक्सेल शीट बैकअप डाउनलोड करें",
    installAppTitle: "श्रुतिक ऐप इंस्टॉल करें",
    installAppDesc: "तेज़ और ऑफलाइन काउंटर एक्सेस के लिए अपने फोन या कंप्यूटर पर श्रुतिक इंस्टॉल करें।",
    footerTag: "श्रुतिक • भारत के लिए ❤️ से निर्मित",
    editShopSub: "नीचे अपनी दुकान की जानकारी अपडेट करें।",
    enterShopNamePh: "दुकान का नाम दर्ज करें",
    enterOwnerNamePh: "मालिक का नाम दर्ज करें",
    enterPhonePh: "10 अंकों का मोबाइल नंबर दर्ज करें",
    shopPhotoLabel: "दुकान की फ़ोटो",
    removeBtn: "हटाएँ",
    roleOwner: "मालिक",
    roleMunim: "मुनीम",
    csvCols: ["नाम", "फ़ोन", "बाकी (₹)", "स्थिति"],
  },
  mr: {
    pin4to8Err: "पिन 4 ते 8 अंकी असावा.",
    addStaffErr: "कर्मचारी जोडता आला नाही.",
    createBranchErr: "नवीन शाखा तयार करता आली नाही.",
    pin4to6Err: "4 ते 6 अंकी पिन टाका.",
    pinActiveMsg: "मालक डेस्क पिन लॉक सुरू आहे.",
    savePinErr: "मालक पिन सेव्ह करता आला नाही.",
    lockOffMsg: "मालक डेस्क लॉक बंद केला.",
    turnOffPinErr: "लॉक बंद करण्यासाठी सध्याचा पिन टाका.",
    bioRemovedMsg: "बायोमेट्रिक अनलॉक काढले.",
    bioEnabledMsg: "फिंगरप्रिंट / फेस आयडी अनलॉक सुरू झाले.",
    bioFailedErr: "बायोमेट्रिक सेटअप अयशस्वी.",
    switchRoleErr: "काउंटर भूमिका बदलता आली नाही.",
    myStore: "माझे दुकान",
    tapEditContact: "संपर्क जोडण्यासाठी बदला वर टॅप करा",
    ownerDesk: "मालक डेस्क",
    counterAuditHint: "प्रत्येक बिलावर ते कोणी लिहिले हे सेव्ह होते. मुनीम कर्मचारी बिल कायमचे काढू शकत नाहीत.",
    removeStaffAria: "कर्मचारी काढा",
    aiAssistantSub: "तुमच्या खात्याबद्दल 12 भारतीय भाषांमध्ये प्रश्न विचारा",
    suppliersSub: "घाऊक व्यापाऱ्यांची बिले व देणे तपासा",
    catalogSub: "मालाचे दर, कमी स्टॉक आणि रोजचे डिलिव्हरी कार्ड",
    gallaSub: "रोख गल्ला, यूपीआय, बँक आणि संध्याकाळचा व्हाट्सअ‍ॅप अहवाल जुळवा",
    historyTitle: "बिल इतिहास आणि ट्रॅश",
    historySub: "काढलेली बिले परत आणा आणि बदल पहा",
    allShopsCombined: "सर्व दुकाने (एकत्रित रोख)",
    mainTag: "(मुख्य)",
    duePrefix: "बाकी:",
    cashTodayPrefix: "आज रोख:",
    upiPrefix: "यूपीआय:",
    removeBranchAria: "शाखा काढा",
    newBranchNamePh: "नवीन शाखेचे नाव (उदा. स्टेशन रोड)",
    branchAddressPh: "पत्ता / परिसर (ऐच्छिक)",
    branchUpiPh: "शाखा यूपीआय आयडी (ऐच्छिक)",
    appLockEnabled: "अ‍ॅप-लॉक सुरू आहे",
    protectPrivateData: "दुकानाचा खाजगी डेटा सुरक्षित ठेवा",
    appLockDesc: "अहवाल, व्यापारी, दैनिक रोख आणि इतिहास पिन / फिंगरप्रिंटने लॉक करते",
    lockNow: "आता लॉक करा",
    currentPinPh: "सध्याचा पिन",
    newPinPh: "नवीन 4-6 अंकी पिन",
    setPinPh: "4-6 अंकी पिन सेट करा",
    updatePinBtn: "पिन बदला",
    enablePinBtn: "पिन लॉक सुरू करा",
    disableBioBtn: "फिंगरप्रिंट / फेस आयडी बंद करा",
    enableBioBtn: "फिंगरप्रिंट / फेस आयडी सुरू करा",
    bioUnavailable: "येथे बायोमेट्रिक उपलब्ध नाही",
    turnOffLockBtn: "लॉक बंद करा",
    exportCsvSub: "स्प्रेडशीट बॅकअप डाउनलोड करा",
    installAppTitle: "श्रुतिक अ‍ॅप इन्स्टॉल करा",
    installAppDesc: "जलद आणि ऑफलाइन वापरासाठी फोन किंवा संगणकावर श्रुतिक इन्स्टॉल करा.",
    footerTag: "श्रुतिक • भारतासाठी ❤️ ने बनवलेले",
    editShopSub: "खाली तुमच्या दुकानाची माहिती अद्ययावत करा.",
    enterShopNamePh: "दुकानाचे नाव टाका",
    enterOwnerNamePh: "मालकाचे नाव टाका",
    enterPhonePh: "10 अंकी मोबाईल नंबर टाका",
    shopPhotoLabel: "दुकानाचा फोटो",
    removeBtn: "काढा",
    roleOwner: "मालक",
    roleMunim: "मुनीम",
    csvCols: ["नाव", "फोन", "बाकी (₹)", "स्थिती"],
  },
  gu: {
    pin4to8Err: "PIN 4 થી 8 અંકનો હોવો જોઈએ.",
    addStaffErr: "સ્ટાફ સભ્ય ઉમેરી શકાયો નહીં.",
    createBranchErr: "શાખા બનાવી શકાઈ નહીં.",
    pin4to6Err: "4 થી 6 અંકનો PIN દાખલ કરો.",
    pinActiveMsg: "માલિક ડેસ્ક PIN લોક ચાલુ છે.",
    savePinErr: "માલિક PIN સાચવી શકાયો નહીં.",
    lockOffMsg: "માલિક ડેસ્ક લોક બંધ થયો.",
    turnOffPinErr: "લોક બંધ કરવા માટે હાલનો PIN દાખલ કરો.",
    bioRemovedMsg: "બાયોમેટ્રિક અનલોક દૂર કર્યું.",
    bioEnabledMsg: "ફિંગરપ્રિન્ટ / ફેસ આઈડી અનલોક ચાલુ થયું.",
    bioFailedErr: "બાયોમેટ્રિક સેટઅપ નિષ્ફળ ગયું.",
    switchRoleErr: "કાઉન્ટર ભૂમિકા બદલી શકાઈ નહીં.",
    myStore: "મારી દુકાન",
    tapEditContact: "સંપર્ક ઉમેરવા ફેરફાર પર ટેપ કરો",
    ownerDesk: "માલિક ડેસ્ક",
    counterAuditHint: "દરેક બિલ પર લખનારનું નામ સેવ થાય છે. મુનીમ સ્ટાફ બિલ કાયમ માટે કાઢી શકતા નથી.",
    removeStaffAria: "સ્ટાફ દૂર કરો",
    aiAssistantSub: "તમારા ખાતામાંથી 12 ભારતીય ભાષાઓમાં પ્રશ્નો પૂછો",
    suppliersSub: "વેપારીના બિલ અને ચૂકવવાની રકમ ટ્રૅક કરો",
    catalogSub: "દુકાનની વસ્તુઓના ભાવ, ઓછો સ્ટોક અને દૈનિક ડિલિવરી કાર્ડ",
    gallaSub: "રોકડ ગલ્લો, UPI, બેંક અને સાંજનો WhatsApp રિપોર્ટ મેળવો",
    historyTitle: "બિલ ઇતિહાસ અને ટ્રેશ",
    historySub: "કાઢેલા બિલ પાછા લાવો અને ફેરફારો જુઓ",
    allShopsCombined: "બધી દુકાનો (કુલ રોકડ)",
    mainTag: "(મુખ્ય)",
    duePrefix: "બાકી:",
    cashTodayPrefix: "આજે રોકડ:",
    upiPrefix: "UPI:",
    removeBranchAria: "શાખા દૂર કરો",
    newBranchNamePh: "નવી શાખાનું નામ (દા.ત. સ્ટેશન રોડ)",
    branchAddressPh: "સરનામું / વિસ્તાર (વૈકલ્પિક)",
    branchUpiPh: "શાખા UPI આઈડી (વૈકલ્પિક)",
    appLockEnabled: "એપ-લોક ચાલુ છે",
    protectPrivateData: "દુકાનનો ખાનગી ડેટા સુરક્ષિત રાખો",
    appLockDesc: "રિપોર્ટ, વેપારીઓ, દૈનિક રોકડ અને ઇતિહાસ PIN / ફિંગરપ્રિન્ટથી લોક કરે છે",
    lockNow: "હવે લોક કરો",
    currentPinPh: "હાલનો PIN",
    newPinPh: "નવો 4-6 અંકનો PIN",
    setPinPh: "4-6 અંકનો PIN સેટ કરો",
    updatePinBtn: "PIN બદલો",
    enablePinBtn: "PIN લોક ચાલુ કરો",
    disableBioBtn: "ફિંગરપ્રિન્ટ / ફેસ આઈડી બંધ કરો",
    enableBioBtn: "ફિંગરપ્રिન્ટ / ફેસ આઈડી ચાલુ કરો",
    bioUnavailable: "અહીં બાયોમેટ્રિક ઉપલબ્ધ નથી",
    turnOffLockBtn: "લોક બંધ કરો",
    exportCsvSub: "સ્પ્રેડશીટ બેકઅપ ડાઉનલોડ કરો",
    installAppTitle: "શ્રુતિક એપ ઇન્સ્ટોલ કરો",
    installAppDesc: "ઝડપી અને ઓફલાઇન કાઉન્ટર એક્સેસ માટે તમારા ફોન કે કમ્પ્યુટર પર શ્રુતિક ઇન્સ્ટોલ કરો.",
    footerTag: "શ્રુતિક • ભારત માટે ❤️ થી બનાવેલ",
    editShopSub: "નીચે તમારી દુકાનની માહિતી અપડેટ કરો.",
    enterShopNamePh: "દુકાનનું નામ દાખલ કરો",
    enterOwnerNamePh: "માલિકનું નામ દાખલ કરો",
    enterPhonePh: "10 અંકનો મોબાઇલ નંબર દાખલ કરો",
    shopPhotoLabel: "દુકાનનો ફોટો",
    removeBtn: "દૂર કરો",
    roleOwner: "માલિક",
    roleMunim: "મુનીમ",
    csvCols: ["નામ", "ફોન", "બાકી (₹)", "સ્થિતિ"],
  },
  bn: {
    pin4to8Err: "PIN ৪ থেকে ৮ সংখ্যার হতে হবে।",
    addStaffErr: "কর্মী যোগ করা যায়নি।",
    createBranchErr: "নতুন শাখা তৈরি করা যায়নি।",
    pin4to6Err: "৪ থেকে ৬ সংখ্যার PIN দিন।",
    pinActiveMsg: "মালিক ডেস্ক PIN লক চালু হয়েছে।",
    savePinErr: "মালিক PIN সেভ করা যায়নি।",
    lockOffMsg: "মালিক ডেস্ক লক বন্ধ করা হয়েছে।",
    turnOffPinErr: "লক বন্ধ করতে বর্তমান PIN দিন।",
    bioRemovedMsg: "বায়োমেট্রিক আনলক সরানো হয়েছে।",
    bioEnabledMsg: "ফিঙ্গারপ্রিন্ট / ফেস আইডি আনলক চালু হয়েছে।",
    bioFailedErr: "বায়োমেট্রিক সেটআপ ব্যর্থ হয়েছে।",
    switchRoleErr: "কাউন্টার ভূমিকা বদলানো যায়নি।",
    myStore: "আমার দোকান",
    tapEditContact: "যোগাযোগ যোগ করতে বদলান চাপুন",
    ownerDesk: "মালিক ডেস্ক",
    counterAuditHint: "প্রতিটি বিলে কে লিখেছেন তা সেভ থাকে। কর্মীরা স্থায়ীভাবে বিল মুছতে পারবেন না।",
    removeStaffAria: "কর্মী সরান",
    aiAssistantSub: "আপনার খাতা থেকে ১২টি ভারতীয় ভাষায় প্রশ্ন করুন",
    suppliersSub: "মহাজনের বিল এবং আপনার দেনা হিসাব রাখুন",
    catalogSub: "জিনিসের দাম, কম স্টক এবং দৈনিক ডেলিভারি কার্ড",
    gallaSub: "ক্যাশবাক্স, UPI, ব্যাংক এবং সন্ধ্যার WhatsApp রিপোর্ট মেলান",
    historyTitle: "বিল ইতিহাস ও ট্র্যাশ",
    historySub: "মুছে ফেলা বিল ফিরিয়ে আনুন এবং পরিবর্তন দেখুন",
    allShopsCombined: "সব দোকান (মোট নগদ)",
    mainTag: "(মূল)",
    duePrefix: "বাকি:",
    cashTodayPrefix: "আজ নগদ:",
    upiPrefix: "UPI:",
    removeBranchAria: "শাখা সরান",
    newBranchNamePh: "নতুন শাখার নাম (যেমন স্টেশন রোড)",
    branchAddressPh: "ঠিকানা / এলাকা (ঐচ্ছিক)",
    branchUpiPh: "শাখার UPI আইডি (ঐচ্ছিক)",
    appLockEnabled: "অ্যাপ-লক চালু আছে",
    protectPrivateData: "দোকানের ব্যক্তিগত তথ্য সুরক্ষিত রাখুন",
    appLockDesc: "রিপোর্ট, মহাজন, দৈনিক নগদ এবং ইতিহাস PIN / ফিঙ্গারপ্রিন্ট দিয়ে লক করে",
    lockNow: "এখনই লক করুন",
    currentPinPh: "বর্তমান PIN",
    newPinPh: "নতুন ৪-৬ সংখ্যার PIN",
    setPinPh: "৪-৬ সংখ্যার PIN সেট করুন",
    updatePinBtn: "PIN আপডেট করুন",
    enablePinBtn: "PIN লক চালু করুন",
    disableBioBtn: "ফিঙ্গারপ্রিন্ট / ফেস আইডি বন্ধ করুন",
    enableBioBtn: "ফিঙ্গারপ্রিন্ট / ফেস আইডি চালু করুন",
    bioUnavailable: "এখানে বায়োমেট্রিক উপলব্ধ নয়",
    turnOffLockBtn: "লক বন্ধ করুন",
    exportCsvSub: "স্প্রেডশিট ব্যাকআপ ডাউনলোড করুন",
    installAppTitle: "শ্রুতিক অ্যাপ ইনস্টল করুন",
    installAppDesc: "দ্রুত ও অফলাইন কাউন্টার ব্যবহারের জন্য ফোন বা কম্পিউটারে শ্রুতিক ইনস্টল করুন।",
    footerTag: "শ্রুতিক • ভারতের জন্য ❤️ দিয়ে তৈরি",
    editShopSub: "নিচে আপনার দোকানের তথ্য আপডেট করুন।",
    enterShopNamePh: "দোকানের নাম লিখুন",
    enterOwnerNamePh: "মালিকের নাম লিখুন",
    enterPhonePh: "১০ সংখ্যার মোবাইল নম্বর লিখুন",
    shopPhotoLabel: "দোকানের ছবি",
    removeBtn: "সরান",
    roleOwner: "মালিক",
    roleMunim: "কর্মী",
    csvCols: ["নাম", "ফোন", "বাকি (₹)", "ঝুঁকি"],
  },
  te: {
    pin4to8Err: "PIN 4 నుండి 8 అంకెలు ఉండాలి.",
    addStaffErr: "సిబ్బందిని జోడించలేకపోయాము.",
    createBranchErr: "కొత్త బ్రాంచ్ సృష్టించలేకపోయాము.",
    pin4to6Err: "4 నుండి 6 అంకెల PIN నమోదు చేయండి.",
    pinActiveMsg: "యజమాని డెస్క్ PIN లాక్ ఆన్‌లో ఉంది.",
    savePinErr: "యజమాని PIN సేవ్ చేయలేకపోయాము.",
    lockOffMsg: "యజమాని డెస్క్ లాక్ ఆఫ్ చేయబడింది.",
    turnOffPinErr: "లాక్ ఆఫ్ చేయడానికి ప్రస్తుత PIN నమోదు చేయండి.",
    bioRemovedMsg: "బయోమెట్రిక్ అన్‌లాక్ తొలగించబడింది.",
    bioEnabledMsg: "వేలిముద్ర / ఫేస్ ఐడి అన్‌లాక్ ఆన్ అయింది.",
    bioFailedErr: "బయోమెట్రిక్ సెటప్ విఫలమైంది.",
    switchRoleErr: "కౌంటర్ పాత్రను మార్చలేకపోయాము.",
    myStore: "నా దుకాణం",
    tapEditContact: "సంప్రదింపు జోడించడానికి మార్చుపై తట్టండి",
    ownerDesk: "యజమాని డెస్క్",
    counterAuditHint: "ప్రతి బిల్లును ఎవరు రాశారో సేవ్ అవుతుంది. సిబ్బంది బిల్లులను శాశ్వతంగా తొలగించలేరు.",
    removeStaffAria: "సిబ్బందిని తొలగించు",
    aiAssistantSub: "మీ ఖాతా గురించి 12 భారతీయ భాషల్లో అడగండి",
    suppliersSub: "టోకు వ్యాపారి బిల్లులు & చెల్లింపులను ట్రాక్ చేయండి",
    catalogSub: "వస్తువుల ధరలు, తక్కువ స్టాక్ & రోజువారీ డెలివరీ కార్డులు",
    gallaSub: "నగదు గల్లా, UPI, బ్యాంక్ & సాయంత్రం WhatsApp నివేదిక సరిపోల్చండి",
    historyTitle: "బిల్లు చరిత్ర & ట్రాష్",
    historySub: "తొలగించిన బిల్లులను పునరుద్ధరించండి & మార్పులు చూడండి",
    allShopsCombined: "అన్ని దుకాణాలు (మొత్తం నగదు)",
    mainTag: "(ప్రధాన)",
    duePrefix: "బాకీ:",
    cashTodayPrefix: "నేడు నగదు:",
    upiPrefix: "UPI:",
    removeBranchAria: "బ్రాంచ్ తొలగించు",
    newBranchNamePh: "కొత్త బ్రాంచ్ పేరు (ఉదా. స్టేషన్ రోడ్)",
    branchAddressPh: "చిరునామా / ప్రాంతం (ఐచ్ఛికం)",
    branchUpiPh: "బ్రాంచ్ UPI ఐడి (ఐచ్ఛికం)",
    appLockEnabled: "యాప్-లాక్ ఆన్‌లో ఉంది",
    protectPrivateData: "ప్రైవేట్ దుకాణం డేటాను రక్షించండి",
    appLockDesc: "నివేదికలు, వ్యాపారులు, రోజువారీ నగదు & చరిత్రను PIN / వేలిముద్రతో లాక్ చేస్తుంది",
    lockNow: "ఇప్పుడే లాక్ చేయి",
    currentPinPh: "ప్రస్తుత PIN",
    newPinPh: "కొత్త 4-6 అంకెల PIN",
    setPinPh: "4-6 అంకెల PIN సెట్ చేయండి",
    updatePinBtn: "PIN మార్చు",
    enablePinBtn: "PIN లాక్ ఆన్ చేయి",
    disableBioBtn: "వేలిముద్ర / ఫేస్ ఐడి ఆఫ్ చేయి",
    enableBioBtn: "వేలిముద్ర / ఫేస్ ఐడి ఆన్ చేయి",
    bioUnavailable: "ఇక్కడ బయోమెట్రిక్ అందుబాటులో లేదు",
    turnOffLockBtn: "లాక్ ఆఫ్ చేయి",
    exportCsvSub: "స్ప్రెడ్‌షీట్ బ్యాకప్ డౌన్‌లోడ్ చేయండి",
    installAppTitle: "శ్రుతిక్ యాప్ ఇన్‌స్టాల్ చేయండి",
    installAppDesc: "వేగవంతమైన మరియు ఆఫ్‌లైన్ కౌంటర్ యాక్సెస్ కోసం శ్రుతిక్‌ని ఇన్‌స్టాల్ చేయండి.",
    footerTag: "శ్రుతిక్ • భారత్ కోసం ❤️ తో రూపొందించబడింది",
    editShopSub: "దిగువ మీ దుకాణం వివరాలను అప్‌డేట్ చేయండి.",
    enterShopNamePh: "దుకాణం పేరు నమోదు చేయండి",
    enterOwnerNamePh: "యజమాని పేరు నమోదు చేయండి",
    enterPhonePh: "10 అంకెల మొబైల్ నంబర్ నమోదు చేయండి",
    shopPhotoLabel: "దుకాణం ఫోటో",
    removeBtn: "తొలగించు",
    roleOwner: "యజమాని",
    roleMunim: "సిబ్బంది",
    csvCols: ["పేరు", "ఫోన్", "బాకీ (₹)", "స్థాయి"],
  },
  ta: {
    pin4to8Err: "PIN 4 முதல் 8 இலக்கங்களாக இருக்க வேண்டும்.",
    addStaffErr: "ஊழியரைச் சேர்க்க முடியவில்லை.",
    createBranchErr: "கிளையை உருவாக்க முடியவில்லை.",
    pin4to6Err: "4 முதல் 6 இலக்க PIN உள்ளிடவும்.",
    pinActiveMsg: "உரிமையாளர் மேசை PIN பூட்டு இயக்கப்பட்டது.",
    savePinErr: "உரிமையாளர் PIN சேமிக்க முடியவில்லை.",
    lockOffMsg: "உரிமையாளர் மேசை பூட்டு அணைக்கப்பட்டது.",
    turnOffPinErr: "பூட்டை அணைக்க தற்போதைய PIN உள்ளிடவும்.",
    bioRemovedMsg: "பயோமெட்ரிக் திறப்பு நீக்கப்பட்டது.",
    bioEnabledMsg: "கைரேகை / முக அடையாளத் திறப்பு இயக்கப்பட்டது.",
    bioFailedErr: "பயோமெட்ரிக் அமைப்பு தோல்வியடைந்தது.",
    switchRoleErr: "கவுண்டர் பொறுப்பை மாற்ற முடியவில்லை.",
    myStore: "என் கடை",
    tapEditContact: "தொடர்பைச் சேர்க்க திருத்து என்பதைத் தட்டவும்",
    ownerDesk: "உரிமையாளர் மேசை",
    counterAuditHint: "ஒவ்வொரு பில்லையும் யார் எழுதினார்கள் என்பது சேமிக்கப்படும். ஊழியர்கள் பில்களை நிரந்தரமாக நீக்க முடியாது.",
    removeStaffAria: "ஊழியரை நீக்கு",
    aiAssistantSub: "உங்கள் கணக்கிலிருந்து 12 இந்திய மொழிகளில் கேள்வி கேளுங்கள்",
    suppliersSub: "மொத்த வியாபாரி பில்கள் மற்றும் நீங்கள் தர வேண்டியதைக் கண்காணிக்கவும்",
    catalogSub: "பொருட்களின் விலை, குறைந்த இருப்பு மற்றும் தினசரி விநியோக அட்டைகள்",
    gallaSub: "பணப்பெட்டி, UPI, வங்கி மற்றும் மாலை WhatsApp அறிக்கையைச் சரிபார்க்கவும்",
    historyTitle: "பில் வரலாறு & குப்பை",
    historySub: "நீக்கிய பில்களை மீட்டெடுக்கவும், மாற்றங்களைப் பார்க்கவும்",
    allShopsCombined: "அனைத்துக் கடைகளும் (மொத்த பணம்)",
    mainTag: "(முதன்மை)",
    duePrefix: "பாக்கி:",
    cashTodayPrefix: "இன்று ரொக்கம்:",
    upiPrefix: "UPI:",
    removeBranchAria: "கிளையை நீக்கு",
    newBranchNamePh: "புதிய கிளை பெயர் (எ.கா. ஸ்டேஷன் ரோடு)",
    branchAddressPh: "முகவரி / பகுதி (விருப்பம்)",
    branchUpiPh: "கிளை UPI ஐடி (விருப்பம்)",
    appLockEnabled: "ஆப்-பூட்டு இயக்கத்தில்",
    protectPrivateData: "தனிப்பட்ட கடைத் தரவைப் பாதுகாக்கவும்",
    appLockDesc: "அறிக்கைகள், வியாபாரிகள், தினசரி பணம் & வரலாற்றை PIN / கைரேகையால் பூட்டும்",
    lockNow: "இப்போது பூட்டு",
    currentPinPh: "தற்போதைய PIN",
    newPinPh: "புதிய 4-6 இலக்க PIN",
    setPinPh: "4-6 இலக்க PIN அமைக்கவும்",
    updatePinBtn: "PIN மாற்று",
    enablePinBtn: "PIN பூட்டை இயக்கு",
    disableBioBtn: "கைரேகை / முக அடையாளத்தை முடக்கு",
    enableBioBtn: "கைரேகை / முக அடையாளத்தை இயக்கு",
    bioUnavailable: "இங்கு பயோமெட்ரிக் இல்லை",
    turnOffLockBtn: "பூட்டை அணை",
    exportCsvSub: "விரிதாள் காப்புப்பிரதியைப் பதிவிறக்கவும்",
    installAppTitle: "ஸ்ருதிக் செயலியை நிறுவுக",
    installAppDesc: "விரைவான மற்றும் ஆஃப்லைன் பயன்பாட்டிற்கு உங்கள் தொலைபேசி அல்லது கணினியில் நிறுவவும்.",
    footerTag: "ஸ்ருதிக் • பாரதத்திற்காக ❤️ உடன் உருவாக்கப்பட்டது",
    editShopSub: "கீழே உங்கள் கடை தகவலைப் புதுப்பிக்கவும்.",
    enterShopNamePh: "கடையின் பெயரை உள்ளிடவும்",
    enterOwnerNamePh: "உரிமையாளரின் பெயரை உள்ளிடவும்",
    enterPhonePh: "10 இலக்க மொபைல் எண்ணை உள்ளிடவும்",
    shopPhotoLabel: "கடை புகைப்படம்",
    removeBtn: "நீக்கு",
    roleOwner: "உரிமையாளர்",
    roleMunim: "ஊழியர்",
    csvCols: ["பெயர்", "தொலைபேசி", "பாக்கி (₹)", "நிலை"],
  },
  kn: {
    pin4to8Err: "PIN 4 ರಿಂದ 8 ಅಂಕಿಗಳಾಗಿರಬೇಕು.",
    addStaffErr: "ಸಿಬ್ಬಂದಿಯನ್ನು ಸೇರಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.",
    createBranchErr: "ಶಾಖೆಯನ್ನು ರಚಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.",
    pin4to6Err: "4 ರಿಂದ 6 ಅಂಕಿಗಳ PIN ನಮೂದಿಸಿ.",
    pinActiveMsg: "ಮಾಲೀಕರ ಡೆಸ್ಕ್ PIN ಲಾಕ್ ಸಕ್ರಿಯವಾಗಿದೆ.",
    savePinErr: "ಮಾಲೀಕರ PIN ಉಳಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.",
    lockOffMsg: "ಮಾಲೀಕರ ಡೆಸ್ಕ್ ಲಾಕ್ ಆಫ್ ಆಗಿದೆ.",
    turnOffPinErr: "ಲಾಕ್ ಆಫ್ ಮಾಡಲು ಪ್ರಸ್ತುತ PIN ನಮೂದಿಸಿ.",
    bioRemovedMsg: "ಬಯೋಮೆಟ್ರಿಕ್ ಅನ್‌ಲಾಕ್ ತೆಗೆದುಹಾಕಲಾಗಿದೆ.",
    bioEnabledMsg: "ಫಿಂಗರ್‌ಪ್ರಿಂಟ್ / ಫೇಸ್ ಐಡಿ ಅನ್‌ಲಾಕ್ ಸಕ್ರಿಯವಾಗಿದೆ.",
    bioFailedErr: "ಬಯೋಮೆಟ್ರಿಕ್ ಸೆಟಪ್ ವಿಫಲವಾಗಿದೆ.",
    switchRoleErr: "ಕೌಂಟರ್ ಪಾತ್ರ ಬದಲಾಯಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.",
    myStore: "ನನ್ನ ಅಂಗಡಿ",
    tapEditContact: "ಸಂಪರ್ಕ ಸೇರಿಸಲು ತಿದ್ದುಪಡಿ ಒತ್ತಿರಿ",
    ownerDesk: "ಮಾಲೀಕರ ಡೆಸ್ಕ್",
    counterAuditHint: "ಪ್ರತಿ ಬಿಲ್ ಬರೆದವರ ಹೆಸರು ಉಳಿಯುತ್ತದೆ. ಸಿಬ್ಬಂದಿ ಬಿಲ್‌ಗಳನ್ನು ಶಾಶ್ವತವಾಗಿ ಅಳಿಸಲಾರರು.",
    removeStaffAria: "ಸಿಬ್ಬಂದಿ ತೆಗೆಯಿರಿ",
    aiAssistantSub: "ನಿಮ್ಮ ಖಾತೆಯಿಂದ 12 ಭಾರತೀಯ ಭಾಷೆಗಳಲ್ಲಿ ಪ್ರಶ್ನೆ ಕೇಳಿ",
    suppliersSub: "ಸಗಟು ವ್ಯಾಪಾರಿ ಬಿಲ್‌ಗಳು ಮತ್ತು ಪಾವತಿಗಳನ್ನು ಗಮನಿಸಿ",
    catalogSub: "ವಸ್ತುಗಳ ದರ, ಕಡಿಮೆ ಸ್ಟಾಕ್ ಮತ್ತು ದೈನಂದಿನ ವಿತರಣಾ ಕಾರ್ಡ್‌ಗಳು",
    gallaSub: "ನಗದು ಗಲ್ಲಾ, UPI, ಬ್ಯಾಂಕ್ ಮತ್ತು ಸಂಜೆ WhatsApp ವರದಿ ಹೊಂದಿಸಿ",
    historyTitle: "ಬಿಲ್ ಇತಿಹಾಸ ಮತ್ತು ಟ್ರ್ಯಾಶ್",
    historySub: "ಅಳಿಸಿದ ಬಿಲ್‌ಗಳನ್ನು ಮರಳಿ ತನ್ನಿ ಮತ್ತು ಬದಲಾವಣೆ ನೋಡಿ",
    allShopsCombined: "ಎಲ್ಲಾ ಅಂಗಡಿಗಳು (ಒಟ್ಟು ನಗದು)",
    mainTag: "(ಮುಖ್ಯ)",
    duePrefix: "ಬಾಕಿ:",
    cashTodayPrefix: "ಇಂದಿನ ನಗದು:",
    upiPrefix: "UPI:",
    removeBranchAria: "ಶಾಖೆ ತೆಗೆಯಿರಿ",
    newBranchNamePh: "ಹೊಸ ಶಾಖೆ ಹೆಸರು (ಉದಾ. ಸ್ಟೇಷನ್ ರೋಡ್)",
    branchAddressPh: "ವಿಳಾಸ / ಪ್ರದೇಶ (ಐಚ್ಛಿಕ)",
    branchUpiPh: "ಶಾಖೆಯ UPI ಐಡಿ (ಐಚ್ಛಿಕ)",
    appLockEnabled: "ಆ್ಯಪ್-ಲಾಕ್ ಸಕ್ರಿಯವಾಗಿದೆ",
    protectPrivateData: "ಖಾಸಗಿ ಅಂಗಡಿ ಡೇಟಾ ರಕ್ಷಿಸಿ",
    appLockDesc: "ವರದಿಗಳು, ವ್ಯಾಪಾರಿಗಳು, ದೈನಂದಿನ ನಗದು ಮತ್ತು ಇತಿಹಾಸವನ್ನು PIN / ಫಿಂಗರ್‌ಪ್ರಿಂಟ್‌ನಿಂದ ಲಾಕ್ ಮಾಡುತ್ತದೆ",
    lockNow: "ಈಗಲೇ ಲಾಕ್ ಮಾಡಿ",
    currentPinPh: "ಪ್ರಸ್ತುತ PIN",
    newPinPh: "ಹೊಸ 4-6 ಅಂಕಿಗಳ PIN",
    setPinPh: "4-6 ಅಂಕಿಗಳ PIN ಸೆಟ್ ಮಾಡಿ",
    updatePinBtn: "PIN ಬದಲಿಸಿ",
    enablePinBtn: "PIN ಲಾಕ್ ಸಕ್ರಿಯಗೊಳಿಸಿ",
    disableBioBtn: "ಫಿಂಗರ್‌ಪ್ರಿಂಟ್ / ಫೇಸ್ ಐಡಿ ನಿಷ್ಕ್ರಿಯಗೊಳಿಸಿ",
    enableBioBtn: "ಫಿಂಗರ್‌ಪ್ರಿಂಟ್ / ಫೇಸ್ ಐಡಿ ಸಕ್ರಿಯಗೊಳಿಸಿ",
    bioUnavailable: "ಇಲ್ಲಿ ಬಯೋಮೆಟ್ರಿಕ್ ಲಭ್ಯವಿಲ್ಲ",
    turnOffLockBtn: "ಲಾಕ್ ಆಫ್ ಮಾಡಿ",
    exportCsvSub: "ಸ್ಪ್ರೆಡ್‌ಶೀಟ್ ಬ್ಯಾಕಪ್ ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ",
    installAppTitle: "ಶ್ರುತಿಕ್ ಆ್ಯಪ್ ಇನ್‌ಸ್ಟಾಲ್ ಮಾಡಿ",
    installAppDesc: "ವೇಗವಾದ ಮತ್ತು ಆಫ್‌ಲೈನ್ ಬಳಕೆಗಾಗಿ ಫೋನ್ ಅಥವಾ ಕಂಪ್ಯೂಟರ್‌ನಲ್ಲಿ ಶ್ರುತಿಕ್ ಇನ್‌ಸ್ಟಾಲ್ ಮಾಡಿ.",
    footerTag: "ಶ್ರುತಿಕ್ • ಭಾರತಕ್ಕಾಗಿ ❤️ ನಿಂದ ತಯಾರಿಸಲಾಗಿದೆ",
    editShopSub: "ಕೆಳಗೆ ನಿಮ್ಮ ಅಂಗಡಿ ಮಾಹಿತಿಯನ್ನು ನವೀಕರಿಸಿ.",
    enterShopNamePh: "ಅಂಗಡಿ ಹೆಸರು ನಮೂದಿಸಿ",
    enterOwnerNamePh: "ಮಾಲೀಕರ ಹೆಸರು ನಮೂದಿಸಿ",
    enterPhonePh: "10 ಅಂಕಿಗಳ ಮೊಬೈಲ್ ಸಂಖ್ಯೆ ನಮೂದಿಸಿ",
    shopPhotoLabel: "ಅಂಗಡಿ ಫೋಟೋ",
    removeBtn: "ತೆಗೆಯಿರಿ",
    roleOwner: "ಮಾಲೀಕರು",
    roleMunim: "ಸಿಬ್ಬಂದಿ",
    csvCols: ["ಹೆಸರು", "ಫೋನ್", "ಬಾಕಿ (₹)", "ಸ್ಥಿತಿ"],
  },
  pa: {
    pin4to8Err: "PIN 4 ਤੋਂ 8 ਅੰਕਾਂ ਦਾ ਹੋਣਾ ਚਾਹੀਦਾ ਹੈ।",
    addStaffErr: "ਸਟਾਫ਼ ਮੈਂਬਰ ਨਹੀਂ ਜੋੜਿਆ ਜਾ ਸਕਿਆ।",
    createBranchErr: "ਸ਼ਾਖਾ ਨਹੀਂ ਬਣਾਈ ਜਾ ਸਕੀ।",
    pin4to6Err: "4 ਤੋਂ 6 ਅੰਕਾਂ ਦਾ PIN ਦਰਜ ਕਰੋ।",
    pinActiveMsg: "ਮਾਲਕ ਡੈਸਕ PIN ਲੌਕ ਚਾਲੂ ਹੈ।",
    savePinErr: "ਮਾਲਕ PIN ਸੇਵ ਨਹੀਂ ਹੋ ਸਕਿਆ।",
    lockOffMsg: "ਮਾਲਕ ਡੈਸਕ ਲੌਕ ਬੰਦ ਕਰ ਦਿੱਤਾ ਗਿਆ।",
    turnOffPinErr: "ਲੌਕ ਬੰਦ ਕਰਨ ਲਈ ਮੌਜੂਦਾ PIN ਦਰਜ ਕਰੋ।",
    bioRemovedMsg: "ਬਾਇਓਮੈਟ੍ਰਿਕ ਅਨਲੌਕ ਹਟਾ ਦਿੱਤਾ ਗਿਆ।",
    bioEnabledMsg: "ਫਿੰਗਰਪ੍ਰਿੰਟ / ਫੇਸ ਆਈਡੀ ਅਨਲੌਕ ਚਾਲੂ ਹੋ ਗਿਆ।",
    bioFailedErr: "ਬਾਇਓਮੈਟ੍ਰਿਕ ਸੈੱਟਅੱਪ ਅਸਫਲ ਰਿਹਾ।",
    switchRoleErr: "ਕਾਊਂਟਰ ਭੂਮਿਕਾ ਨਹੀਂ ਬਦਲੀ ਜਾ ਸਕੀ।",
    myStore: "ਮੇਰੀ ਦੁਕਾਨ",
    tapEditContact: "ਸੰਪਰਕ ਜੋੜਨ ਲਈ ਬਦਲੋ 'ਤੇ ਟੈਪ ਕਰੋ",
    ownerDesk: "ਮਾਲਕ ਡੈਸਕ",
    counterAuditHint: "ਹਰ ਬਿੱਲ ਲਿਖਣ ਵਾਲੇ ਦਾ ਨਾਮ ਸੇਵ ਹੁੰਦਾ ਹੈ। ਸਟਾਫ਼ ਬਿੱਲਾਂ ਨੂੰ ਹਮੇਸ਼ਾ ਲਈ ਨਹੀਂ ਮਿਟਾ ਸਕਦਾ।",
    removeStaffAria: "ਸਟਾਫ਼ ਹਟਾਓ",
    aiAssistantSub: "ਆਪਣੇ ਖਾਤੇ ਤੋਂ 12 ਭਾਰਤੀ ਭਾਸ਼ਾਵਾਂ ਵਿੱਚ ਸਵਾਲ ਪੁੱਛੋ",
    suppliersSub: "ਥੋਕ ਵਪਾਰੀ ਦੇ ਬਿੱਲ ਅਤੇ ਦੇਣਦਾਰੀ ਦਾ ਹਿਸਾਬ ਰੱਖੋ",
    catalogSub: "ਸਾਮਾਨ ਦੇ ਰੇਟ, ਘੱਟ ਸਟਾਕ ਅਤੇ ਰੋਜ਼ਾਨਾ ਡਿਲੀਵਰੀ ਕਾਰਡ",
    gallaSub: "ਨਕਦ ਗੱਲਾ, UPI, ਬੈਂਕ ਅਤੇ ਸ਼ਾਮ ਦੀ WhatsApp ਰਿਪੋਰਟ ਮਿਲਾਓ",
    historyTitle: "ਬਿੱਲ ਇਤਿਹਾਸ ਅਤੇ ਟ੍ਰੈਸ਼",
    historySub: "ਮਿਟਾਏ ਬਿੱਲ ਵਾਪਸ ਲਿਆਓ ਅਤੇ ਬਦਲਾਅ ਦੇਖੋ",
    allShopsCombined: "ਸਾਰੀਆਂ ਦੁਕਾਨਾਂ (ਕੁੱਲ ਨਕਦ)",
    mainTag: "(ਮੁੱਖ)",
    duePrefix: "ਬਾਕੀ:",
    cashTodayPrefix: "ਅੱਜ ਨਕਦ:",
    upiPrefix: "UPI:",
    removeBranchAria: "ਸ਼ਾਖਾ ਹਟਾਓ",
    newBranchNamePh: "ਨਵੀਂ ਸ਼ਾਖਾ ਦਾ ਨਾਮ (ਜਿਵੇਂ ਸਟੇਸ਼ਨ ਰੋਡ)",
    branchAddressPh: "ਪਤਾ / ਇਲਾਕਾ (ਵਿਕਲਪਿਕ)",
    branchUpiPh: "ਸ਼ਾਖਾ UPI ਆਈਡੀ (ਵਿਕਲਪਿਕ)",
    appLockEnabled: "ਐਪ-ਲੌਕ ਚਾਲੂ ਹੈ",
    protectPrivateData: "ਦੁਕਾਨ ਦਾ ਨਿੱਜੀ ਡਾਟਾ ਸੁਰੱਖਿਅਤ ਰੱਖੋ",
    appLockDesc: "ਰਿਪੋਰਟਾਂ, ਵਪਾਰੀ, ਰੋਜ਼ਾਨਾ ਨਕਦ ਅਤੇ ਇਤਿਹਾਸ ਨੂੰ PIN / ਫਿੰਗਰਪ੍ਰਿੰਟ ਨਾਲ ਲੌਕ ਕਰਦਾ ਹੈ",
    lockNow: "ਹੁਣੇ ਲੌਕ ਕਰੋ",
    currentPinPh: "ਮੌਜੂਦਾ PIN",
    newPinPh: "ਨਵਾਂ 4-6 ਅੰਕਾਂ ਦਾ PIN",
    setPinPh: "4-6 ਅੰਕਾਂ ਦਾ PIN ਸੈੱਟ ਕਰੋ",
    updatePinBtn: "PIN ਬਦਲੋ",
    enablePinBtn: "PIN ਲੌਕ ਚਾਲੂ ਕਰੋ",
    disableBioBtn: "ਫਿੰਗਰਪ੍ਰਿੰਟ / ਫੇਸ ਆਈਡੀ ਬੰਦ ਕਰੋ",
    enableBioBtn: "ਫਿੰਗਰਪ੍ਰਿੰਟ / ਫੇਸ ਆਈਡੀ ਚਾਲੂ ਕਰੋ",
    bioUnavailable: "ਇੱਥੇ ਬਾਇਓਮੈਟ੍ਰਿਕ ਉਪਲਬਧ ਨਹੀਂ ਹੈ",
    turnOffLockBtn: "ਲੌਕ ਬੰਦ ਕਰੋ",
    exportCsvSub: "ਸਪ੍ਰੈੱਡਸ਼ੀਟ ਬੈਕਅੱਪ ਡਾਊਨਲੋਡ ਕਰੋ",
    installAppTitle: "ਸ਼ਰੁਤਿਕ ਐਪ ਇੰਸਟਾਲ ਕਰੋ",
    installAppDesc: "ਤੇਜ਼ ਅਤੇ ਆਫਲਾਈਨ ਕਾਊਂਟਰ ਪਹੁੰਚ ਲਈ ਆਪਣੇ ਫ਼ੋਨ ਜਾਂ ਕੰਪਿਊਟਰ 'ਤੇ ਸ਼ਰੁਤਿਕ ਇੰਸਟਾਲ ਕਰੋ।",
    footerTag: "ਸ਼ਰੁਤਿਕ • ਭਾਰਤ ਲਈ ❤️ ਨਾਲ ਬਣਾਇਆ",
    editShopSub: "ਹੇਠਾਂ ਆਪਣੀ ਦੁਕਾਨ ਦੀ ਜਾਣਕਾਰੀ ਅੱਪਡੇਟ ਕਰੋ।",
    enterShopNamePh: "ਦੁਕਾਨ ਦਾ ਨਾਮ ਦਰਜ ਕਰੋ",
    enterOwnerNamePh: "ਮਾਲਕ ਦਾ ਨਾਮ ਦਰਜ ਕਰੋ",
    enterPhonePh: "10 ਅੰਕਾਂ ਦਾ ਮੋਬਾਈਲ ਨੰਬਰ ਦਰਜ ਕਰੋ",
    shopPhotoLabel: "ਦੁਕਾਨ ਦੀ ਫੋਟੋ",
    removeBtn: "ਹਟਾਓ",
    roleOwner: "ਮਾਲਕ",
    roleMunim: "ਸਟਾਫ਼",
    csvCols: ["ਨਾਮ", "ਫ਼ੋਨ", "ਬਾਕੀ (₹)", "ਸਥਿਤੀ"],
  },
  ml: {
    pin4to8Err: "PIN 4 മുതൽ 8 അക്കം വരെയായിരിക്കണം.",
    addStaffErr: "ജീവനക്കാരനെ ചേർക്കാനായില്ല.",
    createBranchErr: "ശാഖ സൃഷ്ടിക്കാനായില്ല.",
    pin4to6Err: "4 മുതൽ 6 അക്കമുള്ള PIN നൽകുക.",
    pinActiveMsg: "ഉടമ ഡെസ്ക് PIN ലോക്ക് സജീവമാണ്.",
    savePinErr: "ഉടമ PIN സേവ് ചെയ്യാനായില്ല.",
    lockOffMsg: "ഉടമ ഡെസ്ക് ലോക്ക് ഓഫ് ചെയ്തു.",
    turnOffPinErr: "ലോക്ക് ഓഫ് ചെയ്യാൻ നിലവിലെ PIN നൽകുക.",
    bioRemovedMsg: "ബയോമെട്രിക് അൺലോക്ക് നീക്കം ചെയ്തു.",
    bioEnabledMsg: "ഫിംഗർപ്രിന്റ് / ഫേസ് ഐഡി അൺലോക്ക് ഓണാക്കി.",
    bioFailedErr: "ബയോമെട്രിക് സജ്ജീകരണം പരാജയപ്പെട്ടു.",
    switchRoleErr: "കൗണ്ടർ റോൾ മാറ്റാനായില്ല.",
    myStore: "എന്റെ കട",
    tapEditContact: "കോൺടാക്റ്റ് ചേർക്കാൻ മാറ്റുക ടാപ്പ് ചെയ്യുക",
    ownerDesk: "ഉടമ ഡെസ്ക്",
    counterAuditHint: "ഓരോ ബില്ലും ആര് എഴുതിയെന്ന് സേവ് ചെയ്യും. ജീവനക്കാർക്ക് ബില്ലുകൾ സ്ഥിരമായി നീക്കം ചെയ്യാനാകില്ല.",
    removeStaffAria: "ജീവനക്കാരനെ നീക്കം ചെയ്യുക",
    aiAssistantSub: "നിങ്ങളുടെ ഖാതയിൽ നിന്ന് 12 ഇന്ത്യൻ ഭാഷകളിൽ ചോദ്യങ്ങൾ ചോദിക്കുക",
    suppliersSub: "മൊത്തവ്യാപാരി ബില്ലുകളും കൊടുക്കാനുള്ള തുകയും പരിശോധിക്കുക",
    catalogSub: "സാധനങ്ങളുടെ വില, കുറഞ്ഞ സ്റ്റോക്ക്, പ്രതിദിന ഡെലിവറി കാർഡുകൾ",
    gallaSub: "പണപ്പെട്ടി, UPI, ബാങ്ക്, വൈകുന്നേരത്തെ WhatsApp റിപ്പോർട്ട് എന്നിവ ഒത്തുനോക്കുക",
    historyTitle: "ബിൽ ചരിത്രവും ട്രാഷും",
    historySub: "നീക്കം ചെയ്ത ബില്ലുകൾ തിരികെ കൊണ്ടുവരികയും മാറ്റങ്ങൾ കാണുകയും ചെയ്യുക",
    allShopsCombined: "എല്ലാ കടകളും (ആകെ പണം)",
    mainTag: "(പ്രധാനം)",
    duePrefix: "ബാക്കി:",
    cashTodayPrefix: "ഇന്ന് പണം:",
    upiPrefix: "UPI:",
    removeBranchAria: "ശാഖ നീക്കം ചെയ്യുക",
    newBranchNamePh: "പുതിയ ശാഖയുടെ പേര് (ഉദാ. സ്റ്റേഷൻ റോഡ്)",
    branchAddressPh: "വിലാസം / സ്ഥലം (ഐച്ഛികം)",
    branchUpiPh: "ശാഖ UPI ഐഡി (ഐച്ഛികം)",
    appLockEnabled: "ആപ്പ്-ലോക്ക് സജീവമാണ്",
    protectPrivateData: "സ്വകാര്യ കട വിവരങ്ങൾ സുരക്ഷിതമാക്കുക",
    appLockDesc: "റിപ്പോർട്ടുകൾ, വ്യാപാരികൾ, പ്രതിദിന പണം, ചരിത്രം എന്നിവ PIN / ഫിംഗർപ്രിന്റ് വഴി ലോക്ക് ചെയ്യുന്നു",
    lockNow: "ഇപ്പോൾ ലോക്ക് ചെയ്യുക",
    currentPinPh: "നിലവിലെ PIN",
    newPinPh: "പുതിയ 4-6 അക്ക PIN",
    setPinPh: "4-6 അക്ക PIN സെറ്റ് ചെയ്യുക",
    updatePinBtn: "PIN മാറ്റുക",
    enablePinBtn: "PIN ലോക്ക് ഓണാക്കുക",
    disableBioBtn: "ഫിംഗർപ്രിന്റ് / ഫേസ് ഐഡി ഓഫാക്കുക",
    enableBioBtn: "ഫിംഗർപ്രിന്റ് / ഫേസ് ഐഡി ഓണാക്കുക",
    bioUnavailable: "ഇവിടെ ബയോമെട്രിക് ലഭ്യമല്ല",
    turnOffLockBtn: "ലോക്ക് ഓഫാക്കുക",
    exportCsvSub: "സ്പ്രെഡ്ഷീറ്റ് ബാക്കപ്പ് ഡൗൺലോഡ് ചെയ്യുക",
    installAppTitle: "ശ്രുതിക് ആപ്പ് ഇൻസ്റ്റാൾ ചെയ്യുക",
    installAppDesc: "വേഗതയേറിയതും ഓഫ്‌ലൈനുമായ കൗണ്ടർ ഉപയോഗത്തിനായി ശ്രുതിക് ഇൻസ്റ്റാൾ ചെയ്യുക.",
    footerTag: "ശ്രുതിക് • ഭാരതത്തിനായി ❤️ ഓടെ നിർമ്മിച്ചത്",
    editShopSub: "ചുവടെ നിങ്ങളുടെ കടയുടെ വിവരങ്ങൾ അപ്ഡേറ്റ് ചെയ്യുക.",
    enterShopNamePh: "കടയുടെ പേര് നൽകുക",
    enterOwnerNamePh: "ഉടമയുടെ പേര് നൽകുക",
    enterPhonePh: "10 അക്ക മൊബൈൽ നമ്പർ നൽകുക",
    shopPhotoLabel: "കടയുടെ ഫോട്ടോ",
    removeBtn: "നീക്കം ചെയ്യുക",
    roleOwner: "ഉടമ",
    roleMunim: "ജീവനക്കാരൻ",
    csvCols: ["പേര്", "ഫോൺ", "ബാക്കി (₹)", "നില"],
  },
  bho: {
    pin4to8Err: "पिन 4 से 8 अंक के होखे के चाहीं।",
    addStaffErr: "स्टाफ ना जुड़ पाइल।",
    createBranchErr: "शाखा ना बन पाइल।",
    pin4to6Err: "4 से 6 अंक के पिन डालीं।",
    pinActiveMsg: "मालिक डेस्क पिन लॉक चालू बा।",
    savePinErr: "मालिक पिन सेव ना हो पाइल।",
    lockOffMsg: "मालिक डेस्क लॉक बंद हो गइल।",
    turnOffPinErr: "लॉक बंद करे खातिर मौजूदा पिन डालीं।",
    bioRemovedMsg: "बायोमेट्रिक अनलॉक हटा दिहल गइल।",
    bioEnabledMsg: "फिंगरप्रिंट / फेस आईडी अनलॉक चालू हो गइल।",
    bioFailedErr: "बायोमेट्रिक सेटअप ना हो पाइल।",
    switchRoleErr: "काउंटर भूमिका ना बदल पाइल।",
    myStore: "हमार दोकान",
    tapEditContact: "नंबर जोड़े खातिर बदलें दबाईं",
    ownerDesk: "मालिक डेस्क",
    counterAuditHint: "हर बिल पर लिखे वाला के नाम सेव रहेला। मुनीम स्टाफ बिल हमेशा खातिर ना हटा सकेला।",
    removeStaffAria: "स्टाफ हटाईं",
    aiAssistantSub: "अपना खाता से 12 भारतीय भाषा में सवाल पूछीं",
    suppliersSub: "थोक व्यापारी के बिल अउरी बाकी भुगतान देखीं",
    catalogSub: "सामान के रेट, कम स्टॉक अउरी रोजाना डिलीवरी कार्ड",
    gallaSub: "गल्ला, UPI, बैंक अउरी साँझ के WhatsApp रिपोर्ट मिलाईं",
    historyTitle: "बिल इतिहास अउरी ट्रैश",
    historySub: "हटावल बिल वापस लाईं अउरी बदलाव देखीं",
    allShopsCombined: "सब दोकान (कुल नकद)",
    mainTag: "(मुख्य)",
    duePrefix: "बाकी:",
    cashTodayPrefix: "आज नकद:",
    upiPrefix: "UPI:",
    removeBranchAria: "शाखा हटाईं",
    newBranchNamePh: "नया शाखा के नाम (जइसे स्टेशन रोड)",
    branchAddressPh: "पता / इलाका (वैकल्पिक)",
    branchUpiPh: "शाखा UPI आईडी (वैकल्पिक)",
    appLockEnabled: "ऐप-लॉक चालू बा",
    protectPrivateData: "दोकान के निजी डेटा सुरक्षित राखीं",
    appLockDesc: "रिपोर्ट, व्यापारी, रोजाना नकद अउरी इतिहास के पिन / फिंगरप्रिंट से लॉक करेला",
    lockNow: "अभी लॉक करीं",
    currentPinPh: "मौजूदा पिन",
    newPinPh: "नया 4-6 अंक के पिन",
    setPinPh: "4-6 अंक के पिन सेट करीं",
    updatePinBtn: "पिन बदलीं",
    enablePinBtn: "पिन लॉक चालू करीं",
    disableBioBtn: "फिंगरप्रिंट / फेस आईडी बंद करीं",
    enableBioBtn: "फिंगरप्रिंट / फेस आईडी चालू करीं",
    bioUnavailable: "इहाँ बायोमेट्रिक उपलब्ध नइखे",
    turnOffLockBtn: "लॉक बंद करीं",
    exportCsvSub: "एक्सेल शीट बैकअप डाउनलोड करीं",
    installAppTitle: "श्रुतिक ऐप इंस्टॉल करीं",
    installAppDesc: "तेज अउरी ऑफलाइन काम खातिर फोन भा कंप्यूटर पर श्रुतिक इंस्टॉल करीं।",
    footerTag: "श्रुतिक • भारत खातिर ❤️ से बनावल",
    editShopSub: "नीचे अपना दोकान के जानकारी अपडेट करीं।",
    enterShopNamePh: "दोकान के नाम डालीं",
    enterOwnerNamePh: "मालिक के नाम डालीं",
    enterPhonePh: "10 अंक के मोबाइल नंबर डालीं",
    shopPhotoLabel: "दोकान के फोटो",
    removeBtn: "हटाईं",
    roleOwner: "मालिक",
    roleMunim: "मुनीम",
    csvCols: ["नाम", "फ़ोन", "बाकी (₹)", "स्थिति"],
  },
  or: {
    pin4to8Err: "PIN 4 ରୁ 8 ଅଙ୍କର ହେବା ଉଚିତ।",
    addStaffErr: "କର୍ମଚାରୀ ଯୋଗ କରାଯାଇପାରିଲା ନାହିଁ।",
    createBranchErr: "ଶାଖା ତିଆରି କରାଯାଇପାରିଲା ନାହିଁ।",
    pin4to6Err: "4 ରୁ 6 ଅଙ୍କର PIN ଦିଅନ୍ତୁ।",
    pinActiveMsg: "ମାଲିକ ଡେସ୍କ PIN ଲକ୍ ଚାଲୁ ଅଛି।",
    savePinErr: "ମାଲିକ PIN ସେଭ୍ ହୋଇପାରିଲା ନାହିଁ।",
    lockOffMsg: "ମାଲିକ ଡେସ୍କ ଲକ୍ ବନ୍ଦ କରାଗଲା।",
    turnOffPinErr: "ଲକ୍ ବନ୍ଦ କରିବାକୁ ବର୍ତ୍ତମାନର PIN ଦିଅନ୍ତୁ।",
    bioRemovedMsg: "ବାୟୋମେଟ୍ରିକ୍ ଅନଲକ୍ ହଟାଗଲା।",
    bioEnabledMsg: "ଫିଙ୍ଗରପ୍ରିଣ୍ଟ / ଫେସ୍ ଆଇଡି ଅନଲକ୍ ଚାଲୁ ହେଲା।",
    bioFailedErr: "ବାୟୋମେଟ୍ରିକ୍ ସେଟଅପ୍ ବିଫଳ ହେଲା।",
    switchRoleErr: "କାଉଣ୍ଟର ଭୂମିକା ବଦଳାଯାଇପାରିଲା ନାହିଁ।",
    myStore: "ମୋ ଦୋକାନ",
    tapEditContact: "ଯୋଗାଯୋଗ ଯୋଗ କରିବାକୁ ବଦଳାନ୍ତୁ ଟ୍ୟାପ୍ କରନ୍ତୁ",
    ownerDesk: "ମାଲିକ ଡେସ୍କ",
    counterAuditHint: "ପ୍ରତି ବିଲ୍ କିଏ ଲେଖିଛନ୍ତି ତାହା ସେଭ୍ ରହେ। କର୍ମଚାରୀ ସ୍ଥାୟୀ ଭାବେ ବିଲ୍ ଲିଭାଇ ପାରିବେ ନାହିଁ।",
    removeStaffAria: "କର୍ମଚାରୀ ହଟାନ୍ତୁ",
    aiAssistantSub: "ଆପଣଙ୍କ ଖାତାରୁ 12ଟି ଭାରତୀୟ ଭାଷାରେ ପ୍ରଶ୍ନ ପଚାରନ୍ତୁ",
    suppliersSub: "ହୋଲସେଲ୍ ବେପାରୀ ବିଲ୍ ଓ ବାକି ଦେୟ ଟ୍ରାକ୍ କରନ୍ତୁ",
    catalogSub: "ଜିନିଷ ଦର, କମ୍ ଷ୍ଟକ୍ ଓ ଦୈନିକ ଡେଲିଭରି କାର୍ଡ",
    gallaSub: "ନଗଦ ଗଲ୍ଲା, UPI, ବ୍ୟାଙ୍କ ଓ ସନ୍ଧ୍ୟା WhatsApp ରିପୋର୍ଟ ମିଳାନ୍ତୁ",
    historyTitle: "ବିଲ୍ ଇତିହାସ ଓ ଟ୍ରାଶ୍",
    historySub: "ଲିଭାଯାଇଥିବା ବିଲ୍ ଫେରାଇ ଆଣନ୍ତୁ ଓ ପରିବର୍ତ୍ତନ ଦେଖନ୍ତୁ",
    allShopsCombined: "ସବୁ ଦୋକାନ (ମୋଟ ନଗଦ)",
    mainTag: "(ମୁଖ୍ୟ)",
    duePrefix: "ବାକି:",
    cashTodayPrefix: "ଆଜି ନଗଦ:",
    upiPrefix: "UPI:",
    removeBranchAria: "ଶାଖା ହଟାନ୍ତୁ",
    newBranchNamePh: "ନୂଆ ଶାଖା ନାମ (ଯେପରି ଷ୍ଟେସନ ରୋଡ)",
    branchAddressPh: "ଠିକଣା / ଅଞ୍ଚଳ (ଇଚ୍ଛାଧୀନ)",
    branchUpiPh: "ଶାଖା UPI ଆଇଡି (ଇଚ୍ଛାଧୀନ)",
    appLockEnabled: "ଆପ୍-ଲକ୍ ଚାଲୁ ଅଛି",
    protectPrivateData: "ଦୋକାନର ବ୍ୟକ୍ତିଗତ ତଥ୍ୟ ସୁରକ୍ଷିତ ରଖନ୍ତୁ",
    appLockDesc: "ରିପୋର୍ଟ, ବେପାରୀ, ଦୈନିକ ନଗଦ ଓ ଇତିହାସକୁ PIN / ଫିଙ୍ଗରପ୍ରିଣ୍ଟରେ ଲକ୍ କରେ",
    lockNow: "ଏବେ ଲକ୍ କରନ୍ତୁ",
    currentPinPh: "ବର୍ତ୍ତମାନର PIN",
    newPinPh: "ନୂଆ 4-6 ଅଙ୍କର PIN",
    setPinPh: "4-6 ଅଙ୍କର PIN ସେଟ୍ କରନ୍ତୁ",
    updatePinBtn: "PIN ବଦଳାନ୍ତୁ",
    enablePinBtn: "PIN ଲକ୍ ଚାଲୁ କରନ୍ତୁ",
    disableBioBtn: "ଫିଙ୍ଗରପ୍ରିଣ୍ଟ / ଫେସ୍ ଆଇଡି ବନ୍ଦ କରନ୍ତୁ",
    enableBioBtn: "ଫିଙ୍ଗରପ୍ରିଣ୍ଟ / ଫେସ୍ ଆଇଡି ଚାଲୁ କରନ୍ତୁ",
    bioUnavailable: "ଏଠାରେ ବାୟୋମେଟ୍ରିକ୍ ଉପଲବ୍ଧ ନାହିଁ",
    turnOffLockBtn: "ଲକ୍ ବନ୍ଦ କରନ୍ତୁ",
    exportCsvSub: "ସ୍ପ୍ରେଡସିଟ୍ ବ୍ୟାକଅପ୍ ଡାଉନଲୋଡ୍ କରନ୍ତୁ",
    installAppTitle: "ଶ୍ରୁତିକ ଆପ୍ ଇନଷ୍ଟଲ୍ କରନ୍ତୁ",
    installAppDesc: "ଦ୍ରୁତ ଓ ଅଫଲାଇନ୍ କାଉଣ୍ଟର ବ୍ୟବହାର ପାଇଁ ଫୋନ୍ ବା କମ୍ପ્યુଟରରେ ଶ୍ରୁତିକ ଇନଷ୍ଟଲ୍ କରନ୍ତୁ।",
    footerTag: "ଶ୍ରୁତିକ • ଭାରତ ପାଇଁ ❤️ ରେ ନିର୍ମିତ",
    editShopSub: "ତଳେ ଆପଣଙ୍କ ଦୋକାନ ତଥ୍ୟ ଅପଡେଟ୍ କରନ୍ତୁ।",
    enterShopNamePh: "ଦୋକାନ ନାମ ଦିଅନ୍ତୁ",
    enterOwnerNamePh: "ମାଲିକଙ୍କ ନାମ ଦିଅନ୍ତୁ",
    enterPhonePh: "10 ଅଙ୍କର ମୋବାଇଲ୍ ନମ୍ବର ଦିଅନ୍ତୁ",
    shopPhotoLabel: "ଦୋକାନ ଫଟୋ",
    removeBtn: "ହଟାନ୍ତୁ",
    roleOwner: "ମାଲିକ",
    roleMunim: "କର୍ମଚାରୀ",
    csvCols: ["ନାମ", "ଫୋନ୍", "ବାକି (₹)", "ସ୍ଥିତି"],
  },
};

function SettingSection({ title, children }) {
  return (
    <div className="mb-5">
      <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 tracking-normal mb-2 px-1">{title}</p>
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        {children}
      </div>
    </div>
  );
}

function SettingRow({ icon: Icon, label, value, action, toggle, onToggle, last, color = "bg-blue-50 text-[#1579E6] " }) {
  return (
    <motion.div whileTap={action ? { backgroundColor: "rgba(0,0,0,0.02)" } : undefined}
      onClick={action}
      className={`flex items-center gap-3 px-4 py-3.5 ${!last ? "border-b border-slate-50 dark:border-slate-700/30" : ""} ${action ? "cursor-pointer" : ""}`}
    >
      <div className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 ${color}`}>
        <Icon size={15} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{label}</p>
        {value && <p className="text-xs text-slate-400 dark:text-slate-400 mt-0.5">{value}</p>}
      </div>
      {toggle !== undefined ? (
        <Toggle enabled={toggle} onChange={onToggle} />
      ) : action ? (
        <ChevronRight size={15} className="text-slate-300 dark:text-slate-600" />
      ) : null}
    </motion.div>
  );
}

export default function SettingsPage() {
  const router = useRouter();
  const {
    user,
    loading: authLoading,
    completeMerchantOnboarding,
    logout,
    activeStaff,
    switchStaffRole,
    branches,
    combinedBranchStats,
    activeBranchId,
    switchBranch,
    refreshBranches,
    ownerLock,
    refreshOwnerLock,
    lockOwnerDesk,
  } = useAuth();
  const { t, lang, setLang, langMeta } = useT();
  const langCode = lang;
  const S = SETTINGS_COPY[lang] || SETTINGS_COPY.en;
  const [notifications, setNotifications] = useState(true);
  const [autoReminder, setAutoReminder] = useState(true);
  const [voiceConfirm, setVoiceConfirm] = useState(true);

  // Staff / Munim Counter Desk State
  const [staffList, setStaffList] = useState([]);
  const [newStaffName, setNewStaffName] = useState("");
  const [newStaffRole, setNewStaffRole] = useState("munim");
  const [newStaffPin, setNewStaffPin] = useState("");
  const [staffError, setStaffError] = useState("");
  const [staffBusy, setStaffBusy] = useState(false);

  // Multi-Shop / Branches State
  const [branchName, setBranchName] = useState("");
  const [branchAddress, setBranchAddress] = useState("");
  const [branchUpi, setBranchUpi] = useState("");
  const [branchCategory, setBranchCategory] = useState("");
  const [branchSubcategory, setBranchSubcategory] = useState("");
  const [branchError, setBranchError] = useState("");
  const [branchBusy, setBranchBusy] = useState(false);

  // Owner Desk App-Lock (PIN + Biometric) State
  const [currentOwnerPin, setCurrentOwnerPin] = useState("");
  const [newOwnerPin, setNewOwnerPin] = useState("");
  const [lockMsg, setLockMsg] = useState("");
  const [lockErr, setLockErr] = useState("");
  const [lockBusy, setLockBusy] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);

  // Dynamic Merchant Profile State
  const [profile, setProfile] = useState({
    shopName: "",
    ownerName: "",
    phone: "",
    email: "",
    profilePhoto: "",
    upiId: "",
    businessType: "",
    businessCategory: "",
    businessSubcategory: "",
  });

  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [editShopName, setEditShopName] = useState("");
  const [editOwnerName, setEditOwnerName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editUpiId, setEditUpiId] = useState("");
  const [editProfilePhoto, setEditProfilePhoto] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [editSubcategory, setEditSubcategory] = useState("");

  // Sunlight Mode State (light mode is default)
  const [sunlightMode, setSunlightMode] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(true);

  // Sync settings states with authenticated user profile from backend
  useEffect(() => {
    if (user) {
      const resolvedCat = resolveInitialCategory(user);
      setProfile({
        shopName: user.shopName || "",
        ownerName: user.name || "",
        phone: user.phone || "",
        email: user.email || "",
        profilePhoto: user.profilePhoto || "",
        upiId: user.upiId || localStorage.getItem("srutik_upi_id") || "",
        businessType: user.businessType || "",
        businessCategory: resolvedCat.category || "",
        businessSubcategory: resolvedCat.subcategory || "",
      });
    }
  }, [user]);

  useEffect(() => {
    if (authLoading || !user) return;
    apiClient.getStaff().then((r) => {
      if (r?.success && Array.isArray(r.data?.items)) setStaffList(r.data.items);
    }).catch(() => {});
  }, [authLoading, user?.id, user?._id]);

  const handleAddStaff = async (e) => {
    e.preventDefault();
    if (!newStaffName.trim()) return;
    setStaffError("");
    const pinTrim = newStaffPin.trim();
    if (pinTrim && !/^\d{4,8}$/.test(pinTrim)) {
      setStaffError(S.pin4to8Err);
      return;
    }
    setStaffBusy(true);
    try {
      const payload = { name: newStaffName.trim(), role: newStaffRole };
      if (pinTrim) payload.pin = pinTrim;
      const res = await apiClient.createStaff(payload);
      if (res?.success && res.data) {
        setStaffList((prev) => [...prev, res.data]);
        setNewStaffName("");
        setNewStaffPin("");
      }
    } catch (err) {
      setStaffError(err?.message || S.addStaffErr);
    } finally {
      setStaffBusy(false);
    }
  };

  const handleRemoveStaff = async (id) => {
    try {
      await apiClient.deleteStaff(id);
      setStaffList((prev) => prev.filter((s) => s._id !== id));
    } catch {}
  };

  useEffect(() => {
    // Ensure light mode stays active
    if (typeof window !== 'undefined') {
      document.documentElement.classList.remove('dark');
      document.body.classList.remove('dark-theme');
      localStorage.setItem('theme', 'light');

      const savedConfirm = localStorage.getItem('srutik_voice_confirm');
      if (savedConfirm !== null) {
        setVoiceConfirm(savedConfirm === 'true');
      }
      setSunlightMode(localStorage.getItem('srutik_sunlight') === 'true');
      const savedTts = localStorage.getItem('srutik_tts');
      if (savedTts !== null) setTtsEnabled(savedTts === 'true');
      isPlatformBiometricAvailable().then(setBiometricAvailable).catch(() => {});
    }
  }, []);

  const handleAddBranch = async (e) => {
    e.preventDefault();
    if (!branchName.trim() || branchBusy) return;
    setBranchError("");
    setBranchBusy(true);
    try {
      const res = await apiClient.createBranch({
        name: branchName.trim(),
        address: branchAddress.trim() || null,
        upiId: branchUpi.trim() || null,
        businessCategory: branchCategory || null,
        businessSubcategory: branchSubcategory || null,
        businessType: branchCategory ? getLegacyBusinessType(branchCategory, branchSubcategory) : null,
      });
      if (res?.success) {
        setBranchName("");
        setBranchAddress("");
        setBranchUpi("");
        setBranchCategory("");
        setBranchSubcategory("");
        await refreshBranches?.();
      }
    } catch (err) {
      setBranchError(err?.message || S.createBranchErr);
    } finally {
      setBranchBusy(false);
    }
  };

  const handleDeleteBranch = async (id) => {
    try {
      await apiClient.deleteBranch(id);
      if (activeBranchId === id) switchBranch("all");
      await refreshBranches?.();
    } catch {}
  };

  const handleEnableOrUpdatePin = async (e) => {
    e.preventDefault();
    setLockErr("");
    setLockMsg("");
    const pinClean = newOwnerPin.trim();
    if (!/^\d{4,6}$/.test(pinClean)) {
      setLockErr(S.pin4to6Err);
      return;
    }
    setLockBusy(true);
    try {
      const res = await apiClient.setupOwnerLock({
        enabled: true,
        newPin: pinClean,
        currentPin: ownerLock?.hasPin ? currentOwnerPin.trim() : undefined,
      });
      if (res?.success) {
        setNewOwnerPin("");
        setCurrentOwnerPin("");
        setLockMsg(S.pinActiveMsg);
        await refreshOwnerLock?.();
      }
    } catch (err) {
      setLockErr(err?.message || S.savePinErr);
    } finally {
      setLockBusy(false);
    }
  };

  const handleDisableOwnerLock = async () => {
    setLockErr("");
    setLockMsg("");
    setLockBusy(true);
    try {
      const res = await apiClient.setupOwnerLock({
        enabled: false,
        currentPin: currentOwnerPin.trim() || undefined,
      });
      if (res?.success) {
        setCurrentOwnerPin("");
        setLockMsg(S.lockOffMsg);
        await refreshOwnerLock?.();
      }
    } catch (err) {
      setLockErr(err?.message || S.turnOffPinErr);
    } finally {
      setLockBusy(false);
    }
  };

  const handleToggleBiometric = async () => {
    setLockErr("");
    setLockMsg("");
    setLockBusy(true);
    try {
      if (ownerLock?.biometricEnabled) {
        await apiClient.updateOwnerBiometric({ enabled: false });
        setLockMsg(S.bioRemovedMsg);
      } else {
        const credentialId = await registerOwnerBiometric(profile.ownerName || user?.name || t("shopOwnerRole", "Shop Owner"));
        await apiClient.updateOwnerBiometric({ enabled: true, credentialId });
        setLockMsg(S.bioEnabledMsg);
      }
      await refreshOwnerLock?.();
    } catch (err) {
      setLockErr(err?.message || S.bioFailedErr);
    } finally {
      setLockBusy(false);
    }
  };

  const handleSunlightToggle = (val) => {
    setSunlightMode(val);
    if (typeof window !== 'undefined') {
      document.documentElement.classList.toggle('sunlight', val);
      localStorage.setItem('srutik_sunlight', String(val));
    }
  };

  const handleExportBackup = async () => {
    try {
      const res = await apiClient.getCustomers();
      const items = res?.data?.items || [];
      downloadCsv(
        `srutik-backup-${toISTDateKey(new Date())}.csv`,
        S.csvCols,
        items.map((c) => [c.name, c.phone || "", c.totalOwed || 0, c.riskScore || "low"])
      );
    } catch {
      // ignore if logged out
    }
  };

  const handleLanguageChange = async (code) => {
    const resolvedLanguage = normalizeLangCode(code);
    setLang(resolvedLanguage);

    if (completeMerchantOnboarding && user) {
      try {
        await completeMerchantOnboarding({
          name: profile.ownerName || user.name || t("shopOwnerRole", "Shop Owner"),
          shopName: profile.shopName || S.myStore,
          language: resolvedLanguage,
          businessType: user.businessType || "Kirana",
          businessCategory: user.businessCategory || profile.businessCategory || null,
          businessSubcategory: user.businessSubcategory || profile.businessSubcategory || null,
        });
      } catch (err) {
        console.error("Failed to update language on backend:", err.message);
      }
    }
  };

  const handleSaveProfile = async () => {
    if (!editShopName.trim() || !editOwnerName.trim()) return;
    const resolvedLanguage = normalizeLangCode(langCode);
    const derivedBusinessType = editCategory
      ? getLegacyBusinessType(editCategory, editSubcategory)
      : user?.businessType || "Kirana";

    const updated = {
      ...profile,
      shopName: editShopName.trim(),
      ownerName: editOwnerName.trim(),
      phone: editPhone.replace(/\D/g, "").slice(0, 10),
      upiId: editUpiId.trim(),
      profilePhoto: editProfilePhoto,
      businessType: derivedBusinessType,
      businessCategory: editCategory || "",
      businessSubcategory: editSubcategory || "",
    };

    setProfile(updated);
    if (updated.upiId) {
      localStorage.setItem("srutik_upi_id", updated.upiId);
    } else {
      localStorage.removeItem("srutik_upi_id");
    }
    setIsEditingProfile(false);

    if (completeMerchantOnboarding && user) {
      try {
        await completeMerchantOnboarding({
          name: updated.ownerName,
          shopName: updated.shopName,
          language: resolvedLanguage,
          phone: updated.phone || undefined,
          email: user.email || undefined,
          profilePhoto: updated.profilePhoto || undefined,
          upiId: updated.upiId || undefined,
          businessType: derivedBusinessType,
          businessCategory: editCategory || null,
          businessSubcategory: editSubcategory || null,
        });
      } catch (err) {
        console.error("Failed to update profile on backend:", err.message);
      }
    }
  };

  const catCopy = getShopCategoryCopy(langCode);
  const openEditProfile = () => {
    const resolvedCat = resolveInitialCategory(profile);
    setEditShopName(profile.shopName);
    setEditOwnerName(profile.ownerName);
    setEditPhone(String(profile.phone || "").replace(/\D/g, "").slice(-10));
    setEditUpiId(profile.upiId);
    setEditProfilePhoto(profile.profilePhoto || "");
    setEditCategory(resolvedCat.category || "");
    setEditSubcategory(resolvedCat.subcategory || "");
    setIsEditingProfile(true);
  };
  const activeLangObj = SUPPORTED_LANGUAGES.find((l) => l.code === langCode) || SUPPORTED_LANGUAGES[0];

  return (
    <div className="min-h-screen bg-[#EAF4FC] dark:bg-[#0A1F44] pb-28 lg:pb-12 relative transition-colors duration-200">
      <FloatingBlobs />
      <div className="relative z-10 max-w-3xl mx-auto px-4 pt-8 pb-4">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white mb-1 font-display">{t("settingsTitle", "Settings")}</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">{t("languageLabel", "Shop Language (12 Indian Languages)")}</p>

        {/* Profile card */}
        <motion.div 
          initial={{ opacity: 0, y: 15 }} 
          animate={{ opacity: 1, y: 0 }}
          className="bg-gradient-to-br from-[#0A1F44] via-[#0D3E7C] to-[#1579E6] rounded-2xl p-5 mb-6 relative overflow-hidden shadow-[0_14px_34px_rgba(10,31,68,0.2)] border border-[#0D3E7C]"
        >
          <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -translate-y-8 translate-x-8" />
          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-14 h-14 bg-white/20 rounded-2xl flex items-center justify-center overflow-hidden flex-shrink-0 border border-white/10">
                {profile.profilePhoto ? (
                  <img src={profile.profilePhoto} alt={S.shopPhotoLabel} className="w-full h-full object-cover" />
                ) : (
                  <Store size={26} className="text-white" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-white font-bold text-base leading-tight truncate">{profile.shopName || S.myStore}</p>
                <p className="text-blue-100 text-xs mt-1 truncate max-w-[200px]">{profile.phone || profile.email || S.tapEditContact}</p>
              </div>
            </div>
            
            <button
              onClick={openEditProfile}
              className="px-4 py-2.5 min-h-[44px] bg-[#5B8F43] hover:bg-[#2E5D2C] border border-[#8FCF6A]/40 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 shadow-sm"
            >
              {t("edit", "Edit")}
            </button>
          </div>
        </motion.div>

        {/* Staff / Munim Counter Desk Mode */}
        <SettingSection title={t("staffSection", "Staff / Counter Access")}>
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  {t("counterActive", "Active")}: {activeStaff?.name || S.ownerDesk} ({activeStaff?.role === "munim" ? t("munimStaff", "Munim Staff") : t("shopOwnerRole", "Shop Owner")})
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {S.counterAuditHint}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(staffList.length > 0 ? staffList : [{ _id: "owner", name: S.ownerDesk, role: "owner" }]).map((st) => {
                const selected = activeStaff?.name === st.name;
                return (
                  <div
                    key={st._id}
                    className={`flex items-center justify-between p-2.5 rounded-xl border ${
                      selected
                        ? "bg-blue-50 dark:bg-blue-950/30 border-[#1579E6]"
                        : "bg-[#F4F9FD] dark:bg-slate-900 border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={async () => {
                        setStaffError("");
                        try {
                          await switchStaffRole({ _id: st._id, name: st.name, role: st.role });
                        } catch (err) {
                          setStaffError(err?.message || S.switchRoleErr);
                        }
                      }}
                      className="flex items-center gap-2 text-left flex-1 cursor-pointer"
                    >
                      <UserCheck size={15} className={selected ? "text-[#1579E6]" : "text-slate-400"} />
                      <div>
                        <p className="text-xs font-bold text-slate-900 dark:text-white">{st.name}</p>
                        <p className="text-[10px] uppercase font-semibold text-slate-500 dark:text-slate-400">{st.role === "munim" ? S.roleMunim : S.roleOwner}</p>
                      </div>
                    </button>
                    {st.role !== "owner" && (
                      <button
                        type="button"
                        onClick={() => handleRemoveStaff(st._id)}
                        className="p-1.5 text-slate-400 hover:text-rose-500 cursor-pointer"
                        aria-label={S.removeStaffAria}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            <form onSubmit={handleAddStaff} className="space-y-2 pt-1">
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={newStaffName}
                  onChange={(e) => setNewStaffName(e.target.value)}
                  placeholder={t("addStaffPlaceholder", "Add staff member name")}
                  className="flex-1 min-w-[140px] px-3 py-2 rounded-xl bg-[#F4F9FD] dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-[#1579E6]"
                />
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={8}
                  value={newStaffPin}
                  onChange={(e) => setNewStaffPin(e.target.value.replace(/\D/g, ""))}
                  placeholder={t("pin4to8Placeholder", "PIN (4-8 digits)")}
                  className="w-[120px] px-3 py-2 rounded-xl bg-[#F4F9FD] dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-[#1579E6]"
                />
                <select
                  aria-label={t("staffRoleLabel", "Staff Role")}
                  value={newStaffRole}
                  onChange={(e) => setNewStaffRole(e.target.value)}
                  className="px-3 py-2.5 min-h-[44px] sm:min-h-0 rounded-xl bg-[#F4F9FD] dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  <option value="munim">{t("munimRoleOpt", "Staff")}</option>
                  <option value="owner">{t("coOwnerRoleOpt", "Co-Owner")}</option>
                </select>
                <button
                  type="submit"
                  disabled={staffBusy || !newStaffName.trim()}
                  className="px-3.5 py-2 rounded-xl bg-[#1579E6] hover:bg-[#0D3E7C] text-white text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <UserPlus size={13} /> {t("save", "Add")}
                </button>
              </div>
              {staffError && (
                <p className="text-[11px] font-semibold text-rose-600">{staffError}</p>
              )}
            </form>
          </div>
        </SettingSection>

        {/* Shop info */}
        <SettingSection title={t("profileSection", "Shop Profile")}>
          <SettingRow icon={Store} label={t("shopNameLabel", "Shop Name")} value={profile.shopName || t("notSetLabel", "Not set")} action={openEditProfile} color="bg-blue-50 text-[#1579E6] dark:bg-blue-950/40 dark:text-blue-400" />
          <SettingRow
            icon={Layers}
            label={catCopy.categoryLabel}
            value={
              formatShopCategoryLabel(
                profile.businessCategory,
                profile.businessSubcategory,
                profile.businessType,
                langCode
              ) || t("notSetLabel", "Not set")
            }
            action={openEditProfile}
            color="bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300"
          />
          <SettingRow icon={User} label={t("ownerNameLabel", "Owner Name")} value={profile.ownerName || t("notSetLabel", "Not set")} action={openEditProfile} color="bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300" />
          {profile.email && <SettingRow icon={Mail} label={t("emailLabel", "Email")} value={profile.email} action={null} color="bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300" />}
          <SettingRow icon={Phone} label={t("mobileNumberLabel", "Mobile Number")} value={profile.phone || t("notSetLabel", "Not set")} action={openEditProfile} color="bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300" />
          <SettingRow icon={CreditCard} label={t("upiIdLabel", "UPI ID")} value={profile.upiId || t("notSetLabel", "Not set")} action={openEditProfile} last color="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400" />
        </SettingSection>

        {/* Language (12 Indian languages) */}
        <SettingSection title={t("languageLabel", "Shop Language (12 Indian Languages)")}>
          <div className="p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3 font-semibold">
              {t("activeCounterDesc", "Active counter access")}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
              {SUPPORTED_LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  onClick={() => handleLanguageChange(l.code)}
                  className={`py-2.5 px-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-between gap-1 ${
                    langCode === l.code
                      ? "bg-[#1579E6] text-white shadow-sm"
                      : "bg-[#F4F9FD] dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <span>{l.label}</span>
                  <span className={`text-[10px] ${langCode === l.code ? "text-blue-100" : "text-slate-400"}`}>
                    {l.nativeLabel}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </SettingSection>

        {/* Appearance */}
        <SettingSection title={t("preferencesSection", "Preferences")}>
          <SettingRow 
            icon={Sun} 
            label={t("sunlightMode", "Sunlight Mode")} 
            value={t("sunlightModeDesc", "Easier to read in bright outdoor light")}
            toggle={sunlightMode} 
            onToggle={handleSunlightToggle}
            color="bg-blue-50 text-[#1579E6]" 
            last 
          />
        </SettingSection>

        {/* Notifications */}
        <SettingSection title={t("alertsSection", "Alerts & Reminders")}>
          <SettingRow icon={Bell} label={t("paymentAlerts", "Payment Alerts")} value={t("paymentAlertsDesc", "Due & collection alerts")} toggle={notifications} onToggle={setNotifications} color="bg-blue-50 text-[#1579E6]" />
          <SettingRow icon={Zap} label={t("whatsappReady", "WhatsApp Reminder Ready")} value={t("whatsappReadyDesc", "Quick message templates")} toggle={autoReminder} onToggle={setAutoReminder} color="bg-emerald-50 text-emerald-700" last />
        </SettingSection>

        {/* Voice settings */}
        <SettingSection title={t("voiceSection", "Voice & Speaker")}>
          <SettingRow icon={Mic} label={t("checkBeforeSaving", "Check Before Saving")} value={t("checkBeforeSavingDesc", "Show entry screen before saving")} toggle={voiceConfirm} onToggle={(val) => {
            setVoiceConfirm(val);
            if (typeof window !== 'undefined') {
              localStorage.setItem('srutik_voice_confirm', val.toString());
            }
          }} color="bg-blue-50 text-[#1579E6]" />
          <SettingRow icon={Volume2} label={t("voiceOn", "Speak Replies Aloud")} value={t("assistantSubtitle", "Natural Indian voice readback")} toggle={ttsEnabled} onToggle={(val) => {
            setTtsEnabled(val);
            if (typeof window !== 'undefined') {
              localStorage.setItem('srutik_tts', String(val));
            }
          }} color="bg-emerald-50 text-emerald-700" />
          <SettingRow icon={Globe} label={t("speakingLanguage", "Speaking Language")} value={`${activeLangObj.nativeLabel} (${activeLangObj.speechLocale})`} action={() => {}} color="bg-slate-100 text-slate-700" last />
        </SettingSection>

        {/* Shop Tools */}
        <SettingSection title={t("shopToolsBooks", "Shop Tools & Books")}>
          <SettingRow
            icon={Sparkles}
            label={t("aiTitle", "Srutik AI")}
            value={S.aiAssistantSub}
            action={() => router.push("/ai")}
            color="bg-blue-50 text-[#1579E6] dark:bg-blue-950/40 dark:text-blue-400"
          />
          <SettingRow
            icon={Truck}
            label={t("navSuppliers", "Suppliers")}
            value={S.suppliersSub}
            action={() => router.push("/suppliers")}
            color="bg-blue-50 text-[#1579E6]"
          />
          <SettingRow
            icon={Package}
            label={t("rateList", "Rate List")}
            value={S.catalogSub}
            action={() => router.push("/catalog")}
            color="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400"
          />
          <SettingRow
            icon={Calculator}
            label={t("dailyCashDrawer", "Today's Cash")}
            value={S.gallaSub}
            action={() => router.push("/galla")}
            color="bg-blue-50 text-[#1579E6]"
          />
          <SettingRow
            icon={History}
            label={S.historyTitle}
            value={S.historySub}
            action={() => router.push("/history")}
            color="bg-blue-50 text-[#1579E6] dark:bg-blue-950/40 dark:text-blue-400"
            last
          />
        </SettingSection>

        {/* Multi-Shop / Branches */}
        <div id="branches" className="scroll-mt-6">
          <SettingSection title={t("branchesTitle", "Shops & Branches")}>
            <div className="p-4 space-y-3.5">
              {combinedBranchStats && branches.length > 1 && (
                <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-blue-50/70 border border-blue-100 text-center">
                  <div>
                    <p className="text-[10px] font-bold text-blue-700">{t("combinedDue", "Combined Due")}</p>
                    <p className="text-xs font-bold text-slate-900 tabular-nums mt-0.5">
                      ₹{Number(combinedBranchStats.receivable || 0).toLocaleString("en-IN")}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-emerald-700">{t("todayIn", "Today In")}</p>
                    <p className="text-xs font-bold text-slate-900 tabular-nums mt-0.5">
                      ₹{Number((combinedBranchStats.todayCashIn || 0) + (combinedBranchStats.todayDigitalIn || 0)).toLocaleString("en-IN")}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-slate-600">{t("gallasClosed", "Cash Closed")}</p>
                    <p className="text-xs font-bold text-slate-900 tabular-nums mt-0.5">
                      {combinedBranchStats.closedGallas}/{branches.length}
                    </p>
                  </div>
                </div>
              )}

              <div className="space-y-2">
                {branches.length > 1 && (
                  <button
                    type="button"
                    onClick={() => switchBranch("all")}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl border text-left cursor-pointer ${
                      activeBranchId === "all" ? "bg-blue-50 border-blue-200" : "bg-[#F4F9FD] border-slate-200"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Layers size={14} className="text-[#1579E6]" />
                      <span className="text-xs font-bold text-slate-800">{S.allShopsCombined}</span>
                    </div>
                    {activeBranchId === "all" && <CheckCircle2 size={14} className="text-[#1579E6]" />}
                  </button>
                )}

                {branches.map((b) => {
                  const isActive = activeBranchId === b._id || (branches.length === 1 && activeBranchId === "all");
                  return (
                    <div
                      key={b._id}
                      className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border ${
                        isActive ? "bg-blue-50 border-blue-200" : "bg-[#F4F9FD] border-slate-200"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => switchBranch(b._id)}
                        className="flex-1 min-w-0 text-left cursor-pointer"
                      >
                        <p className="text-xs font-bold text-slate-900 truncate flex items-center gap-1.5">
                          <Store size={13} className="text-[#1579E6] shrink-0" /> {b.name}
                          {b.isDefault && <span className="text-[10px] font-semibold text-slate-400">{S.mainTag}</span>}
                        </p>
                        {formatShopCategoryLabel(b.businessCategory, b.businessSubcategory, b.businessType, langCode) && (
                          <p className="text-[10px] font-semibold text-[#1579E6] mt-0.5 truncate">
                            {formatShopCategoryLabel(b.businessCategory, b.businessSubcategory, b.businessType, langCode)}
                          </p>
                        )}
                        <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                          {S.duePrefix} ₹{Number(b.stats?.receivable || 0).toLocaleString("en-IN")} · {S.cashTodayPrefix} ₹
                          {Number(b.stats?.todayCashIn || 0).toLocaleString("en-IN")} · {S.upiPrefix} ₹
                          {Number(b.stats?.todayDigitalIn || 0).toLocaleString("en-IN")}
                        </p>
                      </button>
                      {!b.isDefault && activeStaff?.role !== "munim" && (
                        <button
                          type="button"
                          onClick={() => handleDeleteBranch(b._id)}
                          aria-label={S.removeBranchAria}
                          className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {activeStaff?.role !== "munim" && (
                <form onSubmit={handleAddBranch} className="pt-2 border-t border-slate-100 space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={branchName}
                      onChange={(e) => setBranchName(e.target.value)}
                      placeholder={S.newBranchNamePh}
                      className="px-3 py-2 rounded-xl bg-[#F4F9FD] border border-slate-200 text-xs text-slate-800 outline-none focus:border-[#1579E6]"
                    />
                    <input
                      type="text"
                      value={branchAddress}
                      onChange={(e) => setBranchAddress(e.target.value)}
                      placeholder={S.branchAddressPh}
                      className="px-3 py-2 rounded-xl bg-[#F4F9FD] border border-slate-200 text-xs text-slate-800 outline-none focus:border-[#1579E6]"
                    />
                  </div>
                  <ShopCategoryPicker
                    category={branchCategory}
                    subcategory={branchSubcategory}
                    lang={langCode}
                    compact
                    showSearch={false}
                    idPrefix="new-branch"
                    onChange={({ category: nextCat, subcategory: nextSub }) => {
                      setBranchCategory(nextCat);
                      setBranchSubcategory(nextSub);
                    }}
                  />
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={branchUpi}
                      onChange={(e) => setBranchUpi(e.target.value)}
                      placeholder={S.branchUpiPh}
                      className="flex-1 px-3 py-2 rounded-xl bg-[#F4F9FD] border border-slate-200 text-xs text-slate-800 outline-none focus:border-[#1579E6]"
                    />
                    <button
                      type="submit"
                      disabled={branchBusy || !branchName.trim()}
                      className="px-3.5 py-2 rounded-xl bg-[#1579E6] hover:bg-[#0D3E7C] disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Plus size={14} /> {t("addBranchBtn", "Add Branch")}
                    </button>
                  </div>
                  {branchError && <p className="text-[11px] font-semibold text-rose-600">{branchError}</p>}
                </form>
              )}
            </div>
          </SettingSection>
        </div>

        {/* Owner Desk Biometric / PIN App-Lock */}
        <SettingSection title={t("ownerLockSection", "Owner Desk Lock")}>
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${ownerLock?.enabled ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
                  <Lock size={15} />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900">
                    {ownerLock?.enabled ? S.appLockEnabled : S.protectPrivateData}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {S.appLockDesc}
                  </p>
                </div>
              </div>
              {ownerLock?.enabled && (
                <button
                  type="button"
                  onClick={lockOwnerDesk}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
                >
                  {S.lockNow}
                </button>
              )}
            </div>

            {lockMsg && <p className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">{lockMsg}</p>}
            {lockErr && <p className="text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{lockErr}</p>}

            {activeStaff?.role !== "munim" && (
              <>
                <form onSubmit={handleEnableOrUpdatePin} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {ownerLock?.hasPin && (
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={6}
                      value={currentOwnerPin}
                      onChange={(e) => setCurrentOwnerPin(e.target.value.replace(/\D/g, ""))}
                      placeholder={S.currentPinPh}
                      className="px-3 py-2 rounded-xl bg-[#F4F9FD] border border-slate-200 text-xs text-slate-800 outline-none focus:border-[#1579E6]"
                    />
                  )}
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={newOwnerPin}
                    onChange={(e) => setNewOwnerPin(e.target.value.replace(/\D/g, ""))}
                    placeholder={ownerLock?.hasPin ? S.newPinPh : S.setPinPh}
                    className="px-3 py-2 rounded-xl bg-[#F4F9FD] border border-slate-200 text-xs text-slate-800 outline-none focus:border-[#1579E6]"
                  />
                  <button
                    type="submit"
                    disabled={lockBusy || newOwnerPin.trim().length < 4}
                    className="px-3.5 py-2 rounded-xl bg-[#1579E6] hover:bg-[#0D3E7C] disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
                  >
                    {ownerLock?.enabled ? S.updatePinBtn : S.enablePinBtn}
                  </button>
                </form>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {ownerLock?.enabled && (
                    <>
                      <button
                        type="button"
                        disabled={lockBusy || (!biometricAvailable && !ownerLock?.biometricEnabled)}
                        onClick={handleToggleBiometric}
                        className="px-3 py-2 rounded-xl border border-blue-200 bg-blue-50 text-[#1579E6] disabled:opacity-40 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Fingerprint size={14} />
                        {ownerLock?.biometricEnabled
                          ? S.disableBioBtn
                          : biometricAvailable
                          ? S.enableBioBtn
                          : S.bioUnavailable}
                      </button>
                      <button
                        type="button"
                        disabled={lockBusy}
                        onClick={handleDisableOwnerLock}
                        className="px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-600 text-xs font-bold cursor-pointer"
                      >
                        {S.turnOffLockBtn}
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </SettingSection>

        {/* Data & Export */}
        <SettingSection title={t("dataSection", "Backup & Security")}>
          <SettingRow
            icon={Download}
            label={t("exportCsvBtn", "Export Customers (CSV)")}
            value={S.exportCsvSub}
            action={handleExportBackup}
            color="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400"
            last
          />
        </SettingSection>

        {/* Install App */}
        <SettingSection title={S.installAppTitle}>
          <div className="p-4 space-y-2">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {S.installAppDesc}
            </p>
            <PWAInstallButton showAlways />
          </div>
        </SettingSection>


        {/* Logout */}
        <motion.button 
          whileTap={{ scale: 0.97 }}
          onClick={logout}
          className="w-full py-4 bg-red-50 dark:bg-red-950/20 border border-red-100 dark:border-red-950/40 text-red-500 font-bold text-sm rounded-2xl flex items-center justify-center gap-2 mb-4 cursor-pointer outline-none focus:outline-none border-0"
        >
          <LogOut size={16} /> {t("signOut", "Sign Out")}
        </motion.button>

        <p className="text-center text-[10px] text-slate-300 dark:text-slate-600">{S.footerTag}</p>
      </div>

      {/* Edit Profile Drawer */}
      <AnimatePresence>
        {isEditingProfile && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.4 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsEditingProfile(false)}
              className="fixed inset-0 bg-black/60 z-55"
            />
            <div className="fixed inset-0 z-60 flex items-end sm:items-center justify-center p-0 sm:p-4 pointer-events-none">
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              role="dialog"
              aria-modal="true"
              className="pointer-events-auto w-full max-w-lg bg-white dark:bg-slate-800 rounded-t-[32px] sm:rounded-2xl shadow-2xl border-t sm:border border-slate-100 dark:border-slate-700/50 max-h-[88vh] flex flex-col overflow-hidden"
            >
              <div className="px-6 pt-5 pb-3 shrink-0">
                <div className="w-12 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full mx-auto mb-5" />
                <div className="flex justify-between items-center mb-1">
                  <h3 className="text-lg font-bold text-slate-800 dark:text-white">{t("editShopDetails", "Edit Shop Details")}</h3>
                  <button 
                    onClick={() => setIsEditingProfile(false)}
                    aria-label={t("close", "Close")}
                    className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer border-0"
                  >
                    <X size={16} />
                  </button>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">{S.editShopSub}</p>
              </div>

              <div className="space-y-4 px-6 pb-4 overflow-y-auto flex-1 min-h-0">
                <div>
                  <label className="text-[10px] font-bold text-slate-500 tracking-normal block mb-1.5">{t("shopNameLabel", "Shop Name")}</label>
                  <input
                    type="text"
                    value={editShopName}
                    onChange={(e) => setEditShopName(e.target.value)}
                    placeholder={S.enterShopNamePh}
                    className="w-full px-4 py-3 bg-[#F4F9FD] dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-xl text-slate-800 dark:text-white text-sm font-semibold outline-none focus:border-[#1579E6] transition-colors"
                  />
                </div>
                <ShopCategoryPicker
                  category={editCategory}
                  subcategory={editSubcategory}
                  lang={langCode}
                  idPrefix="edit-shop"
                  onChange={({ category: nextCat, subcategory: nextSub }) => {
                    setEditCategory(nextCat);
                    setEditSubcategory(nextSub);
                  }}
                />
                <div>
                  <label className="text-[10px] font-bold text-slate-500 tracking-normal block mb-1.5">{t("ownerNameLabel", "Owner Name")}</label>
                  <input
                    type="text"
                    value={editOwnerName}
                    onChange={(e) => setEditOwnerName(e.target.value)}
                    placeholder={S.enterOwnerNamePh}
                    className="w-full px-4 py-3 bg-[#F4F9FD] dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-xl text-slate-800 dark:text-white text-sm font-semibold outline-none focus:border-[#1579E6] transition-colors"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 tracking-normal block mb-1.5">{t("mobileNumberLabel", "Mobile Number")}</label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                    placeholder={S.enterPhonePh}
                    className="w-full px-4 py-3 bg-[#F4F9FD] dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-xl text-slate-800 dark:text-white text-sm font-semibold outline-none focus:border-[#1579E6] transition-colors"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 tracking-normal block mb-1.5">{t("upiIdLabel", "UPI ID")}</label>
                  <input
                    type="text"
                    value={editUpiId}
                    onChange={(e) => setEditUpiId(e.target.value)}
                    placeholder="merchant@upi"
                    className="w-full px-4 py-3 bg-[#F4F9FD] dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-xl text-slate-800 dark:text-white text-sm font-semibold outline-none focus:border-[#1579E6] transition-colors"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 tracking-normal block mb-1.5">{S.shopPhotoLabel}</label>
                  <div className="flex items-center gap-4 bg-[#F4F9FD] dark:bg-slate-700 p-3 rounded-xl border border-slate-200 dark:border-slate-600">
                    <div className="w-14 h-14 bg-white dark:bg-slate-800 rounded-xl flex items-center justify-center overflow-hidden border border-slate-200 dark:border-slate-600 flex-shrink-0">
                      {editProfilePhoto ? (
                        <img src={editProfilePhoto} alt={S.shopPhotoLabel} className="w-full h-full object-cover" />
                      ) : (
                        <Store size={22} className="text-slate-400" />
                      )}
                    </div>
                    <div className="flex-1">
                      <input
                        type="file"
                        accept="image/*"
                        id="profile-photo-upload"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = () => {
                            const rawUrl = String(reader.result || "");
                            const img = new window.Image();
                            img.onload = () => {
                              try {
                                const maxDim = 512;
                                let { width, height } = img;
                                if (width > maxDim || height > maxDim) {
                                  const ratio = Math.min(maxDim / width, maxDim / height);
                                  width = Math.max(1, Math.round(width * ratio));
                                  height = Math.max(1, Math.round(height * ratio));
                                }
                                const canvas = document.createElement("canvas");
                                canvas.width = width;
                                canvas.height = height;
                                const ctx = canvas.getContext("2d");
                                if (!ctx) {
                                  setEditProfilePhoto(rawUrl);
                                  return;
                                }
                                ctx.drawImage(img, 0, 0, width, height);
                                const compressed = canvas.toDataURL("image/jpeg", 0.8);
                                setEditProfilePhoto(compressed);
                              } catch {
                                setEditProfilePhoto(rawUrl);
                              }
                            };
                            img.onerror = () => setEditProfilePhoto(rawUrl);
                            img.src = rawUrl;
                          };
                          reader.readAsDataURL(file);
                        }}
                      />
                      <label
                        htmlFor="profile-photo-upload"
                        className="px-3.5 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 rounded-lg text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors inline-block"
                      >
                        {t("choosePhoto", "Choose Photo")}
                      </label>
                      {editProfilePhoto && (
                        <button
                          type="button"
                          onClick={() => setEditProfilePhoto("")}
                          className="ml-2.5 text-xs font-bold text-rose-500 hover:text-rose-600 cursor-pointer border-0 bg-transparent outline-none"
                        >
                          {S.removeBtn}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex gap-3 px-6 pt-3 pb-8 sm:pb-5 border-t border-slate-100 dark:border-slate-700/60 bg-white dark:bg-slate-800 shrink-0">
                <button
                  onClick={() => setIsEditingProfile(false)}
                  className="flex-1 py-3.5 border border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 font-bold text-xs rounded-xl cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors bg-transparent"
                >
                  {t("cancel", "Cancel")}
                </button>
                <button
                  onClick={handleSaveProfile}
                  className="flex-1 py-3.5 bg-[#1579E6] hover:bg-[#0D3E7C] text-white font-bold text-xs rounded-xl shadow-sm transition-all cursor-pointer flex items-center justify-center border-0 outline-none"
                >
                  {t("saveDetailsCheck", "Save Details ✓")}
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
