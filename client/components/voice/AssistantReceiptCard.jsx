"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  CheckCircle2,
  XCircle,
  Ban,
  Share2,
  ArrowRight,
  Receipt,
  Loader2,
  RotateCcw,
  Calendar,
  Trash2,
} from "lucide-react";
import { useT } from "@/lib/i18n";

function formatISTDateShort(dateKey) {
  if (!dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(String(dateKey).trim())) return "";
  const d = new Date(`${String(dateKey).trim()}T12:00:00+05:30`);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

const TYPE_META = {
  credit: {
    label: "Credit Given (Udhaar)",
    short: "Credit",
    badgeClass: "bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-900/50",
    amountClass: "text-red-600 dark:text-red-400",
  },
  payment: {
    label: "Payment Received",
    short: "Payment",
    badgeClass: "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900/50",
    amountClass: "text-emerald-700 dark:text-emerald-400",
  },
  cashbook_in: {
    label: "Cash In (Sales)",
    short: "Cash In",
    badgeClass: "bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-900/50",
    amountClass: "text-blue-600 dark:text-blue-400",
  },
  cashbook_out: {
    label: "Cash Out (Expense)",
    short: "Expense",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    amountClass: "text-slate-900",
  },
};

export const RECEIPT_COPY = {
  en: {
    previewMsg: (name, amt, typeLabel) =>
      `Receipt preview is ready: ₹${amt} (${typeLabel}) for ${name}. Say "Save" or tap Confirm to save, or Cancel to discard.`,
    savedMsg: (name, amt) =>
      `Your entry has been saved! ₹${amt} for ${name} is now recorded in your ledger.`,
    savedOfflineMsg: (name, amt) =>
      `Saved offline! ₹${amt} for ${name} will sync automatically when you are back online.`,
    previewCancelledMsg: () =>
      `Okay, this receipt is cancelled. Nothing was saved to your ledger.`,
    savedCancelledMsg: (name, amt) =>
      `This receipt for ₹${amt} (${name}) has been cancelled and removed from your ledger.`,
    saveErrorMsg: () =>
      `Sorry, I could not save this receipt right now. Please check the details and try again.`,
    cancelErrorMsg: () =>
      `Sorry, I could not cancel this receipt on the server right now. Please try again.`,
  },
  hi: {
    previewMsg: (name, amt, typeLabel) =>
      `रसीद प्रीव्यू तैयार है: ${name} के लिए ₹${amt} (${typeLabel})। सेव करने के लिए "कन्फर्म" दबाएँ या रद्द करने के लिए "कैंसिल" करें।`,
    savedMsg: (name, amt) =>
      `आपका हिसाब सेव हो गया है! ${name} के ₹${amt} खाते में दर्ज कर दिए गए हैं।`,
    savedOfflineMsg: (name, amt) =>
      `ऑफ़लाइन सेव किया गया है! नेटवर्क आने पर ${name} के ₹${amt} अपने आप खाते में जुड़ जाएँगे।`,
    previewCancelledMsg: () =>
      `ठीक है, यह रसीद रद्द की जाती है। आपका कोई हिसाब सेव नहीं किया गया।`,
    savedCancelledMsg: (name, amt) =>
      `यह रसीद रद्द की जाती है। ${name} के ₹${amt} का हिसाब खाते से हटा दिया गया है।`,
    saveErrorMsg: () =>
      `माफ़ कीजिए, अभी यह रसीद सेव नहीं हो सकी। कृपया विवरण जाँचकर दोबारा कोशिश करें।`,
    cancelErrorMsg: () =>
      `माफ़ कीजिए, अभी यह रसीद रद्द नहीं हो सकी। कृपया थोड़ी देर बाद दोबारा कोशिश करें।`,
  },
  mr: {
    previewMsg: (name, amt, typeLabel) =>
      `पावतीचा प्रीव्ह्यू तयार आहे: ${name} साठी ₹${amt} (${typeLabel}). सेव्ह करण्यासाठी कन्फर्म करा किंवा रद्द करा.`,
    savedMsg: (name, amt) =>
      `तुमचा हिशोब सेव्ह झाला आहे! ${name} चे ₹${amt} खात्यात नोंदवले गेले आहेत.`,
    savedOfflineMsg: (name, amt) =>
      `ऑफलाइन सेव्ह झाले आहे! इंटरनेट आल्यावर ${name} चे ₹${amt} आपोआप सिंक होतील.`,
    previewCancelledMsg: () =>
      `ठीक आहे, ही पावती रद्द करण्यात येत आहे. कोणताही हिशोब सेव्ह झालेला नाही.`,
    savedCancelledMsg: (name, amt) =>
      `ही पावती रद्द करण्यात आली आहे आणि ${name} चा ₹${amt} चा हिशोब काढला गेला आहे.`,
    saveErrorMsg: () => `माफ करा, ही पावती सेव्ह करता आली नाही. कृपया पुन्हा प्रयत्न करा.`,
    cancelErrorMsg: () => `माफ करा, ही पावती रद्द करता आली नाही. कृपया पुन्हा प्रयत्न करा.`,
  },
  gu: {
    previewMsg: (name, amt, typeLabel) =>
      `રસીદ પ્રિવ્યૂ તૈયાર છે: ${name} માટે ₹${amt} (${typeLabel}). સેવ કરવા કન્ફર્મ કરો અથવા રદ કરો.`,
    savedMsg: (name, amt) =>
      `તમારો હિસાબ સેવ થઈ ગયો છે! ${name} ના ₹${amt} ખાતામાં નોંધાઈ ગયા છે.`,
    savedOfflineMsg: (name, amt) =>
      `ઓફલાઈન સેવ થયું છે! ઇન્ટરનેટ આવતાં ${name} ના ₹${amt} સિંક થઈ જશે.`,
    previewCancelledMsg: () =>
      `ઠીક છે, આ રસીદ રદ કરવામાં આવે છે. કોઈ હિસાબ સેવ થયો નથી.`,
    savedCancelledMsg: (name, amt) =>
      `આ રસીદ રદ કરવામાં આવી છે અને ${name} ના ₹${amt} નો હિસાબ હટાવી દેવાયો છે.`,
    saveErrorMsg: () => `માફ કરશો, આ રસીદ સેવ થઈ શકી નથી. ફરી પ્રયાસ કરો.`,
    cancelErrorMsg: () => `માફ કરશો, આ રસીદ રદ થઈ શકી નથી. ફરી પ્રયાસ કરો.`,
  },
  bn: {
    previewMsg: (name, amt, typeLabel) =>
      `রসিদের প্রিভিউ তৈরি: ${name}-এর জন্য ₹${amt} (${typeLabel})। সেভ করতে কনফার্ম করুন অথবা বাতিল করুন।`,
    savedMsg: (name, amt) =>
      `আপনার হিসাব সেভ হয়ে গেছে! ${name}-এর ₹${amt} খাতায় লেখা হয়েছে।`,
    savedOfflineMsg: (name, amt) =>
      `অফলাইনে সেভ হয়েছে! নেটওয়ার্ক এলে ${name}-এর ₹${amt} সিঙ্ক হবে।`,
    previewCancelledMsg: () =>
      `ঠিক আছে, এই রসিদ বাতিল করা হলো। কোনো হিসাব সেভ করা হয়নি।`,
    savedCancelledMsg: (name, amt) =>
      `এই রসিদ বাতিল করা হয়েছে এবং ${name}-এর ₹${amt}-এর হিসাব মুছে ফেলা হয়েছে।`,
    saveErrorMsg: () => `দুঃখিত, রসিদটি সেভ করা যায়নি। আবার চেষ্টা করুন।`,
    cancelErrorMsg: () => `দুঃখিত, রসিদটি বাতিল করা যায়নি। আবার চেষ্টা করুন।`,
  },
  te: {
    previewMsg: (name, amt, typeLabel) =>
      `రసీదు ప్రివ్యూ సిద్ధంగా ఉంది: ${name} కోసం ₹${amt} (${typeLabel}). సేవ్ చేయడానికి కన్ఫర్మ్ నొక్కండి లేదా రద్దు చేయండి.`,
    savedMsg: (name, amt) =>
      `మీ లెక్క సేవ్ అయింది! ${name} కు ₹${amt} ఖాతాలో నమోదు చేయబడింది.`,
    savedOfflineMsg: (name, amt) =>
      `ఆఫ్‌లైన్‌లో సేవ్ అయింది! నెట్‌వర్క్ రాగానే ${name} యొక్క ₹${amt} సింక్ అవుతుంది.`,
    previewCancelledMsg: () =>
      `సరే, ఈ రసీదు రద్దు చేయబడింది. ఖాతాలో ఏమీ సేవ్ కాలేదు.`,
    savedCancelledMsg: (name, amt) =>
      `ఈ రసీదు రద్దు చేయబడింది మరియు ${name} యొక్క ₹${amt} లెక్క తొలగించబడింది.`,
    saveErrorMsg: () => `క్షమించండి, ఈ రసీదు సేవ్ కాలేదు. మళ్ళీ ప్రయత్నించండి.`,
    cancelErrorMsg: () => `క్షమించండి, ఈ రసీదు రద్దు కాలేదు. మళ్ళీ ప్రయత్నించండి.`,
  },
  ta: {
    previewMsg: (name, amt, typeLabel) =>
      `ரசீது முன்னோட்டம் தயார்: ${name} க்கு ₹${amt} (${typeLabel}). சேமிக்க உறுதிசெய்யவும் அல்லது ரத்து செய்யவும்.`,
    savedMsg: (name, amt) =>
      `உங்கள் கணக்கு சேமிக்கப்பட்டது! ${name} க்கு ₹${amt} பதிவாகியுள்ளது.`,
    savedOfflineMsg: (name, amt) =>
      `ஆஃப்லைனில் சேமிக்கப்பட்டது! இணையம் வந்ததும் ${name} இன் ₹${amt} சேரும்.`,
    previewCancelledMsg: () =>
      `சரி, இந்த ரசீது ரத்து செய்யப்படுகிறது. எந்த கணக்கும் சேமிக்கப்படவில்லை.`,
    savedCancelledMsg: (name, amt) =>
      `இந்த ரசீது ரத்து செய்யப்பட்டு ${name} இன் ₹${amt} கணக்கு நீக்கப்பட்டது.`,
    saveErrorMsg: () => `மன்னிக்கவும், ரசீதைச் சேமிக்க முடியவில்லை. மீண்டும் முயற்சிக்கவும்.`,
    cancelErrorMsg: () => `மன்னிக்கவும், ரசீதை ரத்து செய்ய முடியவில்லை. மீண்டும் முயற்சிக்கவும்.`,
  },
  kn: {
    previewMsg: (name, amt, typeLabel) =>
      `ರಶೀದಿ ಪೂರ್ವವೀಕ್ಷಣೆ ಸಿದ್ಧವಾಗಿದೆ: ${name} ಅವರಿಗೆ ₹${amt} (${typeLabel}). ಉಳಿಸಲು ದೃಢೀಕರಿಸಿ ಅಥವಾ ರದ್ದುಗೊಳಿಸಿ.`,
    savedMsg: (name, amt) =>
      `ನಿಮ್ಮ ಲೆಕ್ಕ ಉಳಿಸಲಾಗಿದೆ! ${name} ಅವರ ₹${amt} ಖಾತೆಯಲ್ಲಿ ದಾಖಲಾಗಿದೆ.`,
    savedOfflineMsg: (name, amt) =>
      `ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ! ನೆಟ್‌ವರ್ಕ್ ಬಂದಾಗ ${name} ಅವರ ₹${amt} ಸಿಂಕ್ ಆಗುತ್ತದೆ.`,
    previewCancelledMsg: () =>
      `ಸರಿ, ಈ ರಶೀದಿಯನ್ನು ರದ್ದುಗೊಳಿಸಲಾಗಿದೆ. ಯಾವುದೇ ಲೆಕ್ಕ ಉಳಿಸಲಾಗಿಲ್ಲ.`,
    savedCancelledMsg: (name, amt) =>
      `ಈ ರಶೀದಿಯನ್ನು ರದ್ದುಗೊಳಿಸಿ ${name} ಅವರ ₹${amt} ಲೆಕ್ಕವನ್ನು ತೆಗೆದುಹಾಕಲಾಗಿದೆ.`,
    saveErrorMsg: () => `ಕ್ಷಮಿಸಿ, ರಶೀದಿ ಉಳಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.`,
    cancelErrorMsg: () => `ಕ್ಷಮಿಸಿ, ರಶೀದಿ ರದ್ದುಗೊಳಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.`,
  },
  pa: {
    previewMsg: (name, amt, typeLabel) =>
      `ਰਸੀਦ ਪ੍ਰੀਵਿਊ ਤਿਆਰ ਹੈ: ${name} ਲਈ ₹${amt} (${typeLabel})। ਸੇਵ ਕਰਨ ਲਈ ਕਨਫਰਮ ਕਰੋ ਜਾਂ ਰੱਦ ਕਰੋ।`,
    savedMsg: (name, amt) =>
      `ਤੁਹਾਡਾ ਹਿਸਾਬ ਸੇਵ ਹੋ ਗਿਆ ਹੈ! ${name} ਦੇ ₹${amt} ਖਾਤੇ ਵਿੱਚ ਦਰਜ ਕਰ ਦਿੱਤੇ ਗਏ ਹਨ।`,
    savedOfflineMsg: (name, amt) =>
      `ਆਫਲਾਈਨ ਸੇਵ ਹੋ ਗਿਆ ਹੈ! ਨੈੱਟਵਰਕ ਆਉਣ 'ਤੇ ${name} ਦੇ ₹${amt} ਸਿੰਕ ਹੋ ਜਾਣਗੇ।`,
    previewCancelledMsg: () =>
      `ਠੀਕ ਹੈ, ਇਹ ਰਸੀਦ ਰੱਦ ਕੀਤੀ ਜਾਂਦੀ ਹੈ। ਕੋਈ ਹਿਸਾਬ ਸੇਵ ਨਹੀਂ ਹੋਇਆ।`,
    savedCancelledMsg: (name, amt) =>
      `ਇਹ ਰਸੀਦ ਰੱਦ ਕਰ ਦਿੱਤੀ ਗਈ ਹੈ ਅਤੇ ${name} ਦਾ ₹${amt} ਦਾ ਹਿਸਾਬ ਹਟਾ ਦਿੱਤਾ ਗਿਆ ਹੈ।`,
    saveErrorMsg: () => `ਮਾਫ਼ ਕਰਨਾ, ਰਸੀਦ ਸੇਵ ਨਹੀਂ ਹੋ ਸਕੀ। ਕਿਰਪਾ ਕਰਕੇ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।`,
    cancelErrorMsg: () => `ਮਾਫ਼ ਕਰਨਾ, ਰਸੀਦ ਰੱਦ ਨਹੀਂ ਹੋ ਸਕੀ। ਕਿਰਪਾ ਕਰਕੇ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।`,
  },
  ml: {
    previewMsg: (name, amt, typeLabel) =>
      `രസീത് പ്രിവ്യൂ തയ്യാറാണ്: ${name}-ന് ₹${amt} (${typeLabel}). സേവ് ചെയ്യാൻ സ്ഥിരീകരിക്കുക അല്ലെങ്കിൽ റദ്ദാക്കുക.`,
    savedMsg: (name, amt) =>
      `നിങ്ങളുടെ കണക്ക് സേവ് ചെയ്തു! ${name}-ന്റെ ₹${amt} രേഖപ്പെടുത്തിയിട്ടുണ്ട്.`,
    savedOfflineMsg: (name, amt) =>
      `ഓഫ്‌ലൈനായി സേവ് ചെയ്തു! നെറ്റ്‌വർക്ക് വരുമ്പോൾ ${name}-ന്റെ ₹${amt} സിങ്ക് ആകും.`,
    previewCancelledMsg: () =>
      `ശരി, ഈ രസീത് റദ്ദാക്കുന്നു. ഒരു കണക്കും സേവ് ചെയ്തിട്ടില്ല.`,
    savedCancelledMsg: (name, amt) =>
      `ഈ രസീത് റദ്ദാക്കി, ${name}-ന്റെ ₹${amt} കണക്ക് നീക്കം ചെയ്തു.`,
    saveErrorMsg: () => `ക്ഷമിക്കണം, രസീത് സേവ് ചെയ്യാനായില്ല. വീണ്ടും ശ്രമിക്കുക.`,
    cancelErrorMsg: () => `ക്ഷമിക്കണം, രസീത് റദ്ദാക്കാനായില്ല. വീണ്ടും ശ്രമിക്കുക.`,
  },
  bho: {
    previewMsg: (name, amt, typeLabel) =>
      `रसीद प्रीव्यू तैयार बा: ${name} खातिर ₹${amt} (${typeLabel})। सेव करे खातिर कन्फर्म करीं भा रद्द करीं।`,
    savedMsg: (name, amt) =>
      `राउर हिसाब सेव हो गइल बा! ${name} के ₹${amt} खाता में लिखा गइल बा।`,
    savedOfflineMsg: (name, amt) =>
      `ऑफ़लाइन सेव भइल बा! नेटवर्क आवे पर ${name} के ₹${amt} अपने आप जुड़ जाई।`,
    previewCancelledMsg: () =>
      `ठीक बा, ई रसीद रद्द कइल जात बा। कवनो हिसाब सेव ना भइल बा।`,
    savedCancelledMsg: (name, amt) =>
      `ई रसीद रद्द कइल गइल बा आ ${name} के ₹${amt} के हिसाब खाता से हटा दिहल गइल बा।`,
    saveErrorMsg: () => `माफ़ करीं, अभी ई रसीद सेव ना हो सकल। फिर कोशिश करीं।`,
    cancelErrorMsg: () => `माफ़ करीं, अभी ई रसीद रद्द ना हो सकल। फिर कोशिश करीं।`,
  },
  or: {
    previewMsg: (name, amt, typeLabel) =>
      `ରସିଦ ପ୍ରିଭ୍ୟୁ ପ୍ରସ୍ତୁତ: ${name} ଙ୍କ ପାଇଁ ₹${amt} (${typeLabel})। ସେଭ୍ କରିବାକୁ ନିଶ୍ଚିତ କରନ୍ତୁ କିମ୍ବା ବାତିଲ କରନ୍ତୁ।`,
    savedMsg: (name, amt) =>
      `ଆପଣଙ୍କ ହିସାବ ସେଭ୍ ହେଲା! ${name} ଙ୍କ ₹${amt} ଖାତାରେ ଲେଖାଗଲା।`,
    savedOfflineMsg: (name, amt) =>
      `ଅଫଲାଇନରେ ସେଭ୍ ହେଲା! ନେଟୱର୍କ ଆସିଲେ ${name} ଙ୍କ ₹${amt} ଆପେ ଯୋଡ଼ିହେବ।`,
    previewCancelledMsg: () =>
      `ଠିକ୍ ଅଛି, ଏହି ରସିଦ ବାତିଲ କରାଗଲା। କୌଣସି ହିସାବ ସେଭ୍ ହୋଇନାହିଁ।`,
    savedCancelledMsg: (name, amt) =>
      `ଏହି ରସିଦ ବାତିଲ କରାଗଲା ଓ ${name} ଙ୍କ ₹${amt} ହିସାବ ଖାତାରୁ ହଟାଗଲା।`,
    saveErrorMsg: () => `କ୍ଷମା କରନ୍ତୁ, ରସିଦ ସେଭ୍ ହୋଇପାରିଲା ନାହିଁ। ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।`,
    cancelErrorMsg: () => `କ୍ଷମା କରନ୍ତୁ, ରସିଦ ବାତିଲ ହୋଇପାରିଲା ନାହିଁ। ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।`,
  },
};

export function getReceiptCopy(lang) {
  return RECEIPT_COPY[lang] || RECEIPT_COPY.en;
}

export function getReceiptTypeMeta(type) {
  return TYPE_META[type] || TYPE_META.credit;
}

export default function AssistantReceiptCard({
  receipt,
  shopName = "Srutik Store",
  saving = false,
  cancelling = false,
  error = "",
  compactMulti = false,
  indexLabel = "",
  onRemoveDraft = null,
  onUpdateDraft,
  onConfirmSave,
  onCancel,
  onEditFullForm,
  onDone,
}) {
  const { t } = useT();
  const [confirmingVoid, setConfirmingVoid] = useState(false);

  if (!receipt) return null;

  const {
    stage,
    customerName,
    amount,
    type,
    paymentMode,
    transactionDate,
    dueDate,
    note,
    receiptId,
    entryId,
    queuedOffline,
    timestamp,
  } = receipt;
  const meta = getReceiptTypeMeta(type);
  const typeLabelMap = {
    credit: t("assistantTypeCredit", meta.label),
    payment: t("assistantTypePayment", meta.label),
    cashbook_in: t("assistantTypeCashIn", meta.label),
    cashbook_out: t("assistantTypeCashOut", meta.label),
  };
  const typeShortMap = {
    credit: t("assistantShortCredit", meta.short),
    payment: t("assistantShortPayment", meta.short),
    cashbook_in: t("assistantShortCashIn", meta.short),
    cashbook_out: t("assistantShortCashOut", meta.short),
  };
  const formattedAmt = Number(amount || 0).toLocaleString("en-IN");
  const isPreview = stage === "preview";
  const isSaved = stage === "saved";
  const isCancelled = stage === "cancelled";
  const isCashbook = type === "cashbook_in" || type === "cashbook_out";
  const missingCustomerName = !isCashbook && !String(customerName || "").trim();
  const dueDateDisplay = type === "credit" ? formatISTDateShort(dueDate) : "";
  const txDateDisplay = formatISTDateShort(transactionDate);

  const handleWhatsAppShare = () => {
    const lines = [
      `*${shopName}*`,
      receiptId ? `${t("receiptLabel", "Receipt No")}: ${receiptId}` : t("assistantSavedHeader", "Digital Receipt"),
      `${timestamp}`,
      `${customerName || "Cash Entry"}`,
      `${typeLabelMap[type] || meta.label}`,
      `₹${formattedAmt}`,
      dueDateDisplay ? `${t("dueDateLabel", "Due Date")}: ${dueDateDisplay}` : null,
      note ? `${t("assistantNoteLabel", "Note:")} ${note}` : null,
    ].filter(Boolean);
    const url = `https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className={`rounded-2xl border overflow-hidden shadow-sm ${
        isCancelled
          ? "bg-red-50/50 dark:bg-red-950/15 border-red-200 dark:border-red-900/40"
          : isSaved
          ? "bg-emerald-50/40 dark:bg-emerald-950/15 border-emerald-200 dark:border-emerald-800/50"
          : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700"
      }`}
    >
      {/* Receipt Top Strip */}
      <div
        className={`px-4 py-2.5 flex items-center justify-between gap-2 border-b border-dashed ${
          isCancelled
            ? "bg-red-100/70 dark:bg-red-950/40 border-red-200 dark:border-red-900/50"
            : isSaved
            ? "bg-emerald-100/70 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/50"
            : "bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700"
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {isSaved ? (
            <CheckCircle2 size={15} className="text-emerald-700 dark:text-emerald-400 shrink-0" />
          ) : isCancelled ? (
            <Ban size={15} className="text-red-600 dark:text-red-400 shrink-0" />
          ) : (
            <Receipt size={15} className="text-[#1D4ED8] dark:text-blue-400 shrink-0" />
          )}
          <span
            className={`text-[11px] font-bold tracking-normal truncate ${
              isCancelled
                ? "text-red-700 dark:text-red-300"
                : isSaved
                ? "text-emerald-700 dark:text-emerald-300"
                : "text-[#1D4ED8] dark:text-blue-400"
            }`}
          >
            {isPreview
              ? t("assistantPreviewHeader", "Preview Receipt · Not saved yet")
              : isSaved
              ? queuedOffline
                ? t("assistantSavedOfflineHeader", "Receipt Saved Offline")
                : t("assistantSavedHeader", "Official Saved Receipt")
              : t("assistantCancelledHeader", "Receipt Cancelled")}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {indexLabel && (
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-100 text-[#1D4ED8] tabular-nums">
              {indexLabel}
            </span>
          )}
          <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
            {receiptId || (isPreview ? t("assistantDraftTag", "DRAFT") : "SRK")}
          </span>
          {isPreview && typeof onRemoveDraft === "function" && (
            <button
              type="button"
              onClick={onRemoveDraft}
              aria-label={t("remove", "Remove")}
              className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
            >
              <Trash2 size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Receipt Body */}
      <div className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{shopName}</p>
            {isPreview && !isCashbook ? (
              <input
                type="text"
                value={customerName || ""}
                onChange={(e) => onUpdateDraft?.({ customerName: e.target.value })}
                placeholder={t("customerName", "Customer name")}
                className={`mt-1 w-full max-w-[220px] px-2.5 py-1 rounded-lg text-sm font-bold border bg-slate-50 focus:outline-none focus:bg-white ${
                  missingCustomerName
                    ? "border-amber-400 focus:border-[#1D4ED8] text-slate-900"
                    : "border-slate-200 focus:border-[#1D4ED8] text-slate-900"
                }`}
              />
            ) : (
              <p
                className={`text-base font-bold truncate ${
                  isCancelled
                    ? "line-through text-slate-400 dark:text-slate-500"
                    : "text-slate-900 dark:text-white"
                }`}
              >
                {customerName || "Cash Entry"}
              </p>
            )}
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{timestamp}</p>
          </div>
          <div className="text-right shrink-0">
            <p
              className={`text-2xl font-bold tabular-nums leading-tight ${
                isCancelled
                  ? "line-through text-red-400 dark:text-red-500/70"
                  : meta.amountClass
              }`}
            >
              ₹{formattedAmt}
            </p>
            <span
              className={`inline-block mt-1 px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                isCancelled
                  ? "bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 border-red-200 dark:border-red-900"
                  : meta.badgeClass
              }`}
            >
              {isCancelled ? t("assistantVoidBadge", "VOID / CANCELLED") : typeShortMap[type] || meta.short}
            </span>
          </div>
        </div>

        {/* Interactive type switcher in Preview stage */}
        {isPreview && (
          <div className="grid grid-cols-4 gap-1.5 pt-1">
            {["credit", "payment", "cashbook_in", "cashbook_out"].map((tKey) => {
              const active = type === tKey;
              return (
                <button
                  key={tKey}
                  type="button"
                  onClick={() => onUpdateDraft?.({ type: tKey })}
                  className={`py-1.5 px-1 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer ${
                    active
                      ? "bg-[#1D4ED8] text-white border-[#1D4ED8]"
                      : "bg-slate-50 text-slate-600 border-slate-200 hover:border-[#1D4ED8]"
                  }`}
                >
                  {typeShortMap[tKey] || TYPE_META[tKey].short}
                </button>
              );
            })}
          </div>
        )}

        {/* Due Date / Entry Date / Payment Mode strip */}
        {(type === "credit" || txDateDisplay || (type !== "credit" && paymentMode)) && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5">
              {txDateDisplay && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-medium">
                  <Calendar size={11} />
                  {type === "payment" ? t("paymentDateLabel", "Date") : t("entryDateLabel", "Entry")}: {txDateDisplay}
                </span>
              )}
              {type !== "credit" && paymentMode && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-bold uppercase">
                  {paymentMode}
                </span>
              )}
              {!isPreview && dueDateDisplay && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 font-semibold">
                  <Calendar size={11} />
                  {t("dueDateLabel", "Due")}: {dueDateDisplay}
                </span>
              )}
            </div>
            {isPreview && type === "credit" && (
              <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                <Calendar size={12} className="text-[#1D4ED8]" />
                <span>{t("dueDateLabel", "Due")}:</span>
                <input
                  type="date"
                  aria-label={t("dueDateLabel", "Due Date")}
                  value={dueDate || ""}
                  onChange={(e) => onUpdateDraft?.({ dueDate: e.target.value || null })}
                  className="px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-800 tabular-nums focus:outline-none focus:border-[#1D4ED8]"
                />
              </label>
            )}
          </div>
        )}

        {note && (
          <div className="text-xs text-slate-600 bg-slate-50/80 rounded-lg px-3 py-1.5 border border-slate-200/70">
            <span className="font-semibold text-slate-500">{t("assistantNoteLabel", "Note:")} </span>
            {note}
          </div>
        )}

        {error && (
          <p className="text-xs font-medium text-red-600 dark:text-red-400">{error}</p>
        )}

        {/* Stage Actions */}
        {!(compactMulti && isPreview) && (
        <div className="pt-2 border-t border-dashed border-slate-200 dark:border-slate-700/80 flex flex-wrap items-center gap-2">
          {isPreview && (
            <>
              <button
                type="button"
                disabled={saving || missingCustomerName}
                onClick={onConfirmSave}
                className="flex-1 min-w-[140px] h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                {saving ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={15} />}
                {saving ? t("assistantSaving", "Saving...") : t("assistantConfirmSave", "Confirm & Save")}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={onCancel}
                className="h-10 px-3.5 rounded-xl bg-white border border-red-200 text-red-600 hover:bg-red-50 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <XCircle size={14} /> {t("cancel", "Cancel")}
              </button>
              <button
                type="button"
                onClick={onEditFullForm}
                className="w-full sm:w-auto h-9 px-3 rounded-xl text-[11px] font-semibold text-[#1D4ED8] hover:underline flex items-center justify-center gap-1 cursor-pointer"
              >
                {t("assistantEditDetails", "Edit details")} <ArrowRight size={12} />
              </button>
            </>
          )}

          {isSaved && !confirmingVoid && (
            <>
              <button
                type="button"
                onClick={handleWhatsAppShare}
                className="flex-1 min-w-[130px] h-10 px-3.5 rounded-xl bg-[#25D366] hover:bg-[#1fb858] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Share2 size={14} /> {t("assistantShareReceipt", "Share Receipt")}
              </button>
              {entryId && !queuedOffline && (
                <button
                  type="button"
                  disabled={cancelling}
                  onClick={() => setConfirmingVoid(true)}
                  className="h-10 px-3 rounded-xl bg-white border border-red-200 text-red-600 hover:bg-red-50 text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Ban size={13} /> {t("assistantCancelReceipt", "Cancel Receipt")}
                </button>
              )}
              <button
                type="button"
                onClick={onDone}
                className="h-10 px-3 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                {t("assistantDone", "Done")}
              </button>
            </>
          )}

          {isSaved && confirmingVoid && (
            <div className="w-full flex items-center justify-between gap-2 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
              <span className="text-[11px] font-semibold text-red-700">
                {t("assistantCancelConfirmQ", "Cancel this saved receipt?")}
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmingVoid(false)}
                  disabled={cancelling}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-slate-600 bg-white border border-slate-200 cursor-pointer"
                >
                  {t("assistantKeep", "Keep")}
                </button>
                <button
                  type="button"
                  disabled={cancelling}
                  onClick={async () => {
                    await onCancel?.();
                    setConfirmingVoid(false);
                  }}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-white bg-red-600 hover:bg-red-700 flex items-center gap-1 cursor-pointer disabled:opacity-60"
                >
                  {cancelling && <Loader2 size={11} className="animate-spin" />}
                  {t("assistantYesCancel", "Yes, Cancel")}
                </button>
              </div>
            </div>
          )}

          {isCancelled && !compactMulti && (
            <button
              type="button"
              onClick={onDone}
              className="w-full h-10 px-4 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw size={13} /> {t("assistantRecordNew", "Record New Entry")}
            </button>
          )}
        </div>
        )}
      </div>
    </motion.div>
  );
}
