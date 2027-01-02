"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Package,
  CalendarCheck2,
  Plus,
  AlertTriangle,
  CheckCircle2,
  Receipt,
  X,
  ScanLine,
  ShoppingCart,
  CalendarClock,
  Pencil,
  Search,
  Barcode,
  Minus,
} from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { PageHeader, Card, Loader } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { toISTDateKey } from "@/lib/istDate";
import BarcodeScannerModal from "@/components/catalog/BarcodeScannerModal";
import BranchSwitcher from "@/components/layout/BranchSwitcher";
import { useT } from "@/lib/i18n";

const CATALOG_COPY = {
  en: {
    title: "Rates, Stock & Barcode Billing",
    subtitle: "Scan items, track expiry dates & manage daily milk/water cards",
    scanBill: "Scan Bill",
    addItem: "Add Item",
    newDailyCard: "New Daily Card",
    expiredLabel: "expired",
    itemExpiring: "item expiring soon",
    itemsExpiring: "items expiring soon",
    viewExpired: "View Expired",
    viewExpiring: "View Expiring",
    itemsAndStock: "Items & Stock",
    dailyMilkWater: "Daily Milk / Water",
    searchPlaceholder: "Search item or barcode…",
    all: "All",
    expiringSoon: "Expiring Soon",
    expired: "Expired",
    lowStock: "Low Stock",
    noItems: "No matching items",
    noItemsSub: "Add an item or scan a product barcode to get started.",
    per: "per",
    batch: "Batch",
    lowStockLeft: "Low stock ({qty} {unit} left)",
    add: "Add",
    daysUnbilled: "days unbilled",
    givenToday: "✓ Given Today",
    markGivenToday: "Mark Today Given",
    addToKhata: "Add ₹{amt} to Khata",
    itemInBill: "item in quick bill",
    itemsInBill: "items in quick bill",
    quickCounterBill: "Quick Counter Bill",
    autoDeduct: "Auto-reduce stock quantities after billing",
    totalBill: "Total Bill",
    scanAnother: "Scan Another Item",
    cashUpiSale: "Cash / UPI Sale",
    addAsCredit: "Add as Credit",
    editItemTitle: "Edit Shop Item",
    addItemTitle: "Add Shop Item",
    itemNamePh: "Item Name (e.g. Amul Butter 500g)",
    ratePh: "Rate ₹",
    unitPh: "Unit (kg/pkt)",
    stockPh: "Stock",
    barcodePh: "Barcode / QR SKU (optional)",
    scan: "Scan",
    expiryDate: "Expiry Date",
    alertWindow: "Alert Window",
    daysBefore: "{n} days before",
    batchPh: "Batch No. (optional)",
    categoryPh: "Category",
    updateItem: "Update Item",
    saveItem: "Save Item",
    startSubTitle: "Start Daily Milk / Water Card",
    subItemPh: "Item Name (e.g. Milk 1L / Water Can)",
    dailyRatePh: "Daily Rate ₹",
    startCardBtn: "Start Daily Card",
    scanFillTitle: "Scan Item Barcode / QR",
    scanBillTitle: "Scan to Quick Bill",
    addedQuickBill: "Added {name} to quick bill.",
    barcodeAttached: "Barcode {code} attached.",
    newBarcodeToast: "New barcode {code}. Save item details to start billing.",
    itemUpdated: "Item updated.",
    itemAdded: "Item added to your shop Rate List.",
    deliveryUpdated: "Updated today's delivery status.",
    addedToKhataToast: "Added ₹{amt} to customer khata.",
    nothingToBill: "Nothing to bill yet.",
    cardStartedToast: "Daily milk/water card started.",
    expiredDaysAgo: "Expired {d}d ago",
    expiresToday: "Expires today",
    expiresInDays: "Expires in {d}d",
    expPrefix: "Exp:",
  },
  hi: {
    title: "दरें, स्टॉक और बारकोड बिलिंग",
    subtitle: "सामान स्कैन करें, एक्सपायरी देखें और रोज़ाना दूध/पानी कार्ड चलाएँ",
    scanBill: "बिल स्कैन करें",
    addItem: "सामान जोड़ें",
    newDailyCard: "नया दैनिक कार्ड",
    expiredLabel: "एक्सपायर",
    itemExpiring: "सामान जल्द एक्सपायर होगा",
    itemsExpiring: "सामान जल्द एक्सपायर होंगे",
    viewExpired: "एक्सपायर देखें",
    viewExpiring: "जल्द एक्सपायर देखें",
    itemsAndStock: "सामान और स्टॉक",
    dailyMilkWater: "दैनिक दूध / पानी",
    searchPlaceholder: "सामान या बारकोड खोजें…",
    all: "सभी",
    expiringSoon: "जल्द एक्सपायर",
    expired: "एक्सपायर",
    lowStock: "कम स्टॉक",
    noItems: "कोई मिलता सामान नहीं",
    noItemsSub: "शुरू करने के लिए सामान जोड़ें या बारकोड स्कैन करें।",
    per: "प्रति",
    batch: "बैच",
    lowStockLeft: "कम स्टॉक ({qty} {unit} बचा)",
    add: "जोड़ें",
    daysUnbilled: "दिन का बिल बाकी",
    givenToday: "✓ आज दिया गया",
    markGivenToday: "आज दिया मार्क करें",
    addToKhata: "₹{amt} खाते में जोड़ें",
    itemInBill: "सामान क्विक बिल में",
    itemsInBill: "सामान क्विक बिल में",
    quickCounterBill: "त्वरित काउंटर बिल",
    autoDeduct: "बिल बनने पर स्टॉक अपने-आप कम करें",
    totalBill: "कुल बिल",
    scanAnother: "एक और सामान स्कैन करें",
    cashUpiSale: "नकद / UPI बिक्री",
    addAsCredit: "उधार में जोड़ें",
    editItemTitle: "दुकान सामान बदलें",
    addItemTitle: "दुकान सामान जोड़ें",
    itemNamePh: "सामान का नाम (जैसे अमूल मक्खन 500g)",
    ratePh: "दर ₹",
    unitPh: "इकाई (किग्रा/पैकेट)",
    stockPh: "स्टॉक",
    barcodePh: "बारकोड / QR SKU (वैकल्पिक)",
    scan: "स्कैन",
    expiryDate: "एक्सपायरी तारीख",
    alertWindow: "अलर्ट समय",
    daysBefore: "{n} दिन पहले",
    batchPh: "बैच नंबर (वैकल्पिक)",
    categoryPh: "श्रेणी",
    updateItem: "सामान अपडेट करें",
    saveItem: "सामान सेव करें",
    startSubTitle: "दैनिक दूध / पानी कार्ड शुरू करें",
    subItemPh: "सामान का नाम (जैसे दूध 1L / पानी कैन)",
    dailyRatePh: "दैनिक दर ₹",
    startCardBtn: "दैनिक कार्ड शुरू करें",
    scanFillTitle: "सामान का बारकोड / QR स्कैन करें",
    scanBillTitle: "क्विक बिल के लिए स्कैन करें",
    addedQuickBill: "{name} क्विक बिल में जोड़ा गया।",
    barcodeAttached: "बारकोड {code} जोड़ा गया।",
    newBarcodeToast: "नया बारकोड {code}। बिलिंग के लिए विवरण सेव करें।",
    itemUpdated: "सामान अपडेट हुआ।",
    itemAdded: "सामान रेट लिस्ट में जोड़ा गया।",
    deliveryUpdated: "आज की डिलीवरी अपडेट हुई।",
    addedToKhataToast: "ग्राहक खाते में ₹{amt} जोड़े गए।",
    nothingToBill: "बिल करने के लिए कुछ नहीं।",
    cardStartedToast: "दैनिक दूध/पानी कार्ड शुरू हुआ।",
    expiredDaysAgo: "{d} दिन पहले एक्सपायर",
    expiresToday: "आज एक्सपायर",
    expiresInDays: "{d} दिन में एक्सपायर",
    expPrefix: "एक्सपायरी:",
  },
  mr: {
    title: "दर, स्टॉक आणि बारकोड बिलिंग",
    subtitle: "वस्तू स्कॅन करा, एक्सपायरी तपासा आणि रोजचे दूध/पाणी कार्ड चालवा",
    scanBill: "बिल स्कॅन करा",
    addItem: "वस्तू जोडा",
    newDailyCard: "नवीन रोजचे कार्ड",
    expiredLabel: "मुदत संपली",
    itemExpiring: "वस्तूची मुदत लवकर संपेल",
    itemsExpiring: "वस्तूंची मुदत लवकर संपेल",
    viewExpired: "मुदत संपलेल्या पहा",
    viewExpiring: "लवकर संपणाऱ्या पहा",
    itemsAndStock: "वस्तू आणि स्टॉक",
    dailyMilkWater: "रोजचे दूध / पाणी",
    searchPlaceholder: "वस्तू किंवा बारकोड शोधा…",
    all: "सर्व",
    expiringSoon: "लवकर संपणाऱ्या",
    expired: "मुदत संपली",
    lowStock: "कमी स्टॉक",
    noItems: "जुळणारी वस्तू नाही",
    noItemsSub: "सुरू करण्यासाठी वस्तू जोडा किंवा बारकोड स्कॅन करा.",
    per: "प्रति",
    batch: "बॅच",
    lowStockLeft: "कमी स्टॉक ({qty} {unit} शिल्लक)",
    add: "जोडा",
    daysUnbilled: "दिवसांचे बिल बाकी",
    givenToday: "✓ आज दिले",
    markGivenToday: "आज दिले नोंदवा",
    addToKhata: "₹{amt} खात्यात जोडा",
    itemInBill: "वस्तू जलद बिलात",
    itemsInBill: "वस्तू जलद बिलात",
    quickCounterBill: "जलद काउंटर बिल",
    autoDeduct: "बिल झाल्यावर स्टॉक आपोआप कमी करा",
    totalBill: "एकूण बिल",
    scanAnother: "दुसरी वस्तू स्कॅन करा",
    cashUpiSale: "रोख / UPI विक्री",
    addAsCredit: "उधार म्हणून जोडा",
    editItemTitle: "वस्तू बदला",
    addItemTitle: "दुकानातील वस्तू जोडा",
    itemNamePh: "वस्तूचे नाव (उदा. अमूल बटर 500g)",
    ratePh: "दर ₹",
    unitPh: "एकक (किलो/पाकीट)",
    stockPh: "स्टॉक",
    barcodePh: "बारकोड / QR SKU (ऐच्छिक)",
    scan: "स्कॅन",
    expiryDate: "मुदत संपण्याची तारीख",
    alertWindow: "सूचना वेळ",
    daysBefore: "{n} दिवस आधी",
    batchPh: "बॅच क्र. (ऐच्छिक)",
    categoryPh: "प्रकार",
    updateItem: "वस्तू अपडेट करा",
    saveItem: "वस्तू जतन करा",
    startSubTitle: "रोजचे दूध / पाणी कार्ड सुरू करा",
    subItemPh: "वस्तूचे नाव (उदा. दूध 1L / पाण्याचा कॅन)",
    dailyRatePh: "रोजचा दर ₹",
    startCardBtn: "रोजचे कार्ड सुरू करा",
    scanFillTitle: "वस्तूचा बारकोड / QR स्कॅन करा",
    scanBillTitle: "जलद बिलासाठी स्कॅन करा",
    addedQuickBill: "{name} जलद बिलात जोडले.",
    barcodeAttached: "बारकोड {code} जोडला.",
    newBarcodeToast: "नवीन बारकोड {code}. बिलिंगसाठी माहिती जतन करा.",
    itemUpdated: "वस्तू अपडेट केली.",
    itemAdded: "वस्तू दर यादीत जोडली.",
    deliveryUpdated: "आजची डिलिव्हरी अपडेट केली.",
    addedToKhataToast: "ग्राहक खात्यात ₹{amt} जोडले.",
    nothingToBill: "बिल करण्यासाठी काही नाही.",
    cardStartedToast: "रोजचे दूध/पाणी कार्ड सुरू झाले.",
    expiredDaysAgo: "{d} दिवसांपूर्वी मुदत संपली",
    expiresToday: "आज मुदत संपते",
    expiresInDays: "{d} दिवसांत मुदत संपेल",
    expPrefix: "मुदत:",
  },
  gu: {
    title: "ભાવ, સ્ટોક અને બારકોડ બિલિંગ",
    subtitle: "વસ્તુ સ્કેન કરો, એક્સપાયરી જુઓ અને રોજનું દૂધ/પાણી કાર્ડ ચલાવો",
    scanBill: "બિલ સ્કેન કરો",
    addItem: "વસ્તુ ઉમેરો",
    newDailyCard: "નવું દૈનિક કાર્ડ",
    expiredLabel: "એક્સપાયર",
    itemExpiring: "વસ્તુ જલ્દી એક્સપાયર થશે",
    itemsExpiring: "વસ્તુઓ જલ્દી એક્સપાયર થશે",
    viewExpired: "એક્સપાયર જુઓ",
    viewExpiring: "જલ્દી એક્સપાયર જુઓ",
    itemsAndStock: "વસ્તુઓ અને સ્ટોક",
    dailyMilkWater: "રોજનું દૂધ / પાણી",
    searchPlaceholder: "વસ્તુ અથવા બારકોડ શોધો…",
    all: "બધું",
    expiringSoon: "જલ્દી એક્સપાયર",
    expired: "એક્સપાયર",
    lowStock: "ઓછો સ્ટોક",
    noItems: "કોઈ મળતી વસ્તુ નથી",
    noItemsSub: "શરૂ કરવા વસ્તુ ઉમેરો અથવા બારકોડ સ્કેન કરો.",
    per: "દીઠ",
    batch: "બેચ",
    lowStockLeft: "ઓછો સ્ટોક ({qty} {unit} બાકી)",
    add: "ઉમેરો",
    daysUnbilled: "દિવસનું બિલ બાકી",
    givenToday: "✓ આજે આપ્યું",
    markGivenToday: "આજે આપ્યું નોંધો",
    addToKhata: "₹{amt} ખાતામાં ઉમેરો",
    itemInBill: "વસ્તુ ઝડપી બિલમાં",
    itemsInBill: "વસ્તુઓ ઝડપી બિલમાં",
    quickCounterBill: "ઝડપી કાઉન્ટર બિલ",
    autoDeduct: "બિલ બને ત્યારે સ્ટોક આપમેળે ઘટાડો",
    totalBill: "કુલ બિલ",
    scanAnother: "બીજી વસ્તુ સ્કેન કરો",
    cashUpiSale: "રોકડ / UPI વેચાણ",
    addAsCredit: "ઉધારમાં ઉમેરો",
    editItemTitle: "વસ્તુ બદલો",
    addItemTitle: "દુકાનની વસ્તુ ઉમેરો",
    itemNamePh: "વસ્તુનું નામ (દા.ત. અમૂલ બટર 500g)",
    ratePh: "ભાવ ₹",
    unitPh: "એકમ (કિગ્રા/પેકેટ)",
    stockPh: "સ્ટોક",
    barcodePh: "બારકોડ / QR SKU (વૈકલ્પિક)",
    scan: "સ્કેન",
    expiryDate: "એક્સપાયરી તારીખ",
    alertWindow: "એલર્ટ સમય",
    daysBefore: "{n} દિવસ પહેલાં",
    batchPh: "બેચ નં. (વૈકલ્પિક)",
    categoryPh: "શ્રેણી",
    updateItem: "વસ્તુ અપડેટ કરો",
    saveItem: "વસ્તુ સેવ કરો",
    startSubTitle: "દૈનિક દૂધ / પાણી કાર્ડ શરૂ કરો",
    subItemPh: "વસ્તુનું નામ (દા.ત. દૂધ 1L / પાણી કેન)",
    dailyRatePh: "રોજનો ભાવ ₹",
    startCardBtn: "દૈનિક કાર્ડ શરૂ કરો",
    scanFillTitle: "વસ્તુનો બારકોડ / QR સ્કેન કરો",
    scanBillTitle: "ઝડપી બિલ માટે સ્કેન કરો",
    addedQuickBill: "{name} ઝડપી બિલમાં ઉમેરાયું.",
    barcodeAttached: "બારકોડ {code} જોડાયો.",
    newBarcodeToast: "નવો બારકોડ {code}. બિલિંગ માટે વિગત સેવ કરો.",
    itemUpdated: "વસ્તુ અપડેટ થઈ.",
    itemAdded: "વસ્તુ ભાવ યાદીમાં ઉમેરાઈ.",
    deliveryUpdated: "આજની ડિલિવરી અપડેટ થઈ.",
    addedToKhataToast: "ગ્રાહક ખાતામાં ₹{amt} ઉમેરાયા.",
    nothingToBill: "બિલ કરવા માટે કંઈ નથી.",
    cardStartedToast: "દૈનિક દૂધ/પાણી કાર્ડ શરૂ થયું.",
    expiredDaysAgo: "{d} દિવસ પહેલા એક્સપાયર",
    expiresToday: "આજે એક્સપાયર",
    expiresInDays: "{d} દિવસમાં એક્સપાયર",
    expPrefix: "એક્સપાયરી:",
  },
  bn: {
    title: "দর, স্টক ও বারকোড বিলিং",
    subtitle: "পণ্য স্ক্যান করুন, মেয়াদ দেখুন ও দৈনিক দুধ/জলের কার্ড চালান",
    scanBill: "বিল স্ক্যান করুন",
    addItem: "পণ্য যোগ করুন",
    newDailyCard: "নতুন দৈনিক কার্ড",
    expiredLabel: "মেয়াদ উত্তীর্ণ",
    itemExpiring: "পণ্য শীঘ্রই মেয়াদ উত্তীর্ণ হবে",
    itemsExpiring: "পণ্য শীঘ্রই মেয়াদ উত্তীর্ণ হবে",
    viewExpired: "মেয়াদ উত্তীর্ণ দেখুন",
    viewExpiring: "শীঘ্রই শেষ দেখুন",
    itemsAndStock: "পণ্য ও স্টক",
    dailyMilkWater: "দৈনিক দুধ / জল",
    searchPlaceholder: "পণ্য বা বারকোড খুঁজুন…",
    all: "সব",
    expiringSoon: "শীঘ্রই শেষ",
    expired: "মেয়াদ শেষ",
    lowStock: "কম স্টক",
    noItems: "মিলছে এমন কোনো পণ্য নেই",
    noItemsSub: "শুরু করতে পণ্য যোগ করুন বা বারকোড স্ক্যান করুন।",
    per: "প্রতি",
    batch: "ব্যাচ",
    lowStockLeft: "কম স্টক ({qty} {unit} বাকি)",
    add: "যোগ করুন",
    daysUnbilled: "দিনের বিল বাকি",
    givenToday: "✓ আজ দেওয়া হয়েছে",
    markGivenToday: "আজ দেওয়া চিহ্ন দিন",
    addToKhata: "₹{amt} খাতায় যোগ করুন",
    itemInBill: "পণ্য দ্রুত বিলে",
    itemsInBill: "পণ্য দ্রুত বিলে",
    quickCounterBill: "দ্রুত কাউন্টার বিল",
    autoDeduct: "বিলের পর স্টক নিজে থেকে কমান",
    totalBill: "মোট বিল",
    scanAnother: "আরেকটি পণ্য স্ক্যান করুন",
    cashUpiSale: "নগদ / UPI বিক্রি",
    addAsCredit: "বাকিতে যোগ করুন",
    editItemTitle: "পণ্য বদলান",
    addItemTitle: "দোকানের পণ্য যোগ করুন",
    itemNamePh: "পণ্যের নাম (যেমন আমূল মাখন 500g)",
    ratePh: "দর ₹",
    unitPh: "একক (কেজি/প্যাকেট)",
    stockPh: "স্টক",
    barcodePh: "বারকোড / QR SKU (ঐচ্ছিক)",
    scan: "স্ক্যান",
    expiryDate: "মেয়াদ শেষের তারিখ",
    alertWindow: "সতর্কতা সময়",
    daysBefore: "{n} দিন আগে",
    batchPh: "ব্যাচ নং (ঐচ্ছিক)",
    categoryPh: "বিভাগ",
    updateItem: "পণ্য আপডেট করুন",
    saveItem: "পণ্য সেভ করুন",
    startSubTitle: "দৈনিক দুধ / জলের কার্ড শুরু করুন",
    subItemPh: "পণ্যের নাম (যেমন দুধ 1L / জলের ক্যান)",
    dailyRatePh: "দৈনিক দর ₹",
    startCardBtn: "দৈনিক কার্ড শুরু করুন",
    scanFillTitle: "পণ্যের বারকোড / QR স্ক্যান করুন",
    scanBillTitle: "দ্রুত বিলের জন্য স্ক্যান করুন",
    addedQuickBill: "{name} দ্রুত বিলে যোগ হয়েছে।",
    barcodeAttached: "বারকোড {code} যুক্ত হয়েছে।",
    newBarcodeToast: "নতুন বারকোড {code}। বিলিংয়ের জন্য তথ্য সেভ করুন।",
    itemUpdated: "পণ্য আপডেট হয়েছে।",
    itemAdded: "দর তালিকায় পণ্য যোগ হয়েছে।",
    deliveryUpdated: "আজকের ডেলিভারি আপডেট হয়েছে।",
    addedToKhataToast: "গ্রাহকের খাতায় ₹{amt} যোগ হয়েছে।",
    nothingToBill: "বিল করার কিছু নেই।",
    cardStartedToast: "দৈনিক দুধ/জলের কার্ড শুরু হয়েছে।",
    expiredDaysAgo: "{d} দিন আগে মেয়াদ শেষ",
    expiresToday: "আজ মেয়াদ শেষ",
    expiresInDays: "{d} দিনে মেয়াদ শেষ",
    expPrefix: "মেয়াদ:",
  },
  te: {
    title: "ధరలు, స్టాక్ & బార్‌కోడ్ బిల్లింగ్",
    subtitle: "వస్తువులను స్కాన్ చేయండి, గడువు తేదీలు & రోజువారీ పాలు/నీటి కార్డులు చూడండి",
    scanBill: "బిల్ స్కాన్",
    addItem: "వస్తువు చేర్చు",
    newDailyCard: "కొత్త రోజువారీ కార్డు",
    expiredLabel: "గడువు ముగిసింది",
    itemExpiring: "వస్తువు త్వరలో గడువు ముగుస్తుంది",
    itemsExpiring: "వస్తువులు త్వరలో గడువు ముగుస్తాయి",
    viewExpired: "ముగిసినవి చూడండి",
    viewExpiring: "త్వరలో ముగిసేవి",
    itemsAndStock: "వస్తువులు & స్టాక్",
    dailyMilkWater: "రోజువారీ పాలు / నీరు",
    searchPlaceholder: "వస్తువు లేదా బార్‌కోడ్ వెతకండి…",
    all: "అన్నీ",
    expiringSoon: "త్వరలో గడువు",
    expired: "గడువు ముగిసినవి",
    lowStock: "తక్కువ స్టాక్",
    noItems: "సరిపోయే వస్తువులు లేవు",
    noItemsSub: "ప్రారంభించడానికి వస్తువును చేర్చండి లేదా బార్‌కోడ్ స్కాన్ చేయండి.",
    per: "ఒక్కో",
    batch: "బ్యాచ్",
    lowStockLeft: "తక్కువ స్టాక్ ({qty} {unit} మిగిలింది)",
    add: "చేర్చు",
    daysUnbilled: "రోజుల బిల్ బాకీ",
    givenToday: "✓ ఈరోజు ఇచ్చాము",
    markGivenToday: "ఈరోజు ఇచ్చాము అని గుర్తు పెట్టు",
    addToKhata: "₹{amt} ఖాతాకు చేర్చు",
    itemInBill: "వస్తువు బిల్‌లో",
    itemsInBill: "వస్తువులు బిల్‌లో",
    quickCounterBill: "త్వరిత కౌంటర్ బిల్",
    autoDeduct: "బిల్ తర్వాత స్టాక్ ఆటోమేటిక్‌గా తగ్గించు",
    totalBill: "మొత్తం బిల్",
    scanAnother: "మరో వస్తువు స్కాన్",
    cashUpiSale: "నగదు / UPI అమ్మకం",
    addAsCredit: "అప్పుగా చేర్చు",
    editItemTitle: "వస్తువు మార్చు",
    addItemTitle: "దుకాణం వస్తువు చేర్చు",
    itemNamePh: "వస్తువు పేరు (ఉదా. అమూల్ బటర్ 500g)",
    ratePh: "ధర ₹",
    unitPh: "యూనిట్ (కిలో/ప్యాకెట్)",
    stockPh: "స్టాక్",
    barcodePh: "బార్‌కోడ్ / QR SKU (ఐచ్ఛికం)",
    scan: "స్కాన్",
    expiryDate: "గడువు తేదీ",
    alertWindow: "హెచ్చరిక సమయం",
    daysBefore: "{n} రోజుల ముందు",
    batchPh: "బ్యాచ్ నం. (ఐచ్ఛికం)",
    categoryPh: "వర్గం",
    updateItem: "వస్తువు అప్‌డేట్",
    saveItem: "వస్తువు సేవ్",
    startSubTitle: "రోజువారీ పాలు / నీటి కార్డు ప్రారంభించు",
    subItemPh: "వస్తువు పేరు (ఉదా. పాలు 1L / వాటర్ క్యాన్)",
    dailyRatePh: "రోజువారీ ధర ₹",
    startCardBtn: "రోజువారీ కార్డు ప్రారంభించు",
    scanFillTitle: "వస్తువు బార్‌కోడ్ / QR స్కాన్",
    scanBillTitle: "త్వరిత బిల్ కోసం స్కాన్",
    addedQuickBill: "{name} బిల్‌లో చేర్చబడింది.",
    barcodeAttached: "బార్‌కోడ్ {code} జతచేయబడింది.",
    newBarcodeToast: "కొత్త బార్‌కోడ్ {code}. బిల్లింగ్ కోసం వివరాలు సేవ్ చేయండి.",
    itemUpdated: "వస్తువు అప్‌డేట్ అయింది.",
    itemAdded: "వస్తువు ధరల జాబితాలో చేరింది.",
    deliveryUpdated: "ఈరోజు డెలివరీ అప్‌డేట్ అయింది.",
    addedToKhataToast: "కస్టమర్ ఖాతాకు ₹{amt} చేర్చబడింది.",
    nothingToBill: "బిల్ చేయడానికి ఏమీ లేదు.",
    cardStartedToast: "రోజువారీ పాలు/నీటి కార్డు ప్రారంభమైంది.",
    expiredDaysAgo: "{d} రోజుల క్రితం గడువు ముగిసింది",
    expiresToday: "ఈరోజు గడువు ముగుస్తుంది",
    expiresInDays: "{d} రోజుల్లో గడువు ముగుస్తుంది",
    expPrefix: "గడువు:",
  },
  ta: {
    title: "விலை, இருப்பு & பார்கோடு பில்லிங்",
    subtitle: "பொருட்களை ஸ்கேன் செய்து, காலாவதி & தினசரி பால்/தண்ணீர் அட்டையை நிர்வகிக்கவும்",
    scanBill: "பில் ஸ்கேன்",
    addItem: "பொருள் சேர்",
    newDailyCard: "புதிய தினசரி அட்டை",
    expiredLabel: "காலாவதியானது",
    itemExpiring: "பொருள் விரைவில் காலாவதியாகும்",
    itemsExpiring: "பொருட்கள் விரைவில் காலாவதியாகும்",
    viewExpired: "காலாவதியானவை",
    viewExpiring: "விரைவில் காலாவதி",
    itemsAndStock: "பொருட்கள் & இருப்பு",
    dailyMilkWater: "தினசரி பால் / தண்ணீர்",
    searchPlaceholder: "பொருள் அல்லது பார்கோடு தேடு…",
    all: "அனைத்தும்",
    expiringSoon: "விரைவில் காலாவதி",
    expired: "காலாவதி",
    lowStock: "குறைந்த இருப்பு",
    noItems: "பொருந்தும் பொருட்கள் இல்லை",
    noItemsSub: "தொடங்க பொருளைச் சேர்க்கவும் அல்லது பார்கோடு ஸ்கேன் செய்யவும்.",
    per: "ஒன்றுக்கு",
    batch: "தொகுதி",
    lowStockLeft: "குறைந்த இருப்பு ({qty} {unit} மீதம்)",
    add: "சேர்",
    daysUnbilled: "நாட்கள் பில் பாக்கி",
    givenToday: "✓ இன்று கொடுத்தது",
    markGivenToday: "இன்று கொடுத்ததாக குறி",
    addToKhata: "₹{amt} கணக்கில் சேர்",
    itemInBill: "பொருள் விரைவு பில்லில்",
    itemsInBill: "பொருட்கள் விரைவு பில்லில்",
    quickCounterBill: "விரைவு கவுண்டர் பில்",
    autoDeduct: "பில் செய்தபின் இருப்பைத் தானாகக் குறை",
    totalBill: "மொத்த பில்",
    scanAnother: "மற்றொரு பொருளை ஸ்கேன் செய்",
    cashUpiSale: "ரொக்கம் / UPI விற்பனை",
    addAsCredit: "கடனாகச் சேர்",
    editItemTitle: "பொருளைத் திருத்து",
    addItemTitle: "கடைப் பொருள் சேர்",
    itemNamePh: "பொருள் பெயர் (எ.கா. அமுல் வெண்ணெய் 500g)",
    ratePh: "விலை ₹",
    unitPh: "அலகு (கிலோ/பாக்கெட்)",
    stockPh: "இருப்பு",
    barcodePh: "பார்கோடு / QR SKU (விருப்பம்)",
    scan: "ஸ்கேன்",
    expiryDate: "காலாவதி தேதி",
    alertWindow: "எச்சரிக்கை நேரம்",
    daysBefore: "{n} நாட்கள் முன்",
    batchPh: "தொகுதி எண் (விருப்பம்)",
    categoryPh: "வகை",
    updateItem: "பொருளைப் புதுப்பி",
    saveItem: "பொருளைச் சேமி",
    startSubTitle: "தினசரி பால் / தண்ணீர் அட்டை தொடங்கு",
    subItemPh: "பொருள் பெயர் (எ.கா. பால் 1L / தண்ணீர் கேன்)",
    dailyRatePh: "தினசரி விலை ₹",
    startCardBtn: "தினசரி அட்டை தொடங்கு",
    scanFillTitle: "பொருள் பார்கோடு / QR ஸ்கேன்",
    scanBillTitle: "விரைவு பில்லுக்கு ஸ்கேன் செய்",
    addedQuickBill: "{name} விரைவு பில்லில் சேர்க்கப்பட்டது.",
    barcodeAttached: "பார்கோடு {code} இணைக்கப்பட்டது.",
    newBarcodeToast: "புதிய பார்கோடு {code}. பில் செய்ய விவரங்களைச் சேமிக்கவும்.",
    itemUpdated: "பொருள் புதுப்பிக்கப்பட்டது.",
    itemAdded: "பொருள் விலை பட்டியலில் சேர்க்கப்பட்டது.",
    deliveryUpdated: "இன்றைய விநியோகம் புதுப்பிக்கப்பட்டது.",
    addedToKhataToast: "வாடிக்கையாளர் கணக்கில் ₹{amt} சேர்க்கப்பட்டது.",
    nothingToBill: "பில் செய்ய எதுவும் இல்லை.",
    cardStartedToast: "தினசரி பால்/தண்ணீர் அட்டை தொடங்கப்பட்டது.",
    expiredDaysAgo: "{d} நாட்கள் முன் காலாவதி",
    expiresToday: "இன்று காலாவதி",
    expiresInDays: "{d} நாட்களில் காலாவதி",
    expPrefix: "காலாவதி:",
  },
  kn: {
    title: "ದರಗಳು, ಸ್ಟಾಕ್ ಮತ್ತು ಬಾರ್‌ಕೋಡ್ ಬಿಲ್ಲಿಂಗ್",
    subtitle: "ವಸ್ತುಗಳನ್ನು ಸ್ಕ್ಯಾನ್ ಮಾಡಿ, ಮುಕ್ತಾಯ ದಿನಾಂಕ ಮತ್ತು ದಿನನಿತ್ಯದ ಹಾಲು/ನೀರಿನ ಕಾರ್ಡ್ ನಿರ್ವಹಿಸಿ",
    scanBill: "ಬಿಲ್ ಸ್ಕ್ಯಾನ್",
    addItem: "ವಸ್ತು ಸೇರಿಸಿ",
    newDailyCard: "ಹೊಸ ದಿನನಿತ್ಯದ ಕಾರ್ಡ್",
    expiredLabel: "ಮುಗಿದಿದೆ",
    itemExpiring: "ವಸ್ತು ಶೀಘ್ರದಲ್ಲೇ ಮುಕ್ತಾಯವಾಗುತ್ತದೆ",
    itemsExpiring: "ವಸ್ತುಗಳು ಶೀಘ್ರದಲ್ಲೇ ಮುಕ್ತಾಯವಾಗುತ್ತವೆ",
    viewExpired: "ಮುಗಿದವು ನೋಡಿ",
    viewExpiring: "ಶೀಘ್ರ ಮುಗಿಯುವವು",
    itemsAndStock: "ವಸ್ತುಗಳು & ಸ್ಟಾಕ್",
    dailyMilkWater: "ದಿನನಿತ್ಯದ ಹಾಲು / ನೀರು",
    searchPlaceholder: "ವಸ್ತು ಅಥವಾ ಬಾರ್‌ಕೋಡ್ ಹುಡುಕಿ…",
    all: "ಎಲ್ಲಾ",
    expiringSoon: "ಶೀಘ್ರ ಮುಗಿಯುವ",
    expired: "ಮುಕ್ತಾಯ",
    lowStock: "ಕಡಿಮೆ ಸ್ಟಾಕ್",
    noItems: "ಹೊಂದುವ ವಸ್ತುಗಳಿಲ್ಲ",
    noItemsSub: "ಪ್ರಾರಂಭಿಸಲು ವಸ್ತುವನ್ನು ಸೇರಿಸಿ ಅಥವಾ ಬಾರ್‌ಕೋಡ್ ಸ್ಕ್ಯಾನ್ ಮಾಡಿ.",
    per: "ಪ್ರತಿ",
    batch: "ಬ್ಯಾಚ್",
    lowStockLeft: "ಕಡಿಮೆ ಸ್ಟಾಕ್ ({qty} {unit} ಉಳಿದಿದೆ)",
    add: "ಸೇರಿಸಿ",
    daysUnbilled: "ದಿನಗಳ ಬಿಲ್ ಬಾಕಿ",
    givenToday: "✓ ಇಂದು ನೀಡಲಾಗಿದೆ",
    markGivenToday: "ಇಂದು ನೀಡಿದ್ದನ್ನು ಗುರುತಿಸಿ",
    addToKhata: "₹{amt} ಖಾತೆಗೆ ಸೇರಿಸಿ",
    itemInBill: "ವಸ್ತು ತ್ವರಿತ ಬಿಲ್‌ನಲ್ಲಿ",
    itemsInBill: "ವಸ್ತುಗಳು ತ್ವರಿತ ಬಿಲ್‌ನಲ್ಲಿ",
    quickCounterBill: "ತ್ವರಿತ ಕೌಂಟರ್ ಬಿಲ್",
    autoDeduct: "ಬಿಲ್ ಆದ ನಂತರ ಸ್ಟಾಕ್ ಸ್ವಯಂಚಾಲಿತವಾಗಿ ಕಡಿಮೆ ಮಾಡಿ",
    totalBill: "ಒಟ್ಟು ಬಿಲ್",
    scanAnother: "ಮತ್ತೊಂದು ವಸ್ತು ಸ್ಕ್ಯಾನ್ ಮಾಡಿ",
    cashUpiSale: "ನಗದು / UPI ಮಾರಾಟ",
    addAsCredit: "ಉದ್ರಿಯಾಗಿ ಸೇರಿಸಿ",
    editItemTitle: "ವಸ್ತು ಬದಲಿಸಿ",
    addItemTitle: "ಅಂಗಡಿ ವಸ್ತು ಸೇರಿಸಿ",
    itemNamePh: "ವಸ್ತುವಿನ ಹೆಸರು (ಉದಾ. ಅಮುಲ್ ಬೆಣ್ಣೆ 500g)",
    ratePh: "ದರ ₹",
    unitPh: "ಘಟಕ (ಕೆಜಿ/ಪ್ಯಾಕೆಟ್)",
    stockPh: "ಸ್ಟಾಕ್",
    barcodePh: "ಬಾರ್‌ಕೋಡ್ / QR SKU (ಐಚ್ಛಿಕ)",
    scan: "ಸ್ಕ್ಯಾನ್",
    expiryDate: "ಮುಕ್ತಾಯ ದಿನಾಂಕ",
    alertWindow: "ಎಚ್ಚರಿಕೆ ಸಮಯ",
    daysBefore: "{n} ದಿನಗಳ ಮೊದಲು",
    batchPh: "ಬ್ಯಾಚ್ ಸಂಖ್ಯೆ (ಐಚ್ಛಿಕ)",
    categoryPh: "ವರ್ಗ",
    updateItem: "ವಸ್ತು ನವೀಕರಿಸಿ",
    saveItem: "ವಸ್ತು ಉಳಿಸಿ",
    startSubTitle: "ದಿನನಿತ್ಯದ ಹಾಲು / ನೀರಿನ ಕಾರ್ಡ್ ಪ್ರಾರಂಭಿಸಿ",
    subItemPh: "ವಸ್ತುವಿನ ಹೆಸರು (ಉದಾ. ಹಾಲು 1L / ನೀರಿನ ಕ್ಯಾನ್)",
    dailyRatePh: "ದಿನದ ದರ ₹",
    startCardBtn: "ದಿನನಿತ್ಯದ ಕಾರ್ಡ್ ಪ್ರಾರಂಭಿಸಿ",
    scanFillTitle: "ವಸ್ತುವಿನ ಬಾರ್‌ಕೋಡ್ / QR ಸ್ಕ್ಯಾನ್ ಮಾಡಿ",
    scanBillTitle: "ತ್ವರಿತ ಬಿಲ್‌ಗಾಗಿ ಸ್ಕ್ಯಾನ್ ಮಾಡಿ",
    addedQuickBill: "{name} ತ್ವರಿತ ಬಿಲ್‌ಗೆ ಸೇರಿಸಲಾಗಿದೆ.",
    barcodeAttached: "ಬಾರ್‌ಕೋಡ್ {code} ಜೋಡಿಸಲಾಗಿದೆ.",
    newBarcodeToast: "ಹೊಸ ಬಾರ್‌ಕೋಡ್ {code}. ಬಿಲ್ಲಿಂಗ್‌ಗಾಗಿ ವಿವರ ಉಳಿಸಿ.",
    itemUpdated: "ವಸ್ತು ನವೀಕರಿಸಲಾಗಿದೆ.",
    itemAdded: "ದರ ಪಟ್ಟಿಗೆ ವಸ್ತು ಸೇರಿಸಲಾಗಿದೆ.",
    deliveryUpdated: "ಇಂದಿನ ವಿತರಣೆ ನವೀಕರಿಸಲಾಗಿದೆ.",
    addedToKhataToast: "ಗ್ರಾಹಕರ ಖಾತೆಗೆ ₹{amt} ಸೇರಿಸಲಾಗಿದೆ.",
    nothingToBill: "ಬಿಲ್ ಮಾಡಲು ಏನೂ ಇಲ್ಲ.",
    cardStartedToast: "ದಿನನಿತ್ಯದ ಹಾಲು/ನೀರಿನ ಕಾರ್ಡ್ ಪ್ರಾರಂಭವಾಗಿದೆ.",
    expiredDaysAgo: "{d} ದಿನಗಳ ಹಿಂದೆ ಮುಕ್ತಾಯ",
    expiresToday: "ಇಂದು ಮುಕ್ತಾಯ",
    expiresInDays: "{d} ದಿನಗಳಲ್ಲಿ ಮುಕ್ತಾಯ",
    expPrefix: "ಮುಕ್ತಾಯ:",
  },
  pa: {
    title: "ਦਰਾਂ, ਸਟਾਕ ਤੇ ਬਾਰਕੋਡ ਬਿਲਿੰਗ",
    subtitle: "ਸਾਮਾਨ ਸਕੈਨ ਕਰੋ, ਐਕਸਪਾਇਰੀ ਦੇਖੋ ਤੇ ਰੋਜ਼ਾਨਾ ਦੁੱਧ/ਪਾਣੀ ਕਾਰਡ ਚਲਾਓ",
    scanBill: "ਬਿੱਲ ਸਕੈਨ",
    addItem: "ਸਾਮਾਨ ਜੋੜੋ",
    newDailyCard: "ਨਵਾਂ ਰੋਜ਼ਾਨਾ ਕਾਰਡ",
    expiredLabel: "ਮਿਆਦ ਖ਼ਤਮ",
    itemExpiring: "ਸਾਮਾਨ ਜਲਦੀ ਖ਼ਤਮ ਹੋਵੇਗਾ",
    itemsExpiring: "ਸਾਮਾਨ ਜਲਦੀ ਖ਼ਤਮ ਹੋਣਗੇ",
    viewExpired: "ਖ਼ਤਮ ਹੋਏ ਦੇਖੋ",
    viewExpiring: "ਜਲਦੀ ਖ਼ਤਮ ਦੇਖੋ",
    itemsAndStock: "ਸਾਮਾਨ ਤੇ ਸਟਾਕ",
    dailyMilkWater: "ਰੋਜ਼ਾਨਾ ਦੁੱਧ / ਪਾਣੀ",
    searchPlaceholder: "ਸਾਮਾਨ ਜਾਂ ਬਾਰਕੋਡ ਲੱਭੋ…",
    all: "ਸਾਰੇ",
    expiringSoon: "ਜਲਦੀ ਖ਼ਤਮ",
    expired: "ਮਿਆਦ ਖ਼ਤਮ",
    lowStock: "ਘੱਟ ਸਟਾਕ",
    noItems: "ਕੋਈ ਮਿਲਦਾ ਸਾਮਾਨ ਨਹੀਂ",
    noItemsSub: "ਸ਼ੁਰੂ ਕਰਨ ਲਈ ਸਾਮਾਨ ਜੋੜੋ ਜਾਂ ਬਾਰਕੋਡ ਸਕੈਨ ਕਰੋ।",
    per: "ਪ੍ਰਤੀ",
    batch: "ਬੈਚ",
    lowStockLeft: "ਘੱਟ ਸਟਾਕ ({qty} {unit} ਬਾਕੀ)",
    add: "ਜੋੜੋ",
    daysUnbilled: "ਦਿਨਾਂ ਦਾ ਬਿੱਲ ਬਾਕੀ",
    givenToday: "✓ ਅੱਜ ਦਿੱਤਾ",
    markGivenToday: "ਅੱਜ ਦਿੱਤਾ ਨਿਸ਼ਾਨ ਲਗਾਓ",
    addToKhata: "₹{amt} ਖਾਤੇ ਵਿੱਚ ਜੋੜੋ",
    itemInBill: "ਸਾਮਾਨ ਤੇਜ਼ ਬਿੱਲ ਵਿੱਚ",
    itemsInBill: "ਸਾਮਾਨ ਤੇਜ਼ ਬਿੱਲ ਵਿੱਚ",
    quickCounterBill: "ਤੇਜ਼ ਕਾਊਂਟਰ ਬਿੱਲ",
    autoDeduct: "ਬਿੱਲ ਮਗਰੋਂ ਸਟਾਕ ਆਪਣੇ-ਆਪ ਘਟਾਓ",
    totalBill: "ਕੁੱਲ ਬਿੱਲ",
    scanAnother: "ਹੋਰ ਸਾਮਾਨ ਸਕੈਨ ਕਰੋ",
    cashUpiSale: "ਨਕਦ / UPI ਵਿਕਰੀ",
    addAsCredit: "ਉਧਾਰ ਵਿੱਚ ਜੋੜੋ",
    editItemTitle: "ਸਾਮਾਨ ਬਦਲੋ",
    addItemTitle: "ਦੁਕਾਨ ਸਾਮਾਨ ਜੋੜੋ",
    itemNamePh: "ਸਾਮਾਨ ਦਾ ਨਾਮ (ਜਿਵੇਂ ਅਮੂਲ ਮੱਖਣ 500g)",
    ratePh: "ਦਰ ₹",
    unitPh: "ਇਕਾਈ (ਕਿਲੋ/ਪੈਕਟ)",
    stockPh: "ਸਟਾਕ",
    barcodePh: "ਬਾਰਕੋਡ / QR SKU (ਵਿਕਲਪਿਕ)",
    scan: "ਸਕੈਨ",
    expiryDate: "ਐਕਸਪਾਇਰੀ ਤਾਰੀਖ਼",
    alertWindow: "ਚੇਤਾਵਨੀ ਸਮਾਂ",
    daysBefore: "{n} ਦਿਨ ਪਹਿਲਾਂ",
    batchPh: "ਬੈਚ ਨੰ. (ਵਿਕਲਪਿਕ)",
    categoryPh: "ਸ਼੍ਰੇਣੀ",
    updateItem: "ਸਾਮਾਨ ਅੱਪਡੇਟ ਕਰੋ",
    saveItem: "ਸਾਮਾਨ ਸੇਵ ਕਰੋ",
    startSubTitle: "ਰੋਜ਼ਾਨਾ ਦੁੱਧ / ਪਾਣੀ ਕਾਰਡ ਸ਼ੁਰੂ ਕਰੋ",
    subItemPh: "ਸਾਮਾਨ ਦਾ ਨਾਮ (ਜਿਵੇਂ ਦੁੱਧ 1L / ਪਾਣੀ ਕੈਨ)",
    dailyRatePh: "ਰੋਜ਼ਾਨਾ ਦਰ ₹",
    startCardBtn: "ਰੋਜ਼ਾਨਾ ਕਾਰਡ ਸ਼ੁਰੂ ਕਰੋ",
    scanFillTitle: "ਸਾਮਾਨ ਦਾ ਬਾਰਕੋਡ / QR ਸਕੈਨ ਕਰੋ",
    scanBillTitle: "ਤੇਜ਼ ਬਿੱਲ ਲਈ ਸਕੈਨ ਕਰੋ",
    addedQuickBill: "{name} ਤੇਜ਼ ਬਿੱਲ ਵਿੱਚ ਜੁੜਿਆ।",
    barcodeAttached: "ਬਾਰਕੋਡ {code} ਜੁੜ ਗਿਆ।",
    newBarcodeToast: "ਨਵਾਂ ਬਾਰਕੋਡ {code}। ਬਿਲਿੰਗ ਲਈ ਵੇਰਵੇ ਸੇਵ ਕਰੋ।",
    itemUpdated: "ਸਾਮਾਨ ਅੱਪਡੇਟ ਹੋਇਆ।",
    itemAdded: "ਸਾਮਾਨ ਦਰ ਸੂਚੀ ਵਿੱਚ ਜੁੜਿਆ।",
    deliveryUpdated: "ਅੱਜ ਦੀ ਡਿਲੀਵਰੀ ਅੱਪਡੇਟ ਹੋਈ।",
    addedToKhataToast: "ਗਾਹਕ ਖਾਤੇ ਵਿੱਚ ₹{amt} ਜੁੜੇ।",
    nothingToBill: "ਬਿੱਲ ਕਰਨ ਲਈ ਕੁਝ ਨਹੀਂ।",
    cardStartedToast: "ਰੋਜ਼ਾਨਾ ਦੁੱਧ/ਪਾਣੀ ਕਾਰਡ ਸ਼ੁਰੂ ਹੋਇਆ।",
    expiredDaysAgo: "{d} ਦਿਨ ਪਹਿਲਾਂ ਖ਼ਤਮ",
    expiresToday: "ਅੱਜ ਖ਼ਤਮ",
    expiresInDays: "{d} ਦਿਨਾਂ ਵਿੱਚ ਖ਼ਤਮ",
    expPrefix: "ਮਿਆਦ:",
  },
  ml: {
    title: "വിലകൾ, സ്റ്റോക്ക് & ബാർകോഡ് ബില്ലിംഗ്",
    subtitle: "സാധനങ്ങൾ സ്കാൻ ചെയ്യുക, കാലാവധി നോക്കുക & ദിനപതിവ് പാൽ/വെള്ളം കാർഡ് നടത്തുക",
    scanBill: "ബിൽ സ്കാൻ",
    addItem: "സാധനം ചേർക്കുക",
    newDailyCard: "പുതിയ ദിനകാർഡ്",
    expiredLabel: "കാലാവധി കഴിഞ്ഞു",
    itemExpiring: "സാധനം ഉടൻ കാലാവധി കഴിയും",
    itemsExpiring: "സാധനങ്ങൾ ഉടൻ കാലാവധി കഴിയും",
    viewExpired: "കഴിഞ്ഞവ കാണുക",
    viewExpiring: "ഉടൻ കഴിയുന്നവ",
    itemsAndStock: "സാധനങ്ങളും സ്റ്റോക്കും",
    dailyMilkWater: "ദിനപതിവ് പാൽ / വെള്ളം",
    searchPlaceholder: "സാധനമോ ബാർകോഡോ തിരയുക…",
    all: "എല്ലാം",
    expiringSoon: "ഉടൻ കാലാവധി",
    expired: "കാലാവധി കഴിഞ്ഞു",
    lowStock: "കുറഞ്ഞ സ്റ്റോക്ക്",
    noItems: "ചേരുന്ന സാധനങ്ങൾ ഇല്ല",
    noItemsSub: "തുടങ്ങാൻ സാധനം ചേർക്കുക അല്ലെങ്കിൽ ബാർകോഡ് സ്കാൻ ചെയ്യുക.",
    per: "ഒന്നിന്",
    batch: "ബാച്ച്",
    lowStockLeft: "കുറഞ്ഞ സ്റ്റോക്ക് ({qty} {unit} ബാക്കി)",
    add: "ചേർക്കുക",
    daysUnbilled: "ദിവസത്തെ ബിൽ ബാക്കി",
    givenToday: "✓ ഇന്ന് നൽകി",
    markGivenToday: "ഇന്ന് നൽകിയതായി രേഖപ്പെടുത്തുക",
    addToKhata: "₹{amt} ഖാതയിൽ ചേർക്കുക",
    itemInBill: "സാധനം ബില്ലിൽ",
    itemsInBill: "സാധനങ്ങൾ ബില്ലിൽ",
    quickCounterBill: "വേഗത്തിലുള്ള കൗണ്ടർ ബിൽ",
    autoDeduct: "ബില്ലിനു ശേഷം സ്റ്റോക്ക് തനിയെ കുറയ്ക്കുക",
    totalBill: "ആകെ ബിൽ",
    scanAnother: "മറ്റൊരു സാധനം സ്കാൻ ചെയ്യുക",
    cashUpiSale: "പണം / UPI വിൽപ്പന",
    addAsCredit: "കടമായി ചേർക്കുക",
    editItemTitle: "സാധനം തിരുത്തുക",
    addItemTitle: "കടയിലെ സാധനം ചേർക്കുക",
    itemNamePh: "സാധനത്തിന്റെ പേര് (ഉദാ. അമുൽ ബട്ടർ 500g)",
    ratePh: "വില ₹",
    unitPh: "യൂണിറ്റ് (കിലോ/പാക്കറ്റ്)",
    stockPh: "സ്റ്റോക്ക്",
    barcodePh: "ബാർകോഡ് / QR SKU (ഐച്ഛികം)",
    scan: "സ്കാൻ",
    expiryDate: "കാലാവധി തീയതി",
    alertWindow: "മുന്നറിയിപ്പ് സമയം",
    daysBefore: "{n} ദിവസം മുമ്പ്",
    batchPh: "ബാച്ച് നം. (ഐച്ഛികം)",
    categoryPh: "വിഭാഗം",
    updateItem: "സാധനം പുതുക്കുക",
    saveItem: "സാധനം സേവ് ചെയ്യുക",
    startSubTitle: "ദിനപതിവ് പാൽ / വെള്ളം കാർഡ് തുടങ്ങുക",
    subItemPh: "സാധനത്തിന്റെ പേര് (ഉദാ. പാൽ 1L / വാട്ടർ കാൻ)",
    dailyRatePh: "ദിനവില ₹",
    startCardBtn: "ദിനകാർഡ് തുടങ്ങുക",
    scanFillTitle: "സാധനത്തിന്റെ ബാർകോഡ് / QR സ്കാൻ ചെയ്യുക",
    scanBillTitle: "വേഗത്തിലുള്ള ബില്ലിനായി സ്കാൻ ചെയ്യുക",
    addedQuickBill: "{name} ബില്ലിൽ ചേർത്തു.",
    barcodeAttached: "ബാർകോഡ് {code} ചേർത്തു.",
    newBarcodeToast: "പുതിയ ബാർകോഡ് {code}. ബില്ലിംഗിനായി വിവരങ്ങൾ സേവ് ചെയ്യുക.",
    itemUpdated: "സാധനം പുതുക്കി.",
    itemAdded: "വിലപ്പട്ടികയിൽ സാധനം ചേർത്തു.",
    deliveryUpdated: "ഇന്നത്തെ ഡെലിവറി പുതുക്കി.",
    addedToKhataToast: "ഉപഭോക്താവിന്റെ ഖാതയിൽ ₹{amt} ചേർത്തു.",
    nothingToBill: "ബിൽ ചെയ്യാൻ ഒന്നുമില്ല.",
    cardStartedToast: "ദിനപതിവ് പാൽ/വെള്ളം കാർഡ് തുടങ്ങി.",
    expiredDaysAgo: "{d} ദിവസം മുമ്പ് കഴിഞ്ഞു",
    expiresToday: "ഇന്ന് കാലാവധി",
    expiresInDays: "{d} ദിവസത്തിൽ കാലാവധി",
    expPrefix: "കാലാവധി:",
  },
  bho: {
    title: "भाव, स्टॉक आ बारकोड बिलिंग",
    subtitle: "सामान स्कैन करीं, एक्सपायरी देखीं आ रोजाना दूध/पानी कार्ड चलाईं",
    scanBill: "बिल स्कैन करीं",
    addItem: "सामान जोड़ीं",
    newDailyCard: "नया रोजाना कार्ड",
    expiredLabel: "एक्सपायर",
    itemExpiring: "सामान जल्दी एक्सपायर होई",
    itemsExpiring: "सामान जल्दी एक्सपायर होई",
    viewExpired: "एक्सपायर देखीं",
    viewExpiring: "जल्दी एक्सपायर देखीं",
    itemsAndStock: "सामान आ स्टॉक",
    dailyMilkWater: "रोजाना दूध / पानी",
    searchPlaceholder: "सामान या बारकोड खोजीं…",
    all: "सब",
    expiringSoon: "जल्दी एक्सपायर",
    expired: "एक्सपायर",
    lowStock: "कम स्टॉक",
    noItems: "कवनो सामान नइखे मिलल",
    noItemsSub: "शुरू करे खातिर सामान जोड़ीं चाहे बारकोड स्कैन करीं।",
    per: "प्रति",
    batch: "बैच",
    lowStockLeft: "कम स्टॉक ({qty} {unit} बाचल)",
    add: "जोड़ीं",
    daysUnbilled: "दिन के बिल बाकी",
    givenToday: "✓ आज दिहल गइल",
    markGivenToday: "आज दिहल गइल लिखीं",
    addToKhata: "₹{amt} खाता में जोड़ीं",
    itemInBill: "सामान क्विक बिल में",
    itemsInBill: "सामान क्विक बिल में",
    quickCounterBill: "झटपट काउंटर बिल",
    autoDeduct: "बिल बनला पर स्टॉक अपने-आप घटाईं",
    totalBill: "कुल बिल",
    scanAnother: "दोसर सामान स्कैन करीं",
    cashUpiSale: "नकद / UPI बिक्री",
    addAsCredit: "उधार में जोड़ीं",
    editItemTitle: "सामान बदलीं",
    addItemTitle: "दुकान सामान जोड़ीं",
    itemNamePh: "सामान के नाम (जइसे अमूल मक्खन 500g)",
    ratePh: "भाव ₹",
    unitPh: "इकाई (किलो/पैकेट)",
    stockPh: "स्टॉक",
    barcodePh: "बारकोड / QR SKU (वैकल्पिक)",
    scan: "स्कैन",
    expiryDate: "एक्सपायरी तारीख",
    alertWindow: "अलर्ट समय",
    daysBefore: "{n} दिन पहिले",
    batchPh: "बैच नं. (वैकल्पिक)",
    categoryPh: "श्रेणी",
    updateItem: "सामान अपडेट करीं",
    saveItem: "सामान सेव करीं",
    startSubTitle: "रोजाना दूध / पानी कार्ड शुरू करीं",
    subItemPh: "सामान के नाम (जइसे दूध 1L / पानी कैन)",
    dailyRatePh: "रोजाना भाव ₹",
    startCardBtn: "रोजाना कार्ड शुरू करीं",
    scanFillTitle: "सामान के बारकोड / QR स्कैन करीं",
    scanBillTitle: "झटपट बिल खातिर स्कैन करीं",
    addedQuickBill: "{name} क्विक बिल में जोड़ा गइल।",
    barcodeAttached: "बारकोड {code} जोड़ल गइल।",
    newBarcodeToast: "नया बारकोड {code}। बिलिंग खातिर जानकारी सेव करीं।",
    itemUpdated: "सामान अपडेट भइल।",
    itemAdded: "सामान रेट लिस्ट में जोड़ा गइल।",
    deliveryUpdated: "आज के डिलीवरी अपडेट भइल।",
    addedToKhataToast: "ग्राहक खाता में ₹{amt} जोड़ा गइल।",
    nothingToBill: "बिल करे खातिर कुछ नइखे।",
    cardStartedToast: "रोजाना दूध/पानी कार्ड शुरू भइल।",
    expiredDaysAgo: "{d} दिन पहिले एक्सपायर",
    expiresToday: "आज एक्सपायर",
    expiresInDays: "{d} दिन में एक्सपायर",
    expPrefix: "एक्सपायरी:",
  },
  or: {
    title: "ଦର, ଷ୍ଟକ୍ ଓ ବାରକୋଡ୍ ବିଲିଂ",
    subtitle: "ସାମଗ୍ରୀ ସ୍କାନ୍ କରନ୍ତୁ, ଏକ୍ସପାୟାରୀ ଦେଖନ୍ତୁ ଓ ଦୈନିକ କ୍ଷୀର/ପାଣି କାର୍ଡ ଚଲାନ୍ତୁ",
    scanBill: "ବିଲ୍ ସ୍କାନ୍",
    addItem: "ସାମଗ୍ରୀ ଯୋଡ଼ନ୍ତୁ",
    newDailyCard: "ନୂଆ ଦୈନିକ କାର୍ଡ",
    expiredLabel: "ଅବଧି ସରିଛି",
    itemExpiring: "ସାମଗ୍ରୀର ଅବଧି ଶୀଘ୍ର ସରିବ",
    itemsExpiring: "ସାମଗ୍ରୀର ଅବଧି ଶୀଘ୍ର ସରିବ",
    viewExpired: "ସରିଥିବା ଦେଖନ୍ତୁ",
    viewExpiring: "ଶୀଘ୍ର ସରିବା ଦେଖନ୍ତୁ",
    itemsAndStock: "ସାମଗ୍ରୀ ଓ ଷ୍ଟକ୍",
    dailyMilkWater: "ଦୈନିକ କ୍ଷୀର / ପାଣି",
    searchPlaceholder: "ସାମଗ୍ରୀ କିମ୍ବା ବାରକୋଡ୍ ଖୋଜନ୍ତୁ…",
    all: "ସବୁ",
    expiringSoon: "ଶୀଘ୍ର ସରିବ",
    expired: "ଅବଧି ସରିଛି",
    lowStock: "କମ୍ ଷ୍ଟକ୍",
    noItems: "କୌଣସି ସାମଗ୍ରୀ ମିଳିଲା ନାହିଁ",
    noItemsSub: "ଆରମ୍ଭ କରିବାକୁ ସାମଗ୍ରୀ ଯୋଡ଼ନ୍ତୁ କିମ୍ବା ବାରକୋଡ୍ ସ୍କାନ୍ କରନ୍ତୁ।",
    per: "ପ୍ରତି",
    batch: "ବ୍ୟାଚ୍",
    lowStockLeft: "କମ୍ ଷ୍ଟକ୍ ({qty} {unit} ବାକି)",
    add: "ଯୋଡ଼ନ୍ତୁ",
    daysUnbilled: "ଦିନର ବିଲ୍ ବାକି",
    givenToday: "✓ ଆଜି ଦିଆଯାଇଛି",
    markGivenToday: "ଆଜି ଦିଆଯାଇଛି ଚିହ୍ନ ଦିଅନ୍ତୁ",
    addToKhata: "₹{amt} ଖାତାରେ ଯୋଡ଼ନ୍ତୁ",
    itemInBill: "ସାମଗ୍ରୀ ବିଲ୍‌ରେ",
    itemsInBill: "ସାମଗ୍ରୀ ବିଲ୍‌ରେ",
    quickCounterBill: "ତୁରନ୍ତ କାଉଣ୍ଟର ବିଲ୍",
    autoDeduct: "ବିଲ୍ ପରେ ଷ୍ଟକ୍ ଆପେ କମାନ୍ତୁ",
    totalBill: "ମୋଟ ବିଲ୍",
    scanAnother: "ଆଉ ଏକ ସାମଗ୍ରୀ ସ୍କାନ୍",
    cashUpiSale: "ନଗଦ / UPI ବିକ୍ରି",
    addAsCredit: "ବାକିରେ ଯୋଡ଼ନ୍ତୁ",
    editItemTitle: "ସାମଗ୍ରୀ ବଦଳାନ୍ତୁ",
    addItemTitle: "ଦୋକାନ ସାମଗ୍ରୀ ଯୋଡ଼ନ୍ତୁ",
    itemNamePh: "ସାମଗ୍ରୀ ନାମ (ଯଥା ଅମୂଲ ବଟର 500g)",
    ratePh: "ଦର ₹",
    unitPh: "ଏକକ (କେଜି/ପ୍ୟାକେଟ୍)",
    stockPh: "ଷ୍ଟକ୍",
    barcodePh: "ବାରକୋଡ୍ / QR SKU (ଇଚ୍ଛାଧୀନ)",
    scan: "ସ୍କାନ୍",
    expiryDate: "ଅବଧି ତାରିଖ",
    alertWindow: "ସତର୍କ ସମୟ",
    daysBefore: "{n} ଦିନ ପୂର୍ବରୁ",
    batchPh: "ବ୍ୟାଚ୍ ନଂ (ଇଚ୍ଛାଧୀନ)",
    categoryPh: "ବର୍ଗ",
    updateItem: "ସାମଗ୍ରୀ ଅପଡେଟ୍",
    saveItem: "ସାମଗ୍ରୀ ସେଭ୍",
    startSubTitle: "ଦୈନିକ କ୍ଷୀର / ପାଣି କାର୍ଡ ଆରମ୍ଭ କରନ୍ତୁ",
    subItemPh: "ସାମଗ୍ରୀ ନାମ (ଯଥା କ୍ଷୀର 1L / ପାଣି କ୍ୟାନ୍)",
    dailyRatePh: "ଦୈନିକ ଦର ₹",
    startCardBtn: "ଦୈନିକ କାର୍ଡ ଆରମ୍ଭ କରନ୍ତୁ",
    scanFillTitle: "ସାମଗ୍ରୀ ବାରକୋଡ୍ / QR ସ୍କାନ୍",
    scanBillTitle: "ତୁରନ୍ତ ବିଲ୍ ପାଇଁ ସ୍କାନ୍",
    addedQuickBill: "{name} ବିଲ୍‌ରେ ଯୋଡ଼ାଗଲା।",
    barcodeAttached: "ବାରକୋଡ୍ {code} ଯୋଡ଼ାଗଲା।",
    newBarcodeToast: "ନୂଆ ବାରକୋଡ୍ {code}। ବିଲିଂ ପାଇଁ ବିବରଣୀ ସେଭ୍ କରନ୍ତୁ।",
    itemUpdated: "ସାମଗ୍ରୀ ଅପଡେଟ୍ ହେଲା।",
    itemAdded: "ଦର ତାଲିକାରେ ସାମଗ୍ରୀ ଯୋଡ଼ାଗଲା।",
    deliveryUpdated: "ଆଜିର ଡେଲିଭରି ଅପଡେଟ୍ ହେଲା।",
    addedToKhataToast: "ଗ୍ରାହକ ଖାତାରେ ₹{amt} ଯୋଡ଼ାଗଲା।",
    nothingToBill: "ବିଲ୍ କରିବାକୁ କିଛି ନାହିଁ।",
    cardStartedToast: "ଦୈନିକ କ୍ଷୀର/ପାଣି କାର୍ଡ ଆରମ୍ଭ ହେଲା।",
    expiredDaysAgo: "{d} ଦିନ ପୂର୍ବରୁ ସରିଛି",
    expiresToday: "ଆଜି ସରିବ",
    expiresInDays: "{d} ଦିନରେ ସରିବ",
    expPrefix: "ଅବଧି:",
  },
};

function getExpiryInfo(expiryDate, alertDays = 30, todayISO, c = CATALOG_COPY.en) {
  if (!expiryDate || !/^\d{4}-\d{2}-\d{2}$/.test(expiryDate)) return null;
  const todayMs = Date.parse(`${todayISO}T00:00:00Z`);
  const expMs = Date.parse(`${expiryDate}T00:00:00Z`);
  const daysLeft = Math.round((expMs - todayMs) / 86_400_000);
  const windowDays = Math.max(1, Number(alertDays) || 30);
  if (daysLeft < 0) return { state: "expired", daysLeft, label: c.expiredDaysAgo.replace("{d}", Math.abs(daysLeft)) };
  if (daysLeft === 0) return { state: "expiring", daysLeft, label: c.expiresToday };
  if (daysLeft <= windowDays) return { state: "expiring", daysLeft, label: c.expiresInDays.replace("{d}", daysLeft) };
  return { state: "fresh", daysLeft, label: `${c.expPrefix} ${expiryDate}` };
}

const EMPTY_ITEM = {
  name: "",
  rate: "",
  unit: "pcs",
  stockQty: 10,
  lowStockThreshold: 5,
  category: "General",
  barcode: "",
  batchNo: "",
  expiryDate: "",
  expiryAlertDays: 30,
};

export default function CatalogAndPlansPage() {
  const router = useRouter();
  const { user, loading: authLoading, activeBranchId } = useAuth();
  const { lang } = useT();
  const c = CATALOG_COPY[lang] || CATALOG_COPY.en;
  const [tab, setTab] = useState("catalog");
  const [filter, setFilter] = useState("all"); // all | expiring | expired | low
  const [search, setSearch] = useState("");
  const [items, setItems] = useState([]);
  const [subs, setSubs] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");
  const [showItemModal, setShowItemModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [showAddSub, setShowAddSub] = useState(false);
  const [itemForm, setItemForm] = useState(EMPTY_ITEM);
  const [newSub, setNewSub] = useState({ customerId: "", itemName: "", dailyRate: "", unitLabel: "1 Unit" });

  // Barcode / QR Quick Billing State
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerPurpose, setScannerPurpose] = useState("bill"); // "bill" | "fill"
  const [cart, setCart] = useState([]); // [{ item, qty }]
  const [cartOpen, setCartOpen] = useState(false);
  const [deductStock, setDeductStock] = useState(true);

  const todayISO = toISTDateKey(new Date());

  const flash = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const [cRes, sRes, cuRes] = await Promise.all([
        apiClient.getCatalog(),
        apiClient.getSubscriptions(),
        apiClient.getCustomers(),
      ]);
      setItems(cRes?.data?.items || []);
      setSubs(sRes?.data?.items || []);
      const custs = cuRes?.data?.items || [];
      setCustomers(custs);
      setNewSub((s) => (custs[0]?._id && !s.customerId ? { ...s, customerId: custs[0]._id } : s));
    } catch {
      setItems([]);
      setSubs([]);
      setCustomers([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading || !user) return;
    loadAll();
  }, [authLoading, user?.id, user?._id, activeBranchId, loadAll]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onBranch = () => loadAll();
    window.addEventListener("srutik:branch-changed", onBranch);
    return () => window.removeEventListener("srutik:branch-changed", onBranch);
  }, [loadAll]);

  const enrichedItems = useMemo(
    () =>
      items.map((item) => ({
        ...item,
        expiryInfo: getExpiryInfo(item.expiryDate, item.expiryAlertDays, todayISO, c),
        isLow: Number(item.stockQty || 0) <= Number(item.lowStockThreshold || 5),
      })),
    [items, todayISO, c]
  );

  const expiryStats = useMemo(() => {
    let expired = 0;
    let expiringSoon = 0;
    let lowStock = 0;
    for (const it of enrichedItems) {
      if (it.expiryInfo?.state === "expired") expired += 1;
      else if (it.expiryInfo?.state === "expiring") expiringSoon += 1;
      if (it.isLow) lowStock += 1;
    }
    return { expired, expiringSoon, lowStock };
  }, [enrichedItems]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedItems.filter((it) => {
      if (filter === "expired" && it.expiryInfo?.state !== "expired") return false;
      if (filter === "expiring" && it.expiryInfo?.state !== "expiring") return false;
      if (filter === "low" && !it.isLow) return false;
      if (q) {
        const matchName = String(it.name || "").toLowerCase().includes(q);
        const matchCode = String(it.barcode || "").toLowerCase().includes(q);
        const matchCat = String(it.category || "").toLowerCase().includes(q);
        if (!matchName && !matchCode && !matchCat) return false;
      }
      return true;
    });
  }, [enrichedItems, filter, search]);

  const addToCart = useCallback(
    (item) => {
      setCart((prev) => {
        const existing = prev.find((c) => c.item._id === item._id);
        if (existing) {
          return prev.map((c) => (c.item._id === item._id ? { ...c, qty: c.qty + 1 } : c));
        }
        return [...prev, { item, qty: 1 }];
      });
      flash(c.addedQuickBill.replace("{name}", item.name));
    },
    [flash, c]
  );

  const updateCartQty = (id, delta) => {
    setCart((prev) =>
      prev
        .map((c) => (c.item._id === id ? { ...c, qty: c.qty + delta } : c))
        .filter((c) => c.qty > 0)
    );
  };

  const cartTotal = useMemo(
    () => cart.reduce((sum, c) => sum + Number(c.item.rate || 0) * c.qty, 0),
    [cart]
  );
  const cartCount = useMemo(() => cart.reduce((sum, c) => sum + c.qty, 0), [cart]);

  const handleCheckoutCart = async (entryType = "cashbook_in") => {
    if (cart.length === 0) return;
    if (deductStock) {
      await Promise.allSettled(
        cart.map((c) => apiClient.updateCatalogItem(c.item._id, { stockDelta: -c.qty }))
      );
    }
    const summary = cart.map((c) => `${c.item.name} x${c.qty}`).join(", ");
    setCart([]);
    setCartOpen(false);
    router.push(
      `/confirm?amount=${cartTotal.toFixed(2)}&type=${entryType}&transcript=${encodeURIComponent(summary)}`
    );
  };

  const openScanner = (purpose = "bill") => {
    setScannerPurpose(purpose);
    setScannerOpen(true);
  };

  const handleBarcodeDetected = async (code) => {
    setScannerOpen(false);
    if (scannerPurpose === "fill") {
      setItemForm((prev) => ({ ...prev, barcode: code }));
      flash(c.barcodeAttached.replace("{code}", code));
      return;
    }

    // Try local catalog first, then server lookup
    const localMatch = items.find((it) => it.barcode && String(it.barcode).trim().toLowerCase() === code.toLowerCase());
    if (localMatch) {
      addToCart(localMatch);
      setCartOpen(true);
      return;
    }

    try {
      const res = await apiClient.getCatalogByBarcode(code);
      if (res?.success && res.data) {
        addToCart(res.data);
        setCartOpen(true);
        return;
      }
    } catch {
      // not found — open Add Item form pre-filled with scanned barcode
    }

    setEditingId(null);
    setItemForm({ ...EMPTY_ITEM, barcode: code });
    setShowItemModal(true);
    flash(c.newBarcodeToast.replace("{code}", code));
  };

  const adjustStock = async (id, delta) => {
    const res = await apiClient.updateCatalogItem(id, { stockDelta: delta });
    if (res?.success) {
      setItems((prev) => prev.map((it) => (it._id === id ? res.data : it)));
    }
  };

  const openCreateItem = () => {
    setEditingId(null);
    setItemForm(EMPTY_ITEM);
    setShowItemModal(true);
  };

  const openEditItem = (item) => {
    setEditingId(item._id);
    setItemForm({
      name: item.name || "",
      rate: item.rate ?? "",
      unit: item.unit || "pcs",
      stockQty: item.stockQty ?? 0,
      lowStockThreshold: item.lowStockThreshold ?? 5,
      category: item.category || "General",
      barcode: item.barcode || "",
      batchNo: item.batchNo || "",
      expiryDate: item.expiryDate || "",
      expiryAlertDays: item.expiryAlertDays || 30,
    });
    setShowItemModal(true);
  };

  const handleSaveItem = async (e) => {
    e.preventDefault();
    const payload = {
      ...itemForm,
      rate: Number(itemForm.rate),
      stockQty: Math.max(0, Number(itemForm.stockQty) || 0),
      lowStockThreshold: Math.max(0, Number(itemForm.lowStockThreshold) || 5),
      expiryAlertDays: Math.max(1, Math.min(365, parseInt(itemForm.expiryAlertDays, 10) || 30)),
      barcode: itemForm.barcode.trim() || null,
      batchNo: itemForm.batchNo.trim() || null,
      expiryDate: itemForm.expiryDate || null,
    };
    const res = editingId
      ? await apiClient.updateCatalogItem(editingId, payload)
      : await apiClient.createCatalogItem(payload);
    if (res?.success) {
      setShowItemModal(false);
      setEditingId(null);
      setItemForm(EMPTY_ITEM);
      flash(editingId ? c.itemUpdated : c.itemAdded);
      loadAll();
    }
  };

  const handleToggleDay = async (subId) => {
    const res = await apiClient.toggleSubscriptionDay(subId, todayISO);
    if (res?.success) {
      setSubs((prev) => prev.map((s) => (s._id === subId ? res.data : s)));
      flash(c.deliveryUpdated);
    }
  };

  const handleBillSub = async (subId) => {
    try {
      const res = await apiClient.billSubscription(subId);
      if (res?.success) {
        flash(c.addedToKhataToast.replace("{amt}", Number(res.data?.billedAmount || 0).toLocaleString("en-IN")));
        loadAll();
      }
    } catch (err) {
      flash(err.message || c.nothingToBill);
    }
  };

  const handleCreateSub = async (e) => {
    e.preventDefault();
    const res = await apiClient.createSubscription(newSub);
    if (res?.success) {
      setShowAddSub(false);
      setNewSub((s) => ({ ...s, itemName: "", dailyRate: "" }));
      flash(c.cardStartedToast);
      loadAll();
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F9FD] pb-36 lg:pb-20 pt-6 px-4 sm:px-6">
      <div className="max-w-5xl mx-auto space-y-5">
        <PageHeader
          title={c.title}
          subtitle={c.subtitle}
          action={
            <div className="flex items-center gap-2">
              {tab === "catalog" && (
                <button
                  onClick={() => openScanner("bill")}
                  className="px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <ScanLine size={15} /> {c.scanBill}
                </button>
              )}
              <button
                onClick={() => (tab === "catalog" ? openCreateItem() : setShowAddSub(true))}
                className="px-4 py-2.5 rounded-xl bg-[#1579E6] hover:bg-[#0D3E7C] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus size={15} /> {tab === "catalog" ? c.addItem : c.newDailyCard}
              </button>
            </div>
          }
        />

        <div className="sm:hidden">
          <BranchSwitcher compact />
        </div>

        {toast && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-700 flex items-center gap-2">
            <CheckCircle2 size={15} /> {toast}
          </div>
        )}

        {/* Expiry Alert Strip */}
        {(expiryStats.expired > 0 || expiryStats.expiringSoon > 0) && tab === "catalog" && (
          <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 text-xs text-amber-900 font-semibold">
              <CalendarClock size={16} className="text-amber-600 shrink-0" />
              <span>
                {expiryStats.expired > 0 && (
                  <strong className="text-rose-700">{expiryStats.expired} {c.expiredLabel}</strong>
                )}
                {expiryStats.expired > 0 && expiryStats.expiringSoon > 0 && " · "}
                {expiryStats.expiringSoon > 0 && (
                  <span>{expiryStats.expiringSoon} {expiryStats.expiringSoon > 1 ? c.itemsExpiring : c.itemExpiring}</span>
                )}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {expiryStats.expired > 0 && (
                <button
                  onClick={() => setFilter("expired")}
                  className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                >
                  {c.viewExpired}
                </button>
              )}
              {expiryStats.expiringSoon > 0 && (
                <button
                  onClick={() => setFilter("expiring")}
                  className="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[11px] font-bold cursor-pointer"
                >
                  {c.viewExpiring}
                </button>
              )}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-xl w-fit">
            <button
              onClick={() => setTab("catalog")}
              className={`min-h-[44px] sm:min-h-0 px-4 py-2 rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1.5 transition-colors ${
                tab === "catalog" ? "bg-[#1579E6] text-white" : "text-slate-600"
              }`}
            >
              <Package size={14} /> {c.itemsAndStock} ({items.length})
            </button>
            <button
              onClick={() => setTab("subscriptions")}
              className={`min-h-[44px] sm:min-h-0 px-4 py-2 rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1.5 transition-colors ${
                tab === "subscriptions" ? "bg-[#1579E6] text-white" : "text-slate-600"
              }`}
            >
              <CalendarCheck2 size={14} /> {c.dailyMilkWater} ({subs.length})
            </button>
          </div>

          {tab === "catalog" && (
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={c.searchPlaceholder}
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-800 outline-none focus:border-[#1579E6]"
              />
            </div>
          )}
        </div>

        {tab === "catalog" && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {[
              { id: "all", label: `${c.all} (${items.length})` },
              { id: "expiring", label: `${c.expiringSoon} (${expiryStats.expiringSoon})` },
              { id: "expired", label: `${c.expired} (${expiryStats.expired})` },
              { id: "low", label: `${c.lowStock} (${expiryStats.lowStock})` },
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border whitespace-nowrap cursor-pointer transition-colors ${
                  filter === f.id
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}

        {loading ? (
          <Loader />
        ) : tab === "catalog" ? (
          filteredItems.length === 0 ? (
            <Card className="p-8 text-center space-y-2">
              <Package size={28} className="mx-auto text-slate-300" />
              <p className="text-sm font-bold text-slate-700">{c.noItems}</p>
              <p className="text-xs text-slate-500">{c.noItemsSub}</p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {filteredItems.map((item) => (
                <Card key={item._id} className="p-4 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">{item.name}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {item.category} · {c.per} {item.unit}
                          {item.batchNo ? ` · ${c.batch} ${item.batchNo}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <p className="text-base font-bold text-[#1579E6] tabular-nums">
                          ₹{Number(item.rate).toLocaleString("en-IN")}
                        </p>
                        <button
                          onClick={() => openEditItem(item)}
                          aria-label={c.editItemTitle}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <Pencil size={13} />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                      {item.barcode && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-mono font-semibold">
                          <Barcode size={11} /> {item.barcode}
                        </span>
                      )}
                      {item.expiryInfo && (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${
                            item.expiryInfo.state === "expired"
                              ? "bg-rose-50 text-rose-700 border border-rose-200"
                              : item.expiryInfo.state === "expiring"
                              ? "bg-amber-50 text-amber-800 border border-amber-200"
                              : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          }`}
                        >
                          <CalendarClock size={11} /> {item.expiryInfo.label}
                        </span>
                      )}
                    </div>

                    {item.isLow && (
                      <p className="mt-2 text-xs font-semibold text-red-600 flex items-center gap-1.5">
                        <AlertTriangle size={13} /> {c.lowStockLeft.replace("{qty}", item.stockQty).replace("{unit}", item.unit)}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => adjustStock(item._id, -1)}
                        className="w-8 h-8 rounded-lg bg-[#F4F9FD] text-slate-700 font-bold text-sm cursor-pointer border border-slate-200"
                      >
                        -
                      </button>
                      <span className="px-2 text-xs font-bold tabular-nums text-slate-800">
                        {item.stockQty} {item.unit}
                      </span>
                      <button
                        onClick={() => adjustStock(item._id, 1)}
                        className="w-8 h-8 rounded-lg bg-[#F4F9FD] text-slate-700 font-bold text-sm cursor-pointer border border-slate-200"
                      >
                        +
                      </button>
                    </div>
                    <button
                      onClick={() => addToCart(item)}
                      className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer whitespace-nowrap flex items-center gap-1"
                    >
                      <ShoppingCart size={12} /> {c.add}
                    </button>
                  </div>
                </Card>
              ))}
            </div>
          )
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {subs.map((sub) => {
              const deliveredCount = Object.values(sub.deliveryLog || {}).filter((v) => v === "delivered").length;
              const unbilledAmt = deliveredCount * Number(sub.dailyRate || 0);
              const todayDelivered = sub.deliveryLog?.[todayISO] === "delivered";

              return (
                <Card key={sub._id} className="p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-slate-900">{sub.customerName}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {sub.itemName} · ₹{sub.dailyRate}/{sub.unitLabel}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-base font-bold text-slate-900 tabular-nums">
                        ₹{unbilledAmt.toLocaleString("en-IN")}
                      </p>
                      <p className="text-[11px] text-slate-500">{deliveredCount} {c.daysUnbilled}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => handleToggleDay(sub._id)}
                      className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                        todayDelivered
                          ? "bg-emerald-600 text-white"
                          : "bg-[#F4F9FD] text-slate-700 border border-slate-200"
                      }`}
                    >
                      {todayDelivered ? c.givenToday : c.markGivenToday}
                    </button>
                    <button
                      onClick={() => handleBillSub(sub._id)}
                      disabled={deliveredCount === 0}
                      className="py-2.5 px-3.5 rounded-xl bg-[#1579E6] hover:bg-[#0D3E7C] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                    >
                      <Receipt size={14} /> {c.addToKhata.replace("{amt}", unbilledAmt.toLocaleString("en-IN"))}
                    </button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Quick Bill Floating Cart Bar */}
      {cartCount > 0 && !cartOpen && (
        <div className="fixed bottom-24 lg:bottom-6 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-md">
          <button
            onClick={() => setCartOpen(true)}
            className="w-full px-5 py-3.5 rounded-2xl bg-[#1579E6] hover:bg-[#0D3E7C] text-white shadow-xl flex items-center justify-between cursor-pointer"
          >
            <span className="flex items-center gap-2 text-xs font-bold">
              <ShoppingCart size={16} /> {cartCount} {cartCount > 1 ? c.itemsInBill : c.itemInBill}
            </span>
            <span className="text-sm font-bold tabular-nums">
              ₹{cartTotal.toLocaleString("en-IN")} →
            </span>
          </button>
        </div>
      )}

      {/* Quick Bill Cart Drawer */}
      {cartOpen && (
        <div
          onClick={() => setCartOpen(false)}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 p-5 space-y-4 max-h-[85vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <ShoppingCart size={16} className="text-[#1579E6]" /> {c.quickCounterBill}
              </h3>
              <button onClick={() => setCartOpen(false)} className="p-1 text-slate-400 cursor-pointer">
                <X size={16} />
              </button>
            </div>

            <div className="space-y-2.5">
              {cart.map(({ item, qty }) => (
                <div key={item._id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#F4F9FD] border border-slate-100">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">{item.name}</p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      ₹{Number(item.rate).toLocaleString("en-IN")} × {qty} = ₹
                      {(Number(item.rate) * qty).toLocaleString("en-IN")}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => updateCartQty(item._id, -1)}
                      className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center cursor-pointer"
                    >
                      <Minus size={12} />
                    </button>
                    <span className="w-6 text-center text-xs font-bold tabular-nums">{qty}</span>
                    <button
                      onClick={() => updateCartQty(item._id, 1)}
                      className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center cursor-pointer"
                    >
                      <Plus size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={deductStock}
                onChange={(e) => setDeductStock(e.target.checked)}
                className="rounded border-slate-300 text-[#1579E6]"
              />
              {c.autoDeduct}
            </label>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <span className="text-xs font-bold text-slate-500">{c.totalBill}</span>
              <span className="text-lg font-bold text-slate-900 tabular-nums">
                ₹{cartTotal.toLocaleString("en-IN")}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={() => openScanner("bill")}
                className="col-span-2 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ScanLine size={14} /> {c.scanAnother}
              </button>
              <button
                onClick={() => handleCheckoutCart("cashbook_in")}
                className="py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                {c.cashUpiSale}
              </button>
              <button
                onClick={() => handleCheckoutCart("credit")}
                className="py-3 rounded-xl bg-[#1579E6] hover:bg-[#0D3E7C] text-white text-xs font-bold cursor-pointer"
              >
                {c.addAsCredit}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Item Modal */}
      {showItemModal && (
        <div
          onClick={() => setShowItemModal(false)}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveItem}
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">{editingId ? c.editItemTitle : c.addItemTitle}</h3>
              <button type="button" onClick={() => setShowItemModal(false)} className="p-1 text-slate-400 cursor-pointer">
                <X size={16} />
              </button>
            </div>

            <input
              type="text"
              required
              placeholder={c.itemNamePh}
              value={itemForm.name}
              onChange={(e) => setItemForm((s) => ({ ...s, name: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F9FD] border border-slate-200 text-sm text-slate-900"
            />

            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                required
                step="0.01"
                placeholder={c.ratePh}
                value={itemForm.rate}
                onChange={(e) => setItemForm((s) => ({ ...s, rate: e.target.value }))}
                className="px-3 py-2.5 rounded-xl bg-[#F4F9FD] border border-slate-200 text-sm text-slate-900"
              />
              <input
                type="text"
                placeholder={c.unitPh}
                value={itemForm.unit}
                onChange={(e) => setItemForm((s) => ({ ...s, unit: e.target.value }))}
                className="px-3 py-2.5 rounded-xl bg-[#F4F9FD] border border-slate-200 text-sm text-slate-900"
              />
              <input
                type="number"
                placeholder={c.stockPh}
                value={itemForm.stockQty}
                onChange={(e) => setItemForm((s) => ({ ...s, stockQty: e.target.value }))}
                className="px-3 py-2.5 rounded-xl bg-[#F4F9FD] border border-slate-200 text-sm text-slate-900"
              />
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                placeholder={c.barcodePh}
                value={itemForm.barcode}
                onChange={(e) => setItemForm((s) => ({ ...s, barcode: e.target.value }))}
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#F4F9FD] border border-slate-200 text-xs font-mono text-slate-900"
              />
              <button
                type="button"
                onClick={() => openScanner("fill")}
                className="px-3 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
              >
                <ScanLine size={14} /> {c.scan}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] font-bold text-slate-500 block mb-1">{c.expiryDate}</label>
                <input
                  type="date"
                  value={itemForm.expiryDate}
                  onChange={(e) => setItemForm((s) => ({ ...s, expiryDate: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-[#F4F9FD] border border-slate-200 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-500 block mb-1">{c.alertWindow}</label>
                <select
                  value={itemForm.expiryAlertDays}
                  onChange={(e) => setItemForm((s) => ({ ...s, expiryAlertDays: Number(e.target.value) }))}
                  className="w-full px-3 py-2 rounded-xl bg-[#F4F9FD] border border-slate-200 text-xs text-slate-900"
                >
                  <option value={15}>{c.daysBefore.replace("{n}", 15)}</option>
                  <option value={30}>{c.daysBefore.replace("{n}", 30)}</option>
                  <option value={60}>{c.daysBefore.replace("{n}", 60)}</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder={c.batchPh}
                value={itemForm.batchNo}
                onChange={(e) => setItemForm((s) => ({ ...s, batchNo: e.target.value }))}
                className="px-3 py-2 rounded-xl bg-[#F4F9FD] border border-slate-200 text-xs text-slate-900"
              />
              <input
                type="text"
                placeholder={c.categoryPh}
                value={itemForm.category}
                onChange={(e) => setItemForm((s) => ({ ...s, category: e.target.value }))}
                className="px-3 py-2 rounded-xl bg-[#F4F9FD] border border-slate-200 text-xs text-slate-900"
              />
            </div>

            <button type="submit" className="w-full py-3 rounded-xl bg-[#1579E6] hover:bg-[#0D3E7C] text-white text-xs font-bold cursor-pointer">
              {editingId ? c.updateItem : c.saveItem}
            </button>
          </form>
        </div>
      )}

      {/* Add Daily Plan Modal */}
      {showAddSub && (
        <div
          onClick={() => setShowAddSub(false)}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateSub}
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">{c.startSubTitle}</h3>
              <button type="button" onClick={() => setShowAddSub(false)} className="p-1 text-slate-400 cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <select
              value={newSub.customerId}
              onChange={(e) => setNewSub((s) => ({ ...s, customerId: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F9FD] border border-slate-200 text-sm text-slate-900"
            >
              {customers.map((cu) => (
                <option key={cu._id} value={cu._id}>
                  {cu.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              placeholder={c.subItemPh}
              value={newSub.itemName}
              onChange={(e) => setNewSub((s) => ({ ...s, itemName: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F9FD] border border-slate-200 text-sm text-slate-900"
            />
            <input
              type="number"
              required
              placeholder={c.dailyRatePh}
              value={newSub.dailyRate}
              onChange={(e) => setNewSub((s) => ({ ...s, dailyRate: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F9FD] border border-slate-200 text-sm text-slate-900"
            />
            <button type="submit" className="w-full py-3 rounded-xl bg-[#1579E6] hover:bg-[#0D3E7C] text-white text-xs font-bold cursor-pointer">
              {c.startCardBtn}
            </button>
          </form>
        </div>
      )}

      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={handleBarcodeDetected}
        title={scannerPurpose === "fill" ? c.scanFillTitle : c.scanBillTitle}
      />
    </div>
  );
}
