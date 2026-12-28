"use client";
import Image from "next/image";
import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import { ChevronRight, ChevronDown, Globe, Phone, Store, Check, AlertCircle } from "lucide-react";
import {
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  GoogleAuthProvider,
  RecaptchaVerifier,
  signInWithPhoneNumber,
} from "firebase/auth";
import { getFirebaseAuth, isDemoAuthAllowed } from "@/lib/firebase";
import { getFirebaseAuthErrorMessage, isIframeContext, shouldFallbackToRedirect } from "@/lib/authErrors";
import { useAuth } from "@/context/AuthContext";
import { apiClient } from "@/lib/apiClient";
import HeroGraphic from "@/components/HeroGraphic";
import ShopCategoryPicker from "@/components/ShopCategoryPicker";
import { SUPPORTED_LANGUAGES, normalizeLangCode } from "@/lib/languages";
import { getLegacyBusinessType, resolveInitialCategory } from "@/lib/shopCategories";

const ONBOARD_COPY = {
  en: {
    brandName: "Srutik",
    tagline: "Speak to Record Your Shop Ledger",
    subtitle: "Simple credit khata, daily cash & WhatsApp reminders in 12 Indian languages.",
    openingKhata: "Opening your shop khata...",
    language: "Language",
    loginPhone: "Login with Mobile Number",
    continueGoogle: "Continue with Google",
    waking: "Waking up server...",
    signingIn: "Signing in...",
    connectingNote: "Connecting to server (first request after idle may take a few seconds)...",
    enterMobileTitle: "Enter Mobile Number",
    enterMobileSub: "We will send a 6-digit code to open your shop khata.",
    testNoteTitle: "Testing Note:",
    testNoteBody: "Mobile number OTP login is currently for testing purpose only. Live SMS OTP is coming soon.",
    testNumsLabel: "Firebase test numbers (click to fill):",
    otpLabel: "OTP",
    sending: "Sending...",
    sendOtp: "Send OTP",
    enterOtpTitle: "Enter 6-Digit OTP",
    sentTo: "Sent to",
    edit: "Edit",
    testOtpFor: "Test OTP for",
    fillOtp: "Fill OTP",
    resendIn: "Resend OTP in",
    secSuffix: "s",
    resendCode: "Resend Code",
    verifying: "Verifying...",
    verifyOpen: "Verify & Open Shop",
    mobileVerified: "Mobile Verified",
    googleVerified: "Google Verified",
    setupTitle: "Set Up Your Shop",
    setupSub: "Pick your language so Srutik AI talks and writes in your local style.",
    yourName: "Your Name",
    yourNamePh: "e.g. Ramesh Gupta",
    mobileNumber: "Mobile Number",
    shopName: "Shop Name",
    shopNamePh: "e.g. Gupta Kirana Store",
    shopType: "Shop Type",
    shopTypes: { Kirana: "Kirana", Medical: "Medical", "Tea / Hotel": "Tea / Hotel", Garments: "Garments", Dairy: "Dairy", Other: "Other" },
    shopLanguage: "Shop Language",
    openMyKhata: "Open My Shop Khata",
    termsPrefix: "By logging in, you agree to our",
    termsLink: "Terms",
    andWord: "and",
    privacyLink: "Privacy Policy",
    goBackAria: "Go Back",
    errDemoGoogle: "Use Instant Demo Store or demo mobile login below.",
    errGoogleMissing: "Google sign-in is not configured yet. Please contact support.",
    errGoogleCancelled: "Google sign-in was cancelled.",
    errLoginFailed: "Login failed:",
    errRetry: "Please try again.",
    errDemoOtp: "Firebase sign-in is not configured in this environment. Use demo mode to explore.",
    errOtpMissing: "Mobile OTP authentication is not configured yet. Please contact support.",
    errSendOtp: "Could not send OTP:",
    errOtpExpired: "OTP session expired. Please request a new OTP.",
    errInvalidOtp: "Invalid OTP code. Please check and try again.",
    errTooMany: "Too many attempts. Please wait a minute and try again.",
    errResendOtp: "Could not resend OTP:",
    errValidPhone: "Please enter a valid 10-digit mobile number.",
    errSaveShop: "Could not save shop details:",
    defaultOwner: "Shop Owner",
  },
  hi: {
    brandName: "श्रुतिक",
    tagline: "बोलकर रखें अपनी दुकान का हिसाब",
    subtitle: "आसान उधार खाता, दैनिक गल्ला और 12 भारतीय भाषाओं में व्हाट्सएप रिमाइंडर।",
    openingKhata: "आपकी दुकान का खाता खुल रहा है...",
    language: "भाषा",
    loginPhone: "मोबाइल नंबर से लॉगिन करें",
    continueGoogle: "गूगल से आगे बढ़ें",
    waking: "सर्वर शुरू हो रहा है...",
    signingIn: "साइन इन हो रहा है...",
    connectingNote: "सर्वर से जुड़ रहा है (पहले अनुरोध में कुछ सेकंड लग सकते हैं)...",
    enterMobileTitle: "मोबाइल नंबर दर्ज करें",
    enterMobileSub: "आपकी दुकान का खाता खोलने के लिए हम 6 अंकों का कोड भेजेंगे।",
    testNoteTitle: "परीक्षण सूचना:",
    testNoteBody: "मोबाइल नंबर ओटीपी लॉगिन अभी केवल परीक्षण के लिए है। लाइव एसएमएस ओटीपी जल्द आ रहा है।",
    testNumsLabel: "फायरबेस टेस्ट नंबर (भरने के लिए क्लिक करें):",
    otpLabel: "ओटीपी",
    sending: "भेजा जा रहा है...",
    sendOtp: "ओटीपी भेजें",
    enterOtpTitle: "6 अंकों का ओटीपी दर्ज करें",
    sentTo: "भेजा गया:",
    edit: "बदलें",
    testOtpFor: "टेस्ट ओटीपी",
    fillOtp: "ओटीपी भरें",
    resendIn: "ओटीपी फिर भेजें",
    secSuffix: "से",
    resendCode: "कोड फिर भेजें",
    verifying: "जांच हो रही है...",
    verifyOpen: "सत्यापित करें और दुकान खोलें",
    mobileVerified: "मोबाइल सत्यापित",
    googleVerified: "गूगल सत्यापित",
    setupTitle: "अपनी दुकान सेट करें",
    setupSub: "अपनी भाषा चुनें ताकि श्रुतिक AI आपकी स्थानीय शैली में बात करे और लिखे।",
    yourName: "आपका नाम",
    yourNamePh: "जैसे रमेश गुप्ता",
    mobileNumber: "मोबाइल नंबर",
    shopName: "दुकान का नाम",
    shopNamePh: "जैसे गुप्ता किराना स्टोर",
    shopType: "दुकान का प्रकार",
    shopTypes: { Kirana: "किराना", Medical: "मेडिकल", "Tea / Hotel": "चाय / होटल", Garments: "कपड़े", Dairy: "डेयरी", Other: "अन्य" },
    shopLanguage: "दुकान की भाषा",
    openMyKhata: "मेरी दुकान का खाता खोलें",
    termsPrefix: "लॉगिन करके आप हमारी",
    termsLink: "शर्तों",
    andWord: "और",
    privacyLink: "गोपनीयता नीति",
    goBackAria: "वापस जाएँ",
    errDemoGoogle: "नीचे डेमो मोबाइल लॉगिन का उपयोग करें।",
    errGoogleMissing: "गूगल साइन-इन अभी सेट नहीं है। कृपया सहायता से संपर्क करें।",
    errGoogleCancelled: "गूगल साइन-इन रद्द कर दिया गया।",
    errLoginFailed: "लॉगिन विफल रहा:",
    errRetry: "कृपया फिर प्रयास करें।",
    errDemoOtp: "इस वातावरण में फायरबेस साइन-इन सेट नहीं है। डेमो मोड आज़माएँ।",
    errOtpMissing: "मोबाइल ओटीपी अभी सेट नहीं है। कृपया सहायता से संपर्क करें।",
    errSendOtp: "ओटीपी नहीं भेजा जा सका:",
    errOtpExpired: "ओटीपी सत्र समाप्त हो गया। कृपया नया ओटीपी मँगवाएँ।",
    errInvalidOtp: "गलत ओटीपी कोड। कृपया जांचकर फिर कोशिश करें।",
    errTooMany: "बहुत अधिक प्रयास। कृपया एक मिनट बाद फिर कोशिश करें।",
    errResendOtp: "ओटीपी फिर से नहीं भेजा जा सका:",
    errValidPhone: "कृपया सही 10 अंकों का मोबाइल नंबर दर्ज करें।",
    errSaveShop: "दुकान का विवरण सेव नहीं हो सका:",
    defaultOwner: "दुकान मालिक",
  },
  mr: {
    brandName: "श्रुतिक",
    tagline: "बोलून ठेवा दुकानाचा सर्व हिशोब",
    subtitle: "सोपे उधार खाते, रोजचा गल्ला आणि 12 भारतीय भाषांमध्ये व्हाट्सअ‍ॅप आठवण.",
    openingKhata: "तुमच्या दुकानाचे खाते उघडत आहे...",
    language: "भाषा",
    loginPhone: "मोबाईल नंबरने लॉगिन करा",
    continueGoogle: "गुगलसह पुढे जा",
    waking: "सर्व्हर सुरू होत आहे...",
    signingIn: "साइन इन होत आहे...",
    connectingNote: "सर्व्हरशी जोडले जात आहे (पहिल्या वेळी काही सेकंद लागू शकतात)...",
    enterMobileTitle: "मोबाईल नंबर टाका",
    enterMobileSub: "तुमच्या दुकानाचे खाते उघडण्यासाठी आम्ही 6 अंकी कोड पाठवू.",
    testNoteTitle: "चाचणी टीप:",
    testNoteBody: "मोबाईल नंबर ओटीपी लॉगिन सध्या केवळ चाचणीसाठी आहे. थेट एसएमएस ओटीपी लवकरच येत आहे.",
    testNumsLabel: "फायरबेस चाचणी नंबर (भरण्यासाठी क्लिक करा):",
    otpLabel: "ओटीपी",
    sending: "पाठवत आहे...",
    sendOtp: "ओटीपी पाठवा",
    enterOtpTitle: "6 अंकी ओटीपी टाका",
    sentTo: "पाठवले:",
    edit: "बदला",
    testOtpFor: "चाचणी ओटीपी",
    fillOtp: "ओटीपी भरा",
    resendIn: "ओटीपी पुन्हा पाठवा",
    secSuffix: "से",
    resendCode: "कोड पुन्हा पाठवा",
    verifying: "तपासत आहे...",
    verifyOpen: "पडताळणी करा आणि दुकान उघडा",
    mobileVerified: "मोबाईल सत्यापित",
    googleVerified: "गुगल सत्यापित",
    setupTitle: "तुमचे दुकान सेट करा",
    setupSub: "तुमची भाषा निवडा म्हणजे श्रुतिक AI तुमच्या स्थानिक शैलीत बोलेल आणि लिहील.",
    yourName: "तुमचे नाव",
    yourNamePh: "उदा. रमेश गुप्ता",
    mobileNumber: "मोबाईल नंबर",
    shopName: "दुकानाचे नाव",
    shopNamePh: "उदा. गुप्ता किराणा स्टोअर",
    shopType: "दुकानाचा प्रकार",
    shopTypes: { Kirana: "किराणा", Medical: "मेडिकल", "Tea / Hotel": "चहा / हॉटेल", Garments: "कपडे", Dairy: "डेअरी", Other: "इतर" },
    shopLanguage: "दुकानाची भाषा",
    openMyKhata: "माझ्या दुकानाचे खाते उघडा",
    termsPrefix: "लॉगिन करून तुम्ही आमच्या",
    termsLink: "अटी",
    andWord: "आणि",
    privacyLink: "गोपनीयता धोरणास",
    goBackAria: "मागे जा",
    errDemoGoogle: "खालील डेमो मोबाईल लॉगिन वापरा.",
    errGoogleMissing: "गुगल साइन-इन अद्याप सेट केलेले नाही.",
    errGoogleCancelled: "गुगल साइन-इन रद्द केले.",
    errLoginFailed: "लॉगिन अयशस्वी:",
    errRetry: "कृपया पुन्हा प्रयत्न करा.",
    errDemoOtp: "फायरबेस साइन-इन येथे सेट नाही. डेमो मोड वापरा.",
    errOtpMissing: "मोबाईल ओटीपी अद्याप सेट नाही.",
    errSendOtp: "ओटीपी पाठवता आला नाही:",
    errOtpExpired: "ओटीपी वेळ संपली. कृपया नवीन ओटीपी मागवा.",
    errInvalidOtp: "चुकीचा ओटीपी कोड. तपासून पुन्हा प्रयत्न करा.",
    errTooMany: "बरेच प्रयत्न झाले. एक मिनिटानंतर प्रयत्न करा.",
    errResendOtp: "ओटीपी पुन्हा पाठवता आला नाही:",
    errValidPhone: "कृपया वैध 10 अंकी मोबाईल नंबर टाका.",
    errSaveShop: "दुकानाची माहिती सेव्ह करता आली नाही:",
    defaultOwner: "दुकान मालक",
  },
  gu: {
    brandName: "શ્રુતિક",
    tagline: "બોલીને રાખો દુકાનનો બધો હિસાબ",
    subtitle: "સરળ ઉધાર ખાતું, દૈનિક ગલ્લો અને 12 ભારતીય ભાષાઓમાં WhatsApp રિમાઇન્ડર.",
    openingKhata: "તમારી દુકાનનું ખાતું ખૂલી રહ્યું છે...",
    language: "ભાષા",
    loginPhone: "મોબાઇલ નંબર વડે લોગિન કરો",
    continueGoogle: "ગૂગલ વડે આગળ વધો",
    waking: "સર્વર શરૂ થઈ રહ્યું છે...",
    signingIn: "સાઇન ઇન થઈ રહ્યું છે...",
    connectingNote: "સર્વર સાથે જોડાઈ રહ્યું છે (પ્રથમ વખત થોડી સેકન્ડ લાગી શકે છે)...",
    enterMobileTitle: "મોબાઇલ નંબર દાખલ કરો",
    enterMobileSub: "તમારી દુકાનનું ખાતું ખોલવા માટે અમે 6 અંકનો કોડ મોકલીશું.",
    testNoteTitle: "પરીક્ષણ નોંધ:",
    testNoteBody: "મોબાઇલ નંબર OTP લોગિન હાલ માત્ર પરીક્ષણ માટે છે. લાઇવ SMS OTP ટૂંક સમયમાં આવી રહ્યું છે.",
    testNumsLabel: "ફાયરબેઝ ટેસ્ટ નંબર (ભરવા માટે ક્લિક કરો):",
    otpLabel: "OTP",
    sending: "મોકલાઈ રહ્યું છે...",
    sendOtp: "OTP મોકલો",
    enterOtpTitle: "6 અંકનો OTP દાખલ કરો",
    sentTo: "મોકલ્યો:",
    edit: "બદલો",
    testOtpFor: "ટેસ્ટ OTP",
    fillOtp: "OTP ભરો",
    resendIn: "OTP ફરી મોકલો",
    secSuffix: "સે",
    resendCode: "કોડ ફરી મોકલો",
    verifying: "ચકાસી રહ્યું છે...",
    verifyOpen: "ચકાસો અને દુકાન ખોલો",
    mobileVerified: "મોબાઇલ ચકાસાયેલ",
    googleVerified: "ગૂગલ ચકાસાયેલ",
    setupTitle: "તમારી દુકાન સેટ કરો",
    setupSub: "તમારી ભાષા પસંદ કરો જેથી શ્રુતિક AI તમારી સ્થાનિક શૈલીમાં વાત કરે અને લખે.",
    yourName: "તમારું નામ",
    yourNamePh: "દા.ત. રમેશ ગુપ્તા",
    mobileNumber: "મોબાઇલ નંબર",
    shopName: "દુકાનનું નામ",
    shopNamePh: "દા.ત. ગુપ્તા કિરાણા સ્ટોર",
    shopType: "દુકાનનો પ્રકાર",
    shopTypes: { Kirana: "કિરાણા", Medical: "મેડિકલ", "Tea / Hotel": "ચા / હોટલ", Garments: "કપડાં", Dairy: "ડેરી", Other: "અન્ય" },
    shopLanguage: "દુકાનની ભાષા",
    openMyKhata: "મારી દુકાનનું ખાતું ખોલો",
    termsPrefix: "લોગિન કરીને તમે અમારી",
    termsLink: "શરતો",
    andWord: "અને",
    privacyLink: "ગોપનીયતા નીતિ",
    goBackAria: "પાછા જાઓ",
    errDemoGoogle: "નીચે ડેમો મોબાઇલ લોગિનનો ઉપયોગ કરો.",
    errGoogleMissing: "ગૂગલ સાઇન-ઇન હજુ સેટ કરેલ નથી.",
    errGoogleCancelled: "ગૂગલ સાઇન-ઇન રદ કરવામાં આવ્યું.",
    errLoginFailed: "લોગિન નિષ્ફળ:",
    errRetry: "કૃપા કરીને ફરી પ્રયાસ કરો.",
    errDemoOtp: "ફાયરબેઝ સાઇન-ઇન સેટ નથી. ડેમો મોડ વાપરો.",
    errOtpMissing: "મોબાઇલ OTP હજુ સેટ નથી.",
    errSendOtp: "OTP મોકલી શકાયો નહીં:",
    errOtpExpired: "OTP સત્ર સમાપ્ત થયું. નવો OTP મંગાવો.",
    errInvalidOtp: "ખોટો OTP કોડ. તપાસીને ફરી પ્રયાસ કરો.",
    errTooMany: "ઘણા પ્રયાસો થયા. એક મિનિટ પછી ફરી પ્રયાસ કરો.",
    errResendOtp: "OTP ફરી મોકલી શકાયો નહીં:",
    errValidPhone: "કૃપા કરીને માન્ય 10 અંકનો મોબાઇલ નંબર દાખલ કરો.",
    errSaveShop: "દુકાનની વિગતો સાચવી શકાઈ નહીં:",
    defaultOwner: "દુકાન માલિક",
  },
  bn: {
    brandName: "শ্রুতিক",
    tagline: "বলে রাখুন দোকানের সব হিসাব",
    subtitle: "সহজ বাকি খাতা, দৈনিক ক্যাশবাক্স ও ১২টি ভারতীয় ভাষায় WhatsApp রিমাইন্ডার।",
    openingKhata: "আপনার দোকানের খাতা খুলছে...",
    language: "ভাষা",
    loginPhone: "মোবাইল নম্বর দিয়ে লগইন করুন",
    continueGoogle: "গুগল দিয়ে এগিয়ে যান",
    waking: "সার্ভার চালু হচ্ছে...",
    signingIn: "সাইন ইন হচ্ছে...",
    connectingNote: "সার্ভারের সাথে সংযোগ হচ্ছে (প্রথমবারে কয়েক সেকেন্ড লাগতে পারে)...",
    enterMobileTitle: "মোবাইল নম্বর লিখুন",
    enterMobileSub: "আপনার দোকানের খাতা খুলতে আমরা ৬ সংখ্যার কোড পাঠাব।",
    testNoteTitle: "পরীক্ষামূলক তথ্য:",
    testNoteBody: "মোবাইল নম্বর OTP লগইন এখন কেবল পরীক্ষার জন্য। লাইভ SMS OTP শীঘ্রই আসছে।",
    testNumsLabel: "ফায়ারবেস টেস্ট নম্বর (ভরতে ক্লিক করুন):",
    otpLabel: "OTP",
    sending: "পাঠানো হচ্ছে...",
    sendOtp: "OTP পাঠান",
    enterOtpTitle: "৬ সংখ্যার OTP লিখুন",
    sentTo: "পাঠানো হয়েছে:",
    edit: "বদলান",
    testOtpFor: "টেস্ট OTP",
    fillOtp: "OTP ভরুন",
    resendIn: "OTP আবার পাঠান",
    secSuffix: "সে",
    resendCode: "কোড আবার পাঠান",
    verifying: "যাচাই হচ্ছে...",
    verifyOpen: "যাচাই করে দোকান খুলুন",
    mobileVerified: "মোবাইল যাচাইকৃত",
    googleVerified: "গুগল যাচাইকৃত",
    setupTitle: "আপনার দোকান সেট করুন",
    setupSub: "আপনার ভাষা বেছে নিন যাতে শ্রুতিক AI আপনার ভাষায় কথা বলে ও লেখে।",
    yourName: "আপনার নাম",
    yourNamePh: "যেমন রমেশ গুপ্তা",
    mobileNumber: "মোবাইল নম্বর",
    shopName: "দোকানের নাম",
    shopNamePh: "যেমন গুপ্তা কিরানা স্টোর",
    shopType: "দোকানের ধরন",
    shopTypes: { Kirana: "মুদিখানা", Medical: "মেডিকেল", "Tea / Hotel": "চা / হোটেল", Garments: "পোশাক", Dairy: "ডেয়ারি", Other: "অন্যান্য" },
    shopLanguage: "দোকানের ভাষা",
    openMyKhata: "আমার দোকানের খাতা খুলুন",
    termsPrefix: "লগইন করে আপনি আমাদের",
    termsLink: "শর্তাবলী",
    andWord: "এবং",
    privacyLink: "গোপনীয়তা নীতি",
    goBackAria: "পিছনে যান",
    errDemoGoogle: "নিচে ডেমো মোবাইল লগইন ব্যবহার করুন।",
    errGoogleMissing: "গুগল সাইন-ইন এখনও সেটআপ করা হয়নি।",
    errGoogleCancelled: "গুগল সাইন-ইন বাতিল হয়েছে।",
    errLoginFailed: "লগইন ব্যর্থ:",
    errRetry: "অনুগ্রহ করে আবার চেষ্টা করুন।",
    errDemoOtp: "এখানে ফায়ারবেস সেটআপ নেই। ডেমো মোড ব্যবহার করুন।",
    errOtpMissing: "মোবাইল OTP এখনও সেটআপ হয়নি।",
    errSendOtp: "OTP পাঠানো যায়নি:",
    errOtpExpired: "OTP সময় শেষ হয়েছে। নতুন OTP নিন।",
    errInvalidOtp: "ভুল OTP কোড। যাচাই করে আবার চেষ্টা করুন।",
    errTooMany: "অনেকবার চেষ্টা হয়েছে। এক মিনিট পর আবার চেষ্টা করুন।",
    errResendOtp: "OTP আবার পাঠানো যায়নি:",
    errValidPhone: "দয়া করে সঠিক ১০ সংখ্যার মোবাইল নম্বর দিন।",
    errSaveShop: "দোকানের তথ্য সেভ করা যায়নি:",
    defaultOwner: "দোকান মালিক",
  },
  te: {
    brandName: "శ్రుతిక్",
    tagline: "మాట్లాడి మీ దుకాణం ఖాతా రాయండి",
    subtitle: "సులభ అప్పు ఖాతా, రోజువారీ గల్లా & 12 భారతీయ భాషల్లో WhatsApp రిమైండర్లు.",
    openingKhata: "మీ దుకాణం ఖాతా తెరుచుకుంటోంది...",
    language: "భాష",
    loginPhone: "మొబైల్ నంబర్‌తో లాగిన్ అవ్వండి",
    continueGoogle: "గూగుల్‌తో కొనసాగండి",
    waking: "సర్వర్ ప్రారంభమవుతోంది...",
    signingIn: "సైన్ ఇన్ అవుతోంది...",
    connectingNote: "సర్వర్‌కు కనెక్ట్ అవుతోంది (మొదటిసారి కొన్ని సెకన్లు పట్టవచ్చు)...",
    enterMobileTitle: "మొబైల్ నంబర్ నమోదు చేయండి",
    enterMobileSub: "మీ దుకాణం ఖాతా తెరవడానికి 6 అంకెల కోడ్ పంపుతాము.",
    testNoteTitle: "పరీక్ష గమనిక:",
    testNoteBody: "మొబైల్ నంబర్ OTP లాగిన్ ప్రస్తుతం పరీక్ష కోసం మాత్రమే. లైవ్ SMS OTP త్వరలో వస్తోంది.",
    testNumsLabel: "ఫైర్‌బేస్ టెస్ట్ నంబర్లు (నింపడానికి నొక్కండి):",
    otpLabel: "OTP",
    sending: "పంపుతోంది...",
    sendOtp: "OTP పంపండి",
    enterOtpTitle: "6 అంకెల OTP నమోదు చేయండి",
    sentTo: "పంపినది:",
    edit: "మార్చు",
    testOtpFor: "టెస్ట్ OTP",
    fillOtp: "OTP నింపండి",
    resendIn: "OTP మళ్లీ పంపండి",
    secSuffix: "సె",
    resendCode: "కోడ్ మళ్లీ పంపండి",
    verifying: "తనిఖీ చేస్తోంది...",
    verifyOpen: "నిర్ధారించి దుకాణం తెరవండి",
    mobileVerified: "మొబైల్ నిర్ధారించబడింది",
    googleVerified: "గూగుల్ నిర్ధారించబడింది",
    setupTitle: "మీ దుకాణాన్ని సెట్ చేయండి",
    setupSub: "శ్రుతిక్ AI మీ స్థానిక భాషలో మాట్లాడటానికి మీ భాషను ఎంచుకోండి.",
    yourName: "మీ పేరు",
    yourNamePh: "ఉదా. రమేష్ గుప్తా",
    mobileNumber: "మొబైల్ నంబర్",
    shopName: "దుకాణం పేరు",
    shopNamePh: "ఉదా. గుప్తా కిరాణా స్టోర్",
    shopType: "దుకాణం రకం",
    shopTypes: { Kirana: "కిరాణా", Medical: "మెడికల్", "Tea / Hotel": "టీ / హోటల్", Garments: "బట్టలు", Dairy: "డెయిరీ", Other: "ఇతర" },
    shopLanguage: "దుకాణం భాష",
    openMyKhata: "నా దుకాణం ఖాతా తెరవండి",
    termsPrefix: "లాగిన్ చేయడం ద్వారా మీరు మా",
    termsLink: "నిబంధనలు",
    andWord: "మరియు",
    privacyLink: "గోప్యతా విధానానికి",
    goBackAria: "వెనక్కి వెళ్ళు",
    errDemoGoogle: "క్రింద ఉన్న డెమో మొబైల్ లాగిన్ ఉపయోగించండి.",
    errGoogleMissing: "గూగుల్ సైన్-ఇన్ ఇంకా సెట్ చేయలేదు.",
    errGoogleCancelled: "గూగుల్ సైన్-ఇన్ రద్దు చేయబడింది.",
    errLoginFailed: "లాగిన్ విఫలమైంది:",
    errRetry: "దయచేసి మళ్లీ ప్రయత్నించండి.",
    errDemoOtp: "ఫైర్‌బేస్ సైన్-ఇన్ సెట్ చేయలేదు. డెమో మోడ్ ఉపయోగించండి.",
    errOtpMissing: "మొబైల్ OTP ఇంకా సెట్ చేయలేదు.",
    errSendOtp: "OTP పంపలేకపోయాము:",
    errOtpExpired: "OTP గడువు ముగిసింది. కొత్త OTP పొందండి.",
    errInvalidOtp: "తప్పు OTP కోడ్. తనిఖీ చేసి మళ్లీ ప్రయత్నించండి.",
    errTooMany: "చాలా ప్రయత్నాలు జరిగాయి. ఒక్క నిమిషం తర్వాత ప్రయత్నించండి.",
    errResendOtp: "OTP మళ్లీ పంపలేకపోయాము:",
    errValidPhone: "సరైన 10 అంకెల మొబైల్ నంబర్ నమోదు చేయండి.",
    errSaveShop: "దుకాణం వివరాలు సేవ్ చేయలేకపోయాము:",
    defaultOwner: "దుకాణం యజమాని",
  },
  ta: {
    brandName: "ஸ்ருதிக்",
    tagline: "பேசி உங்கள் கடைக் கணக்கை எழுதுங்கள்",
    subtitle: "எளிய கடன் கணக்கு, தினசரி பணப்பெட்டி & 12 இந்திய மொழிகளில் WhatsApp நினைவூட்டல்கள்.",
    openingKhata: "உங்கள் கடைக் கணக்கு திறக்கிறது...",
    language: "மொழி",
    loginPhone: "மொபைல் எண்ணுடன் உள்நுழையவும்",
    continueGoogle: "கூகுள் மூலம் தொடரவும்",
    waking: "சர்வர் தொடங்குகிறது...",
    signingIn: "உள்நுழைகிறது...",
    connectingNote: "சர்வருடன் இணைகிறது (முதல் முறை சில வினாடிகள் ஆகலாம்)...",
    enterMobileTitle: "மொபைல் எண்ணை உள்ளிடவும்",
    enterMobileSub: "உங்கள் கடைக் கணக்கைத் திறக்க 6 இலக்க குறியீட்டை அனுப்புவோம்.",
    testNoteTitle: "சோதனைக் குறிப்பு:",
    testNoteBody: "மொபைல் எண் OTP உள்நுழைவு தற்போது சோதனைக்கு மட்டுமே. நேரடி SMS OTP விரைவில் வருகிறது.",
    testNumsLabel: "ஃபயர்பேஸ் சோதனை எண்கள் (நிரப்பத் தட்டவும்):",
    otpLabel: "OTP",
    sending: "அனுப்புகிறது...",
    sendOtp: "OTP அனுப்பு",
    enterOtpTitle: "6 இலக்க OTP-ஐ உள்ளிடவும்",
    sentTo: "அனுப்பப்பட்டது:",
    edit: "திருத்து",
    testOtpFor: "சோதனை OTP",
    fillOtp: "OTP நிரப்பு",
    resendIn: "மீண்டும் OTP அனுப்ப",
    secSuffix: "வி",
    resendCode: "குறியீட்டை மீண்டும் அனுப்பு",
    verifying: "சரிபார்க்கிறது...",
    verifyOpen: "சரிபார்த்து கடையைத் திற",
    mobileVerified: "மொபைல் சரிபார்க்கப்பட்டது",
    googleVerified: "கூகுள் சரிபார்க்கப்பட்டது",
    setupTitle: "உங்கள் கடையை அமைக்கவும்",
    setupSub: "ஸ்ருதிக் AI உங்கள் மொழியில் பேசவும் எழுதவும் உங்கள் மொழியைத் தேர்ந்தெடுக்கவும்.",
    yourName: "உங்கள் பெயர்",
    yourNamePh: "எ.கா. ரமேஷ் குப்தா",
    mobileNumber: "மொபைல் எண்",
    shopName: "கடை பெயர்",
    shopNamePh: "எ.கா. குப்தா மளிகை கடை",
    shopType: "கடை வகை",
    shopTypes: { Kirana: "மளிகை", Medical: "மெடிக்கல்", "Tea / Hotel": "தேநீர் / உணவகம்", Garments: "ஆடைகள்", Dairy: "பால்", Other: "மற்றவை" },
    shopLanguage: "கடை மொழி",
    openMyKhata: "என் கடைக் கணக்கைத் திற",
    termsPrefix: "உள்நுழைவதன் மூலம் எங்கள்",
    termsLink: "விதிமுறைகள்",
    andWord: "மற்றும்",
    privacyLink: "தனியுரிமைக் கொள்கையை",
    goBackAria: "பின்செல்",
    errDemoGoogle: "கீழே உள்ள டெமோ மொபைல் உள்நுழைவைப் பயன்படுத்தவும்.",
    errGoogleMissing: "கூகுள் உள்நுழைவு இன்னும் அமைக்கப்படவில்லை.",
    errGoogleCancelled: "கூகுள் உள்நுழைவு ரத்து செய்யப்பட்டது.",
    errLoginFailed: "உள்நுழைவு தோல்வி:",
    errRetry: "மீண்டும் முயற்சிக்கவும்.",
    errDemoOtp: "ஃபயர்பேஸ் உள்நுழைவு அமைக்கப்படவில்லை. டெமோ பயன்முறையைப் பயன்படுத்தவும்.",
    errOtpMissing: "மொபைல் OTP இன்னும் அமைக்கப்படவில்லை.",
    errSendOtp: "OTP அனுப்ப முடியவில்லை:",
    errOtpExpired: "OTP நேரம் முடிந்தது. புதிய OTP கேட்கவும்.",
    errInvalidOtp: "தவறான OTP குறியீடு. சரிபார்த்து மீண்டும் முயற்சிக்கவும்.",
    errTooMany: "அதிக முயற்சிகள். ஒரு நிமிடம் கழித்து முயற்சிக்கவும்.",
    errResendOtp: "OTP மீண்டும் அனுப்ப முடியவில்லை:",
    errValidPhone: "சரியான 10 இலக்க மொபைல் எண்ணை உள்ளிடவும்.",
    errSaveShop: "கடை விவரங்களைச் சேமிக்க முடியவில்லை:",
    defaultOwner: "கடை உரிமையாளர்",
  },
  kn: {
    brandName: "ಶ್ರುತಿಕ್",
    tagline: "ಮಾತನಾಡಿ ನಿಮ್ಮ ಅಂಗಡಿ ಲೆಕ್ಕ ಬರೆಯಿರಿ",
    subtitle: "ಸುಲಭ ಸಾಲ ಖಾತೆ, ದೈನಂದಿನ ಗಲ್ಲಾ & 12 ಭಾರತೀಯ ಭಾಷೆಗಳಲ್ಲಿ WhatsApp ನೆನಪುಗಳು.",
    openingKhata: "ನಿಮ್ಮ ಅಂಗಡಿ ಖಾತೆ ತೆರೆಯಲಾಗುತ್ತಿದೆ...",
    language: "ಭಾಷೆ",
    loginPhone: "ಮೊಬೈಲ್ ಸಂಖ್ಯೆಯಿಂದ ಲಾಗಿನ್ ಮಾಡಿ",
    continueGoogle: "ಗೂಗಲ್ ಮೂಲಕ ಮುಂದುವರಿಸಿ",
    waking: "ಸರ್ವರ್ ಪ್ರಾರಂಭವಾಗುತ್ತಿದೆ...",
    signingIn: "ಸೈನ್ ಇನ್ ಆಗುತ್ತಿದೆ...",
    connectingNote: "ಸರ್ವರ್‌ಗೆ ಸಂಪರ್ಕಿಸುತ್ತಿದೆ (ಮೊದಲ ಬಾರಿ ಕೆಲವು ಸೆಕೆಂಡುಗಳು ಬೇಕಾಗಬಹುದು)...",
    enterMobileTitle: "ಮೊಬೈಲ್ ಸಂಖ್ಯೆ ನಮೂದಿಸಿ",
    enterMobileSub: "ನಿಮ್ಮ ಅಂಗಡಿ ಖಾತೆ ತೆರೆಯಲು 6 ಅಂಕಿಗಳ ಕೋಡ್ ಕಳುಹಿಸುತ್ತೇವೆ.",
    testNoteTitle: "ಪರೀಕ್ಷಾ ಸೂಚನೆ:",
    testNoteBody: "ಮೊಬೈಲ್ OTP ಲಾಗಿನ್ ಸದ್ಯ ಪರೀಕ್ಷೆಗಾಗಿ ಮಾತ್ರ. ಲೈವ್ SMS OTP ಶೀಘ್ರದಲ್ಲೇ ಬರಲಿದೆ.",
    testNumsLabel: "ಫೈರ್‌ಬೇಸ್ ಪರೀಕ್ಷಾ ಸಂಖ್ಯೆಗಳು (ತುಂಬಲು ಕ್ಲಿಕ್ ಮಾಡಿ):",
    otpLabel: "OTP",
    sending: "ಕಳುಹಿಸಲಾಗುತ್ತಿದೆ...",
    sendOtp: "OTP ಕಳುಹಿಸಿ",
    enterOtpTitle: "6 ಅಂಕಿಗಳ OTP ನಮೂದಿಸಿ",
    sentTo: "ಕಳುಹಿಸಲಾಗಿದೆ:",
    edit: "ಬದಲಿಸಿ",
    testOtpFor: "ಪರೀಕ್ಷಾ OTP",
    fillOtp: "OTP ತುಂಬಿರಿ",
    resendIn: "OTP ಮತ್ತೆ ಕಳುಹಿಸಿ",
    secSuffix: "ಸೆ",
    resendCode: "ಕೋಡ್ ಮತ್ತೆ ಕಳುಹಿಸಿ",
    verifying: "ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ...",
    verifyOpen: "ಪರಿಶೀಲಿಸಿ ಅಂಗಡಿ ತೆರೆಯಿರಿ",
    mobileVerified: "ಮೊಬೈಲ್ ದೃಢೀಕರಿಸಲಾಗಿದೆ",
    googleVerified: "ಗೂಗಲ್ ದೃಢೀಕರಿಸಲಾಗಿದೆ",
    setupTitle: "ನಿಮ್ಮ ಅಂಗಡಿ ಸೆಟ್ ಮಾಡಿ",
    setupSub: "ಶ್ರುತಿಕ್ AI ನಿಮ್ಮ ಸ್ಥಳೀಯ ಶೈಲಿಯಲ್ಲಿ ಮಾತನಾಡಲು ನಿಮ್ಮ ಭಾಷೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ.",
    yourName: "ನಿಮ್ಮ ಹೆಸರು",
    yourNamePh: "ಉದಾ. ರಮೇಶ್ ಗುಪ್ತಾ",
    mobileNumber: "ಮೊಬೈಲ್ ಸಂಖ್ಯೆ",
    shopName: "ಅಂಗಡಿ ಹೆಸರು",
    shopNamePh: "ಉದಾ. ಗುಪ್ತಾ ಕಿರಾಣಿ ಸ್ಟೋರ್",
    shopType: "ಅಂಗಡಿ ಪ್ರಕಾರ",
    shopTypes: { Kirana: "ಕಿರಾಣಿ", Medical: "ಮೆಡಿಕಲ್", "Tea / Hotel": "ಟೀ / ಹೋಟೆಲ್", Garments: "ಬಟ್ಟೆ", Dairy: "ಡೈರಿ", Other: "ಇತರೆ" },
    shopLanguage: "ಅಂಗಡಿ ಭಾಷೆ",
    openMyKhata: "ನನ್ನ ಅಂಗಡಿ ಖಾತೆ ತೆರೆಯಿರಿ",
    termsPrefix: "ಲಾಗಿನ್ ಮಾಡುವ ಮೂಲಕ ನೀವು ನಮ್ಮ",
    termsLink: "ನಿಯಮಗಳು",
    andWord: "ಮತ್ತು",
    privacyLink: "ಗೌಪ್ಯತಾ ನೀತಿಗೆ",
    goBackAria: "ಹಿಂದೆ ಹೋಗಿ",
    errDemoGoogle: "ಕೆಳಗಿನ ಡೆಮೊ ಮೊಬೈಲ್ ಲಾಗಿನ್ ಬಳಸಿ.",
    errGoogleMissing: "ಗೂಗಲ್ ಸೈನ್-ಇನ್ ಇನ್ನೂ ಸೆಟ್ ಆಗಿಲ್ಲ.",
    errGoogleCancelled: "ಗೂಗಲ್ ಸೈನ್-ಇನ್ ರದ್ದುಗೊಳಿಸಲಾಗಿದೆ.",
    errLoginFailed: "ಲಾಗಿನ್ ವಿಫಲ:",
    errRetry: "ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
    errDemoOtp: "ಫೈರ್‌ಬೇಸ್ ಸೆಟ್ ಆಗಿಲ್ಲ. ಡೆಮೊ ಮೋಡ್ ಬಳಸಿ.",
    errOtpMissing: "ಮೊಬೈಲ್ OTP ಇನ್ನೂ ಸೆಟ್ ಆಗಿಲ್ಲ.",
    errSendOtp: "OTP ಕಳುಹಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ:",
    errOtpExpired: "OTP ಅವಧಿ ಮುಗಿದಿದೆ. ಹೊಸ OTP ಪಡೆಯಿರಿ.",
    errInvalidOtp: "ತಪ್ಪು OTP ಕೋಡ್. ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
    errTooMany: "ಹಲವು ಪ್ರಯತ್ನಗಳು. ಒಂದು ನಿಮಿಷದ ನಂತರ ಪ್ರಯತ್ನಿಸಿ.",
    errResendOtp: "OTP ಮತ್ತೆ ಕಳುಹಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ:",
    errValidPhone: "ಸರಿಯಾದ 10 ಅಂಕಿಗಳ ಮೊಬೈಲ್ ಸಂಖ್ಯೆ ನಮೂದಿಸಿ.",
    errSaveShop: "ಅಂಗಡಿ ವಿವರಗಳನ್ನು ಉಳಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ:",
    defaultOwner: "ಅಂಗಡಿ ಮಾಲೀಕರು",
  },
  pa: {
    brandName: "ਸ਼ਰੁਤਿਕ",
    tagline: "ਬੋਲ ਕੇ ਰੱਖੋ ਦੁਕਾਨ ਦਾ ਸਾਰਾ ਹਿਸਾਬ",
    subtitle: "ਆਸਾਨ ਉਧਾਰ ਖਾਤਾ, ਰੋਜ਼ਾਨਾ ਗੱਲਾ ਅਤੇ 12 ਭਾਰਤੀ ਭਾਸ਼ਾਵਾਂ ਵਿੱਚ WhatsApp ਰਿਮਾਈਂਡਰ।",
    openingKhata: "ਤੁਹਾਡੀ ਦੁਕਾਨ ਦਾ ਖਾਤਾ ਖੁੱਲ੍ਹ ਰਿਹਾ ਹੈ...",
    language: "ਭਾਸ਼ਾ",
    loginPhone: "ਮੋਬਾਈਲ ਨੰਬਰ ਨਾਲ ਲੌਗਿਨ ਕਰੋ",
    continueGoogle: "ਗੂਗਲ ਨਾਲ ਅੱਗੇ ਵਧੋ",
    waking: "ਸਰਵਰ ਸ਼ੁਰੂ ਹੋ ਰਿਹਾ ਹੈ...",
    signingIn: "ਸਾਈਨ ਇਨ ਹੋ ਰਿਹਾ ਹੈ...",
    connectingNote: "ਸਰਵਰ ਨਾਲ ਜੁੜ ਰਿਹਾ ਹੈ (ਪਹਿਲੀ ਵਾਰ ਕੁਝ ਸਕਿੰਟ ਲੱਗ ਸਕਦੇ ਹਨ)...",
    enterMobileTitle: "ਮੋਬਾਈਲ ਨੰਬਰ ਦਰਜ ਕਰੋ",
    enterMobileSub: "ਤੁਹਾਡੀ ਦੁਕਾਨ ਦਾ ਖਾਤਾ ਖੋਲ੍ਹਣ ਲਈ ਅਸੀਂ 6 ਅੰਕਾਂ ਦਾ ਕੋਡ ਭੇਜਾਂਗੇ।",
    testNoteTitle: "ਟੈਸਟ ਸੂਚਨਾ:",
    testNoteBody: "ਮੋਬਾਈਲ ਨੰਬਰ OTP ਲੌਗਿਨ ਹਾਲੇ ਸਿਰਫ਼ ਟੈਸਟਿੰਗ ਲਈ ਹੈ। ਲਾਈਵ SMS OTP ਜਲਦੀ ਆ ਰਿਹਾ ਹੈ।",
    testNumsLabel: "ਫਾਇਰਬੇਸ ਟੈਸਟ ਨੰਬਰ (ਭਰਨ ਲਈ ਕਲਿੱਕ ਕਰੋ):",
    otpLabel: "OTP",
    sending: "ਭੇਜਿਆ ਜਾ ਰਿਹਾ ਹੈ...",
    sendOtp: "OTP ਭੇਜੋ",
    enterOtpTitle: "6 ਅੰਕਾਂ ਦਾ OTP ਦਰਜ ਕਰੋ",
    sentTo: "ਭੇਜਿਆ ਗਿਆ:",
    edit: "ਬਦਲੋ",
    testOtpFor: "ਟੈਸਟ OTP",
    fillOtp: "OTP ਭਰੋ",
    resendIn: "OTP ਦੁਬਾਰਾ ਭੇਜੋ",
    secSuffix: "ਸੈ",
    resendCode: "ਕੋਡ ਦੁਬਾਰਾ ਭੇਜੋ",
    verifying: "ਜਾਂਚ ਹੋ ਰਹੀ ਹੈ...",
    verifyOpen: "ਪੁਸ਼ਟੀ ਕਰੋ ਅਤੇ ਦੁਕਾਨ ਖੋਲ੍ਹੋ",
    mobileVerified: "ਮੋਬਾਈਲ ਤਸਦੀਕਸ਼ੁਦਾ",
    googleVerified: "ਗੂਗਲ ਤਸਦੀਕਸ਼ੁਦਾ",
    setupTitle: "ਆਪਣੀ ਦੁਕਾਨ ਸੈੱਟ ਕਰੋ",
    setupSub: "ਆਪਣੀ ਭਾਸ਼ਾ ਚੁਣੋ ਤਾਂ ਜੋ ਸ਼ਰੁਤਿਕ AI ਤੁਹਾਡੇ ਅੰਦਾਜ਼ ਵਿੱਚ ਗੱਲ ਕਰੇ ਤੇ ਲਿਖੇ।",
    yourName: "ਤੁਹਾਡਾ ਨਾਮ",
    yourNamePh: "ਜਿਵੇਂ ਰਮੇਸ਼ ਗੁਪਤਾ",
    mobileNumber: "ਮੋਬਾਈਲ ਨੰਬਰ",
    shopName: "ਦੁਕਾਨ ਦਾ ਨਾਮ",
    shopNamePh: "ਜਿਵੇਂ ਗੁਪਤਾ ਕਿਰਾਨਾ ਸਟੋਰ",
    shopType: "ਦੁਕਾਨ ਦੀ ਕਿਸਮ",
    shopTypes: { Kirana: "ਕਿਰਾਨਾ", Medical: "ਮੈਡੀਕਲ", "Tea / Hotel": "ਚਾਹ / ਹੋਟਲ", Garments: "ਕੱਪੜੇ", Dairy: "ਡੇਅਰੀ", Other: "ਹੋਰ" },
    shopLanguage: "ਦੁਕਾਨ ਦੀ ਭਾਸ਼ਾ",
    openMyKhata: "ਮੇਰੀ ਦੁਕਾਨ ਦਾ ਖਾਤਾ ਖੋਲ੍ਹੋ",
    termsPrefix: "ਲੌਗਿਨ ਕਰਕੇ ਤੁਸੀਂ ਸਾਡੀਆਂ",
    termsLink: "ਸ਼ਰਤਾਂ",
    andWord: "ਅਤੇ",
    privacyLink: "ਗੋਪਨੀਯਤਾ ਨੀਤੀ",
    goBackAria: "ਵਾਪਸ ਜਾਓ",
    errDemoGoogle: "ਹੇਠਾਂ ਡੈਮੋ ਮੋਬਾਈਲ ਲੌਗਿਨ ਵਰਤੋ।",
    errGoogleMissing: "ਗੂਗਲ ਸਾਈਨ-ਇਨ ਹਾਲੇ ਸੈੱਟ ਨਹੀਂ ਹੈ।",
    errGoogleCancelled: "ਗੂਗਲ ਸਾਈਨ-ਇਨ ਰੱਦ ਕਰ ਦਿੱਤਾ ਗਿਆ।",
    errLoginFailed: "ਲੌਗਿਨ ਅਸਫਲ:",
    errRetry: "ਕਿਰਪਾ ਕਰਕੇ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।",
    errDemoOtp: "ਫਾਇਰਬੇਸ ਸੈੱਟ ਨਹੀਂ ਹੈ। ਡੈਮੋ ਮੋਡ ਵਰਤੋ।",
    errOtpMissing: "ਮੋਬਾਈਲ OTP ਹਾਲੇ ਸੈੱਟ ਨਹੀਂ ਹੈ।",
    errSendOtp: "OTP ਨਹੀਂ ਭੇਜਿਆ ਜਾ ਸਕਿਆ:",
    errOtpExpired: "OTP ਮਿਆਦ ਖ਼ਤਮ ਹੋ ਗਈ। ਨਵਾਂ OTP ਮੰਗਵਾਓ।",
    errInvalidOtp: "ਗਲਤ OTP ਕੋਡ। ਜਾਂਚ ਕੇ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।",
    errTooMany: "ਬਹੁਤ ਜ਼ਿਆਦਾ ਕੋਸ਼ਿਸ਼ਾਂ। ਇੱਕ ਮਿੰਟ ਬਾਅਦ ਕੋਸ਼ਿਸ਼ ਕਰੋ।",
    errResendOtp: "OTP ਦੁਬਾਰਾ ਨਹੀਂ ਭੇਜਿਆ ਜਾ ਸਕਿਆ:",
    errValidPhone: "ਕਿਰਪਾ ਕਰਕੇ ਸਹੀ 10 ਅੰਕਾਂ ਦਾ ਮੋਬਾਈਲ ਨੰਬਰ ਦਰਜ ਕਰੋ।",
    errSaveShop: "ਦੁਕਾਨ ਦੇ ਵੇਰਵੇ ਸੇਵ ਨਹੀਂ ਹੋ ਸਕੇ:",
    defaultOwner: "ਦੁਕਾਨ ਮਾਲਕ",
  },
  ml: {
    brandName: "ശ്രുതിക്",
    tagline: "സംസാരിച്ച് കടയുടെ കണക്ക് സൂക്ഷിക്കൂ",
    subtitle: "ലളിതമായ കടം ഖാത, പ്രതിദിന ഗല്ല & 12 ഇന്ത്യൻ ഭാഷകളിൽ WhatsApp ഓർമ്മപ്പെടുത്തലുകൾ.",
    openingKhata: "നിങ്ങളുടെ കടയുടെ ഖാത തുറക്കുന്നു...",
    language: "ഭാഷ",
    loginPhone: "മൊബൈൽ നമ്പർ വഴി ലോഗിൻ ചെയ്യുക",
    continueGoogle: "ഗൂഗിൾ വഴി തുടരുക",
    waking: "സെർവർ തുടങ്ങുന്നു...",
    signingIn: "സൈൻ ഇൻ ചെയ്യുന്നു...",
    connectingNote: "സെർവറുമായി ബന്ധിപ്പിക്കുന്നു (ആദ്യ തവണ കുറച്ച് സെക്കൻഡുകൾ എടുത്തേക്കാം)...",
    enterMobileTitle: "മൊബൈൽ നമ്പർ നൽകുക",
    enterMobileSub: "നിങ്ങളുടെ കടയുടെ ഖാത തുറക്കാൻ 6 അക്ക കോഡ് അയക്കും.",
    testNoteTitle: "പരീക്ഷണ കുറിപ്പ്:",
    testNoteBody: "മൊബൈൽ OTP ലോഗിൻ ഇപ്പോൾ പരീക്ഷണത്തിനായി മാത്രമാണ്. ലൈവ് SMS OTP ഉടൻ വരുന്നു.",
    testNumsLabel: "ഫയർബേസ് ടെസ്റ്റ് നമ്പറുകൾ (നിറയ്ക്കാൻ ക്ലിക്ക് ചെയ്യുക):",
    otpLabel: "OTP",
    sending: "അയയ്ക്കുന്നു...",
    sendOtp: "OTP അയയ്ക്കുക",
    enterOtpTitle: "6 അക്ക OTP നൽകുക",
    sentTo: "അയച്ചത്:",
    edit: "മാറ്റുക",
    testOtpFor: "ടെസ്റ്റ് OTP",
    fillOtp: "OTP നിറയ്ക്കുക",
    resendIn: "OTP വീണ്ടും അയയ്ക്കാൻ",
    secSuffix: "സെ",
    resendCode: "കോഡ് വീണ്ടും അയയ്ക്കുക",
    verifying: "പരിശോധിക്കുന്നു...",
    verifyOpen: "സ്ഥിരീകരിച്ച് കട തുറക്കുക",
    mobileVerified: "മൊബൈൽ സ്ഥിരീകരിച്ചു",
    googleVerified: "ഗൂഗിൾ സ്ഥിരീകരിച്ചു",
    setupTitle: "നിങ്ങളുടെ കട സജ്ജമാക്കുക",
    setupSub: "ശ്രുതിക് AI നിങ്ങളുടെ ശൈലിയിൽ സംസാരിക്കാൻ ഭാഷ തിരഞ്ഞെടുക്കുക.",
    yourName: "നിങ്ങളുടെ പേര്",
    yourNamePh: "ഉദാ. രമേശ് ഗുപ്ത",
    mobileNumber: "മൊബൈൽ നമ്പർ",
    shopName: "കടയുടെ പേര്",
    shopNamePh: "ഉദാ. ഗുപ്ത കിരാന സ്റ്റോർ",
    shopType: "കടയുടെ തരം",
    shopTypes: { Kirana: "പലചരക്ക്", Medical: "മെഡിക്കൽ", "Tea / Hotel": "ചായ / ഹോട്ടൽ", Garments: "വസ്ത്രം", Dairy: "ഡെയറി", Other: "മറ്റുള്ളവ" },
    shopLanguage: "കടയുടെ ഭാഷ",
    openMyKhata: "എന്റെ കടയുടെ ഖാത തുറക്കുക",
    termsPrefix: "ലോഗിൻ ചെയ്യുന്നതിലൂടെ ഞങ്ങളുടെ",
    termsLink: "നിബന്ധനകൾ",
    andWord: "കൂടാതെ",
    privacyLink: "സ്വകാര്യതാ നയം",
    goBackAria: "തിരികെ പോകുക",
    errDemoGoogle: "ചുവടെയുള്ള ഡെമോ മൊബൈൽ ലോഗിൻ ഉപയോഗിക്കുക.",
    errGoogleMissing: "ഗൂഗിൾ സൈൻ-ഇൻ സജ്ജീകരിച്ചിട്ടില്ല.",
    errGoogleCancelled: "ഗൂഗിൾ സൈൻ-ഇൻ റദ്ദാക്കി.",
    errLoginFailed: "ലോഗിൻ പരാജയപ്പെട്ടു:",
    errRetry: "ദയവായി വീണ്ടും ശ്രമിക്കുക.",
    errDemoOtp: "ഫയർബേസ് സജ്ജീകരിച്ചിട്ടില്ല. ഡെമോ മോഡ് ഉപയോഗിക്കുക.",
    errOtpMissing: "മൊബൈൽ OTP സജ്ജീകരിച്ചിട്ടില്ല.",
    errSendOtp: "OTP അയയ്ക്കാനായില്ല:",
    errOtpExpired: "OTP കാലഹരണപ്പെട്ടു. പുതിയ OTP നേടുക.",
    errInvalidOtp: "തെറ്റായ OTP കോഡ്. പരിശോധിച്ച് വീണ്ടും ശ്രമിക്കുക.",
    errTooMany: "കൂടുതൽ ശ്രമങ്ങൾ. ഒരു മിനിറ്റ് കഴിഞ്ഞ് ശ്രമിക്കുക.",
    errResendOtp: "OTP വീണ്ടും അയയ്ക്കാനായില്ല:",
    errValidPhone: "ദയവായി സാധുവായ 10 അക്ക മൊബൈൽ നമ്പർ നൽകുക.",
    errSaveShop: "കടയുടെ വിവരങ്ങൾ സേവ് ചെയ്യാനായില്ല:",
    defaultOwner: "കട ഉടമ",
  },
  bho: {
    brandName: "श्रुतिक",
    tagline: "बोल के राखीं अपना दोकान के हिसाब",
    subtitle: "आसान उधार खाता, रोजाना गल्ला अउरी 12 भारतीय भाषा में WhatsApp रिमाइंडर।",
    openingKhata: "राउर दोकान के खाता खुल रहल बा...",
    language: "भाषा",
    loginPhone: "मोबाइल नंबर से लॉगिन करीं",
    continueGoogle: "गूगल से आगे बढ़ीं",
    waking: "सर्वर चालू हो रहल बा...",
    signingIn: "साइन इन हो रहल बा...",
    connectingNote: "सर्वर से जुड़ रहल बा (पहिला बेर कुछ सेकंड लाग सकेला)...",
    enterMobileTitle: "मोबाइल नंबर डालीं",
    enterMobileSub: "राउर दोकान के खाता खोले खातिर हम 6 अंक के कोड भेजम।",
    testNoteTitle: "जांच सूचना:",
    testNoteBody: "मोबाइल नंबर OTP लॉगिन अभी खाली जांच खातिर बा। असली SMS OTP जल्द आवत बा।",
    testNumsLabel: "फायरबेस टेस्ट नंबर (भरे खातिर दबाईं):",
    otpLabel: "OTP",
    sending: "भेजा रहल बा...",
    sendOtp: "OTP भेजीं",
    enterOtpTitle: "6 अंक के OTP डालीं",
    sentTo: "भेजल गइल:",
    edit: "बदलीं",
    testOtpFor: "टेस्ट OTP",
    fillOtp: "OTP भरीं",
    resendIn: "OTP फिर भेजीं",
    secSuffix: "से",
    resendCode: "कोड फिर भेजीं",
    verifying: "जांच हो रहल बा...",
    verifyOpen: "जांच करीं अउरी दोकान खोलीं",
    mobileVerified: "मोबाइल सत्यापित",
    googleVerified: "गूगल सत्यापित",
    setupTitle: "अपना दोकान सेट करीं",
    setupSub: "अपना भाषा चुनीं जेहसे श्रुतिक AI राउर बोली में बात करे अउरी लिखे।",
    yourName: "राउर नाम",
    yourNamePh: "जइसे रमेश गुप्ता",
    mobileNumber: "मोबाइल नंबर",
    shopName: "दोकान के नाम",
    shopNamePh: "जइसे गुप्ता किराना स्टोर",
    shopType: "दोकान के प्रकार",
    shopTypes: { Kirana: "किराना", Medical: "मेडिकल", "Tea / Hotel": "चाय / होटल", Garments: "कपड़ा", Dairy: "डेयरी", Other: "अउरी" },
    shopLanguage: "दोकान के भाषा",
    openMyKhata: "हमार दोकान के खाता खोलीं",
    termsPrefix: "लॉगिन करके रउआ हमरा",
    termsLink: "नियम",
    andWord: "अउरी",
    privacyLink: "गोपनीयता नीति",
    goBackAria: "पाछे जाईं",
    errDemoGoogle: "नीचे डेमो मोबाइल लॉगिन इस्तेमाल करीं।",
    errGoogleMissing: "गूगल साइन-इन अभी सेट नइखे।",
    errGoogleCancelled: "गूगल साइन-इन रद्द कर दिहल गइल।",
    errLoginFailed: "लॉगिन फेल भइल:",
    errRetry: "फिर से कोशिश करीं।",
    errDemoOtp: "फायरबेस सेट नइखे। डेमो मोड इस्तेमाल करीं।",
    errOtpMissing: "मोबाइल OTP अभी सेट नइखे।",
    errSendOtp: "OTP ना भेजा पाइल:",
    errOtpExpired: "OTP समय खत्म हो गइल। नया OTP मंगाईं।",
    errInvalidOtp: "गलत OTP कोड। जांच के फिर से कोशिश करीं।",
    errTooMany: "बहुत बेसी कोशिश भइल। एक मिनट बाद कोशिश करीं।",
    errResendOtp: "OTP फिर से ना भेजा पाइल:",
    errValidPhone: "सही 10 अंक के मोबाइल नंबर डालीं।",
    errSaveShop: "दोकान के जानकारी सेव ना हो पाइल:",
    defaultOwner: "दोकान मालिक",
  },
  or: {
    brandName: "ଶ୍ରୁତିକ",
    tagline: "କହି ରଖନ୍ତୁ ଦୋକାନର ସବୁ ହିସାବ",
    subtitle: "ସହଜ ଉଧାର ଖାତା, ଦୈନିକ ଗଲ୍ଲା ଓ 12ଟି ଭାରତୀୟ ଭାଷାରେ WhatsApp ରିମାଇଣ୍ଡର।",
    openingKhata: "ଆପଣଙ୍କ ଦୋକାନ ଖାତା ଖୋଲୁଛି...",
    language: "ଭାଷା",
    loginPhone: "ମୋବାଇଲ୍ ନମ୍ବରରେ ଲଗଇନ୍ କରନ୍ତୁ",
    continueGoogle: "ଗୁଗୁଲ୍ ସହିତ ଆଗକୁ ବଢ଼ନ୍ତୁ",
    waking: "ସର୍ଭର ଆରମ୍ଭ ହେଉଛି...",
    signingIn: "ସାଇନ୍ ଇନ୍ ହେଉଛି...",
    connectingNote: "ସର୍ଭର ସହିତ ସଂଯୋଗ ହେଉଛି (ପ୍ରଥମ ଥର କିଛି ସେକେଣ୍ଡ ଲାଗିପାରେ)...",
    enterMobileTitle: "ମୋବାଇଲ୍ ନମ୍ବର ଦିଅନ୍ତୁ",
    enterMobileSub: "ଆପଣଙ୍କ ଦୋକାନ ଖାତା ଖୋଲିବାକୁ ଆମେ 6 ଅଙ୍କର କୋଡ୍ ପଠାଇବୁ।",
    testNoteTitle: "ପରୀକ୍ଷା ସୂଚନା:",
    testNoteBody: "ମୋବାଇଲ୍ ନମ୍ବର OTP ଲଗଇନ୍ ବର୍ତ୍ତମାନ କେବଳ ପରୀକ୍ଷା ପାଇଁ। ଲାଇଭ୍ SMS OTP ଶୀଘ୍ର ଆସୁଛି।",
    testNumsLabel: "ଫାୟାରବେସ୍ ଟେଷ୍ଟ ନମ୍ବର (ଭରିବାକୁ କ୍ଲିକ୍ କରନ୍ତୁ):",
    otpLabel: "OTP",
    sending: "ପଠାଯାଉଛି...",
    sendOtp: "OTP ପଠାନ୍ତୁ",
    enterOtpTitle: "6 ଅଙ୍କର OTP ଦିଅନ୍ତୁ",
    sentTo: "ପଠାଗଲା:",
    edit: "ବଦଳାନ୍ତୁ",
    testOtpFor: "ଟେଷ୍ଟ OTP",
    fillOtp: "OTP ଭରନ୍ତୁ",
    resendIn: "OTP ପୁଣି ପଠାନ୍ତୁ",
    secSuffix: "ସେ",
    resendCode: "କୋಡ್ ପୁଣି ପଠାନ୍ତୁ",
    verifying: "ଯାଞ୍ଚ ହେଉଛି...",
    verifyOpen: "ଯାଞ୍ଚ କରି ଦୋକାନ ଖୋଲନ୍ତୁ",
    mobileVerified: "ମୋବାଇଲ୍ ଯାଞ୍ଚ ହୋଇଛି",
    googleVerified: "ଗୁଗୁଲ୍ ଯାଞ୍ଚ ହୋଇଛି",
    setupTitle: "ଆପଣଙ୍କ ଦୋକାନ ସେଟ୍ କରନ୍ତୁ",
    setupSub: "ଶ୍ରୁତିକ AI ଆପଣଙ୍କ ଭାଷାରେ କଥା ହେବା ଓ ଲେଖିବା ପାଇଁ ଭାଷା ବାଛନ୍ତୁ।",
    yourName: "ଆପଣଙ୍କ ନାମ",
    yourNamePh: "ଯେପରି ରମେଶ ଗୁପ୍ତା",
    mobileNumber: "ମୋବାଇଲ୍ ନମ୍ବର",
    shopName: "ଦୋକାନ ନାମ",
    shopNamePh: "ଯେପରି ଗୁପ୍ତା କିରାନା ଷ୍ଟୋର",
    shopType: "ଦୋକାନ ପ୍ରକାର",
    shopTypes: { Kirana: "କିରାନା", Medical: "ମେଡିକାଲ୍", "Tea / Hotel": "ଚା / ହୋଟେଲ୍", Garments: "ପୋଷାକ", Dairy: "ଡେୟାରୀ", Other: "ଅନ୍ୟ" },
    shopLanguage: "ଦୋକାନ ଭାଷା",
    openMyKhata: "ମୋ ଦୋକାନ ଖାତା ଖୋଲନ୍ତୁ",
    termsPrefix: "ଲଗଇନ୍ କରି ଆପଣ ଆମର",
    termsLink: "ସର୍ତ୍ତାବଳୀ",
    andWord: "ଏବଂ",
    privacyLink: "ଗୋପନୀୟତା ନୀତିରେ",
    goBackAria: "ପଛକୁ ଯାଆନ୍ତୁ",
    errDemoGoogle: "ତଳେ ଥିବା ଡେମୋ ମୋବାଇଲ୍ ଲଗଇନ୍ ବ୍ୟବହାର କରନ୍ତୁ।",
    errGoogleMissing: "ଗୁଗୁଲ୍ ସାଇନ୍-ଇନ୍ ଏପର୍ଯ୍ୟନ୍ତ ସେଟ୍ ହୋଇନାହିଁ।",
    errGoogleCancelled: "ଗୁଗୁଲ୍ ସାଇନ୍-ଇନ୍ ବାତିଲ୍ ହେଲା।",
    errLoginFailed: "ଲଗଇନ୍ ବିଫଳ:",
    errRetry: "ଦୟାକରି ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।",
    errDemoOtp: "ଫାୟାରବେସ୍ ସେଟ୍ ନାହିଁ। ଡେମୋ ମୋଡ୍ ବ୍ୟବହାର କରନ୍ତୁ।",
    errOtpMissing: "ମୋବାଇଲ୍ OTP ଏପର୍ଯ୍ୟନ୍ତ ସେଟ୍ ହୋଇନାହିଁ।",
    errSendOtp: "OTP ପଠାଯାଇପାରିଲା ନାହିଁ:",
    errOtpExpired: "OTP ସମୟ ସରିଗଲା। ନୂଆ OTP ମାଗନ୍ତୁ।",
    errInvalidOtp: "ଭୁଲ୍ OTP କୋଡ୍। ଯାଞ୍ଚ କରି ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।",
    errTooMany: "ଅଧିକ ଚେଷ୍ଟା ହୋଇଛି। ଏକ ମିନିଟ୍ ପରେ ଚେଷ୍ଟା କରନ୍ତୁ।",
    errResendOtp: "OTP ପୁଣି ପଠାଯାଇପାରିଲା ନାହିଁ:",
    errValidPhone: "ସଠିକ୍ 10 ଅଙ୍କର ମୋବାଇଲ୍ ନମ୍ବର ଦିଅନ୍ତୁ।",
    errSaveShop: "ଦୋକାନ ତଥ୍ୟ ସେଭ୍ ହୋଇପାରିଲା ନାହିଁ:",
    defaultOwner: "ଦୋକାନ ମାଲିକ",
  },
};

export default function OnboardingPage() {
  const router = useRouter();
  const { user, loading, language: authLanguage, changeLanguage, loginWithFirebaseToken, completeMerchantOnboarding, logout } = useAuth();

  const [step, setStep] = useState("auth-selector");
  const [mobileNumber, setMobileNumber] = useState("");
  const [otp, setOtp] = useState(["", "", "", "", "", ""]);
  const [otpError, setOtpError] = useState("");
  const [resendTimer, setResendTimer] = useState(30);
  const [loadingVerify, setLoadingVerify] = useState(false);
  const [loadingGoogle, setLoadingGoogle] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [wakingServer, setWakingServer] = useState(false);

  const [shopName, setShopName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [setupPhone, setSetupPhone] = useState("");
  const [businessType, setBusinessType] = useState("Kirana");
  const [businessCategory, setBusinessCategory] = useState("grocery_food");
  const [businessSubcategory, setBusinessSubcategory] = useState("kirana");
  const [language, setLanguage] = useState(() => normalizeLangCode(authLanguage || "en"));
  const [demoAllowedMode, setDemoAllowedMode] = useState(false);
  const O = ONBOARD_COPY[language] || ONBOARD_COPY.en;

  const otpRefs = [useRef(null), useRef(null), useRef(null), useRef(null), useRef(null), useRef(null)];
  const verifyingOtpRef = useRef(false);
  const verifiedPhoneCredRef = useRef(null);
  const hasPickedLanguageRef = useRef(false);
  const handlingAuthRef = useRef(false);

  const handleLanguageSelect = (nextCode) => {
    const norm = normalizeLangCode(nextCode);
    hasPickedLanguageRef.current = true;
    setLanguage(norm);
    if (typeof window !== "undefined") {
      localStorage.setItem("srutik_lang", norm);
    }
    if (changeLanguage) {
      changeLanguage(norm);
    }
  };

  useEffect(() => {
    if (!hasPickedLanguageRef.current && authLanguage) {
      setLanguage(normalizeLangCode(authLanguage));
    }
  }, [authLanguage]);

  const resetRecaptchaVerifier = () => {
    if (typeof window === "undefined") return;
    if (window.recaptchaVerifier) {
      try {
        window.recaptchaVerifier.clear();
      } catch {
        // ignore stale verifier cleanup error
      }
      window.recaptchaVerifier = null;
    }
    const container = document.getElementById("recaptcha-container");
    if (container) {
      container.innerHTML = "";
    }
  };

  const createRecaptchaVerifier = async (firebaseAuth) => {
    resetRecaptchaVerifier();
    const verifier = new RecaptchaVerifier(firebaseAuth, "recaptcha-container", { size: "invisible" });
    window.recaptchaVerifier = verifier;
    try {
      await verifier.render();
    } catch (renderErr) {
      resetRecaptchaVerifier();
      throw renderErr;
    }
    return verifier;
  };

  const finishFirebaseSignIn = async (idToken) => {
    handlingAuthRef.current = true;
    try {
      const profile = await loginWithFirebaseToken(idToken);
      if (profile.onboardingIncomplete || (!profile.phone && profile.email)) {
        setOwnerName(profile.name || O.defaultOwner);
        setShopName(profile.shopName || "");
        const resolvedCat = resolveInitialCategory(profile);
        setBusinessCategory(resolvedCat.category || "grocery_food");
        setBusinessSubcategory(resolvedCat.subcategory || (resolvedCat.category ? "" : "kirana"));
        setBusinessType(
          profile.businessType ||
            getLegacyBusinessType(resolvedCat.category || "grocery_food", resolvedCat.subcategory || "kirana")
        );
        setSetupPhone(profile.phone ? String(profile.phone).replace(/\D/g, "").slice(-10) : "");
        if (!hasPickedLanguageRef.current && profile.language) {
          setLanguage(normalizeLangCode(profile.language));
        }
        setStep("merchant-setup");
      } else {
        if (hasPickedLanguageRef.current) {
          const resolvedLang = normalizeLangCode(language);
          try {
            const res = await apiClient.completeOnboarding({ language: resolvedLang });
            if (typeof window !== "undefined") {
              localStorage.setItem("srutik_lang", resolvedLang);
              if (res?.success && res.data?.user) {
                localStorage.setItem("merchant_profile", JSON.stringify(res.data.user));
              }
              if (res?.success && res.data?.token) {
                localStorage.setItem("srutik_token", res.data.token);
              }
            }
          } catch {
            // Keep local preference if server sync fails
          }
        }
        router.replace("/dashboard");
      }
    } finally {
      handlingAuthRef.current = false;
    }
  };

  useEffect(() => {
    if (typeof apiClient.warmUpBackend === "function") {
      apiClient.warmUpBackend();
    } else {
      apiClient.ping();
    }
    isDemoAuthAllowed()
      .then((allowed) => setDemoAllowedMode(Boolean(allowed)))
      .catch(() => setDemoAllowedMode(false));

    let cancelled = false;
    getFirebaseAuth()
      .then(async (firebaseAuth) => {
        if (!firebaseAuth || cancelled) return;
        const redirectResult = await getRedirectResult(firebaseAuth);
        if (!redirectResult?.user || cancelled) return;
        setLoadingGoogle(true);
        try {
          const idToken = await redirectResult.user.getIdToken();
          await finishFirebaseSignIn(idToken);
        } catch (err) {
          if (!cancelled) {
            const activeLang =
              (typeof window !== "undefined" && localStorage.getItem("srutik_lang")) || language;
            setOtpError(getFirebaseAuthErrorMessage(err, activeLang));
          }
        } finally {
          if (!cancelled) setLoadingGoogle(false);
        }
      })
      .catch((err) => {
        if (!cancelled && err?.code) {
          const activeLang =
            (typeof window !== "undefined" && localStorage.getItem("srutik_lang")) || language;
          setOtpError(getFirebaseAuthErrorMessage(err, activeLang));
        }
      });

    return () => {
      cancelled = true;
      resetRecaptchaVerifier();
    };
  }, []);

  useEffect(() => {
    if (!loadingGoogle && !isVerifyingOtp) {
      setWakingServer(false);
      return;
    }
    const timer = setTimeout(() => setWakingServer(true), 2_500);
    return () => clearTimeout(timer);
  }, [loadingGoogle, isVerifyingOtp]);

  useEffect(() => {
    if (handlingAuthRef.current) return;
    if (user) {
      if (user.onboardingIncomplete || (!user.phone && user.email)) {
        setStep("merchant-setup");
        setOwnerName(user.name || "");
        setShopName(user.shopName || "");
        const resolvedCat = resolveInitialCategory(user);
        setBusinessCategory(resolvedCat.category || "grocery_food");
        setBusinessSubcategory(resolvedCat.subcategory || (resolvedCat.category ? "" : "kirana"));
        setBusinessType(
          user.businessType ||
            getLegacyBusinessType(resolvedCat.category || "grocery_food", resolvedCat.subcategory || "kirana")
        );
        setSetupPhone(user.phone ? String(user.phone).replace(/\D/g, "").slice(-10) : "");
        if (!hasPickedLanguageRef.current && user.language) {
          setLanguage(normalizeLangCode(user.language));
        }
      } else {
        router.replace("/dashboard");
      }
    }
  }, [user, router]);

  useEffect(() => {
    if (step === "otp-verify" && resendTimer > 0) {
      const t = setTimeout(() => setResendTimer(resendTimer - 1), 1000);
      return () => clearTimeout(t);
    }
  }, [step, resendTimer]);

  const handleOtpChange = async (index, value) => {
    const digitsOnly = String(value || "").replace(/\D/g, "");
    if (digitsOnly.length > 1) {
      const chars = digitsOnly.slice(0, 6).split("");
      const nextOtp = ["", "", "", "", "", ""];
      chars.forEach((ch, idx) => {
        nextOtp[idx] = ch;
      });
      setOtpError("");
      setOtp(nextOtp);
      const focusIdx = Math.min(chars.length, 5);
      otpRefs[focusIdx].current?.focus();
      if (nextOtp.every((val) => val !== "")) {
        handleVerifyOtp(nextOtp.join(""));
      }
      return;
    }
    if (value && !/^\d$/.test(value)) return;
    setOtpError("");
    const newOtp = [...otp];
    newOtp[index] = value;
    setOtp(newOtp);
    if (value && index < 5) otpRefs[index + 1].current?.focus();
    if (newOtp.every((val) => val !== "")) {
      handleVerifyOtp(newOtp.join(""));
    }
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === "Backspace" && !otp[index] && index > 0) {
      otpRefs[index - 1].current?.focus();
    }
  };

  const triggerGoogleAuth = async () => {
    if (loadingGoogle) return;
    try {
      setOtpError("");
      setLoadingGoogle(true);
      if (typeof apiClient.warmUpBackend === "function") {
        apiClient.warmUpBackend();
      }
      const firebaseAuth = await getFirebaseAuth();
      if (!firebaseAuth) {
        const demoAllowed = await isDemoAuthAllowed();
        setOtpError(demoAllowed ? O.errDemoGoogle : O.errGoogleMissing);
        return;
      }
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      let result;
      try {
        result = await signInWithPopup(firebaseAuth, provider);
      } catch (popupErr) {
        if (shouldFallbackToRedirect(popupErr) && !isIframeContext()) {
          await signInWithRedirect(firebaseAuth, provider);
          return;
        }
        throw popupErr;
      }
      const idToken = await result.user.getIdToken();
      await finishFirebaseSignIn(idToken);
    } catch (err) {
      setOtpError(getFirebaseAuthErrorMessage(err, language));
    } finally {
      handlingAuthRef.current = false;
      setLoadingGoogle(false);
    }
  };

  const FIREBASE_TEST_NUMBERS =
    process.env.NODE_ENV !== "production"
      ? {
          "9876543210": "741852",
          "9988776655": "987654",
        }
      : {};

  const handleMobileSubmit = async (e) => {
    e.preventDefault();
    if (mobileNumber.length !== 10 || loadingVerify) return;
    setOtpError("");
    setLoadingVerify(true);
    verifiedPhoneCredRef.current = null;
    if (typeof apiClient.warmUpBackend === "function") {
      apiClient.warmUpBackend();
    }

    const demoAllowed = process.env.NODE_ENV !== "production" ? await isDemoAuthAllowed() : false;
    const DEMO_NUMBERS =
      process.env.NODE_ENV !== "production"
        ? ["9999999999", "8888888888", "1234567890", "1111111111", "0000000000"]
        : [];
    try {
      if (typeof window === "undefined") return;
      if (demoAllowed && DEMO_NUMBERS.includes(mobileNumber)) {
        window.confirmationResult = {
          confirm: async () => ({
            user: { getIdToken: async () => `demo-${mobileNumber}` },
          }),
        };
        setResendTimer(30);
        setOtp(["1", "2", "3", "4", "5", "6"]);
        setStep("otp-verify");
        setLoadingVerify(false);
        return;
      }

      const firebaseAuth = await getFirebaseAuth();
      if (!firebaseAuth) {
        if (demoAllowed && FIREBASE_TEST_NUMBERS[mobileNumber]) {
          window.confirmationResult = {
            confirm: async (code) => {
              if (code !== FIREBASE_TEST_NUMBERS[mobileNumber]) {
                const invalidErr = new Error("Invalid test OTP");
                invalidErr.code = "auth/invalid-verification-code";
                throw invalidErr;
              }
              return { user: { getIdToken: async () => `demo-${mobileNumber}` } };
            },
          };
          setResendTimer(30);
          setOtp(["", "", "", "", "", ""]);
          setStep("otp-verify");
          setLoadingVerify(false);
          return;
        }
        setOtpError(demoAllowed ? O.errDemoOtp : O.errOtpMissing);
        setLoadingVerify(false);
        return;
      }
      const verifier = await createRecaptchaVerifier(firebaseAuth);
      const confirmationResult = await signInWithPhoneNumber(firebaseAuth, `+91${mobileNumber}`, verifier);
      window.confirmationResult = confirmationResult;
      setResendTimer(30);
      setOtp(["", "", "", "", "", ""]);
      setStep("otp-verify");
    } catch (err) {
      resetRecaptchaVerifier();
      setOtpError(getFirebaseAuthErrorMessage(err, language));
    } finally {
      setLoadingVerify(false);
    }
  };

  const handleVerifyOtp = async (submittedOtp) => {
    if (verifyingOtpRef.current) return;
    const finalOtp = submittedOtp || otp.join("");
    if (finalOtp.length !== 6) return;
    verifyingOtpRef.current = true;
    setOtpError("");
    setIsVerifyingOtp(true);
    try {
      let idToken;
      const cachedCred = verifiedPhoneCredRef.current;
      if (cachedCred && cachedCred.phone === mobileNumber && cachedCred.otp === finalOtp) {
        idToken = await cachedCred.user.getIdToken();
      } else {
        if (!window.confirmationResult) throw new Error(O.errOtpExpired);
        const credential = await window.confirmationResult.confirm(finalOtp);
        verifiedPhoneCredRef.current = { phone: mobileNumber, otp: finalOtp, user: credential.user };
        idToken = await credential.user.getIdToken();
      }

      await finishFirebaseSignIn(idToken);
    } catch (err) {
      const code = err?.code || "";
      if (code === "auth/invalid-verification-code" || err?.message === "Invalid test OTP") {
        if (demoAllowedMode && FIREBASE_TEST_NUMBERS[mobileNumber] === finalOtp) {
          setOtpError(
            `OTP ${finalOtp} was rejected by Firebase. Ensure +91 ${mobileNumber} (code ${finalOtp}) is added in Firebase Console → Phone → Testing.`
          );
        } else {
          setOtpError(O.errInvalidOtp);
        }
      } else if (code === "auth/code-expired" || code === "auth/session-expired") {
        verifiedPhoneCredRef.current = null;
        setOtpError(O.errOtpExpired);
      } else if (code === "auth/too-many-requests") {
        setOtpError(O.errTooMany);
      } else {
        setOtpError(getFirebaseAuthErrorMessage(err, language));
      }
    } finally {
      handlingAuthRef.current = false;
      verifyingOtpRef.current = false;
      setIsVerifyingOtp(false);
    }
  };

  const handleResendOtp = async () => {
    setOtpError("");
    setResendTimer(30);
    setOtp(["", "", "", "", "", ""]);
    verifiedPhoneCredRef.current = null;
    try {
      const firebaseAuth = await getFirebaseAuth();
      if (!firebaseAuth) {
        if (await isDemoAuthAllowed() && FIREBASE_TEST_NUMBERS[mobileNumber]) {
          window.confirmationResult = {
            confirm: async (code) => {
              if (code !== FIREBASE_TEST_NUMBERS[mobileNumber]) {
                const invalidErr = new Error("Invalid test OTP");
                invalidErr.code = "auth/invalid-verification-code";
                throw invalidErr;
              }
              return { user: { getIdToken: async () => `demo-${mobileNumber}` } };
            },
          };
          return;
        }
        setOtpError(O.errOtpMissing);
        return;
      }
      const verifier = await createRecaptchaVerifier(firebaseAuth);
      const confirmationResult = await signInWithPhoneNumber(firebaseAuth, `+91${mobileNumber}`, verifier);
      window.confirmationResult = confirmationResult;
    } catch (err) {
      resetRecaptchaVerifier();
      setOtpError(getFirebaseAuthErrorMessage(err, language));
    }
  };

  const completeOnboarding = async () => {
    if (!shopName.trim()) return;
    if (!user?.phone && setupPhone.length !== 10) {
      setOtpError(O.errValidPhone);
      return;
    }
    const resolvedLanguage = normalizeLangCode(language);
    try {
      setOtpError("");
      await completeMerchantOnboarding({
        name: ownerName.trim() || O.defaultOwner,
        shopName: shopName.trim(),
        language: resolvedLanguage,
        businessType: getLegacyBusinessType(businessCategory, businessSubcategory) || businessType,
        businessCategory: businessCategory || null,
        businessSubcategory: businessSubcategory || null,
        ...(!user?.phone ? { phone: setupPhone } : {}),
      });
      router.replace("/dashboard");
    } catch (err) {
      setOtpError(`${O.errSaveShop} ${getFirebaseAuthErrorMessage(err, language)}`);
    }
  };

  const transitionConfig = {
    initial: { opacity: 0, y: 12 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -12 },
    transition: { duration: 0.2 },
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F8FB] text-slate-800 flex items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-[#1D4ED8] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs text-slate-500 font-semibold">{O.openingKhata}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-[100dvh] w-full bg-[#F6F8FB] text-slate-900 flex flex-col justify-between overflow-x-hidden">
      {(step === "mobile-input" || step === "otp-verify" || step === "merchant-setup") && (
        <div className="w-full max-w-md mx-auto relative mb-2 shrink-0 rounded-b-3xl overflow-hidden border-b border-slate-200 bg-white">
          <button
            type="button"
            onClick={async () => {
              setOtpError("");
              if (step === "merchant-setup") {
                try {
                  const fa = await getFirebaseAuth();
                  if (fa) await signOut(fa);
                } catch {
                  // ignore firebase signout error
                }
                await logout();
                setStep("auth-selector");
              } else if (step === "otp-verify") {
                setStep("mobile-input");
              } else if (step === "mobile-input") {
                setStep("auth-selector");
              }
            }}
            className="absolute top-4 left-4 z-20 p-2 bg-white/95 hover:bg-white rounded-full border border-slate-200 text-slate-800 cursor-pointer shadow-sm"
            aria-label={O.goBackAria}
          >
            <ChevronRight className="rotate-180" size={20} />
          </button>
          <HeroGraphic />
        </div>
      )}

      <div className="relative z-10 flex-1 flex flex-col w-full max-w-md mx-auto px-5 py-6">
        <AnimatePresence mode="wait">
          {step === "auth-selector" && (
            <motion.div key="auth-selector" {...transitionConfig} className="flex-1 flex flex-col justify-between gap-5">
              <div className="relative flex-1 flex flex-col justify-between rounded-3xl overflow-hidden border border-slate-200 bg-white p-6 text-center shadow-sm">
                {/* Subtle 12-language brand watermark background */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none select-none absolute inset-0 z-0 overflow-hidden"
                >
                  {[
                    { text: "Srutik", top: "3%", left: "4%", rotate: "-8deg", size: "11px" },
                    { text: "श्रुतिक", top: "4%", left: "28%", rotate: "6deg", size: "11px" },
                    { text: "ଶ୍ରୁତିକ", top: "3%", left: "58%", rotate: "-6deg", size: "10.5px" },
                    { text: "শ্রুতিক", top: "5%", left: "82%", rotate: "9deg", size: "11px" },
                    { text: "શ્રુતિક", top: "16%", left: "2%", rotate: "10deg", size: "10.5px" },
                    { text: "శ్రుతిక్", top: "19%", left: "87%", rotate: "-10deg", size: "10.5px" },
                    { text: "ஸ்ருதிக்", top: "35%", left: "1%", rotate: "-7deg", size: "9.5px" },
                    { text: "ಶ್ರುತಿಕ್", top: "36%", left: "85%", rotate: "8deg", size: "10px" },
                    { text: "ਸ਼ਰੁਤਿਕ", top: "52%", left: "3%", rotate: "7deg", size: "10.5px" },
                    { text: "ശ്രുതിക്", top: "53%", left: "83%", rotate: "-9deg", size: "10px" },
                    { text: "श्रुतिक", top: "63%", left: "14%", rotate: "-6deg", size: "10.5px" },
                    { text: "Srutik", top: "64%", left: "73%", rotate: "7deg", size: "11px" },
                    { text: "ଶ୍ରୁତିକ", top: "73%", left: "3%", rotate: "-11deg", size: "10.5px" },
                    { text: "শ্রুতিক", top: "74%", left: "24%", rotate: "8deg", size: "10.5px" },
                    { text: "శ్రుతిక్", top: "72%", left: "66%", rotate: "-8deg", size: "10.5px" },
                    { text: "શ્રુતિક", top: "75%", left: "86%", rotate: "10deg", size: "10.5px" },
                    { text: "ಶ್ರುತಿಕ್", top: "86%", left: "5%", rotate: "6deg", size: "10px" },
                    { text: "ஸ்ருதிக்", top: "88%", left: "26%", rotate: "-7deg", size: "9.5px" },
                    { text: "Srutik", top: "90%", left: "48%", rotate: "5deg", size: "11px" },
                    { text: "ਸ਼ਰੁਤਿਕ", top: "88%", left: "67%", rotate: "9deg", size: "10px" },
                    { text: "ശ്രുതിക്", top: "87%", left: "84%", rotate: "-8deg", size: "9.5px" },
                    { text: "श्रुतिक", top: "94%", left: "13%", rotate: "-5deg", size: "10px" },
                    { text: "ଶ୍ରୁତିକ", top: "95%", left: "36%", rotate: "7deg", size: "10px" },
                    { text: "শ্রুতিক", top: "95%", left: "76%", rotate: "-6deg", size: "10px" },
                  ].map((item, idx) => (
                    <span
                      key={`${item.text}-${idx}`}
                      className="absolute font-medium text-slate-300/75 whitespace-nowrap tracking-wide"
                      style={{
                        top: item.top,
                        left: item.left,
                        fontSize: item.size,
                        transform: `rotate(${item.rotate})`,
                      }}
                    >
                      {item.text}
                    </span>
                  ))}
                  {/* Soft central wash so the headline stays crisp */}
                  <div className="absolute inset-x-8 bottom-6 h-32 rounded-full bg-white/75 blur-xl" />
                </div>

                <div className="relative z-10 w-full flex-1 min-h-[240px] sm:min-h-[280px] rounded-2xl overflow-hidden bg-gradient-to-br from-blue-50 to-amber-50 border border-slate-100 flex items-center justify-center">
                  <Image
                    src="/splash-graphic.webp"
                    alt="Srutik Digital Khata"
                    fill
                    priority
                    className="object-cover"
                  />
                </div>
                <div className="relative z-20 pt-3">
                  <div className="w-16 h-16 -mt-11 mb-2 mx-auto relative rounded-2xl bg-white border-2 border-slate-200 shadow-lg flex items-center justify-center p-2">
                    <img src="/logo.webp" alt="Srutik Logo" className="w-full h-full object-contain rounded-xl" />
                  </div>
                  <h1 className="text-3xl font-bold tracking-tight font-display text-slate-900">
                    {O.brandName}
                  </h1>
                  <p className="text-sm font-bold text-[#1D4ED8] mt-1">
                    {O.tagline}
                  </p>
                  <p className="text-xs text-slate-500 mt-1.5 max-w-xs mx-auto leading-relaxed">
                    {O.subtitle}
                  </p>
                </div>
              </div>

              <div className="w-full shrink-0 space-y-3">
                {otpError && (
                  <div className="p-3 bg-red-50 text-red-700 text-xs rounded-xl font-medium border border-red-200 flex items-center gap-2">
                    <AlertCircle size={15} className="shrink-0" /> {otpError}
                  </div>
                )}

                <div className="flex items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl px-4 py-2.5">
                  <label htmlFor="login-language-select" className="text-xs font-bold text-slate-600 flex items-center gap-2 shrink-0">
                    <Globe size={15} className="text-[#1D4ED8]" />
                    {O.language}
                  </label>
                  <div className="relative flex-1 max-w-[200px]">
                    <select
                      id="login-language-select"
                      value={language}
                      onChange={(e) => handleLanguageSelect(e.target.value)}
                      className="w-full appearance-none bg-slate-50 border border-slate-200 rounded-xl py-2 pl-3 pr-8 text-xs font-bold text-slate-900 focus:outline-none focus:border-[#1D4ED8] cursor-pointer"
                    >
                      {SUPPORTED_LANGUAGES.map((lang) => (
                        <option key={lang.code} value={lang.code}>
                          {lang.nativeLabel === lang.label
                            ? lang.label
                            : `${lang.nativeLabel} (${lang.label})`}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={14} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
                  </div>
                </div>

                <button
                  onClick={() => { setOtpError(""); setStep("mobile-input"); }}
                  className="w-full py-3.5 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-bold text-sm rounded-2xl flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Phone size={16} /> {O.loginPhone}
                </button>

                <button
                  onClick={triggerGoogleAuth}
                  disabled={loadingGoogle}
                  className="w-full py-3.5 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-700 border border-slate-200 font-bold text-sm rounded-2xl flex items-center justify-center gap-3 cursor-pointer transition-colors"
                >
                  <img src="https://www.svgrepo.com/show/475656/google-color.svg" alt="G" className="w-5 h-5" />
                  {loadingGoogle
                    ? wakingServer
                      ? O.waking
                      : O.signingIn
                    : O.continueGoogle}
                </button>
                {wakingServer && (
                  <p className="text-[11px] font-medium text-slate-500 text-center">
                    {O.connectingNote}
                  </p>
                )}
              </div>
            </motion.div>
          )}

          {step === "mobile-input" && (
            <motion.div key="mobile-input" {...transitionConfig} className="flex-1 flex flex-col pt-2">
              <div className="mb-5">
                <h2 className="text-2xl font-bold font-display text-slate-900 mb-1.5">{O.enterMobileTitle}</h2>
                <p className="text-xs text-slate-500">{O.enterMobileSub}</p>
              </div>

              <div className="mb-4 p-3 bg-amber-50/90 border border-amber-200 rounded-xl text-xs text-amber-900 leading-relaxed">
                <span className="font-bold">{O.testNoteTitle}</span> {O.testNoteBody}
              </div>

              {otpError && (
                <div className="mb-4 p-3 bg-red-50 text-red-700 text-xs rounded-xl font-medium border border-red-200 flex items-start gap-2">
                  <AlertCircle size={15} className="shrink-0 mt-0.5" />
                  <span>{otpError}</span>
                </div>
              )}

              <form onSubmit={handleMobileSubmit} className="space-y-5">
                <div>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 font-bold text-sm border-r border-slate-200 pr-3">+91</span>
                    <input
                      type="tel"
                      value={mobileNumber}
                      onChange={(e) => setMobileNumber(e.target.value.replace(/\D/g, "").slice(0, 10))}
                      placeholder="98765 43210"
                      className="w-full bg-white border border-slate-200 rounded-2xl py-4 pl-16 pr-4 text-base font-bold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                  {demoAllowedMode && (
                    <div className="mt-2.5 text-xs text-slate-500 bg-white p-3 rounded-xl border border-slate-200 space-y-2">
                      <p>
                        {O.testNumsLabel}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {Object.entries(FIREBASE_TEST_NUMBERS).map(([num, code]) => (
                          <button
                            key={num}
                            type="button"
                            onClick={() => { setOtpError(""); setMobileNumber(num); }}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-[#1D4ED8] text-slate-700 font-semibold transition-colors cursor-pointer"
                          >
                            +91 {num.slice(0, 5)} {num.slice(5)} <span className="text-slate-400 font-normal">({O.otpLabel}: {code})</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={mobileNumber.length !== 10 || loadingVerify}
                  className="w-full py-3.5 bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold text-sm rounded-2xl flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  {loadingVerify ? O.sending : <>{O.sendOtp} <ChevronRight size={15} /></>}
                </button>
              </form>
            </motion.div>
          )}

          {step === "otp-verify" && (
            <motion.div key="otp-verify" {...transitionConfig} className="flex-1 flex flex-col pt-2">
              <div className="mb-6">
                <h2 className="text-2xl font-bold font-display text-slate-900 mb-1.5">{O.enterOtpTitle}</h2>
                <p className="text-sm text-slate-500">
                  {O.sentTo} <span className="font-bold text-slate-800">+91 {mobileNumber}</span>
                  <button onClick={() => setStep("mobile-input")} className="ml-2 text-[#1D4ED8] font-bold hover:underline cursor-pointer">{O.edit}</button>
                </p>
              </div>

              {demoAllowedMode && FIREBASE_TEST_NUMBERS[mobileNumber] && (
                <div className="mb-4 p-3 bg-blue-50 text-blue-800 text-xs rounded-xl font-medium border border-blue-200 flex items-center justify-between gap-2">
                  <span>
                    {O.testOtpFor} +91 {mobileNumber}: <strong>{FIREBASE_TEST_NUMBERS[mobileNumber]}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setOtpError("");
                      setOtp(FIREBASE_TEST_NUMBERS[mobileNumber].split(""));
                    }}
                    className="px-2.5 py-1 bg-white border border-blue-200 rounded-lg text-[#1D4ED8] font-bold hover:bg-blue-100 cursor-pointer"
                  >
                    {O.fillOtp}
                  </button>
                </div>
              )}

              {otpError && (
                <div className="mb-4 p-3 bg-red-50 text-red-700 text-xs rounded-xl font-medium border border-red-200 flex items-center gap-2">
                  <AlertCircle size={15} /> {otpError}
                </div>
              )}

              <div className="space-y-6">
                <div className="flex gap-2 justify-between">
                  {otp.map((digit, i) => (
                    <input
                      key={i}
                      ref={otpRefs[i]}
                      type="text"
                      maxLength="1"
                      value={digit}
                      onChange={(e) => handleOtpChange(i, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(i, e)}
                      className="w-12 h-14 bg-white border border-slate-200 focus:border-[#1D4ED8] rounded-xl text-center text-xl font-bold text-slate-900 focus:outline-none"
                    />
                  ))}
                </div>

                <div className="text-center">
                  {resendTimer > 0 ? (
                    <p className="text-xs text-slate-500 font-semibold">{O.resendIn} {resendTimer}{O.secSuffix}</p>
                  ) : (
                    <button onClick={handleResendOtp} className="text-xs text-[#1D4ED8] font-bold cursor-pointer hover:underline">
                      {O.resendCode}
                    </button>
                  )}
                </div>

                <button
                  onClick={() => handleVerifyOtp()}
                  disabled={otp.some((d) => d === "") || isVerifyingOtp}
                  className="w-full py-3.5 bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold text-sm rounded-2xl cursor-pointer transition-colors"
                >
                  {isVerifyingOtp ? (wakingServer ? O.waking : O.verifying) : O.verifyOpen}
                </button>
                {wakingServer && (
                  <p className="text-[11px] font-medium text-slate-500 text-center">
                    {O.connectingNote}
                  </p>
                )}
              </div>
            </motion.div>
          )}

          {step === "merchant-setup" && (
            <motion.div key="merchant-setup" {...transitionConfig} className="flex-1 flex flex-col pt-2 pb-4">
              <div className="mb-5">
                <div className="inline-flex items-center gap-1 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1 mb-2.5">
                  <Check size={12} className="text-emerald-700" />
                  <span className="text-[11px] text-emerald-700 font-bold">
                    {user?.phone ? O.mobileVerified : O.googleVerified}
                  </span>
                </div>
                <h2 className="text-2xl font-bold font-display text-slate-900 mb-1">{O.setupTitle}</h2>
                <p className="text-xs text-slate-500">{O.setupSub}</p>
              </div>

              {otpError && (
                <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-semibold p-3 rounded-xl mb-4">
                  {otpError}
                </div>
              )}

              <div className="space-y-4 mb-6">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1.5">{O.yourName}</label>
                  <input
                    type="text"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder={O.yourNamePh}
                    className="w-full bg-white border border-slate-200 rounded-xl py-3 px-4 text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>

                {!user?.phone && (
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1.5">{O.mobileNumber}</label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 font-bold text-xs border-r border-slate-200 pr-2.5">+91</span>
                      <input
                        type="tel"
                        value={setupPhone}
                        onChange={(e) => setSetupPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                        placeholder="98765 43210"
                        className="w-full bg-white border border-slate-200 rounded-xl py-3 pl-14 pr-4 text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1.5">{O.shopName}</label>
                  <div className="relative">
                    <Store size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={shopName}
                      onChange={(e) => setShopName(e.target.value)}
                      placeholder={O.shopNamePh}
                      className="w-full bg-white border border-slate-200 rounded-xl py-3 pl-10 pr-4 text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                </div>

                <ShopCategoryPicker
                  category={businessCategory}
                  subcategory={businessSubcategory}
                  lang={language}
                  required
                  idPrefix="onboard-shop"
                  onChange={({ category: nextCat, subcategory: nextSub }) => {
                    setBusinessCategory(nextCat);
                    setBusinessSubcategory(nextSub);
                    if (nextCat) {
                      setBusinessType(getLegacyBusinessType(nextCat, nextSub));
                    }
                  }}
                />

                <div>
                  <label htmlFor="setup-language-select" className="block text-xs font-bold text-slate-600 mb-1.5">
                    {O.shopLanguage}
                  </label>
                  <div className="relative">
                    <Globe size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#1D4ED8]" />
                    <select
                      id="setup-language-select"
                      value={language}
                      onChange={(e) => handleLanguageSelect(e.target.value)}
                      className="w-full appearance-none bg-white border border-slate-200 rounded-xl py-3 pl-10 pr-10 text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#1D4ED8] cursor-pointer"
                    >
                      {SUPPORTED_LANGUAGES.map((lang) => (
                        <option key={lang.code} value={lang.code}>
                          {lang.nativeLabel === lang.label
                            ? lang.label
                            : `${lang.nativeLabel} (${lang.label})`}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={16} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  </div>
                </div>
              </div>

              <button
                onClick={completeOnboarding}
                disabled={
                  !shopName.trim() ||
                  !businessCategory ||
                  !businessSubcategory ||
                  (!user?.phone && setupPhone.length !== 10)
                }
                className="w-full py-3.5 bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold text-sm rounded-2xl flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {O.openMyKhata} <ChevronRight size={16} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="relative z-10 text-center pb-5 px-6">
        <p className="text-slate-500 text-xs max-w-xs mx-auto">
          {O.termsPrefix}{" "}
          <span onClick={() => router.push("/terms")} className="text-[#1D4ED8] underline cursor-pointer">{O.termsLink}</span> {O.andWord}{" "}
          <span onClick={() => router.push("/privacy")} className="text-[#1D4ED8] underline cursor-pointer">{O.privacyLink}</span>.
        </p>
      </div>

      <div id="recaptcha-container" />
    </div>
  );
}
