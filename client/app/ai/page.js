"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Sparkles,
  Send,
  Mic,
  ArrowRight,
  Volume2,
  VolumeX,
  Square,
  TrendingUp,
  Users,
  ShieldCheck,
  AlertCircle,
} from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import {
  getSpeechLocale,
  speakInIndianLanguage,
  stopIndianSpeech,
  unlockIndianAudio,
} from "@/lib/languages";
import { useAuth } from "@/context/AuthContext";
import { PageHeader, Card } from "@/components/ui";
import { useT } from "@/lib/i18n";

const WELCOME_GREETINGS = {
  en: "Namaste! I am Srutik AI, your shop assistant. Ask me about any customer's balance, today's galla cash, supplier bills, GST calculation, or expected weekly collections.",
  hi: "नमस्ते! मैं श्रुतिक एआई हूँ, आपकी दुकान का स्मार्ट सहायक। किसी भी ग्राहक का बकाया, आज का गल्ला, व्यापारी बिल, जीएसटी या इस हफ्ते आने वाले पैसे के बारे में पूछें।",
  mr: "नमस्कार! मी श्रुतिक एआय आहे, तुमच्या दुकानाचा स्मार्ट मदतनीस. कोणत्याही ग्राहकाची बाकी, आजचा गल्ला, व्यापाऱ्याचे बिल किंवा जीएसटी विचारू शकता.",
  gu: "નમસ્તે! હું શ્રુતિક AI છું, તમારી દુકાનનો સ્માર્ટ મદદનીશ. કોઈપણ ગ્રાહકની બાકી, આજનો ગલ્લો, વેપારી બિલ કે GST વિશે પૂછો.",
  bn: "নমস্কার! আমি শ্রুতিক AI, আপনার দোকানের স্মার্ট সহকারী। যেকোনো ক্রেতার বাকি, আজকের ক্যাশবাক্স, মহাজনের বিল বা জিএসটি সম্পর্কে জিজ্ঞাসা করুন।",
  te: "నమస్కారం! నేను శ్రుతిక్ AI, మీ దుకాణం స్మార్ట్ సహాయకుడిని. కస్టమర్ బాకీ, ఈరోజు గల్లా, సప్లయర్ బిల్లులు లేదా జీఎస్టీ గురించి అడగండి.",
  ta: "வணக்கம்! நான் ஸ்ருதிக் AI, உங்கள் கடையின் உதவியாளர். வாடிக்கையாளர் பாக்கி, இன்றைய கல்லா, வியாபாரி பில் அல்லது ஜிஎஸ்டி பற்றி கேளுங்கள்.",
  kn: "ನಮಸ್ಕಾರ! ನಾನು ಶ್ರುತಿಕ್ AI, ನಿಮ್ಮ ಅಂಗಡಿಯ ಸ್ಮಾರ್ಟ್ ಸಹಾಯಕ. ಗ್ರಾಹಕರ ಬಾಕಿ, ಇಂದಿನ ಗಲ್ಲಾ, ವ್ಯಾಪಾರಿ ಬಿಲ್ ಅಥವಾ ಜಿಎಸ್‌ಟಿ ಬಗ್ಗೆ ಕೇಳಿ.",
  pa: "ਸਤ ਸ੍ਰੀ ਅਕਾਲ! ਮੈਂ ਸ਼ਰੁਤਿਕ AI ਹਾਂ, ਤੁਹਾਡੀ ਦੁਕਾਨ ਦਾ ਸਮਾਰਟ ਸਾਥੀ। ਕਿਸੇ ਵੀ ਗਾਹਕ ਦਾ ਬਕਾਇਆ, ਅੱਜ ਦਾ ਗੱਲਾ, ਵਪਾਰੀ ਬਿੱਲ ਜਾਂ GST ਬਾਰੇ ਪੁੱਛੋ।",
  ml: "നമസ്കാരം! ഞാൻ ശ്രുതിക് AI, നിങ്ങളുടെ കടയുടെ സഹായി. ഏത് ഉപഭോക്താവിന്റെ ബാക്കിയും ഇന്നത്തെ ഗല്ലയും GST-യും ചോദിക്കാം.",
  bho: "प्रणाम! हम श्रुतिक AI बानी, राउर दोकान के स्मार्ट साथी। कवनो ग्राहक के बाकी, आज के गल्ला, व्यापारी बिल भा GST पूछीं।",
  or: "ନମସ୍କାର! ମୁଁ ଶ୍ରୁତିକ AI, ଆପଣଙ୍କ ଦୋକାନର ସ୍ମାର୍ଟ ସହାୟକ। କୌଣସି ଗ୍ରାହକଙ୍କ ବାକି, ଆଜିର ଗଲ୍ଲା, ବେପାରୀ ବିଲ୍ କିମ୍ବା GST ପଚାରନ୍ତୁ।",
};

const AI_PAGE_COPY = {
  en: {
    apiError: "Could not check right now. Please try again.",
    micUnsupported: "Voice input is not supported in this browser. Please type your question below.",
    noSpeech: "No speech detected. Tap the mic and speak again.",
    micDenied: "Microphone permission denied. Allow mic access in browser settings or type below.",
    micBusy: "Microphone is unavailable or busy. Close other apps using the mic or type below.",
    micNetwork: "Network error during voice recognition. Check your connection or type below.",
    micUnavailable: "Voice recognition service is unavailable right now. Please type below.",
    micStartFail: "Could not start microphone. Please wait a second and try again, or type below.",
    munimTag: "Munim",
    tapSpeaker: "Tap speaker icon to hear naturally",
    stopVoice: "Stop voice",
    listenLang: "Listen in your language",
    checkingKhata: "Checking your shop khata...",
    speakQuestionAria: "Speak question",
    commonQuestions: "Common Shop Questions",
    tapPromptDesc: "Tap any question to check your customer dues, today's cash box, suppliers, or GST right away.",
  },
  hi: {
    apiError: "अभी जांच नहीं हो सकी। कृपया फिर से प्रयास करें।",
    micUnsupported: "इस ब्राउज़र में वॉइस इनपुट उपलब्ध नहीं है। कृपया नीचे अपना सवाल लिखें।",
    noSpeech: "कोई आवाज़ सुनाई नहीं दी। माइक दबाएँ और फिर बोलें।",
    micDenied: "माइक्रोफ़ोन की अनुमति नहीं मिली। ब्राउज़र सेटिंग से अनुमति दें या नीचे लिखें।",
    micBusy: "माइक्रोफ़ोन व्यस्त या अनुपलब्ध है। अन्य ऐप बंद करें या नीचे लिखें।",
    micNetwork: "वॉइस पहचान के दौरान नेटवर्क समस्या। कनेक्शन जांचें या नीचे लिखें।",
    micUnavailable: "वॉइस पहचान सेवा अभी उपलब्ध नहीं है। कृपया नीचे लिखें।",
    micStartFail: "माइक्रोफ़ोन शुरू नहीं हो सका। कृपया थोड़ा रुककर फिर कोशिश करें या नीचे लिखें।",
    munimTag: "मुनीम",
    tapSpeaker: "साफ सुनने के लिए स्पीकर आइकन दबाएँ",
    stopVoice: "आवाज़ रोकें",
    listenLang: "अपनी भाषा में सुनें",
    checkingKhata: "आपकी दुकान का खाता देखा जा रहा है...",
    speakQuestionAria: "सवाल बोलें",
    commonQuestions: "दुकान के आम सवाल",
    tapPromptDesc: "ग्राहकों का बकाया, आज का गल्ला, व्यापारी या जीएसटी तुरंत देखने के लिए किसी भी सवाल पर टैप करें।",
  },
  mr: {
    apiError: "सध्या तपासता आले नाही. कृपया पुन्हा प्रयत्न करा.",
    micUnsupported: "या ब्राउझरमध्ये व्हॉइस इनपुट उपलब्ध नाही. कृपया खाली प्रश्न टाइप करा.",
    noSpeech: "आवाज ऐकू आला नाही. माइक दाबून पुन्हा बोला.",
    micDenied: "मायक्रोफोन परवानगी नाकारली आहे. ब्राउझर सेटिंगमध्ये परवानगी द्या किंवा खाली टाइप करा.",
    micBusy: "मायक्रोफोन व्यस्त किंवा उपलब्ध नाही. इतर अ‍ॅप्स बंद करा किंवा खाली टाइप करा.",
    micNetwork: "आवाज ओळखताना नेटवर्क त्रुटी आली. कनेक्शन तपासा किंवा खाली टाइप करा.",
    micUnavailable: "आवाज ओळख सेवा सध्या उपलब्ध नाही. कृपया खाली टाइप करा.",
    micStartFail: "मायक्रोफोन सुरू करता आला नाही. थोडा वेळ थांबून पुन्हा प्रयत्न करा किंवा खाली टाइप करा.",
    munimTag: "मुनीम",
    tapSpeaker: "स्पष्ट ऐकण्यासाठी स्पीकर आयकन दाबा",
    stopVoice: "आवाज थांबवा",
    listenLang: "तुमच्या भाषेत ऐका",
    checkingKhata: "तुमच्या दुकानाचे खाते तपासत आहे...",
    speakQuestionAria: "प्रश्न बोला",
    commonQuestions: "दुकानातील नेहमीचे प्रश्न",
    tapPromptDesc: "ग्राहकांची बाकी, आजचा गल्ला, व्यापारी किंवा जीएसटी लगेच पाहण्यासाठी कोणत्याही प्रश्नावर टॅप करा.",
  },
  gu: {
    apiError: "હાલ તપાસી શકાયું નહીં. કૃપા કરીને ફરી પ્રયાસ કરો.",
    micUnsupported: "આ બ્રાઉઝરમાં વૉઇસ ઇનપુટ ઉપલબ્ધ નથી. કૃપા કરીને નીચે પ્રશ્ન લખો.",
    noSpeech: "કોઈ અવાજ સંભળાયો નહીં. માઇક દબાવીને ફરી બોલો.",
    micDenied: "માઇક્રોફોનની પરવાનગી નથી. બ્રાઉઝર સેટિંગ્સમાં પરવાનગી આપો અથવા નીચે લખો.",
    micBusy: "માઇક્રોફોન વ્યસ્ત અથવા અનુપલબ્ધ છે. બીજી એપ્સ બંધ કરો અથવા નીચે લખો.",
    micNetwork: "વૉઇસ ઓળખ દરમિયાન નેટવર્ક ભૂલ. કનેક્શન તપાસો અથવા નીચે લખો.",
    micUnavailable: "વૉઇસ ઓળખ સેવા હાલ ઉપલબ્ધ નથી. કૃપા કરીને નીચે લખો.",
    micStartFail: "માઇક્રોફોન શરૂ કરી શકાયો નહીં. થોડી વાર પછી ફરી પ્રયાસ કરો અથવા નીચે લખો.",
    munimTag: "મુનીમ",
    tapSpeaker: "સાંભળવા માટે સ્પીકર આઇકન પર ટેપ કરો",
    stopVoice: "અવાજ રોકો",
    listenLang: "તમારી ભાષામાં સાંભળો",
    checkingKhata: "તમારી દુકાનનું ખાતું તપાસાઈ રહ્યું છે...",
    speakQuestionAria: "પ્રશ્ન બોલો",
    commonQuestions: "દુકાનના સામાન્ય પ્રશ્નો",
    tapPromptDesc: "ગ્રાહકોની બાકી, આજનો ગલ્લો, વેપારી કે GST તરત જોવા કોઈપણ પ્રશ્ન પર ટેપ કરો.",
  },
  bn: {
    apiError: "এখন যাচাই করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।",
    micUnsupported: "এই ব্রাউজারে ভয়েস ইনপুট সমর্থিত নয়। অনুগ্রহ করে নিচে আপনার প্রশ্ন লিখুন।",
    noSpeech: "কোনো কথা শোনা যায়নি। মাইকে চাপ দিয়ে আবার বলুন।",
    micDenied: "মাইক্রোফোনের অনুমতি নেই। ব্রাউজার সেটিংস থেকে অনুমতি দিন বা নিচে লিখুন।",
    micBusy: "মাইক্রোফোন ব্যস্ত বা অনুপলব্ধ। অন্য অ্যাপ বন্ধ করুন বা নিচে লিখুন।",
    micNetwork: "ভয়েস চেনার সময় নেটওয়ার্ক সমস্যা হয়েছে। সংযোগ দেখুন বা নিচে লিখুন।",
    micUnavailable: "ভয়েস শনাক্তকরণ সেবা এখন উপলব্ধ নয়। অনুগ্রহ করে নিচে লিখুন।",
    micStartFail: "মাইক্রোফোন চালু করা যায়নি। একটু পরে আবার চেষ্টা করুন বা নিচে লিখুন।",
    munimTag: "ম্যানেজার",
    tapSpeaker: "শুনতে স্পিকার আইকনে চাপ দিন",
    stopVoice: "আওয়াজ থামান",
    listenLang: "আপনার ভাষায় শুনুন",
    checkingKhata: "আপনার দোকানের খাতা দেখা হচ্ছে...",
    speakQuestionAria: "প্রশ্ন বলুন",
    commonQuestions: "দোকানের সাধারণ প্রশ্ন",
    tapPromptDesc: "ক্রেতার বাকি, আজকের ক্যাশবাক্স, মহাজন বা জিএসটি সাথে সাথে দেখতে যেকোনো প্রশ্নে ট্যাপ করুন।",
  },
  te: {
    apiError: "ఇప్పుడు తనిఖీ చేయలేకపోయాము. దయచేసి మళ్లీ ప్రయత్నించండి.",
    micUnsupported: "ఈ బ్రౌజర్‌లో వాయిస్ ఇన్‌పుట్ సపోర్ట్ లేదు. దయచేసి క్రింద టైప్ చేయండి.",
    noSpeech: "మాట వినిపించలేదు. మైక్ నొక్కి మళ్లీ మాట్లాడండి.",
    micDenied: "మైక్రోఫోన్ అనుమతి లేదు. బ్రౌజర్ సెట్టింగ్‌లలో అనుమతి ఇవ్వండి లేదా క్రింద టైప్ చేయండి.",
    micBusy: "మైక్రోఫోన్ బిజీగా లేదా అందుబాటులో లేదు. ఇతర యాప్‌లను మూసివేయండి లేదా క్రింద టైప్ చేయండి.",
    micNetwork: "వాయిస్ గుర్తింపులో నెట్‌వర్క్ లోపం. కనెక్షన్ తనిఖీ చేయండి లేదా క్రింద టైప్ చేయండి.",
    micUnavailable: "వాయిస్ గుర్తింపు సేవ ప్రస్తుతం అందుబాటులో లేదు. దయచేసి క్రింద టైప్ చేయండి.",
    micStartFail: "మైక్రోఫోన్ ప్రారంభించలేకపోయాము. కాసేపటి తర్వాత మళ్లీ ప్రయత్నించండి లేదా క్రింద టైప్ చేయండి.",
    munimTag: "సహాయకుడు",
    tapSpeaker: "వినడానికి స్పీకర్ ఐకాన్ నొక్కండి",
    stopVoice: "వాయిస్ ఆపు",
    listenLang: "మీ భాషలో వినండి",
    checkingKhata: "మీ దుకాణం ఖాతాను తనిఖీ చేస్తోంది...",
    speakQuestionAria: "ప్రశ్న మాట్లాడండి",
    commonQuestions: "దుకాణం సాధారణ ప్రశ్నలు",
    tapPromptDesc: "కస్టమర్ బాకీలు, నేటి గల్లా, వ్యాపారులు లేదా GST వెంటనే చూడటానికి ఏదైనా ప్రశ్నను తట్టండి.",
  },
  ta: {
    apiError: "இப்போது சரிபார்க்க முடியவில்லை. மீண்டும் முயற்சிக்கவும்.",
    micUnsupported: "இந்த உலாவியில் குரல் உள்ளீடு ஆதரிக்கப்படவில்லை. கீழே உங்கள் கேள்வியைத் தட்டச்சு செய்யவும்.",
    noSpeech: "பேச்சு எதுவும் கேட்கவில்லை. மைக்கைத் தட்டி மீண்டும் பேசவும்.",
    micDenied: "மைக்ரோஃபோன் அனுமதி மறுக்கப்பட்டது. உலாவி அமைப்புகளில் அனுமதிக்கவும் அல்லது கீழே தட்டச்சு செய்யவும்.",
    micBusy: "மைக்ரோஃபோன் பயன்பாட்டில் உள்ளது அல்லது கிடைக்கவில்லை. பிற செயலிகளை மூடவும் அல்லது கீழே தட்டச்சு செய்யவும்.",
    micNetwork: "குரல் அடையாளத்தின் போது இணையப் பிழை. இணைப்பைச் சரிபார்க்கவும் அல்லது கீழே தட்டச்சு செய்யவும்.",
    micUnavailable: "குரல் அடையாள சேவை இப்போது கிடைக்கவில்லை. கீழே தட்டச்சு செய்யவும்.",
    micStartFail: "மைக்ரோஃபோனைத் தொடங்க முடியவில்லை. சிறிது நேரம் கழித்து மீண்டும் முயற்சிக்கவும் அல்லது கீழே தட்டச்சு செய்யவும்.",
    munimTag: "கணக்காளர்",
    tapSpeaker: "கேட்க ஸ்பீக்கர் ஐகானைத் தட்டவும்",
    stopVoice: "குரலை நிறுத்து",
    listenLang: "உங்கள் மொழியில் கேளுங்கள்",
    checkingKhata: "உங்கள் கடைக் கணக்கு சரிபார்க்கப்படுகிறது...",
    speakQuestionAria: "கேள்வி பேசுங்கள்",
    commonQuestions: "பொதுவான கடை கேள்விகள்",
    tapPromptDesc: "வாடிக்கையாளர் பாக்கி, இன்றைய கல்லா, வியாபாரிகள் அல்லது GST-ஐ உடனே பார்க்க எந்தக் கேள்வியையும் தட்டவும்.",
  },
  kn: {
    apiError: "ಈಗ ಪರಿಶೀಲಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
    micUnsupported: "ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಧ್ವನಿ ಇನ್‌ಪುಟ್ ಬೆಂಬಲಿತವಾಗಿಲ್ಲ. ದಯವಿಟ್ಟು ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.",
    noSpeech: "ಮಾತು ಕೇಳಿಸಲಿಲ್ಲ. ಮೈಕ್ ಒತ್ತಿ ಮತ್ತೆ ಮಾತನಾಡಿ.",
    micDenied: "ಮೈಕ್ರೊಫೋನ್ ಅನುಮತಿ ನಿರಾಕರಿಸಲಾಗಿದೆ. ಬ್ರೌಸರ್ ಸೆಟ್ಟಿಂಗ್‌ಗಳಲ್ಲಿ ಅನುಮತಿ ನೀಡಿ ಅಥವಾ ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.",
    micBusy: "ಮೈಕ್ರೊಫೋನ್ ಕಾರ್ಯನಿರತವಾಗಿದೆ ಅಥವಾ ಲಭ್ಯವಿಲ್ಲ. ಇತರ ಆ್ಯಪ್‌ಗಳನ್ನು ಮುಚ್ಚಿ ಅಥವಾ ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.",
    micNetwork: "ಧ್ವನಿ ಗುರುತಿಸುವಾಗ ನೆಟ್‌ವರ್ಕ್ ದೋಷ. ಸಂಪರ್ಕ ಪರಿಶೀಲಿಸಿ ಅಥವಾ ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.",
    micUnavailable: "ಧ್ವನಿ ಗುರುತಿಸುವ ಸೇವೆ ಈಗ ಲಭ್ಯವಿಲ್ಲ. ದಯವಿಟ್ಟು ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.",
    micStartFail: "ಮೈಕ್ರೊಫೋನ್ ಪ್ರಾರಂಭಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ ಅಥವಾ ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.",
    munimTag: "ಸಹಾಯಕ",
    tapSpeaker: "ಕೇಳಲು ಸ್ಪೀಕರ್ ಐಕಾನ್ ಒತ್ತಿರಿ",
    stopVoice: "ಧ್ವನಿ ನಿಲ್ಲಿಸಿ",
    listenLang: "ನಿಮ್ಮ ಭಾಷೆಯಲ್ಲಿ ಕೇಳಿ",
    checkingKhata: "ನಿಮ್ಮ ಅಂಗಡಿ ಖಾತೆಯನ್ನು ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ...",
    speakQuestionAria: "ಪ್ರಶ್ನೆ ಮಾತನಾಡಿ",
    commonQuestions: "ಸಾಮಾನ್ಯ ಅಂಗಡಿ ಪ್ರಶ್ನೆಗಳು",
    tapPromptDesc: "ಗ್ರಾಹಕರ ಬಾಕಿ, ಇಂದಿನ ಗಲ್ಲಾ, ವ್ಯಾಪಾರಿಗಳು ಅಥವಾ GST ತಕ್ಷಣ ನೋಡಲು ಯಾವುದೇ ಪ್ರಶ್ನೆಯನ್ನು ಒತ್ತಿರಿ.",
  },
  pa: {
    apiError: "ਹੁਣੇ ਜਾਂਚ ਨਹੀਂ ਹੋ ਸਕੀ। ਕਿਰਪਾ ਕਰਕੇ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।",
    micUnsupported: "ਇਸ ਬ੍ਰਾਊਜ਼ਰ ਵਿੱਚ ਵੌਇਸ ਇਨਪੁੱਟ ਸਮਰਥਿਤ ਨਹੀਂ ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਹੇਠਾਂ ਆਪਣਾ ਸਵਾਲ ਲਿਖੋ।",
    noSpeech: "ਕੋਈ ਆਵਾਜ਼ ਨਹੀਂ ਸੁਣੀ। ਮਾਈਕ ਦਬਾਓ ਅਤੇ ਦੁਬਾਰਾ ਬੋਲੋ।",
    micDenied: "ਮਾਈਕ੍ਰੋਫ਼ੋਨ ਦੀ ਇਜਾਜ਼ਤ ਨਹੀਂ ਮਿਲੀ। ਬ੍ਰਾਊਜ਼ਰ ਸੈਟਿੰਗਾਂ ਵਿੱਚ ਇਜਾਜ਼ਤ ਦਿਓ ਜਾਂ ਹੇਠਾਂ ਲਿਖੋ।",
    micBusy: "ਮਾਈਕ੍ਰੋਫ਼ੋਨ ਰੁੱਝਿਆ ਜਾਂ ਉਪਲਬਧ ਨਹੀਂ ਹੈ। ਹੋਰ ਐਪਸ ਬੰਦ ਕਰੋ ਜਾਂ ਹੇਠਾਂ ਲਿਖੋ।",
    micNetwork: "ਆਵਾਜ਼ ਪਛਾਣ ਦੌਰਾਨ ਨੈੱਟਵਰਕ ਗਲਤੀ। ਕਨੈਕਸ਼ਨ ਚੈੱਕ ਕਰੋ ਜਾਂ ਹੇਠਾਂ ਲਿਖੋ।",
    micUnavailable: "ਆਵਾਜ਼ ਪਛਾਣ ਸੇਵਾ ਹੁਣੇ ਉਪਲਬਧ ਨਹੀਂ ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਹੇਠਾਂ ਲਿਖੋ।",
    micStartFail: "ਮਾਈਕ੍ਰੋਫ਼ੋਨ ਸ਼ੁਰੂ ਨਹੀਂ ਹੋ ਸਕਿਆ। ਕਿਰਪਾ ਕਰਕੇ ਥੋੜ੍ਹੀ ਦੇਰ ਬਾਅਦ ਕੋਸ਼ਿਸ਼ ਕਰੋ ਜਾਂ ਹੇਠਾਂ ਲਿਖੋ।",
    munimTag: "ਮੁਨੀਮ",
    tapSpeaker: "ਸੁਣਨ ਲਈ ਸਪੀਕਰ ਆਈਕਨ 'ਤੇ ਟੈਪ ਕਰੋ",
    stopVoice: "ਆਵਾਜ਼ ਰੋਕੋ",
    listenLang: "ਆਪਣੀ ਭਾਸ਼ਾ ਵਿੱਚ ਸੁਣੋ",
    checkingKhata: "ਤੁਹਾਡੀ ਦੁਕਾਨ ਦਾ ਖਾਤਾ ਜਾਂਚਿਆ ਜਾ ਰਿਹਾ ਹੈ...",
    speakQuestionAria: "ਸਵਾਲ ਬੋਲੋ",
    commonQuestions: "ਦੁਕਾਨ ਦੇ ਆਮ ਸਵਾਲ",
    tapPromptDesc: "ਗਾਹਕਾਂ ਦਾ ਬਕਾਇਆ, ਅੱਜ ਦਾ ਗੱਲਾ, ਵਪਾਰੀ ਜਾਂ GST ਤੁਰੰਤ ਦੇਖਣ ਲਈ ਕਿਸੇ ਵੀ ਸਵਾਲ 'ਤੇ ਟੈਪ ਕਰੋ।",
  },
  ml: {
    apiError: "ഇപ്പോൾ പരിശോധിക്കാനായില്ല. ദയവായി വീണ്ടും ശ്രമിക്കുക.",
    micUnsupported: "ഈ ബ്രൗസറിൽ വോയ്സ് ഇൻപുട്ട് പിന്തുണയ്ക്കുന്നില്ല. ദയവായി ചുവടെ ടൈപ്പ് ചെയ്യുക.",
    noSpeech: "ശബ്ദം ഒന്നും കേട്ടില്ല. മൈക്ക് ടാപ്പ് ചെയ്ത് വീണ്ടും സംസാരിക്കുക.",
    micDenied: "മൈക്രോഫോൺ അനുമതി നിഷേധിച്ചു. ബ്രൗസർ ക്രമീകരണങ്ങളിൽ അനുമതി നൽകുക അല്ലെങ്കിൽ ചുവടെ ടൈപ്പ് ചെയ്യുക.",
    micBusy: "മൈക്രോഫോൺ തിരക്കിലാണ് അല്ലെങ്കിൽ ലഭ്യമല്ല. മറ്റ് ആപ്പുകൾ അടയ്ക്കുക അല്ലെങ്കിൽ ചുവടെ ടൈപ്പ് ചെയ്യുക.",
    micNetwork: "വോയ്സ് തിരിച്ചറിയലിൽ നെറ്റ്‌വർക്ക് പിശക്. കണക്ഷൻ പരിശോധിക്കുക അല്ലെങ്കിൽ ചുവടെ ടൈപ്പ് ചെയ്യുക.",
    micUnavailable: "വോയ്സ് തിരിച്ചറിയൽ സേവനം ഇപ്പോൾ ലഭ്യമല്ല. ദയവായി ചുവടെ ടൈപ്പ് ചെയ്യുക.",
    micStartFail: "മൈക്രോഫോൺ തുടങ്ങാനായില്ല. അല്പസമയത്തിന് ശേഷം വീണ്ടും ശ്രമിക്കുക അല്ലെങ്കിൽ ചുവടെ ടൈപ്പ് ചെയ്യുക.",
    munimTag: "സഹായി",
    tapSpeaker: "കേൾക്കാൻ സ്പീക്കർ ഐക്കൺ ടാപ്പ് ചെയ്യുക",
    stopVoice: "ശബ്ദം നിർത്തുക",
    listenLang: "നിങ്ങളുടെ ഭാഷയിൽ കേൾക്കുക",
    checkingKhata: "നിങ്ങളുടെ കടയുടെ ഖാത പരിശോധിക്കുന്നു...",
    speakQuestionAria: "ചോദ്യം പറയുക",
    commonQuestions: "കടയിലെ സാധാരണ ചോദ്യങ്ങൾ",
    tapPromptDesc: "ഉപഭോക്താക്കളുടെ ബാക്കി, ഇന്നത്തെ ഗല്ല, വ്യാപാരികൾ അല്ലെങ്കിൽ GST ഉടൻ അറിയാൻ ഏതെങ്കിലും ചോദ്യം ടാപ്പ് ചെയ്യുക.",
  },
  bho: {
    apiError: "अभी जांच ना हो पाइल। फिर से कोशिश करीं।",
    micUnsupported: "ई ब्राउज़र में आवाज वाला फीचर नइखे। नीचे सवाल लिखीं।",
    noSpeech: "कवनो आवाज ना सुनाइल। माइक दबा के फिर से बोलीं।",
    micDenied: "माइक्रोफ़ोन के इजाजत नइखे मिलल। ब्राउज़र सेटिंग से इजाजत दीं भा नीचे लिखीं।",
    micBusy: "माइक्रोफ़ोन व्यस्त बा भा काम नइखे करत। दोसर ऐप बंद करीं भा नीचे लिखीं।",
    micNetwork: "आवाज पहचाने में नेटवर्क दिक्कत आइल। कनेक्शन देखीं भा नीचे लिखीं।",
    micUnavailable: "आवाज सेवा अभी उपलब्ध नइखे। कृपया नीचे लिखीं।",
    micStartFail: "माइक्रोफ़ोन शुरू ना हो पाइल। तनी रुक के फिर कोशिश करीं भा नीचे लिखीं।",
    munimTag: "मुनीम",
    tapSpeaker: "सुने खातिर स्पीकर आइकन दबाईं",
    stopVoice: "आवाज रोकीं",
    listenLang: "अपना भाषा में सुनीं",
    checkingKhata: "राउर दोकान के खाता देखल जा रहल बा...",
    speakQuestionAria: "सवाल बोलीं",
    commonQuestions: "दोकान के आम सवाल",
    tapPromptDesc: "ग्राहक के बाकी, आज के गल्ला, व्यापारी भा GST तुरंत देखे खातिर कवनो सवाल पर दबाईं।",
  },
  or: {
    apiError: "ଏବେ ଯାଞ୍ଚ କରାଯାଇପାରିଲା ନାହିଁ। ଦୟାକରି ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।",
    micUnsupported: "ଏହି ବ୍ରାଉଜରରେ ଭଏସ୍ ଇନପୁଟ୍ ସମର୍ଥିତ ନୁହେଁ। ଦୟାକରି ତଳେ ପ୍ରଶ୍ନ ଲେଖନ୍ତୁ।",
    noSpeech: "କୌଣସି ସ୍ୱର ଶୁଣାଗଲା ନାହିଁ। ମାଇକ୍ ଦବାଇ ପୁଣି କୁହନ୍ତୁ।",
    micDenied: "ମାଇକ୍ରୋଫୋନ୍ ଅନୁମତି ମନା କରାଯାଇଛି। ବ୍ରାଉଜର୍ ସେଟିଂରେ ଅନୁମତି ଦିଅନ୍ତୁ କିମ୍ବା ତଳେ ଲେଖନ୍ତୁ।",
    micBusy: "ମାଇକ୍ରୋଫୋନ୍ ବ୍ୟସ୍ତ କିମ୍ବା ଉପଲବ୍ଧ ନାହିଁ। ଅନ୍ୟ ଆପ୍ ବନ୍ଦ କରନ୍ତୁ କିମ୍ବା ତଳେ ଲେଖନ୍ତୁ।",
    micNetwork: "ସ୍ୱର ଚିହ୍ନଟ ବେଳେ ନେଟୱାର୍କ ତ୍ରୁଟି। ସଂଯୋଗ ଯାଞ୍ଚ କରନ୍ତୁ କିମ୍ବା ତଳେ ଲେଖନ୍ତୁ।",
    micUnavailable: "ସ୍ୱର ଚିହ୍ନଟ ସେବା ଏବେ ଉପଲବ୍ଧ ନାହିଁ। ଦୟାକରି ତଳେ ଲେଖନ୍ତୁ।",
    micStartFail: "ମାଇକ୍ରୋଫୋନ୍ ଆରମ୍ଭ ହୋଇପାରିଲା ନାହିଁ। କିଛି ସମୟ ପରେ ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ କିମ୍ବା ତଳେ ଲେଖନ୍ତୁ।",
    munimTag: "ସହାୟକ",
    tapSpeaker: "ଶୁଣିବାକୁ ସ୍ପିକର ଆଇକନ୍ ଟ୍ୟାପ୍ କରନ୍ତୁ",
    stopVoice: "ସ୍ୱର ବନ୍ଦ କରନ୍ତୁ",
    listenLang: "ଆପଣଙ୍କ ଭାଷାରେ ଶୁଣନ୍ତୁ",
    checkingKhata: "ଆପଣଙ୍କ ଦୋକାନ ଖାତା ଯାଞ୍ଚ ହେଉଛି...",
    speakQuestionAria: "ପ୍ରଶ୍ନ କୁହନ୍ତୁ",
    commonQuestions: "ଦୋକାନର ସାଧାରଣ ପ୍ରଶ୍ନ",
    tapPromptDesc: "ଗ୍ରାହକ ବାକି, ଆଜିର ଗଲ୍ଲା, ବେପାରୀ କିମ୍ବା GST ତୁରନ୍ତ ଦେଖିବାକୁ ଯେକୌଣସି ପ୍ରଶ୍ନରେ ଟ୍ୟାପ୍ କରନ୍ତୁ।",
  },
};

const containerVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.05 },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: 0.28, ease: [0.16, 1, 0.3, 1] } },
};

export default function SrutikAIPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { t, lang, langMeta } = useT();
  const A = AI_PAGE_COPY[lang] || AI_PAGE_COPY.en;

  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [micError, setMicError] = useState("");
  const [speakingIdx, setSpeakingIdx] = useState(null);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [shopSnapshot, setShopSnapshot] = useState(null);
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      text: WELCOME_GREETINGS[lang] || WELCOME_GREETINGS.en,
      language: lang,
      highlights: [],
      actions: [],
    },
  ]);
  const threadRef = useRef(null);
  const recRef = useRef(null);
  const micSettleTimerRef = useRef(null);
  const micTranscriptRef = useRef("");
  const micCommitRef = useRef(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "auto" });
      const saved = localStorage.getItem("srutik_auto_speak");
      if (saved !== null) setAutoSpeak(saved === "true");
    }
  }, []);

  useEffect(() => {
    setMessages((prev) =>
      prev.length === 1 && prev[0].role === "assistant"
        ? [{ ...prev[0], text: WELCOME_GREETINGS[lang] || WELCOME_GREETINGS.en, language: lang }]
        : prev
    );
  }, [lang]);

  useEffect(() => {
    if (!authLoading && user) {
      apiClient
        .getMLOverview()
        .then((r) => {
          if (r?.success && r.data) setShopSnapshot(r.data);
        })
        .catch(() => {});
    }
    return () => {
      stopIndianSpeech();
      if (recRef.current) {
        try {
          recRef.current.onresult = null;
          recRef.current.onerror = null;
          recRef.current.onend = null;
          recRef.current.abort();
        } catch {}
        recRef.current = null;
      }
    };
  }, [authLoading, user]);

  // Scroll only inside the chat thread after user interaction, never pulling the window down on load.
  useEffect(() => {
    if ((messages.length > 1 || busy) && threadRef.current) {
      threadRef.current.scrollTo({
        top: threadRef.current.scrollHeight,
        behavior: "smooth",
      });
    }
  }, [messages, busy]);

  const starterPrompts = langMeta.aiStarterPrompts || [];

  const sendMessage = async (overrideText) => {
    const q = (overrideText ?? input).trim();
    if (!q || busy) return;
    unlockIndianAudio();
    stopIndianSpeech();
    setSpeakingIdx(null);
    setInput("");
    const assistantMsgIndex = messages.length + 1;
    setMessages((prev) => [...prev, { role: "user", text: q }]);
    setBusy(true);
    try {
      const res = await apiClient.askSrutikAI(q, lang);
      if (res?.success && res.data) {
        const replyLang = res.data.language || lang;
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            text: res.data.answer,
            language: replyLang,
            highlights: res.data.highlights || [],
            actions: res.data.actions || [],
            intent: res.data.intent,
          },
        ]);
        if (autoSpeak && res.data.answer) {
          speakInIndianLanguage(res.data.answer, replyLang, {
            onStart: () => setSpeakingIdx(assistantMsgIndex),
            onEnd: () => setSpeakingIdx(null),
          });
        }
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: err.message || A.apiError, language: lang },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const toggleMic = () => {
    setMicError("");
    if (listening) {
      if (micSettleTimerRef.current) {
        clearTimeout(micSettleTimerRef.current);
        micSettleTimerRef.current = null;
      }
      try { recRef.current?.stop(); } catch {}
      setListening(false);
      const captured = micTranscriptRef.current.trim();
      if (captured && micCommitRef.current) {
        micCommitRef.current(captured);
      }
      return;
    }
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setMicError(A.micUnsupported);
      return;
    }
    unlockIndianAudio();
    stopIndianSpeech();
    setSpeakingIdx(null);
    if (micSettleTimerRef.current) {
      clearTimeout(micSettleTimerRef.current);
      micSettleTimerRef.current = null;
    }
    micTranscriptRef.current = "";
    try { recRef.current?.abort(); } catch {}
    const rec = new SpeechRecognition();
    rec.lang = getSpeechLocale(lang);
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    let handledFinal = false;

    const commitMic = (explicitTxt) => {
      if (handledFinal) return;
      handledFinal = true;
      micCommitRef.current = null;
      if (micSettleTimerRef.current) {
        clearTimeout(micSettleTimerRef.current);
        micSettleTimerRef.current = null;
      }
      const txt = String(explicitTxt ?? micTranscriptRef.current ?? "").trim();
      setListening(false);
      if (txt) {
        sendMessage(txt);
      } else {
        setMicError(A.noSpeech);
      }
    };
    micCommitRef.current = commitMic;

    rec.onstart = () => setListening(true);
    rec.onresult = (e) => {
      if (handledFinal) return;
      let finalText = "";
      let interimText = "";
      for (let i = 0; i < e.results.length; i += 1) {
        const piece = (e.results[i]?.[0]?.transcript || "").trim();
        if (!piece) continue;
        if (e.results[i].isFinal) {
          finalText = finalText ? `${finalText} ${piece}` : piece;
        } else {
          interimText = interimText ? `${interimText} ${piece}` : piece;
        }
      }
      const combined = [finalText, interimText].filter(Boolean).join(" ").trim();
      if (combined) {
        micTranscriptRef.current = combined;
        setInput(combined);
      }
      if (micSettleTimerRef.current) {
        clearTimeout(micSettleTimerRef.current);
        micSettleTimerRef.current = null;
      }
      if (finalText && !interimText) {
        micSettleTimerRef.current = setTimeout(() => commitMic(), 550);
      }
    };
    rec.onerror = (e) => {
      if (micSettleTimerRef.current) {
        clearTimeout(micSettleTimerRef.current);
        micSettleTimerRef.current = null;
      }
      setListening(false);
      const code = e?.error;
      if (code === "aborted") return;
      if (code === "no-speech" && micTranscriptRef.current.trim()) {
        commitMic();
        return;
      }
      if (code === "not-allowed" || code === "service-not-allowed") {
        setMicError(A.micDenied);
      } else if (code === "no-speech") {
        setMicError(A.noSpeech);
      } else if (code === "audio-capture") {
        setMicError(A.micBusy);
      } else if (code === "network") {
        setMicError(A.micNetwork);
      } else {
        setMicError(A.micUnavailable);
      }
    };
    rec.onend = () => {
      setListening(false);
      if (!handledFinal && micTranscriptRef.current.trim()) {
        commitMic();
      }
    };
    recRef.current = rec;
    try {
      rec.start();
    } catch {
      micCommitRef.current = null;
      setListening(false);
      recRef.current = null;
      setMicError(A.micStartFail);
    }
  };

  const speakMessage = (idx, txt, msgLang) => {
    if (speakingIdx === idx) {
      stopIndianSpeech();
      setSpeakingIdx(null);
      return;
    }
    unlockIndianAudio();
    speakInIndianLanguage(txt, msgLang || lang, {
      onStart: () => setSpeakingIdx(idx),
      onEnd: () => setSpeakingIdx(null),
    });
  };

  const toggleAutoSpeak = () => {
    const next = !autoSpeak;
    setAutoSpeak(next);
    if (typeof window !== "undefined") {
      localStorage.setItem("srutik_auto_speak", String(next));
    }
    if (!next) {
      stopIndianSpeech();
      setSpeakingIdx(null);
    }
  };

  const repaymentRate =
    shopSnapshot?.portfolioHealth?.collectionRate ??
    shopSnapshot?.portfolioHealth?.avgRepaymentProbability;

  return (
    <div className="min-h-screen bg-[#F4F9FD] pb-32 lg:pb-12 pt-6 px-4 sm:px-6">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="max-w-5xl mx-auto space-y-5"
      >
        <PageHeader
          title={t("aiTitle", "Srutik AI")}
          subtitle={t("aiSubtitle", "Your shop helper in 12 Indian languages")}
          action={
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={toggleAutoSpeak}
                className={`h-9 px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  autoSpeak
                    ? "bg-blue-50 text-[#1579E6] border-blue-200"
                    : "bg-white text-slate-600 border-slate-200"
                }`}
              >
                {autoSpeak ? <Volume2 size={14} className="shrink-0" /> : <VolumeX size={14} className="shrink-0" />}
                <span className="whitespace-nowrap">
                  {autoSpeak ? t("voiceOn", "Voice On") : t("voiceOff", "Voice Off")}
                </span>
              </button>
              <span className="h-9 px-3 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 inline-flex items-center whitespace-nowrap shrink-0">
                {langMeta.nativeLabel}
              </span>
            </div>
          }
        />

        {/* Shop Snapshot Cards — equal height & baseline-locked values */}
        {shopSnapshot && (
          <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="show"
            className="grid grid-cols-2 md:grid-cols-4 gap-3 items-stretch"
          >
            <motion.div variants={itemVariants} className="h-full">
              <Card className="p-4 h-full flex flex-col justify-between gap-2 hover:border-slate-300">
                <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
                  <TrendingUp size={14} className="text-[#1579E6] shrink-0" />
                  <span className="truncate">{t("expectedThisWeek", "Expected weekly")}</span>
                </div>
                <p className="text-xl font-bold text-slate-900 font-display leading-none tabular-nums">
                  ₹{Number(shopSnapshot.cashflow7d?.predictedInflowTotal || 0).toLocaleString("en-IN")}
                </p>
              </Card>
            </motion.div>
            <motion.div variants={itemVariants} className="h-full">
              <Card className="p-4 h-full flex flex-col justify-between gap-2 hover:border-slate-300">
                <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
                  <ShieldCheck size={14} className="text-[#1579E6] shrink-0" />
                  <span className="truncate">{t("collectionRate", "Collection rate")}</span>
                </div>
                <p className="text-xl font-bold text-slate-900 font-display leading-none tabular-nums">
                  {repaymentRate !== null && repaymentRate !== undefined ? `${repaymentRate}%` : "0%"}
                </p>
              </Card>
            </motion.div>
            <motion.div variants={itemVariants} className="h-full">
              <Card className="p-4 h-full flex flex-col justify-between gap-2 hover:border-slate-300">
                <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
                  <Users size={14} className="text-slate-500 shrink-0" />
                  <span className="truncate">{t("aiFollowUpsNeeded", "Follow-ups")}</span>
                </div>
                <p className="text-xl font-bold text-slate-900 font-display leading-none tabular-nums">
                  {shopSnapshot.portfolioHealth?.highRiskCustomers ?? 0}
                </p>
              </Card>
            </motion.div>
            <motion.div variants={itemVariants} className="h-full">
              <Card className="p-4 h-full flex flex-col justify-between gap-2 hover:border-slate-300">
                <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
                  <AlertCircle size={14} className="text-slate-500 shrink-0" />
                  <span className="truncate">{t("aiChecksFlagged", "Checks flagged")}</span>
                </div>
                <p className="text-xl font-bold text-slate-900 font-display leading-none tabular-nums">
                  {shopSnapshot.anomalies?.length || 0}
                </p>
              </Card>
            </motion.div>
          </motion.div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Chat Thread */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-8"
          >
            <Card className="flex flex-col h-[480px] sm:h-[520px] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#1579E6] flex items-center justify-center shrink-0">
                    <Sparkles size={17} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">{t("aiTitle", "Srutik AI")} {A.munimTag}</p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {langMeta.nativeLabel} · {A.tapSpeaker}
                    </p>
                  </div>
                </div>
              </div>

              <div ref={threadRef} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5">
                {messages.map((m, idx) => (
                  <motion.div
                    key={idx}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        m.role === "user"
                          ? "bg-[#1579E6] text-white"
                          : "bg-slate-50 text-slate-800 border border-slate-200"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <p className="whitespace-pre-line">{m.text}</p>
                        {m.role === "assistant" && (
                          <button
                            onClick={() => speakMessage(idx, m.text, m.language || lang)}
                            title={speakingIdx === idx ? A.stopVoice : A.listenLang}
                            className={`p-1.5 rounded-lg border cursor-pointer shrink-0 transition-colors ${
                              speakingIdx === idx
                                ? "bg-[#1579E6] text-white border-[#1579E6]"
                                : "bg-white text-slate-500 border-slate-200 hover:border-[#1579E6]"
                            }`}
                          >
                            {speakingIdx === idx ? <Square size={13} /> : <Volume2 size={14} />}
                          </button>
                        )}
                      </div>

                      {Array.isArray(m.highlights) && m.highlights.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-3">
                          {m.highlights.map((h) => (
                            <div
                              key={h.label}
                              className="p-2.5 rounded-xl bg-white border border-slate-200"
                            >
                              <p className="text-[11px] text-slate-500">{h.label}</p>
                              <p className="text-xs font-bold text-slate-900 tabular-nums mt-0.5">
                                {h.value}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}

                      {Array.isArray(m.actions) && m.actions.length > 0 && (
                        <div className="flex flex-wrap gap-2 mt-3">
                          {m.actions.map((a) => (
                            <button
                              key={a.label}
                              onClick={() => router.push(a.href)}
                              className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-[#1579E6] text-xs font-semibold text-slate-800 flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              {a.label} <ArrowRight size={12} />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </motion.div>
                ))}
                {busy && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="flex items-center gap-2 text-xs text-slate-500"
                  >
                    <span className="w-2 h-2 rounded-full bg-[#1579E6] animate-pulse" />
                    {A.checkingKhata}
                  </motion.div>
                )}
              </div>

              {micError && (
                <div className="mx-3.5 mt-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
                  <AlertCircle size={14} className="shrink-0 text-amber-600" />
                  <span>{micError}</span>
                </div>
              )}

              <div className="p-3.5 border-t border-slate-100 flex items-center gap-2 bg-white">
                <button
                  onClick={toggleMic}
                  aria-label={A.speakQuestionAria}
                  className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                    listening
                      ? "bg-red-600 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  <Mic size={18} />
                </button>
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && sendMessage()}
                  placeholder={t("aiAskPlaceholder", `Ask in ${langMeta.nativeLabel}...`)}
                  className="flex-1 min-w-0 px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#1579E6]"
                />
                <button
                  onClick={() => sendMessage()}
                  disabled={!input.trim() || busy}
                  className="h-11 px-4 rounded-xl bg-[#1579E6] hover:bg-[#0D3E7C] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer shrink-0 transition-colors"
                >
                  <Send size={14} /> {t("assistantAskBtn", "Ask")}
                </button>
              </div>
            </Card>
          </motion.div>

          {/* Localized Suggested Questions */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-4"
          >
            <Card className="p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">
                {A.commonQuestions} ({langMeta.nativeLabel})
              </h3>
              <p className="text-xs text-slate-500">
                {A.tapPromptDesc}
              </p>
              <div className="space-y-2 pt-1">
                {starterPrompts.map((p) => (
                  <motion.button
                    key={p}
                    whileHover={{ x: 2 }}
                    whileTap={{ scale: 0.99 }}
                    onClick={() => sendMessage(p)}
                    className="w-full text-left px-3.5 py-3 rounded-xl bg-slate-50 hover:bg-blue-50/60 border border-slate-200/80 hover:border-blue-200 text-xs font-medium text-slate-800 flex items-center justify-between gap-2 cursor-pointer transition-colors"
                  >
                    <span>{p}</span>
                    <ArrowRight size={13} className="text-slate-400 shrink-0" />
                  </motion.button>
                ))}
              </div>
            </Card>
          </motion.div>
        </div>
      </motion.div>
    </div>
  );
}
