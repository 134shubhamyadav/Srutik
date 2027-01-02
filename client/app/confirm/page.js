"use client";
import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { CheckCircle, Edit3, Mic, User, IndianRupee, Calendar, Tag, Zap, ChevronRight, ArrowLeft, ChevronDown, ChevronUp, Camera, Upload, Sparkles, AlertTriangle, Package, Image as ImageIcon, Loader2, ShieldCheck } from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { useAuth } from "@/context/AuthContext";
import { enqueueOfflineEntry } from "@/lib/offlineQueue";
import { parseBillTextOCR } from "@/lib/mlEngine";
import { findMatchingCustomer } from "@/lib/nameMatcher";
import { toISTDateKey, addDaysIST } from "@/lib/istDate";
import { useT } from "@/lib/i18n";

const recentCashbookOut = ["Tea / Chai", "Shop Rent", "Salary / Wages", "Petrol / Travel", "Electricity Bill", "Samosa / Snacks"];
const recentCashbookIn = ["Daily Kirana Sales", "Galla Cash", "General Sales", "Product Delivery", "Online Settlement"];
const commonAmounts = [100, 500, 1000, 5000];

const confirmTranslations = {
  en: {
    credit: "Give Credit",
    payment: "Get Payment",
    cashbook_out: "Cash Out (Expense)",
    cashbook_in: "Cash In (Sales)",
    customerLabel: "Customer Name",
    categoryLabel: "Cashbook Note / Category",
    customerPlaceholder: "Enter customer name...",
    categoryPlaceholder: "Enter expense/sales category or note...",
    recentLabel: "Recent:",
    categoryLabelRecent: "Categories:",
    titleText: "Check Entry Details",
    titleSub: "Verify name, amount & type before saving",
    saveText: "Save to Khata",
    amountLabel: "Amount (₹)",
    amountPlaceholder: "0",
    commonLabel: "Common:",
    typeLabel: "Entry Type",
    dueDateLabel: "Due Date (Optional)",
    dueDatePlaceholder: "YYYY-MM-DD",
    quickDueLabel: "Quick due:",
    notesLabel: "Notes (Optional)",
    notesPlaceholder: "e.g. Weekly kirana supplies...",
    originalTranscript: "You Said",
    noDue: "No Due",
    days: "Days",
    reRecord: "Speak Again",
    aiParsed: "From your voice",
    confidence: "Clear"
  },
  hi: {
    credit: "उधार दें",
    payment: "भुगतान लें",
    cashbook_out: "खर्च",
    cashbook_in: "कमाई",
    customerLabel: "ग्राहक का नाम",
    categoryLabel: "कैशबुक विवरण / श्रेणी",
    customerPlaceholder: "ग्राहक का नाम दर्ज करें...",
    categoryPlaceholder: "खर्च/बिक्री की श्रेणी या विवरण दर्ज करें...",
    recentLabel: "हाल ही में:",
    categoryLabelRecent: "श्रेणियां:",
    titleText: "विवरण जांचें",
    titleSub: "खाते में लिखने से पहले नाम और राशि जांचें",
    saveText: "खाते में सेव करें",
    amountLabel: "राशि (₹)",
    amountPlaceholder: "0",
    commonLabel: "सामान्य:",
    typeLabel: "लेन-देन का प्रकार",
    dueDateLabel: "देय तिथि (वैकल्पिक)",
    dueDatePlaceholder: "YYYY-MM-DD",
    quickDueLabel: "त्वरित देय:",
    notesLabel: "टिप्पणी (वैकल्पिक)",
    notesPlaceholder: "जैसे साप्ताहिक किराना आपूर्ति...",
    originalTranscript: "आपने कहा",
    noDue: "कोई देय नहीं",
    days: "दिन",
    reRecord: "फिर बोलें",
    aiParsed: "बोलकर दर्ज किया",
    confidence: "स्पष्ट"
  },
  ta: {
    credit: "கடனளி",
    payment: "பணம் வாங்கு",
    cashbook_out: "செலவு",
    cashbook_in: "வரவு",
    customerLabel: "வாடிக்கையாளர் பெயர்",
    categoryLabel: "குறிப்பு / வகை",
    customerPlaceholder: "வாடிக்கையாளர் பெயர் உள்ளிடவும்...",
    categoryPlaceholder: "செலவு/விற்பனை வகை அல்லது குறிப்பு...",
    recentLabel: "சமீபத்திய:",
    categoryLabelRecent: "வகைகள்:",
    titleText: "விவரங்களைச் சரிபார்க்கவும்",
    titleSub: "சேமிக்கும் முன் பெயர் மற்றும் தொகையைச் சரிபார்க்கவும்",
    saveText: "கணக்கில் சேமிக்கவும்",
    amountLabel: "தொகை (₹)",
    amountPlaceholder: "0",
    commonLabel: "பொதுவானது:",
    typeLabel: "பரிவர்த்தனை வகை",
    dueDateLabel: "தேதி வரம்பு (விருப்பத்தேர்வு)",
    dueDatePlaceholder: "YYYY-MM-DD",
    quickDueLabel: "விரைவானது:",
    notesLabel: "குறிப்புகள் (விருப்பத்தேர்வு)",
    notesPlaceholder: "எ.கா. வாராந்திர சரக்கு...",
    originalTranscript: "நீங்கள் சொன்னது",
    noDue: "தேதி இல்லை",
    days: "நாட்கள்",
    reRecord: "மீண்டும் பேசுங்கள்",
    aiParsed: "குரல் பதிவு",
    confidence: "தெளிவு"
  },
  mr: {
    credit: "उधार द्या",
    payment: "पैसे घ्या",
    cashbook_out: "खर्च",
    cashbook_in: "जमा",
    customerLabel: "ग्राहकाचे नाव",
    categoryLabel: "कॅशबुक नोंद / श्रेणी",
    customerPlaceholder: "ग्राहकाचे नाव प्रविष्ट करा...",
    categoryPlaceholder: "खर्च/विक्री श्रेणी किंवा नोंद प्रविष्ट करा...",
    recentLabel: "अलीकडील:",
    categoryLabelRecent: "श्रेण्या:",
    titleText: "तपशील तपासा",
    titleSub: "खात्यात लिहिण्यापूर्वी नाव आणि रक्कम तपासा",
    saveText: "खात्यात जतन करा",
    amountLabel: "रक्कम (₹)",
    amountPlaceholder: "0",
    commonLabel: "सामान्य:",
    typeLabel: "व्यवहार प्रकार",
    dueDateLabel: "देय तारीख (पर्यायी)",
    dueDatePlaceholder: "YYYY-MM-DD",
    quickDueLabel: "त्वरित देय:",
    notesLabel: "टीप (पर्यायी)",
    notesPlaceholder: "उदा. साप्ताहिक किराणा माल...",
    originalTranscript: "तुम्ही म्हणालात",
    noDue: "देय नाही",
    days: "दिवस",
    reRecord: "पुन्हा बोला",
    aiParsed: "बोलून नोंदवले",
    confidence: "स्पष्ट"
  },
  gu: {
    credit: "ઉધાર આપો",
    payment: "ચુકવણી લો",
    cashbook_out: "ખર્ચ",
    cashbook_in: "આવક",
    customerLabel: "ગ્રાહકનું નામ",
    categoryLabel: "કેશબુક નોંધ / શ્રેણી",
    customerPlaceholder: "ગ્રાહકનું નામ દાખલ કરો...",
    categoryPlaceholder: "ખર્ચ/વેચાણ શ્રેણી અથવા નોંધ દાખલ કરો...",
    recentLabel: "તાજેતરના:",
    categoryLabelRecent: "શ્રેણીઓ:",
    titleText: "વિગતો તપાસો",
    titleSub: "સાચવતા પહેલા નામ અને રકમ તપાસો",
    saveText: "ખાતામાં સાચવો",
    amountLabel: "રકમ (₹)",
    amountPlaceholder: "0",
    commonLabel: "સામાન્ય:",
    typeLabel: "વ્યવહાર પ્રકાર",
    dueDateLabel: "દેય તારીખ (વૈકલ્પિક)",
    dueDatePlaceholder: "YYYY-MM-DD",
    quickDueLabel: "ઝડપી દેય:",
    notesLabel: "નોંધ (વૈકલ્પિક)",
    notesPlaceholder: "દા.ત. સાપ્તાહિક કિરાણા...",
    originalTranscript: "તમે કહ્યું",
    noDue: "કોઈ દેય નથી",
    days: "દિવસો",
    reRecord: "ફરી બોલો",
    aiParsed: "અવાજથી નોંધ્યું",
    confidence: "સ્પષ્ટ"
  },
  bho: {
    credit: "उधार दें",
    payment: "भुगतान लें",
    cashbook_out: "खर्च",
    cashbook_in: "कमाई",
    customerLabel: "ग्राहक का नाम",
    categoryLabel: "विवरण / श्रेणी",
    customerPlaceholder: "ग्राहक का नाम दर्ज करें...",
    categoryPlaceholder: "खर्च/बिक्री की श्रेणी या विवरण दर्ज करें...",
    recentLabel: "हाल ही में:",
    categoryLabelRecent: "श्रेणियां:",
    titleText: "विवरण जांचें",
    titleSub: "खाता में लिखे से पहिले नाम आ रकम जांच लीं",
    saveText: "खाता में सेव करीं",
    amountLabel: "राशि (₹)",
    amountPlaceholder: "0",
    commonLabel: "सामान्य:",
    typeLabel: "लेन-देन के प्रकार",
    dueDateLabel: "देय तिथि (वैकल्पिक)",
    dueDatePlaceholder: "YYYY-MM-DD",
    quickDueLabel: "त्वरित देय:",
    notesLabel: "टिप्पणी (वैकल्पिक)",
    notesPlaceholder: "जैसे साप्ताहिक किराना आपूर्ति...",
    originalTranscript: "रउआ कहनी",
    noDue: "कोई देय ना",
    days: "दिन",
    reRecord: "फिर बोलीं",
    aiParsed: "बोल के लिखल गइल",
    confidence: "साफ"
  },
  or: {
    credit: "ଉଧାର ଦିଅନ୍ତୁ",
    payment: "ଟଙ୍କା ନିଅନ୍ତୁ",
    cashbook_out: "ଖର୍ଚ୍ଚ",
    cashbook_in: "ଆୟ",
    customerLabel: "ଗ୍ରାହକଙ୍କ ନାମ",
    categoryLabel: "ବିବରଣୀ / ବର୍ଗ",
    customerPlaceholder: "ଗ୍ରାହକଙ୍କ ନାମ ଲେଖନ୍ତୁ...",
    categoryPlaceholder: "ଖର୍ଚ୍ଚ/ବିକ୍ରିର ବିବରଣୀ ଲେଖନ୍ତୁ...",
    recentLabel: "ନିକଟତମ:",
    categoryLabelRecent: "ବର୍ଗ:",
    titleText: "ବିବରଣୀ ଯାଞ୍ଚ କରନ୍ତୁ",
    titleSub: "ଖାତାରେ ଲେଖିବା ପୂର୍ବରୁ ନାମ ଓ ଟଙ୍କା ଯାଞ୍ଚ କରନ୍ତୁ",
    saveText: "ଖାତାରେ ସେଭ୍ କରନ୍ତୁ",
    amountLabel: "ରାଶି (₹)",
    amountPlaceholder: "0",
    commonLabel: "ସାଧାରଣ:",
    typeLabel: "ଲେଣଦେଣର ପ୍ରକାର",
    dueDateLabel: "ଦେୟ ତାରିଖ (ଇଚ୍ଛାଧୀନ)",
    dueDatePlaceholder: "YYYY-MM-DD",
    quickDueLabel: "ତ୍ୱରିତ ଦେୟ:",
    notesLabel: "ନୋଟ୍ (ଇଚ୍ଛାଧୀନ)",
    notesPlaceholder: "ଯେପରି ସାପ୍ତାହିକ ରାସନ...",
    originalTranscript: "ଆପଣ କହିଲେ",
    noDue: "କୌଣସି ଦେୟ ନାହିଁ",
    days: "ଦିନ",
    reRecord: "ପୁଣି କୁହନ୍ତୁ",
    aiParsed: "କହି ଲେଖାଗଲା",
    confidence: "ସ୍ପଷ୍ଟ"
  },
  bn: {
    credit: "বাকি দিন",
    payment: "পেমেন্ট নিন",
    cashbook_out: "খরচ",
    cashbook_in: "নগদ আয়",
    customerLabel: "ক্রেতার নাম",
    categoryLabel: "ক্যাশবুক নোট / বিভাগ",
    customerPlaceholder: "ক্রেতার নাম লিখুন...",
    categoryPlaceholder: "খরচ বা বিক্রির বিবরণ লিখুন...",
    recentLabel: "সাম্প্রতিক:",
    categoryLabelRecent: "বিভাগ:",
    titleText: "এন্ট্রি যাচাই করুন",
    titleSub: "খাতায় লেখার আগে নাম ও টাকা মিলিয়ে নিন",
    saveText: "খাতায় সেভ করুন",
    amountLabel: "টাকা (₹)",
    amountPlaceholder: "0",
    commonLabel: "সাধারণ:",
    typeLabel: "এন্ট্রির ধরন",
    dueDateLabel: "দেয় তারিখ (ঐচ্ছিক)",
    dueDatePlaceholder: "YYYY-MM-DD",
    quickDueLabel: "দ্রুত তারিখ:",
    notesLabel: "নোট (ঐচ্ছিক)",
    notesPlaceholder: "যেমন সাপ্তাহিক মুদি সামগ্রী...",
    originalTranscript: "আপনি বললেন",
    noDue: "কোনো বাকি নেই",
    days: "দিন",
    reRecord: "আবার বলুন",
    aiParsed: "ভয়েস এন্ট্রি",
    confidence: "পরিষ্কার"
  },
  te: {
    credit: "అప్పు ఇవ్వండి",
    payment: "డబ్బు తీసుకోండి",
    cashbook_out: "ఖర్చు",
    cashbook_in: "నగదు ఆదాయం",
    customerLabel: "కస్టమర్ పేరు",
    categoryLabel: "క్యాష్‌బుక్ నోట్ / విభాగం",
    customerPlaceholder: "కస్టమర్ పేరు నమోదు చేయండి...",
    categoryPlaceholder: "ఖర్చు లేదా అమ్మకం వివరాలు రాయండి...",
    recentLabel: "ఇటీవలి:",
    categoryLabelRecent: "విభాగాలు:",
    titleText: "వివరాలు సరిచూడండి",
    titleSub: "సేవ్ చేసే ముందు పేరు, మొత్తం చూడండి",
    saveText: "ఖాతాలో సేవ్ చేయండి",
    amountLabel: "మొత్తం (₹)",
    amountPlaceholder: "0",
    commonLabel: "సాధారణ:",
    typeLabel: "లావాదేవీ రకం",
    dueDateLabel: "చెల్లింపు తేదీ (ఐచ్ఛికం)",
    dueDatePlaceholder: "YYYY-MM-DD",
    quickDueLabel: "త్వరిత తేదీ:",
    notesLabel: "నోట్స్ (ఐచ్ఛికం)",
    notesPlaceholder: "ఉదా. వారపు కిరాణా సామాను...",
    originalTranscript: "మీరు అన్నది",
    noDue: "గడువు లేదు",
    days: "రోజులు",
    reRecord: "మళ్ళీ చెప్పండి",
    aiParsed: "వాయిస్ ద్వారా నమోదు",
    confidence: "స్పష్టం"
  },
  kn: {
    credit: "ಸಾಲ ಕೊಡಿ",
    payment: "ಹಣ ಪಡೆಯಿರಿ",
    cashbook_out: "ಖರ್ಚು",
    cashbook_in: "ನಗದು ಆದಾಯ",
    customerLabel: "ಗ್ರಾಹಕರ ಹೆಸರು",
    categoryLabel: "ಕ್ಯಾಶ್‌ಬುಕ್ ಟಿಪ್ಪಣಿ / ವಿಭಾಗ",
    customerPlaceholder: "ಗ್ರಾಹಕರ ಹೆಸರು ನಮೂದಿಸಿ...",
    categoryPlaceholder: "ಖರ್ಚು ಅಥವಾ ಮಾರಾಟ ವಿವರ ಬರೆಯಿರಿ...",
    recentLabel: "ಇತ್ತೀಚಿನ:",
    categoryLabelRecent: "ವಿಭಾಗಗಳು:",
    titleText: "ವಿವರಗಳನ್ನು ಪರಿಶೀಲಿಸಿ",
    titleSub: "ಉಳಿಸುವ ಮೊದಲು ಹೆಸರು ಮತ್ತು ಮೊತ್ತ ನೋಡಿ",
    saveText: "ಖಾತೆಯಲ್ಲಿ ಉಳಿಸಿ",
    amountLabel: "ಮೊತ್ತ (₹)",
    amountPlaceholder: "0",
    commonLabel: "ಸಾಮಾನ್ಯ:",
    typeLabel: "ನಮೂದು ಪ್ರಕಾರ",
    dueDateLabel: "ಕೊನೆಯ ದಿನಾಂಕ (ಐಚ್ಛಿಕ)",
    dueDatePlaceholder: "YYYY-MM-DD",
    quickDueLabel: "ತ್ವರಿತ ದಿನಾಂಕ:",
    notesLabel: "ಟಿಪ್ಪಣಿ (ಐಚ್ಛಿಕ)",
    notesPlaceholder: "ಉದಾ. ವಾರದ ಕಿರಾಣಿ ಸಾಮಾನು...",
    originalTranscript: "ನೀವು ಹೇಳಿದ್ದು",
    noDue: "ದಿನಾಂಕ ಇಲ್ಲ",
    days: "ದಿನಗಳು",
    reRecord: "ಮತ್ತೆ ಹೇಳಿ",
    aiParsed: "ಧ್ವನಿಯಿಂದ ನಮೂದು",
    confidence: "ಸ್ಪಷ್ಟ"
  },
  pa: {
    credit: "ਉਧਾਰ ਦਿਓ",
    payment: "ਭੁਗਤਾਨ ਲਓ",
    cashbook_out: "ਖਰਚ",
    cashbook_in: "ਨਕਦ ਆਮਦਨ",
    customerLabel: "ਗਾਹਕ ਦਾ ਨਾਮ",
    categoryLabel: "ਕੈਸ਼ਬੁੱਕ ਨੋਟ / ਸ਼੍ਰੇਣੀ",
    customerPlaceholder: "ਗਾਹਕ ਦਾ ਨਾਮ ਦਰਜ ਕਰੋ...",
    categoryPlaceholder: "ਖਰਚ ਜਾਂ ਵਿਕਰੀ ਦੀ ਸ਼੍ਰੇਣੀ ਲਿਖੋ...",
    recentLabel: "ਹਾਲੀਆ:",
    categoryLabelRecent: "ਸ਼੍ਰੇਣੀਆਂ:",
    titleText: "ਵੇਰਵੇ ਜਾਂਚੋ",
    titleSub: "ਸੇਵ ਕਰਨ ਤੋਂ ਪਹਿਲਾਂ ਨਾਮ ਤੇ ਰਕਮ ਜਾਂਚੋ",
    saveText: "ਖਾਤੇ ਵਿੱਚ ਸੇਵ ਕਰੋ",
    amountLabel: "ਰਕਮ (₹)",
    amountPlaceholder: "0",
    commonLabel: "ਆਮ:",
    typeLabel: "ਐਂਟਰੀ ਦੀ ਕਿਸਮ",
    dueDateLabel: "ਬਕਾਇਆ ਮਿਤੀ (ਵਿਕਲਪਿਕ)",
    dueDatePlaceholder: "YYYY-MM-DD",
    quickDueLabel: "ਤੁਰੰਤ ਮਿਤੀ:",
    notesLabel: "ਨੋਟ (ਵਿਕਲਪਿਕ)",
    notesPlaceholder: "ਜਿਵੇਂ ਹਫ਼ਤਾਵਾਰੀ ਰਾਸ਼ਨ...",
    originalTranscript: "ਤੁਸੀਂ ਕਿਹਾ",
    noDue: "ਕੋਈ ਮਿਤੀ ਨਹੀਂ",
    days: "ਦਿਨ",
    reRecord: "ਦੁਬਾਰਾ ਬੋਲੋ",
    aiParsed: "ਬੋਲ ਕੇ ਦਰਜ",
    confidence: "ਸਾਫ਼"
  },
  ml: {
    credit: "കടം നൽകുക",
    payment: "പണം വാങ്ങുക",
    cashbook_out: "ചെലവ്",
    cashbook_in: "പണവരവ്",
    customerLabel: "ഉപഭോക്താവിന്റെ പേര്",
    categoryLabel: "ക്യാഷ്ബുക്ക് കുറിപ്പ് / വിഭാഗം",
    customerPlaceholder: "ഉപഭോക്താവിന്റെ പേര് നൽകുക...",
    categoryPlaceholder: "ചെലവ് അല്ലെങ്കിൽ വിൽപ്പന വിവരം നൽകുക...",
    recentLabel: "സമീപകാലം:",
    categoryLabelRecent: "വിഭാഗങ്ങൾ:",
    titleText: "വിവരങ്ങൾ പരിശോധിക്കുക",
    titleSub: "സേവ് ചെയ്യുന്നതിന് മുമ്പ് പേരും തുകയും നോക്കുക",
    saveText: "ഖാതയിൽ സേവ് ചെയ്യുക",
    amountLabel: "തുക (₹)",
    amountPlaceholder: "0",
    commonLabel: "സാധാരണ:",
    typeLabel: "എൻട്രി തരം",
    dueDateLabel: "അവസാന തീയതി (ഐച്ഛികം)",
    dueDatePlaceholder: "YYYY-MM-DD",
    quickDueLabel: "വേഗത്തിൽ:",
    notesLabel: "കുറിപ്പ് (ഐച്ഛികം)",
    notesPlaceholder: "ഉദാ. ആഴ്ചതോറുമുള്ള സാധനങ്ങൾ...",
    originalTranscript: "നിങ്ങൾ പറഞ്ഞത്",
    noDue: "തീയതി ഇല്ല",
    days: "ദിവസം",
    reRecord: "വീണ്ടും പറയുക",
    aiParsed: "ശബ്ദത്തിൽ നിന്ന്",
    confidence: "വ്യക്തം"
  }
};

const CONFIRM_EXTRA = {
  en: {
    categoryReq: "Category / Note is required.",
    custReq: "Customer name is required.",
    amountReq: "Please enter a valid positive amount.",
    phoneInvalid: "Enter a valid 10-digit Indian mobile number (or leave phone blank).",
    saveFailed: "Could not save entry. Please check the details and try again.",
    imgDimErr: "Could not read image dimensions. Try another JPG, PNG, or WebP photo.",
    imgLoadErr: "Could not read image file. Try another JPG, PNG, or WebP photo.",
    billReadUnclear: "Could not read the bill clearly. Try a brighter photo or paste text below.",
    billPhotoFail: "Could not read the bill photo. Try again with clearer lighting or paste text below.",
    billScanTimeout: "Bill scan took too long. Try a closer, clearer photo or paste text below.",
    billLocalOcrTrying: "Cloud scan was slow. Reading bill on this device...",
    billLocalOcrNotice: "Read on this device (backup mode). Please double-check the name and amount before saving.",
    validPhotoReq: "Please select a valid bill photo (JPG, PNG, or WebP)."
  },
  hi: {
    categoryReq: "श्रेणी / विवरण आवश्यक है।",
    custReq: "ग्राहक का नाम आवश्यक है।",
    amountReq: "कृपया सही राशि दर्ज करें।",
    phoneInvalid: "सही 10 अंकों का मोबाइल नंबर दर्ज करें (या खाली छोड़ दें)।",
    saveFailed: "एंट्री सेव नहीं हो सकी। कृपया विवरण जांचें और फिर कोशिश करें।",
    imgDimErr: "फोटो पढ़ा नहीं जा सका। कृपया दूसरी JPG, PNG या WebP फोटो चुनें।",
    imgLoadErr: "फोटो फ़ाइल नहीं खुल सकी। कृपया दूसरी JPG, PNG या WebP फोटो चुनें।",
    billReadUnclear: "बिल स्पष्ट नहीं पढ़ा जा सका। साफ रोशनी में फोटो लें या नीचे टेक्स्ट लिखें।",
    billPhotoFail: "बिल फोटो पढ़ा नहीं जा सका। साफ रोशनी में फिर कोशिश करें या नीचे टेक्स्ट लिखें।",
    billScanTimeout: "बिल स्कैन में बहुत समय लगा। पास से साफ फोटो लें या नीचे टेक्स्ट लिखें।",
    billLocalOcrTrying: "ऑनलाइन स्कैन धीमा है। इस फोन पर बिल पढ़ा जा रहा है...",
    billLocalOcrNotice: "इस फोन पर पढ़ा गया (बैकअप मोड)। सेव करने से पहले नाम और राशि जरूर जांचें।",
    validPhotoReq: "कृपया सही बिल फोटो चुनें (JPG, PNG या WebP)।"
  },
  mr: {
    categoryReq: "श्रेणी / नोंद आवश्यक आहे.",
    custReq: "ग्राहकाचे नाव आवश्यक आहे.",
    amountReq: "कृपया योग्य रक्कम प्रविष्ट करा.",
    phoneInvalid: "योग्य 10 अंकी मोबाइल नंबर टाका (किंवा रिकामा सोडा).",
    saveFailed: "नोंद जतन होऊ शकली नाही. तपशील तपासून पुन्हा प्रयत्न करा.",
    imgDimErr: "फोटो वाचता आला नाही. दुसरा JPG, PNG किंवा WebP फोटो निवडा.",
    imgLoadErr: "फोटो फाइल उघडता आली नाही. दुसरा JPG, PNG किंवा WebP फोटो निवडा.",
    billReadUnclear: "बिल स्पष्ट वाचता आले नाही. चांगल्या प्रकाशात फोटो घ्या किंवा खाली मजकूर लिहा.",
    billPhotoFail: "बिल फोटो वाचता आला नाही. स्पष्ट प्रकाशात पुन्हा प्रयत्न करा किंवा खाली मजकूर लिहा.",
    billScanTimeout: "बिल स्कॅनला खूप वेळ लागला. जवळून स्पष्ट फोटो घ्या किंवा खाली मजकूर लिहा.",
    billLocalOcrTrying: "ऑनलाइन स्कॅन मंद आहे. या डिव्हाइसवर बिल वाचले जात आहे...",
    billLocalOcrNotice: "या डिव्हाइसवर वाचले (बॅकअप मोड). सेव्ह करण्यापूर्वी नाव आणि रक्कम तपासा.",
    validPhotoReq: "कृपया वैध बिल फोटो निवडा (JPG, PNG किंवा WebP)."
  },
  gu: {
    categoryReq: "શ્રેણી / નોંધ જરૂરી છે.",
    custReq: "ગ્રાહકનું નામ જરૂરી છે.",
    amountReq: "કૃપા કરીને માન્ય રકમ દાખલ કરો.",
    phoneInvalid: "માન્ય 10 અંકનો મોબાઇલ નંબર દાખલ કરો (અથવા ખાલી છોડો).",
    saveFailed: "એન્ટ્રી સાચવી શકાઈ નથી. વિગતો તપાસી ફરી પ્રયાસ કરો.",
    imgDimErr: "ફોટો વાંચી શકાયો નથી. બીજો JPG, PNG અથવા WebP ફોટો અજમાવો.",
    imgLoadErr: "ફોટો ફાઇલ ખુલી શકી નથી. બીજો JPG, PNG અથવા WebP ફોટો અજમાવો.",
    billReadUnclear: "બિલ સ્પષ્ટ વાંચી શકાયું નથી. સારા પ્રકાશમાં ફોટો લો અથવા નીચે લખાણ ઉમેરો.",
    billPhotoFail: "બિલ ફોટો વાંચી શકાયો નથી. સ્પષ્ટ પ્રકાશમાં ફરી પ્રયાસ કરો અથવા નીચે લખાણ ઉમેરો.",
    billScanTimeout: "બિલ સ્કેનમાં વધારે સમય લાગ્યો. નજીકથી સ્પષ્ટ ફોટો લો અથવા નીચે લખાણ ઉમેરો.",
    billLocalOcrTrying: "ઓનલાઈન સ્કેન ધીમું છે. આ ડિવાઇસ પર બિલ વંચાઈ રહ્યું છે...",
    billLocalOcrNotice: "આ ડિવાઇસ પર વંચાયું (બેકઅપ મોડ). સેવ કરતા પહેલા નામ અને રકમ તપાસો.",
    validPhotoReq: "કૃપા કરીને માન્ય બિલ ફોટો પસંદ કરો (JPG, PNG અથવા WebP)."
  },
  bn: {
    categoryReq: "বিভাগ / নোট আবশ্যক।",
    custReq: "ক্রেতার নাম আবশ্যক।",
    amountReq: "অনুগ্রহ করে সঠিক পরিমাণ লিখুন।",
    phoneInvalid: "সঠিক ১০-অঙ্কের মোবাইল নম্বর দিন (অথবা খালি রাখুন)।",
    saveFailed: "এন্ট্রি সেভ করা যায়নি। তথ্য যাচাই করে আবার চেষ্টা করুন।",
    imgDimErr: "ছবি পড়া যায়নি। অন্য JPG, PNG বা WebP ছবি দিন।",
    imgLoadErr: "ছবির ফাইল পড়া যায়নি। অন্য JPG, PNG বা WebP ছবি দিন।",
    billReadUnclear: "বিলটি স্পষ্ট পড়া যায়নি। পরিষ্কার আলোয় ছবি তুলুন বা নিচে টেক্সট লিখুন।",
    billPhotoFail: "বিলের ছবি পড়া যায়নি। পরিষ্কার আলোয় আবার চেষ্টা করুন বা নিচে টেক্সট লিখুন।",
    billScanTimeout: "বিল স্ক্যানে বেশি সময় লেগেছে। কাছ থেকে পরিষ্কার ছবি তুলুন বা নিচে টেক্সট লিখুন।",
    billLocalOcrTrying: "অনলাইন স্ক্যান ধীর। এই ডিভাইসে বিল পড়া হচ্ছে...",
    billLocalOcrNotice: "এই ডিভাইসে পড়া হয়েছে (ব্যাকআপ মোড)। সেভ করার আগে নাম ও পরিমাণ যাচাই করুন।",
    validPhotoReq: "অনুগ্রহ করে সঠিক বিল ছবি নির্বাচন করুন (JPG, PNG বা WebP)।"
  },
  te: {
    categoryReq: "విభాగం / నోట్ అవసరం.",
    custReq: "కస్టమర్ పేరు అవసరం.",
    amountReq: "దయచేసి సరైన మొత్తాన్ని నమోదు చేయండి.",
    phoneInvalid: "సరైన 10-అంకెల మొబైల్ నంబర్ నమోదు చేయండి (లేదా ఖాళీగా ఉంచండి).",
    saveFailed: "ఎంట్రీ సేవ్ కాలేదు. వివరాలు తనిఖీ చేసి మళ్లీ ప్రయత్నించండి.",
    imgDimErr: "ఫోటో చదవలేకపోయాము. మరో JPG, PNG లేదా WebP ఫోటో ప్రయత్నించండి.",
    imgLoadErr: "ఫోటో ఫైల్ తెరవలేకపోయాము. మరో JPG, PNG లేదా WebP ఫోటో ప్రయత్నించండి.",
    billReadUnclear: "బిల్లు స్పష్టంగా చదవలేకపోయాము. మంచి వెలుతురులో ఫోటో తీయండి లేదా కింద టైప్ చేయండి.",
    billPhotoFail: "బిల్లు ఫోటో చదవలేకపోయాము. స్పష్టమైన వెలుతురులో మళ్లీ ప్రయత్నించండి లేదా కింద టైప్ చేయండి.",
    billScanTimeout: "బిల్లు స్కాన్‌కు ఎక్కువ సమయం పట్టింది. దగ్గరగా స్పష్టమైన ఫోటో తీయండి లేదా కింద టైప్ చేయండి.",
    billLocalOcrTrying: "ఆన్‌లైన్ స్కాన్ నెమ్మదిగా ఉంది. ఈ డివైజ్‌లో బిల్లు చదవబడుతోంది...",
    billLocalOcrNotice: "ఈ డివైజ్‌లో చదవబడింది (బ్యాకప్ మోడ్). సేవ్ చేసే ముందు పేరు మరియు మొత్తం సరిచూడండి.",
    validPhotoReq: "దయచేసి సరైన బిల్లు ఫోటోను ఎంచుకోండి (JPG, PNG లేదా WebP)."
  },
  ta: {
    categoryReq: "வகை / குறிப்பு அவசியம்.",
    custReq: "வாடிக்கையாளர் பெயர் அவசியம்.",
    amountReq: "சரியான தொகையை உள்ளிடவும்.",
    phoneInvalid: "சரியான 10 இலக்க மொபைல் எண்ணை உள்ளிடவும் (அல்லது காலியாக விடவும்).",
    saveFailed: "பதிவைச் சேமிக்க முடியவில்லை. விவரங்களைச் சரிபார்த்து மீண்டும் முயலவும்.",
    imgDimErr: "படத்தை படிக்க முடியவில்லை. வேறு JPG, PNG அல்லது WebP படத்தை முயற்சிக்கவும்.",
    imgLoadErr: "படக் கோப்பை படிக்க முடியவில்லை. வேறு JPG, PNG அல்லது WebP படத்தை முயற்சிக்கவும்.",
    billReadUnclear: "பில்லை தெளிவாகப் படிக்க முடியவில்லை. வெளிச்சத்தில் படம் எடுக்கவும் அல்லது கீழே தட்டச்சு செய்யவும்.",
    billPhotoFail: "பில் படத்தைப் படிக்க முடியவில்லை. தெளிவான வெளிச்சத்தில் மீண்டும் முயலவும் அல்லது கீழே தட்டச்சு செய்யவும்.",
    billScanTimeout: "பில் ஸ்கேன் அதிக நேரம் எடுத்தது. அருகில் தெளிவாக படம் எடுக்கவும் அல்லது கீழே தட்டச்சு செய்யவும்.",
    billLocalOcrTrying: "ஆன்லைன் ஸ்கேன் மெதுவாக உள்ளது. இந்த சாதனத்தில் பில் படிக்கப்படுகிறது...",
    billLocalOcrNotice: "இந்த சாதனத்தில் படிக்கப்பட்டது (காப்பு முறை). சேமிக்கும் முன் பெயர், தொகையை சரிபார்க்கவும்.",
    validPhotoReq: "சரியான பில் படத்தைத் தேர்ந்தெடுக்கவும் (JPG, PNG அல்லது WebP)."
  },
  kn: {
    categoryReq: "ವಿಭಾಗ / ಟಿಪ್ಪಣಿ ಅಗತ್ಯವಿದೆ.",
    custReq: "ಗ್ರಾಹಕರ ಹೆಸರು ಅಗತ್ಯವಿದೆ.",
    amountReq: "ದಯವಿಟ್ಟು ಮಾನ್ಯ ಮೊತ್ತವನ್ನು ನಮೂದಿಸಿ.",
    phoneInvalid: "ಮಾನ್ಯವಾದ 10-ಅಂಕಿಯ ಮೊಬೈಲ್ ಸಂಖ್ಯೆಯನ್ನು ನಮೂದಿಸಿ (ಅಥವಾ ಖಾಲಿ ಬಿಡಿ).",
    saveFailed: "ದಾಖಲೆಯನ್ನು ಉಳಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ವಿವರಗಳನ್ನು ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
    imgDimErr: "ಚಿತ್ರವನ್ನು ಓದಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಬೇರೆ JPG, PNG ಅಥವಾ WebP ಚಿತ್ರವನ್ನು ಪ್ರಯತ್ನಿಸಿ.",
    imgLoadErr: "ಚಿತ್ರ ಫೈಲ್ ತೆರೆಯಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಬೇರೆ JPG, PNG ಅಥವಾ WebP ಚಿತ್ರವನ್ನು ಪ್ರಯತ್ನಿಸಿ.",
    billReadUnclear: "ಬಿಲ್ ಸ್ಪಷ್ಟವಾಗಿ ಓದಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಸ್ಪಷ್ಟ ಬೆಳಕಿನಲ್ಲಿ ಫೋಟೋ ತೆಗೆಯಿರಿ ಅಥವಾ ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.",
    billPhotoFail: "ಬಿಲ್ ಫೋಟೋ ಓದಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಸ್ಪಷ್ಟ ಬೆಳಕಿನಲ್ಲಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ ಅಥವಾ ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.",
    billScanTimeout: "ಬಿಲ್ ಸ್ಕ್ಯಾನ್‌ಗೆ ಹೆಚ್ಚು ಸಮಯ ಹಿಡಿಯಿತು. ಹತ್ತಿರದಿಂದ ಸ್ಪಷ್ಟ ಫೋಟೋ ತೆಗೆಯಿರಿ ಅಥವಾ ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.",
    billLocalOcrTrying: "ಆನ್‌ಲೈನ್ ಸ್ಕ್ಯಾನ್ ನಿಧಾನವಾಗಿದೆ. ಈ ಸಾಧನದಲ್ಲಿ ಬಿಲ್ ಓದಲಾಗುತ್ತಿದೆ...",
    billLocalOcrNotice: "ಈ ಸಾಧನದಲ್ಲಿ ಓದಲಾಗಿದೆ (ಬ್ಯಾಕಪ್ ಮೋಡ್). ಉಳಿಸುವ ಮೊದಲು ಹೆಸರು ಮತ್ತು ಮೊತ್ತ ಪರಿಶೀಲಿಸಿ.",
    validPhotoReq: "ದಯವಿಟ್ಟು ಮಾನ್ಯವಾದ ಬಿಲ್ ಫೋಟೋ ಆಯ್ಕೆಮಾಡಿ (JPG, PNG ಅಥವಾ WebP)."
  },
  pa: {
    categoryReq: "ਸ਼੍ਰੇਣੀ / ਨੋਟ ਜ਼ਰੂਰੀ ਹੈ।",
    custReq: "ਗਾਹਕ ਦਾ ਨਾਮ ਜ਼ਰੂਰੀ ਹੈ।",
    amountReq: "ਕਿਰਪਾ ਕਰਕੇ ਸਹੀ ਰਕਮ ਦਰਜ ਕਰੋ।",
    phoneInvalid: "ਸਹੀ 10-ਅੰਕਾਂ ਵਾਲਾ ਮੋਬਾਈਲ ਨੰਬਰ ਦਰਜ ਕਰੋ (ਜਾਂ ਖਾਲੀ ਛੱਡੋ)।",
    saveFailed: "ਐਂਟਰੀ ਸੇਵ ਨਹੀਂ ਹੋ ਸਕੀ। ਵੇਰਵੇ ਜਾਂਚ ਕੇ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।",
    imgDimErr: "ਫੋਟੋ ਪੜ੍ਹੀ ਨਹੀਂ ਜਾ ਸਕੀ। ਕੋਈ ਹੋਰ JPG, PNG ਜਾਂ WebP ਫੋਟੋ ਚੁਣੋ।",
    imgLoadErr: "ਫੋਟੋ ਫ਼ਾਈਲ ਨਹੀਂ ਖੁੱਲ੍ਹ ਸਕੀ। ਕੋਈ ਹੋਰ JPG, PNG ਜਾਂ WebP ਫੋਟੋ ਚੁਣੋ।",
    billReadUnclear: "ਬਿੱਲ ਸਾਫ਼ ਨਹੀਂ ਪੜ੍ਹਿਆ ਜਾ ਸਕਿਆ। ਸਾਫ਼ ਰੋਸ਼ਨੀ ਵਿੱਚ ਫੋਟੋ ਲਓ ਜਾਂ ਹੇਠਾਂ ਲਿਖੋ।",
    billPhotoFail: "ਬਿੱਲ ਫੋਟੋ ਪੜ੍ਹੀ ਨਹੀਂ ਜਾ ਸਕੀ। ਸਾਫ਼ ਰੋਸ਼ਨੀ ਵਿੱਚ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ ਜਾਂ ਹੇਠਾਂ ਲਿਖੋ।",
    billScanTimeout: "ਬਿੱਲ ਸਕੈਨ ਵਿੱਚ ਜ਼ਿਆਦਾ ਸਮਾਂ ਲੱਗਾ। ਨੇੜਿਓਂ ਸਾਫ਼ ਫੋਟੋ ਲਓ ਜਾਂ ਹੇਠਾਂ ਲਿਖੋ।",
    billLocalOcrTrying: "ਆਨਲਾਈਨ ਸਕੈਨ ਹੌਲੀ ਹੈ। ਇਸ ਫ਼ੋਨ ਤੇ ਬਿੱਲ ਪੜ੍ਹਿਆ ਜਾ ਰਿਹਾ ਹੈ...",
    billLocalOcrNotice: "ਇਸ ਫ਼ੋਨ ਤੇ ਪੜ੍ਹਿਆ ਗਿਆ (ਬੈਕਅੱਪ ਮੋਡ)। ਸੇਵ ਕਰਨ ਤੋਂ ਪਹਿਲਾਂ ਨਾਮ ਅਤੇ ਰਕਮ ਜ਼ਰੂਰ ਜਾਂਚੋ।",
    validPhotoReq: "ਕਿਰਪਾ ਕਰਕੇ ਸਹੀ ਬਿੱਲ ਫੋਟੋ ਚੁਣੋ (JPG, PNG ਜਾਂ WebP)।"
  },
  ml: {
    categoryReq: "വിഭാഗം / കുറിപ്പ് ആവശ്യമാണ്.",
    custReq: "ഉപഭോക്താവിന്റെ പേര് ആവശ്യമാണ്.",
    amountReq: "ദയവായി ശരിയായ തുക നൽകുക.",
    phoneInvalid: "ശരിയായ 10 അക്ക മൊബൈൽ നമ്പർ നൽകുക (അല്ലെങ്കിൽ ഒഴിച്ചിടുക).",
    saveFailed: "എൻട്രി സേവ് ചെയ്യാനായില്ല. വിവരങ്ങൾ പരിശോധിച്ച് വീണ്ടും ശ്രമിക്കുക.",
    imgDimErr: "ചിത്രം വായിക്കാനായില്ല. മറ്റൊരു JPG, PNG അല്ലെങ്കിൽ WebP ചിത്രം ശ്രമിക്കുക.",
    imgLoadErr: "ചിത്ര ഫയൽ വായിക്കാനായില്ല. മറ്റൊരു JPG, PNG അല്ലെങ്കിൽ WebP ചിത്രം ശ്രമിക്കുക.",
    billReadUnclear: "ബിൽ വ്യക്തമായി വായിക്കാനായില്ല. നല്ല വെളിച്ചത്തിൽ ഫോട്ടോ എടുക്കുക അല്ലെങ്കിൽ താഴെ ടൈപ്പ് ചെയ്യുക.",
    billPhotoFail: "ബിൽ ഫോട്ടോ വായിക്കാനായില്ല. വ്യക്തമായ വെളിച്ചത്തിൽ വീണ്ടും ശ്രമിക്കുക അല്ലെങ്കിൽ താഴെ ടൈപ്പ് ചെയ്യുക.",
    billScanTimeout: "ബിൽ സ്കാൻ കൂടുതൽ സമയമെടുത്തു. അടുത്തായി വ്യക്തമായ ഫോട്ടോ എടുക്കുക അല്ലെങ്കിൽ താഴെ ടൈപ്പ് ചെയ്യുക.",
    billLocalOcrTrying: "ഓൺലൈൻ സ്കാൻ വേഗം കുറവാണ്. ഈ ഉപകരണത്തിൽ ബിൽ വായിക്കുന്നു...",
    billLocalOcrNotice: "ഈ ഉപകരണത്തിൽ വായിച്ചു (ബാക്കപ്പ് മോഡ്). സേവ് ചെയ്യും മുമ്പ് പേരും തുകയും പരിശോധിക്കുക.",
    validPhotoReq: "ദയവായി ശരിയായ ബിൽ ഫോട്ടോ തിരഞ്ഞെടുക്കുക (JPG, PNG അല്ലെങ്കിൽ WebP)."
  },
  bho: {
    categoryReq: "श्रेणी / विवरण जरूरी बा।",
    custReq: "ग्राहक के नाम जरूरी बा।",
    amountReq: "कृपया सही रकम डालीं।",
    phoneInvalid: "सही 10 अंक के मोबाइल नंबर डालीं (या खाली छोड़ दीं)।",
    saveFailed: "एंट्री सेव ना हो सकल। विवरण जांच के फेर कोशिश करीं।",
    imgDimErr: "फोटो पढ़ल ना जा सकल। दोसर JPG, PNG भा WebP फोटो चुनीं।",
    imgLoadErr: "फोटो फाइल खुल ना सकल। दोसर JPG, PNG भा WebP फोटो चुनीं।",
    billReadUnclear: "बिल साफ ना पढ़ल जा सकल। तेज रोशनी में फोटो खींचीं भा नीचे लिखीं।",
    billPhotoFail: "बिल फोटो पढ़ल ना जा सकल। साफ रोशनी में फेर कोशिश करीं भा नीचे लिखीं।",
    billScanTimeout: "बिल स्कैन में बेसी समय लागल। नजदीक से साफ फोटो खींचीं भा नीचे लिखीं।",
    billLocalOcrTrying: "ऑनलाइन स्कैन धीमा बा। एह फोन पर बिल पढ़ल जा रहल बा...",
    billLocalOcrNotice: "एह फोन पर पढ़ल गइल (बैकअप मोड)। सेव करे से पहिले नाम आ रकम जरूर जांचीं।",
    validPhotoReq: "कृपया सही बिल फोटो चुनीं (JPG, PNG भा WebP)।"
  },
  or: {
    categoryReq: "ବର୍ଗ / ନୋଟ୍ ଆବଶ୍ୟକ।",
    custReq: "ଗ୍ରାହକଙ୍କ ନାମ ଆବଶ୍ୟକ।",
    amountReq: "ଦୟାକରି ସଠିକ୍ ରାଶି ଦିଅନ୍ତୁ।",
    phoneInvalid: "ସଠିକ୍ 10-ଅଙ୍କ ବିଶିଷ୍ଟ ମୋବାଇଲ୍ ନମ୍ବର ଦିଅନ୍ତୁ (କିମ୍ବା ଖାଲି ଛାଡ଼ନ୍ତୁ)।",
    saveFailed: "ଏଣ୍ଟ୍ରି ସେଭ୍ ହୋଇପାରିଲା ନାହିଁ। ବିବରଣୀ ଯାଞ୍ଚ କରି ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।",
    imgDimErr: "ଫଟୋ ପଢ଼ାଯାଇପାରିଲା ନାହିଁ। ଅନ୍ୟ JPG, PNG କିମ୍ବା WebP ଫଟୋ ଚେଷ୍ଟା କରନ୍ତୁ।",
    imgLoadErr: "ଫଟୋ ଫାଇଲ୍ ଖୋଲିପାରିଲା ନାହିଁ। ଅନ୍ୟ JPG, PNG କିମ୍ବା WebP ଫଟୋ ଚେଷ୍ଟା କରନ୍ତୁ।",
    billReadUnclear: "ବିଲ୍ ସ୍ପଷ୍ଟ ପଢ଼ାଯାଇପାରିଲା ନାହିଁ। ଉଜ୍ଜ୍ୱଳ ଆଲୋକରେ ଫଟୋ ନିଅନ୍ତୁ କିମ୍ବା ତଳେ ଲେଖନ୍ତୁ।",
    billPhotoFail: "ବିଲ୍ ଫଟୋ ପଢ଼ାଯାଇପାରିଲା ନାହିଁ। ସ୍ପଷ୍ଟ ଆଲୋକରେ ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ କିମ୍ବା ତଳେ ଲେଖନ୍ତୁ।",
    billScanTimeout: "ବିଲ୍ ସ୍କାନ୍ ବେଶି ସମୟ ନେଲା। ପାଖରୁ ସ୍ପଷ୍ଟ ଫଟୋ ନିଅନ୍ତୁ କିମ୍ବା ତଳେ ଲେଖନ୍ତୁ।",
    billLocalOcrTrying: "ଅନଲାଇନ୍ ସ୍କାନ୍ ଧୀମା ଅଛି। ଏହି ଡିଭାଇସରେ ବିଲ୍ ପଢ଼ାଯାଉଛି...",
    billLocalOcrNotice: "ଏହି ଡିଭାଇସରେ ପଢ଼ାଗଲା (ବ୍ୟାକଅପ୍ ମୋଡ୍)। ସେଭ୍ କରିବା ପୂର୍ବରୁ ନାମ ଓ ରାଶି ଯାଞ୍ଚ କରନ୍ତୁ।",
    validPhotoReq: "ଦୟାକରି ଏକ ବୈଧ ବିଲ୍ ଫଟୋ ବାଛନ୍ତୁ (JPG, PNG କିମ୍ବା WebP)।"
  }
};

export default function UnifiedTransactionForm() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { t: uiT, lang: activeLang } = useT();
  const lang = confirmTranslations[activeLang] ? activeLang : "en";
  const t = confirmTranslations[lang];
  const ce = CONFIRM_EXTRA[lang] || CONFIRM_EXTRA.en;
  const formatServerErr = (msg, fallback) => {
    const raw = String(msg || "");
    if (/timed out|waking up|unavailable|too long to respond|network/i.test(raw)) {
      return uiT("serverWakingRetry", raw);
    }
    return raw || fallback;
  };
  const [confirmed, setConfirmed] = useState(false);
  const [isVoiceEntry, setIsVoiceEntry] = useState(false);
  const [voiceRawText, setVoiceRawText] = useState("");
  const [confidence, setConfidence] = useState(94);
  const [autoSaveTriggered, setAutoSaveTriggered] = useState(false);

  // Reusable Form States, declared BEFORE any useEffect that references them
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [amount, setAmount] = useState("");
  const [transactionType, setTransactionType] = useState("credit");
  const [paymentMode, setPaymentMode] = useState("cash");
  const [transactionDate, setTransactionDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [note, setNote] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const isCashbook = transactionType === "cashbook_in" || transactionType === "cashbook_out";

  // Database Customers Dropdown States
  const [dbCustomers, setDbCustomers] = useState([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [filteredCustomers, setFilteredCustomers] = useState([]);

  // Parcha OCR & Rate Book SKU States
  const [scanOpen, setScanOpen] = useState(false);
  const [ocrText, setOcrText] = useState("");
  const [proofUrl, setProofUrl] = useState("");
  const [lastBillImage, setLastBillImage] = useState(null);
  const [ocrInfo, setOcrInfo] = useState(null);
  const [scanLoading, setScanLoading] = useState(false);
  const [scanStatusText, setScanStatusText] = useState("");
  const [scanNotice, setScanNotice] = useState("");
  const [scanError, setScanError] = useState("");
  const [showManualText, setShowManualText] = useState(false);
  const [catalogItems, setCatalogItems] = useState([]);

  // Proactively wake sleeping backend while merchant aligns camera or selects bill photo
  useEffect(() => {
    if (scanOpen) {
      apiClient.warmUpBackend();
    }
  }, [scanOpen]);

  // Load actual customers + Rate Book catalog on mount
  useEffect(() => {
    async function loadBootData() {
      try {
        const [custRes, catRes] = await Promise.all([
          apiClient.getCustomers(),
          apiClient.getCatalog().catch(() => null),
        ]);
        if (custRes.success && custRes.data && custRes.data.items) {
          setDbCustomers(custRes.data.items);
        }
        if (catRes?.success && catRes?.data?.items) {
          setCatalogItems(catRes.data.items);
        }
      } catch (err) {
        console.warn("Could not load database customers:", err);
      }
    }
    if (!authLoading && user) {
      loadBootData();
    }
  }, [authLoading, user?.id, user?._id]);

  // Filter dropdown customers list
  useEffect(() => {
    if (!customerName.trim()) {
      setFilteredCustomers(dbCustomers);
    } else {
      const term = customerName.toLowerCase();
      const matches = dbCustomers.filter(c => c.name.toLowerCase().includes(term));
      setFilteredCustomers(matches);
    }
  }, [customerName, dbCustomers]);

  // Click away to close dropdown
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (showDropdown && !e.target.closest(".customer-select-container")) {
        setShowDropdown(false);
      }
    };
    document.addEventListener("click", handleClickOutside);
    return () => document.removeEventListener("click", handleClickOutside);
  }, [showDropdown]);

  // (Form states moved above, see top of component)

  // Populate form from URL query parameters (Manual / AI path) or LocalStorage (Voice path)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const searchParams = new URLSearchParams(window.location.search);
      const manualParam = searchParams.get('manual');
      const typeParam = searchParams.get('type');
      const nameParam = searchParams.get('name');
      const amountParam = searchParams.get('amount');
      const noteParam = searchParams.get('note');
      const dueDateParam = searchParams.get('dueDate');
      const txDateParam = searchParams.get('transactionDate');
      const transcriptParam = searchParams.get('transcript');
      const scanParam = searchParams.get('scan');
      if (scanParam === '1' || scanParam === 'true') {
        setScanOpen(true);
      }

      const toDateKeySafe = (val) => {
        if (!val || val === 'None' || val === 'No due date') return "";
        const s = String(val).trim();
        if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
        const d = new Date(s);
        return !isNaN(d.getTime()) ? toISTDateKey(d) || "" : "";
      };

      const modeParam = searchParams.get("mode");
      const validModes = ["cash", "upi", "bank", "other"];
      const validTypes = ["credit", "payment", "cashbook_in", "cashbook_out"];
      const hasExplicitQuery = Boolean(nameParam || amountParam || transcriptParam || noteParam || dueDateParam || txDateParam || (typeParam && validTypes.includes(typeParam)));
      const rawIntent = localStorage.getItem('voice_intent');

      if (hasExplicitQuery && (manualParam === 'true' || nameParam || amountParam || transcriptParam || dueDateParam || txDateParam)) {
        setIsVoiceEntry(Boolean(transcriptParam));
        if (transcriptParam) setVoiceRawText(transcriptParam);
        if (nameParam) setCustomerName(nameParam);
        if (amountParam && Number(amountParam) > 0) setAmount(String(amountParam));
        if (noteParam) setNote(noteParam);
        if (modeParam && validModes.includes(modeParam)) setPaymentMode(modeParam);
        const resolvedType = typeParam && validTypes.includes(typeParam) ? typeParam : transactionType;
        if (typeParam && validTypes.includes(typeParam)) {
          setTransactionType(typeParam);
        }
        const parsedTxKey = toDateKeySafe(txDateParam);
        const parsedDueKey = toDateKeySafe(dueDateParam);
        if (resolvedType === "payment") {
          setTransactionDate(parsedTxKey || parsedDueKey || toISTDateKey(new Date()));
          setDueDate("");
        } else {
          setTransactionDate(parsedTxKey || toISTDateKey(new Date()));
          setDueDate(parsedDueKey);
        }
        localStorage.removeItem('voice_intent');
      } else if (rawIntent && manualParam !== 'true') {
        // Voice path
        try {
          const parsed = JSON.parse(rawIntent);
          const isCb = parsed.type === "cashbook_in" || parsed.type === "cashbook_out";
          if (isCb) {
            setCustomerName(parsed.customer && parsed.customer !== 'Unknown Customer' ? parsed.customer : parsed.raw || "");
          } else {
            setCustomerName(parsed.customer || "");
          }
          setAmount(parsed.amount && Number(parsed.amount) > 0 ? String(parsed.amount) : "");
          const tType = validTypes.includes(parsed.type) ? parsed.type : "credit";
          setTransactionType(tType);
          if (parsed.paymentMode && validModes.includes(parsed.paymentMode)) {
            setPaymentMode(parsed.paymentMode);
          }
          setNote(parsed.note || "");
          setConfidence(parsed.confidence || 0);
          setVoiceRawText(parsed.raw || "");
          setIsVoiceEntry(true);

          const parsedTxKey = toDateKeySafe(parsed.transactionDate);
          const parsedDueKey = toDateKeySafe(parsed.dueDate);

          if (tType === "payment") {
            setTransactionDate(parsedTxKey || parsedDueKey || toISTDateKey(new Date()));
            setDueDate("");
          } else {
            setTransactionDate(parsedTxKey || toISTDateKey(new Date()));
            setDueDate(parsedDueKey);
          }
        } catch {
          // ignore malformed saved voice intent
        }
      } else {
        setIsVoiceEntry(false);
        localStorage.removeItem('voice_intent');
        setTransactionDate(toISTDateKey(new Date()));
        if (typeParam && validTypes.includes(typeParam)) {
          setTransactionType(typeParam);
        }
      }
    }
  }, []);

  // Sync date selection for manual type toggles
  useEffect(() => {
    if (transactionType === "payment" && !transactionDate) {
      setTransactionDate(toISTDateKey(new Date()));
    }
  }, [transactionType, transactionDate]);

  const selectCustomer = (name) => {
    setCustomerName(name);
    setShowDropdown(false);
  };

  const selectAmount = (amt) => {
    setAmount(amt.toString());
  };

  const selectDueDate = (days) => {
    if (days === 0) {
      setDueDate("");
      return;
    }
    setDueDate(addDaysIST(days, new Date()));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setErrorMsg("");


    if (!customerName.trim()) {
      setErrorMsg(isCashbook ? ce.categoryReq : ce.custReq);
      return;
    }

    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setErrorMsg(ce.amountReq);
      return;
    }

    setConfirmed(true);

    const idemKey =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `srk_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

    let payload = null;
    try {
      const isObjectId = /^[0-9a-fA-F]{24}$/.test(customerName.trim());
      const resolvedTxDate = transactionDate || toISTDateKey(new Date());
      payload = {
        amount: parsedAmount,
        type: transactionType,
        paymentMode: transactionType === "credit" ? null : paymentMode,
        paymentMethod: transactionType === "credit" ? "cash" : paymentMode,
        transactionDate: resolvedTxDate,
        dueDate: !isCashbook && transactionType !== "payment" && dueDate ? new Date(`${dueDate}T00:00:00+05:30`).toISOString() : null,
        note: note.trim() || (isCashbook ? customerName.trim() : transactionType === "credit" ? "Credit entry" : "Payment received"),
        voiceTranscript: isVoiceEntry ? voiceRawText : "Manual entry creation",
        idempotencyKey: idemKey,
        ...(proofUrl ? { proofUrl } : {}),
      };

      if (!isCashbook) {
        if (isObjectId) {
          payload.customerId = customerName.trim();
        } else {
          payload.customerName = customerName.trim();
          const cleanNewPhone = customerPhone.replace(/\D/g, "").slice(-10);
          if (customerPhone.trim()) {
            if (!/^[6-9]\d{9}$/.test(cleanNewPhone)) {
              setErrorMsg(ce.phoneInvalid);
              setConfirmed(false);
              return;
            }
            payload.customerPhone = cleanNewPhone;
          }
        }
      }

      const response = await apiClient.createEntry(payload, { idempotencyKey: idemKey });
      if (response.success) {
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("srutik:ledger-updated"));
        }
        localStorage.removeItem('voice_intent');
        localStorage.setItem('recent_transaction', JSON.stringify({
          id: response.data?.entry?._id || null,
          receiptId: response.data?.receipt?.receiptId || null,
          customer: isCashbook
            ? customerName.trim()
            : response.data?.customer?.name || response.data?.entry?.customerId?.name || payload.customerName || 'Customer',
          amount: parsedAmount,
          type: payload.type,
          dueDate: payload.type === "payment"
            ? new Date(`${resolvedTxDate}T12:00:00+05:30`).toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Kolkata' })
            : payload.dueDate
            ? new Date(payload.dueDate).toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Kolkata' })
            : 'None',
          note: payload.note,
          raw: isVoiceEntry ? voiceRawText : "Manual ledger entry",
          queuedOffline: false,
        }));
        setTimeout(() => router.push("/success"), 300);
      } else {
        setErrorMsg(formatServerErr(response.message, ce.saveFailed));
        setConfirmed(false);
      }
    } catch (err) {
      // Queue offline ONLY on genuine network failures, never mask 4xx/5xx server errors as success
      if (err?.isNetworkError && payload) {
        enqueueOfflineEntry(payload);
        localStorage.removeItem('voice_intent');
        localStorage.setItem('recent_transaction', JSON.stringify({
          id: null,
          customer: customerName.trim(),
          amount: parsedAmount,
          type: transactionType,
          dueDate: transactionType === "payment" ? (transactionDate || 'None') : (dueDate || 'None'),
          note: payload.note,
          raw: isVoiceEntry ? voiceRawText : "Offline queued entry",
          queuedOffline: true,
        }));
        setTimeout(() => router.push("/success"), 300);
        return;
      }
      setErrorMsg(formatServerErr(err?.message, ce.saveFailed));
      setConfirmed(false);
    }
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const searchParams = new URLSearchParams(window.location.search);
      if (searchParams.get('autoSave') === 'true' && customerName && amount && !autoSaveTriggered) {
        setAutoSaveTriggered(true);
        handleSave({ preventDefault: () => {} });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerName, amount, autoSaveTriggered]);

  const realRecentCustomers = dbCustomers.slice(0, 5).map((c) => c.name).filter(Boolean);
  const suggestions = transactionType === "cashbook_out"
    ? recentCashbookOut
    : transactionType === "cashbook_in"
    ? recentCashbookIn
    : realRecentCustomers;

  const matchedCustomer = findMatchingCustomer(dbCustomers, customerName.trim());
  const isNewCustomerEntry = !isCashbook && Boolean(customerName.trim()) && !matchedCustomer;
  const enteredAmtNum = parseFloat(amount) || 0;
  const currentLimit = Number(matchedCustomer?.creditLimit || 10000);
  const projectedBalance = Number(matchedCustomer?.totalOwed || 0) + enteredAmtNum;
  const exceedsCreditLimit =
    transactionType === "credit" && Boolean(matchedCustomer) && enteredAmtNum > 0 && projectedBalance > currentLimit;

  const compressBillImage = (file) =>
    new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new window.Image();
      img.onload = () => {
        try {
          const maxDim = 1024;
          let { width, height } = img;
          if (!width || !height) {
            URL.revokeObjectURL(url);
            reject(new Error(ce.imgDimErr));
            return;
          }
          if (width > maxDim || height > maxDim) {
            const ratio = Math.min(maxDim / width, maxDim / height);
            width = Math.round(width * ratio);
            height = Math.round(height * ratio);
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          let dataUrl = canvas.toDataURL("image/jpeg", 0.72);
          for (const q of [0.62, 0.52]) {
            if (dataUrl.length <= 320_000) break;
            dataUrl = canvas.toDataURL("image/jpeg", q);
          }
          URL.revokeObjectURL(url);
          resolve({ dataUrl, mimeType: "image/jpeg" });
        } catch (err) {
          URL.revokeObjectURL(url);
          reject(err);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error(ce.imgLoadErr));
      };
      img.src = url;
    });

  const applyScannedBill = (res) => {
    if (!res) return;
    setOcrInfo(res);
    if (res.partyName) setCustomerName(res.partyName);
    if (res.totalAmount > 0) setAmount(String(res.totalAmount));
    if (res.suggestedEntryType) setTransactionType(res.suggestedEntryType);
    if (res.summaryNote) setNote(res.summaryNote);
    if (res.rawTranscript && !ocrText.trim()) setOcrText(res.rawTranscript);
  };

  const runOnDeviceBillOcr = async (dataUrl) => {
    const withTimeout = (promise, ms) => {
      let timer;
      return Promise.race([
        promise,
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error("Local OCR timed out")), ms);
        }),
      ]).finally(() => {
        if (timer) clearTimeout(timer);
      });
    };
    try {
      const TesseractMod = await import("tesseract.js");
      const Tesseract = TesseractMod.default || TesseractMod;
      if (typeof Tesseract?.recognize !== "function") return null;
      let ocrResult;
      try {
        ocrResult = await withTimeout(Tesseract.recognize(dataUrl, "eng+hin"), 25_000);
      } catch {
        ocrResult = await withTimeout(Tesseract.recognize(dataUrl, "eng"), 20_000);
      }
      const text = String(ocrResult?.data?.text || "").trim();
      if (text.length < 4) return null;
      const parsed = parseBillTextOCR(text);
      if (!parsed || (parsed.totalAmount <= 0 && (!parsed.items || parsed.items.length === 0) && text.length < 12)) {
        return null;
      }
      return {
        ...parsed,
        source: "tesseract-local",
        detectedLanguages: parsed.detectedLanguages?.length ? parsed.detectedLanguages : ["On-device OCR"],
        mathVerified: false,
        warnings: [ce.billLocalOcrNotice, ...(Array.isArray(parsed.warnings) ? parsed.warnings : [])],
      };
    } catch {
      return null;
    }
  };

  const formatBillScanErr = (errOrMsg, code = null) => {
    const raw = String(errOrMsg?.message || errOrMsg || "");
    const errCode = code || errOrMsg?.code || "";
    if (errCode === "BILL_SCAN_TIMEOUT" || /timed out|too long to respond|abort/i.test(raw)) {
      return ce.billScanTimeout;
    }
    if (errCode === "UPSTREAM_WAKING" || /waking up|starting up/i.test(raw)) {
      return uiT("serverWakingRetry", raw);
    }
    if (/only jpg|invalid or empty|smaller than 5 mb|valid bill photo/i.test(raw)) {
      return raw;
    }
    return raw || ce.billPhotoFail;
  };

  const runImageBillScan = async ({ dataUrl, mimeType }) => {
    if (!dataUrl) return;
    setErrorMsg("");
    setScanError("");
    setScanNotice("");
    setScanStatusText("");
    setScanLoading(true);
    setOcrInfo(null);
    let serverErr = null;
    try {
      const response = await apiClient.scanBill({
        imageBase64: dataUrl,
        mimeType: mimeType === "image/jpg" ? "image/jpeg" : mimeType || "image/jpeg",
        rawText: ocrText.trim() || undefined,
      });
      if (response?.success && response.data) {
        applyScannedBill(response.data);
        setScanStatusText("");
        setScanLoading(false);
        return;
      }
      serverErr = { message: response?.message || ce.billReadUnclear, code: response?.code };
    } catch (err) {
      serverErr = err;
    }

    const shouldTryLocalOcr =
      !serverErr?.status ||
      serverErr.status >= 500 ||
      serverErr.code === "BILL_SCAN_TIMEOUT" ||
      serverErr.code === "BILL_SCAN_FAILED" ||
      serverErr.code === "BILL_SCAN_UNAVAILABLE" ||
      serverErr.code === "UPSTREAM_UNREACHABLE" ||
      /timed out|too long|unreachable|failed|network/i.test(String(serverErr?.message || ""));

    if (shouldTryLocalOcr) {
      setScanStatusText(ce.billLocalOcrTrying);
      const localResult = await runOnDeviceBillOcr(dataUrl);
      if (localResult) {
        applyScannedBill(localResult);
        setScanNotice(ce.billLocalOcrNotice);
        setScanStatusText("");
        setScanLoading(false);
        return;
      }
    }

    setScanStatusText("");
    setScanError(formatBillScanErr(serverErr));
    setScanLoading(false);
  };

  const handleBillFileUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const allowed = ["image/jpeg", "image/jpg", "image/png", "image/webp", "image/heic", "image/heif"];
    if (file.type && !allowed.includes(file.type) && !file.type.startsWith("image/")) {
      setScanError(ce.validPhotoReq);
      return;
    }
    setErrorMsg("");
    setScanError("");
    setScanLoading(true);
    setOcrInfo(null);
    try {
      const compressed = await compressBillImage(file);
      setProofUrl(compressed.dataUrl);
      setLastBillImage(compressed);
      await runImageBillScan(compressed);
    } catch (err) {
      setScanError(formatServerErr(err?.message, ce.billPhotoFail));
      setScanLoading(false);
    }
  };

  const handleRunOCR = async (sourceText = ocrText) => {
    const clean = String(sourceText || "").trim();
    if (!clean) return;
    setScanError("");
    setScanLoading(true);
    try {
      const res = parseBillTextOCR(clean);
      applyScannedBill(res);
    } finally {
      setScanLoading(false);
    }
  };

  const handlePickSku = (item) => {
    const rate = Number(item.rate || 0);
    setAmount((prev) => String((parseFloat(prev) || 0) + rate));
    setNote((prev) => (prev ? `${prev}, ${item.name} ₹${rate}` : `${item.name} (₹${rate})`));
  };

  return (
    <div className="min-h-screen bg-[#F6F8FB] dark:bg-[#0D1117] flex flex-col relative transition-colors duration-200">
      <header className="relative z-10 px-4 sm:px-5 pt-6 pb-4 max-w-2xl mx-auto w-full">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => router.back()}
            aria-label={uiT("back", "Back")}
            className="w-10 h-10 bg-white rounded-xl border border-slate-200 hover:border-slate-300 flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <ArrowLeft size={17} className="text-slate-700" />
          </button>
          <div className="flex-1 min-w-0">
            <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight font-display leading-tight truncate">
              {t.titleText}
            </h1>
            <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5 leading-snug line-clamp-1 sm:truncate">
              {t.titleSub}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setScanOpen((v) => !v)}
            className={`h-10 px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              scanOpen
                ? "bg-[#1D4ED8] border-[#1D4ED8] text-white"
                : "bg-white border-slate-200 hover:border-slate-300 text-slate-700"
            }`}
          >
            <Camera size={14} className="shrink-0" />
            <span>{uiT("billPhotoBtn", "Bill Photo")}</span>
          </button>
        </div>
      </header>

      <div className="relative z-10 flex-1 px-5 pb-12 max-w-2xl mx-auto w-full">
        {/* Bill / Parcha Multilingual Photo Scanner */}
        {scanOpen && (
          <div className="mb-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/30 text-[#1D4ED8] flex items-center justify-center shrink-0">
                  <Sparkles size={15} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{uiT("billReaderTitle", "Smart Bill Reader")}</p>
                  <p className="text-[11px] text-slate-500 leading-snug">{uiT("billReaderSub", "Reads English & regional-language bills with total check")}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const sample = "रमेश Traders\nGSTIN: 27AABCR1234F1Z5\nAashirvaad आटा 10kg 2 x 430 = 860\nFortune तेल 5L 1 x 720 = 720\nकुल / Grand Total: ₹1,580";
                  setOcrText(sample);
                  setShowManualText(true);
                  handleRunOCR(sample);
                }}
                className="text-[11px] font-bold text-[#1D4ED8] hover:underline cursor-pointer shrink-0"
              >
                {uiT("billSample", "Sample")}
              </button>
            </div>

            {/* Two clear options: Camera & Album / Gallery */}
            <div className="grid grid-cols-2 gap-2.5">
              <label className={`h-11 px-3 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors ${scanLoading ? "opacity-60 pointer-events-none" : ""}`}>
                <Camera size={15} />
                <span>{uiT("billTakePhoto", "Take Photo")}</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleBillFileUpload}
                  className="hidden"
                />
              </label>
              <label className={`h-11 px-3 rounded-xl bg-[#F6F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors ${scanLoading ? "opacity-60 pointer-events-none" : ""}`}>
                <ImageIcon size={15} />
                <span>{uiT("billAlbumGallery", "Album / Gallery")}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleBillFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            {proofUrl && (
              <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img src={proofUrl} alt="Bill proof" className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-800 truncate">
                      {scanLoading ? uiT("billReadingWait", "Reading bill & verifying math...") : uiT("billPhotoAttached", "Bill photo attached")}
                    </p>
                    <p className="text-[11px] text-slate-500">{uiT("billCompressedFast", "Compressed automatically for fast reading")}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => { setProofUrl(""); setLastBillImage(null); setOcrInfo(null); setScanError(""); setScanNotice(""); setScanStatusText(""); }}
                  className="text-[11px] font-bold text-rose-600 px-2 py-1 cursor-pointer shrink-0"
                >
                  {uiT("removeLabel", "Remove")}
                </button>
              </div>
            )}

            {scanLoading && (
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs font-semibold text-[#1D4ED8] flex items-center gap-2">
                <Loader2 size={15} className="animate-spin shrink-0" />
                <span>{scanStatusText || uiT("billScanningAll", "Scanning all languages and checking every line total...")}</span>
              </div>
            )}

            {!scanLoading && scanNotice && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800 flex items-start gap-2">
                <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                <span>{scanNotice}</span>
              </div>
            )}

            {scanError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 flex items-center justify-between gap-2.5">
                <div className="flex items-start gap-2 min-w-0">
                  <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                  <span>{/waking up|starting up/i.test(scanError) ? uiT("serverWakingRetry", scanError) : scanError}</span>
                </div>
                {lastBillImage && !scanLoading && (
                  <button
                    type="button"
                    onClick={() => runImageBillScan(lastBillImage)}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold shrink-0 cursor-pointer transition-colors"
                  >
                    {uiT("retry", "Retry")}
                  </button>
                )}
              </div>
            )}

            {/* Strict Math Verification & Extracted Summary */}
            {!scanLoading && ocrInfo && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    {ocrInfo.mathVerified ? (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                        <ShieldCheck size={15} /> {uiT("billTotalVerified", "Total Verified")}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-600">
                        <AlertTriangle size={15} /> {uiT("billCheckTotal", "Please Check Total")}
                      </span>
                    )}
                    {Array.isArray(ocrInfo.detectedLanguages) && ocrInfo.detectedLanguages.length > 0 && (
                      <span className="text-[11px] text-slate-500">
                        · {ocrInfo.detectedLanguages.join(", ")}
                      </span>
                    )}
                  </div>
                  <span className="text-xs font-bold text-slate-900 tabular-nums">
                    ₹{Number(ocrInfo.totalAmount || 0).toLocaleString("en-IN")}
                  </span>
                </div>

                {Array.isArray(ocrInfo.warnings) && ocrInfo.warnings.length > 0 && (
                  <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 space-y-1">
                    {ocrInfo.warnings.map((w, idx) => (
                      <p key={idx} className="text-[11px] font-semibold text-rose-700 leading-snug">
                        • {w}
                      </p>
                    ))}
                  </div>
                )}

                {Array.isArray(ocrInfo.items) && ocrInfo.items.length > 0 && (
                  <div className="max-h-40 overflow-y-auto divide-y divide-slate-200/80 rounded-lg bg-white border border-slate-200">
                    {ocrInfo.items.map((it, idx) => (
                      <div key={idx} className={`px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] ${it.itemMismatch ? "bg-rose-50/70" : ""}`}>
                        <span className="text-slate-800 font-medium truncate">
                          {it.name}
                          {it.qty && it.qty !== 1 ? ` × ${it.qty}` : ""}
                        </span>
                        <span className="font-bold text-slate-900 tabular-nums shrink-0">
                          ₹{Number(it.amount || 0).toLocaleString("en-IN")}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span className="truncate">
                    {ocrInfo.partyName ? `${uiT("billPartyPrefix", "Party:")} ${ocrInfo.partyName}` : ""}
                    {ocrInfo.gstin ? ` · GSTIN ${ocrInfo.gstin}` : ""}
                    {ocrInfo.billDate ? ` · ${ocrInfo.billDate}` : ""}
                  </span>
                  <button
                    type="button"
                    onClick={() => applyScannedBill(ocrInfo)}
                    className="font-bold text-[#1D4ED8] hover:underline cursor-pointer shrink-0"
                  >
                    {uiT("billReapply", "Re-apply")}
                  </button>
                </div>
              </div>
            )}

            {/* Collapsible Manual Paste / Edit Fallback */}
            <button
              type="button"
              onClick={() => setShowManualText((v) => !v)}
              className="w-full flex items-center justify-between text-[11px] font-semibold text-slate-600 hover:text-slate-900 pt-1 cursor-pointer"
            >
              <span>{uiT("billPasteToggle", "Paste or type bill text manually")}</span>
              {showManualText ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>

            {showManualText && (
              <div className="space-y-2">
                <textarea
                  rows={3}
                  value={ocrText}
                  onChange={(e) => setOcrText(e.target.value)}
                  placeholder={uiT("billPastePlaceholder", "Paste bill lines (e.g. Sugar 5kg 250, Oil 1L 180, Total: 430)...")}
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F8FB] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#1D4ED8]"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => handleRunOCR()}
                    disabled={!ocrText.trim() || scanLoading}
                    className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                  >
                    {uiT("billFillVerify", "Fill & Verify Text")}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {isVoiceEntry && (
          <div className="space-y-3 mb-4">
            <div className="bg-blue-50/70 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900/30 rounded-xl p-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#1D4ED8] flex items-center justify-center text-white">
                  <Mic size={15} />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-800 dark:text-white">{t.aiParsed}</p>
                  <p className="text-[10px] text-slate-500 mt-0.5 tabular-nums">{t.confidence}: {confidence}%</p>
                </div>
              </div>
              <button onClick={() => router.push("/voice")} className="px-3 py-1.5 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-bold text-[11px] rounded-lg transition-colors cursor-pointer">
                {t.reRecord}
              </button>
            </div>

            {voiceRawText && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <p className="text-[10px] text-slate-400 dark:text-slate-500 font-bold tracking-normal mb-1">{t.originalTranscript}</p>
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 italic">&ldquo;{voiceRawText}&rdquo;</p>
              </div>
            )}
          </div>
        )}

      <form onSubmit={handleSave} className="relative z-10 space-y-4">
        {exceedsCreditLimit && (
          <div className="p-3.5 rounded-xl bg-slate-100 border border-amber-300 dark:border-amber-800 flex items-start gap-2.5">
            <AlertTriangle size={16} className="text-red-600 shrink-0 mt-0.5" />
            <div className="text-xs text-slate-800">
              <p className="font-bold">{uiT("limitAlertTitle", "Credit Limit Alert")}</p>
              <p className="text-[11px] opacity-90 tabular-nums">
                {matchedCustomer.name}: ₹{Number(matchedCustomer.totalOwed || 0).toLocaleString("en-IN")} + ₹{enteredAmtNum.toLocaleString("en-IN")} = ₹{projectedBalance.toLocaleString("en-IN")} ({uiT("custMaxUdhaarLimit", "Max Limit")}: ₹{currentLimit.toLocaleString("en-IN")})
              </p>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="bg-rose-500/10 border border-rose-500/20 text-rose-600 text-xs font-bold p-3 rounded-xl text-center">
            {/timed out|waking up|unavailable|too long to respond|connection/i.test(errorMsg) ? uiT("serverWakingRetry", errorMsg) : errorMsg}
          </div>
        )}

        {/* 1. Customer Name or Category Input & Suggestions */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <label htmlFor="confirm-customer" className="block text-xs font-semibold text-slate-600 mb-2">
            {isCashbook ? t.categoryLabel : t.customerLabel}
          </label>
          <div className="relative customer-select-container">
            {isCashbook ? (
              <Tag size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 z-10" />
            ) : (
              <User size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 z-10" />
            )}
            <input 
              id="confirm-customer"
              type="text"
              value={customerName}
              onFocus={() => { if (!isCashbook) setShowDropdown(true); }}
              onClick={() => { if (!isCashbook) setShowDropdown(true); }}
              onChange={(e) => {
                setCustomerName(e.target.value);
                if (!isCashbook) setShowDropdown(true);
              }}
              placeholder={isCashbook ? t.categoryPlaceholder : t.customerPlaceholder}
              className="w-full bg-[#F6F8FB] focus:bg-white dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-xl py-2.5 pl-10 pr-10 text-xs font-semibold text-slate-800 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8] transition-all relative z-0"
            />
            {!isCashbook && (
              <button
                type="button"
                aria-label="Toggle customer dropdown"
                onClick={() => setShowDropdown(!showDropdown)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 outline-none focus:outline-none cursor-pointer z-10"
              >
                {showDropdown ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
            )}

            {!isCashbook && showDropdown && (filteredCustomers.length > 0 || (customerName.trim() !== "" && !dbCustomers.some(c => c.name.toLowerCase() === customerName.trim().toLowerCase()))) && (
              <div className="absolute left-0 right-0 mt-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg z-50 max-h-[180px] overflow-y-auto no-scrollbar">
                {filteredCustomers.map((c) => (
                  <button
                    key={c._id}
                    type="button"
                    onClick={() => {
                      setCustomerName(c.name);
                      setShowDropdown(false);
                    }}
                    className="w-full text-left px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors border-b border-slate-100 dark:border-slate-800 last:border-0 cursor-pointer outline-none"
                  >
                    <div className="flex items-center justify-between">
                      <span>{c.name}</span>
                      {c.phone && <span className="text-[10px] text-slate-400 font-bold">{c.phone}</span>}
                    </div>
                  </button>
                ))}

                {customerName.trim() !== "" && !dbCustomers.some(c => c.name.toLowerCase() === customerName.trim().toLowerCase()) && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowDropdown(false);
                    }}
                    className="w-full text-left px-4 py-2.5 text-xs font-semibold text-[#1D4ED8] hover:bg-blue-50/40 dark:hover:bg-blue-950/20 transition-colors border-b border-slate-100 dark:border-slate-800 last:border-0 cursor-pointer outline-none"
                  >
                    <div className="flex items-center justify-between">
                      <span>{uiT("newCustomerLabel", "New Customer")}: &ldquo;{customerName.trim()}&rdquo;</span>
                      <span className="text-[10px] font-bold text-[#1D4ED8]">{uiT("willBeAdded", "(Will be added)")}</span>
                    </div>
                  </button>
                )}
              </div>
            )}
          </div>

          {isNewCustomerEntry && (
            <div className="mt-3">
              <label htmlFor="confirm-phone" className="block text-[10px] font-bold text-slate-500 tracking-normal mb-1.5">
                {uiT("newCustomerPhoneLabel", "Phone Number for New Customer (Optional)")}
              </label>
              <input
                id="confirm-phone"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                placeholder={uiT("phone10DigitPlaceholder", "10-digit Indian mobile (e.g. 9876543210)")}
                className="w-full bg-[#F6F8FB] focus:bg-white dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-xl py-2.5 px-3.5 text-xs font-semibold text-slate-800 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8] transition-all"
              />
            </div>
          )}

          {suggestions.length > 0 && (
            <div className="mt-3 flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 mr-1">
                {isCashbook ? t.categoryLabelRecent : t.recentLabel}
              </span>
              {suggestions.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => selectCustomer(c)}
                  className="px-2.5 py-1 bg-[#F6F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300 rounded-lg cursor-pointer hover:bg-slate-200/60"
                >
                  {c}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 2. Amount Input & Suggestions */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <label htmlFor="confirm-amount" className="block text-[10px] font-bold text-slate-500 tracking-normal mb-2">{t.amountLabel}</label>
          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 font-bold text-xs">₹</span>
            <input 
              id="confirm-amount"
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={t.amountPlaceholder}
              className="w-full bg-[#F6F8FB] focus:bg-white dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-xl py-2.5 pl-9 pr-4 text-sm font-bold tabular-nums text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8] transition-all"
            />
          </div>

          <div className="mt-3 flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] font-bold text-slate-400 mr-1">{t.commonLabel}</span>
            {commonAmounts.map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => selectAmount(amt)}
                className="px-2.5 py-1 bg-[#F6F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold tabular-nums text-slate-700 dark:text-slate-300 rounded-lg cursor-pointer hover:bg-slate-200/60"
              >
                ₹{amt.toLocaleString("en-IN")}
              </button>
            ))}
          </div>

          {catalogItems.length > 0 && (
            <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-1 mb-1.5">
                <Package size={12} className="text-[#1D4ED8]" />
                <span className="text-[10px] font-bold text-slate-500">{uiT("quickItemRates", "Quick Item Rates")}</span>
              </div>
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {catalogItems.slice(0, 8).map((item) => (
                  <button
                    key={item._id}
                    type="button"
                    onClick={() => handlePickSku(item)}
                    className="px-2.5 py-1.5 rounded-lg bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/40 text-[11px] font-bold text-[#1D4ED8] dark:text-blue-300 whitespace-nowrap cursor-pointer hover:bg-blue-100 dark:hover:bg-blue-900/40 tabular-nums shrink-0"
                  >
                    + {item.name} · ₹{Number(item.rate || 0).toLocaleString("en-IN")}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 3. Transaction Type selector */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <label className="block text-[10px] font-bold text-slate-500 tracking-normal mb-2">{t.typeLabel}</label>
          <div className="grid grid-cols-2 gap-3">
            {[
              { id: "credit", label: t.credit },
              { id: "payment", label: t.payment },
              { id: "cashbook_out", label: t.cashbook_out },
              { id: "cashbook_in", label: t.cashbook_in }
            ].map(type => (
              <button 
                key={type.id}
                type="button"
                onClick={() => setTransactionType(type.id)}
                className={`py-2.5 rounded-xl text-center text-xs font-bold border transition-all cursor-pointer ${
                  transactionType === type.id
                    ? type.id === "credit"
                      ? "bg-[#1D4ED8] border-[#1D4ED8] text-white shadow-sm"
                      : type.id === "payment"
                      ? "bg-emerald-600 border-emerald-600 text-white shadow-sm"
                      : type.id === "cashbook_out"
                      ? "bg-rose-600 border-rose-600 text-white shadow-sm"
                      : "bg-[#1D4ED8] border-[#1D4ED8] text-white shadow-sm"
                    : "bg-[#F6F8FB] dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                }`}
              >
                {type.label}
              </button>
            ))}
          </div>
        </div>

        {/* 3b. Payment Mode selector for cash/digital receipts & expenses */}
        {transactionType !== "credit" && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
            <span className="block text-[10px] font-bold text-slate-500 tracking-normal mb-2">{uiT("paymentModeLabel", "Payment Mode")}</span>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: "cash", label: uiT("modeCash", "Cash") },
                { id: "upi", label: uiT("modeUpi", "UPI") },
                { id: "bank", label: uiT("modeBank", "Bank") },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPaymentMode(m.id)}
                  className={`min-h-[44px] py-2.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    paymentMode === m.id
                      ? "bg-[#1D4ED8] border-[#1D4ED8] text-white shadow-sm"
                      : "bg-[#F6F8FB] dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 4. Transaction / Due Date Selector */}
        {!isCashbook && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
            {transactionType !== "payment" && (
              <div>
                <label htmlFor="confirm-transaction-date" className="block text-[10px] font-bold text-slate-500 tracking-normal mb-2">
                  {uiT("entryDateLabel", "Entry Date")}
                </label>
                <div className="relative h-10">
                  <Calendar size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none z-10" />
                  <div className="absolute inset-0 flex items-center pl-10 pr-4 pointer-events-none z-10">
                    <span className="text-xs font-semibold text-slate-800 dark:text-white">
                      {transactionDate
                        ? new Date(transactionDate + 'T00:00:00').toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' })
                        : <span className="text-slate-400">DD/MM/YYYY</span>}
                    </span>
                  </div>
                  <input
                    id="confirm-transaction-date"
                    type="date"
                    value={transactionDate}
                    onChange={(e) => setTransactionDate(e.target.value)}
                    className="absolute inset-0 w-full opacity-0 cursor-pointer z-20"
                  />
                  <div className="w-full h-full bg-[#F6F8FB] dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-xl" />
                </div>
              </div>
            )}

            <div>
              <label htmlFor="confirm-date" className="block text-[10px] font-bold text-slate-500 tracking-normal mb-2">
                {transactionType === 'payment' ? uiT("paymentDateLabel", "Payment Date") : t.dueDateLabel}
              </label>
              <div className="relative h-10">
                <Calendar size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none z-10" />
                <div className="absolute inset-0 flex items-center pl-10 pr-4 pointer-events-none z-10">
                  <span className="text-xs font-semibold text-slate-800 dark:text-white">
                    {(transactionType === 'payment' ? transactionDate : dueDate)
                      ? new Date((transactionType === 'payment' ? transactionDate : dueDate) + 'T00:00:00').toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' })
                      : <span className="text-slate-400">DD/MM/YYYY</span>}
                  </span>
                </div>
                <input
                  id="confirm-date"
                  type="date"
                  value={transactionType === 'payment' ? transactionDate : dueDate}
                  onChange={(e) => {
                    if (transactionType === 'payment') setTransactionDate(e.target.value);
                    else setDueDate(e.target.value);
                  }}
                  className="absolute inset-0 w-full opacity-0 cursor-pointer z-20"
                />
                <div className="w-full h-full bg-[#F6F8FB] dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-xl" />
              </div>
            </div>

            {transactionType !== 'payment' && (
              <div className="mt-3 flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-bold text-slate-400 mr-1">{t.quickDueLabel}</span>
                {[
                  { label: t.noDue, days: 0 },
                  { label: `7 ${t.days}`, days: 7 },
                  { label: `15 ${t.days}`, days: 15 },
                  { label: `30 ${t.days}`, days: 30 }
                ].map((d) => (
                  <button
                    key={d.days}
                    type="button"
                    onClick={() => selectDueDate(d.days)}
                    className="px-2.5 py-1 bg-[#F6F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300 rounded-lg cursor-pointer hover:bg-slate-200/60"
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 5. Notes Input */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <label htmlFor="confirm-note" className="block text-[10px] font-bold text-slate-500 tracking-normal mb-2">{t.notesLabel}</label>
          <div className="relative">
            <Edit3 size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input 
              id="confirm-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t.notesPlaceholder}
              className="w-full bg-[#F6F8FB] focus:bg-white dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-xl py-2.5 pl-10 pr-4 text-xs font-semibold text-slate-800 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8] transition-all"
            />
          </div>
        </div>

        {/* Submit Actions */}
        <button
          type="submit"
          disabled={confirmed}
          className="w-full py-3.5 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-bold text-sm rounded-xl shadow-sm flex items-center justify-center gap-1.5 cursor-pointer outline-none transition-colors mt-6"
        >
          {confirmed ? (
            <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1, ease: "linear" }} className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full" />
          ) : (
            <>{t.saveText} <ChevronRight size={15} /></>
          )}
        </button>
      </form>
      </div>
    </div>
  );
}
