"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { ArrowUpRight, ArrowDownLeft, ShieldCheck, IndianRupee, Store } from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { Card, Loader } from "@/components/ui";
import { useT } from "@/lib/i18n";

const PASSBOOK_COPY = {
  en: {
    invalidLink: "Invalid passbook link.",
    timeout: "Khata service is taking too long to respond. Please try again.",
    notFound: "Khata link not found.",
    unavailableErr: "Khata link not found or temporarily unavailable.",
    unavailTitle: "Khata Unavailable",
    expiredSub: "This customer passbook link may have expired.",
    tryAgain: "Try Again",
    liveLedger: "Live Customer Ledger",
    verified: "Verified",
    pendingBal: "Current Pending Balance",
    advCredit: "Advance Credit",
    payViaUpi: "Pay via UPI",
    creditLimitUsed: "Credit Limit Used",
    recentEntries: "Recent Entries",
    noEntries: "No entries recorded yet.",
    creditPurchase: "Credit Purchase",
    paymentSettled: "Payment Settled",
    poweredBy: "Powered by Srutik Digital Khata",
  },
  hi: {
    invalidLink: "अमान्य पासबुक लिंक।",
    timeout: "खाता सेवा जवाब देने में ज़्यादा समय ले रही है। कृपया पुनः प्रयास करें।",
    notFound: "खाता लिंक नहीं मिला।",
    unavailableErr: "खाता लिंक नहीं मिला या अभी उपलब्ध नहीं है।",
    unavailTitle: "खाता उपलब्ध नहीं",
    expiredSub: "यह ग्राहक पासबुक लिंक समाप्त हो सकता है।",
    tryAgain: "पुनः प्रयास करें",
    liveLedger: "लाइव ग्राहक खाता",
    verified: "सत्यापित",
    pendingBal: "वर्तमान बकाया राशि",
    advCredit: "अग्रिम जमा",
    payViaUpi: "UPI से भुगतान करें",
    creditLimitUsed: "उधार सीमा उपयोग",
    recentEntries: "हाल की प्रविष्टियाँ",
    noEntries: "अभी कोई प्रविष्टि दर्ज नहीं है।",
    creditPurchase: "उधार खरीद",
    paymentSettled: "भुगतान जमा",
    poweredBy: "श्रुतिक डिजिटल खाता द्वारा संचालित",
  },
  mr: {
    invalidLink: "अवैध पासबुक लिंक.",
    timeout: "खाता सेवा प्रतिसाद देण्यास खूप वेळ घेत आहे. कृपया पुन्हा प्रयत्न करा.",
    notFound: "खाता लिंक सापडली नाही.",
    unavailableErr: "खाता लिंक सापडली नाही किंवा तात्पुरती अनुपलब्ध आहे.",
    unavailTitle: "खाता अनुपलब्ध",
    expiredSub: "ही ग्राहक पासबुक लिंक कालबाह्य झाली असावी.",
    tryAgain: "पुन्हा प्रयत्न करा",
    liveLedger: "लाइव्ह ग्राहक खाते",
    verified: "सत्यापित",
    pendingBal: "सध्याची बाकी रक्कम",
    advCredit: "आगाऊ जमा",
    payViaUpi: "UPI ने पेमेंट करा",
    creditLimitUsed: "उधार मर्यादा वापर",
    recentEntries: "अलीकडील नोंदी",
    noEntries: "अजून कोणतीही नोंद नाही.",
    creditPurchase: "उधार खरेदी",
    paymentSettled: "पेमेंट जमा",
    poweredBy: "श्रुतिक डिजिटल खात्याद्वारे संचालित",
  },
  gu: {
    invalidLink: "અમાન્ય પાસબુક લિંક.",
    timeout: "ખાતા સેવા જવાબ આપવામાં વધુ સમય લઈ રહી છે. ફરી પ્રયાસ કરો.",
    notFound: "ખાતા લિંક મળી નથી.",
    unavailableErr: "ખાતા લિંક મળી નથી અથવા હાલમાં ઉપલબ્ધ નથી.",
    unavailTitle: "ખાતું ઉપલબ્ધ નથી",
    expiredSub: "આ ગ્રાહક પાસબુક લિંકની મુદત પૂરી થઈ હોઈ શકે છે.",
    tryAgain: "ફરી પ્રયાસ કરો",
    liveLedger: "લાઇવ ગ્રાહક ખાતું",
    verified: "ચકાસાયેલ",
    pendingBal: "હાલની બાકી રકમ",
    advCredit: "એડવાન્સ જમા",
    payViaUpi: "UPI દ્વારા ચૂકવો",
    creditLimitUsed: "ઉધાર મર્યાદા વપરાશ",
    recentEntries: "તાજેતરની નોંધો",
    noEntries: "હજી કોઈ નોંધ નથી.",
    creditPurchase: "ઉધાર ખરીદી",
    paymentSettled: "ચુકવણી જમા",
    poweredBy: "શ્રુતિક ડિજિટલ ખાતા દ્વારા સંચાલિત",
  },
  bn: {
    invalidLink: "ভুল পাসবুক লিংক।",
    timeout: "খাতা সেবা উত্তর দিতে বেশি সময় নিচ্ছে। আবার চেষ্টা করুন।",
    notFound: "খাতা লিংক পাওয়া যায়নি।",
    unavailableErr: "খাতা লিংক পাওয়া যায়নি বা সাময়িকভাবে বন্ধ।",
    unavailTitle: "খাতা পাওয়া যাচ্ছে না",
    expiredSub: "এই গ্রাহক পাসবুক লিংকটির মেয়াদ শেষ হতে পারে।",
    tryAgain: "আবার চেষ্টা করুন",
    liveLedger: "লাইভ গ্রাহক খাতা",
    verified: "যাচাইকৃত",
    pendingBal: "বর্তমান বাকি টাকা",
    advCredit: "অগ্রিম জমা",
    payViaUpi: "UPI দিয়ে দিন",
    creditLimitUsed: "বাকি সীমা ব্যবহার",
    recentEntries: "সাম্প্রতিক হিসাব",
    noEntries: "এখনও কোনো হিসাব লেখা হয়নি।",
    creditPurchase: "বাকিতে কেনা",
    paymentSettled: "পেমেন্ট জমা",
    poweredBy: "শ্রুতিক ডিজিটাল খাতা দ্বারা চালিত",
  },
  te: {
    invalidLink: "చెల్లని పాస్‌బుక్ లింక్.",
    timeout: "ఖాతా సేవ స్పందించడానికి ఎక్కువ సమయం పడుతోంది. మళ్ళీ ప్రయత్నించండి.",
    notFound: "ఖాతా లింక్ కనుగొనబడలేదు.",
    unavailableErr: "ఖాతా లింక్ కనుగొనబడలేదు లేదా తాత్కాలికంగా అందుబాటులో లేదు.",
    unavailTitle: "ఖాతా అందుబాటులో లేదు",
    expiredSub: "ఈ కస్టమర్ పాస్‌బుక్ లింక్ గడువు ముగిసి ఉండవచ్చు.",
    tryAgain: "మళ్ళీ ప్రయత్నించండి",
    liveLedger: "లైవ్ కస్టమర్ ఖాతా",
    verified: "ధృవీకరించబడింది",
    pendingBal: "ప్రస్తుత బాకీ మొత్తం",
    advCredit: "అడ్వాన్స్ క్రెడిట్",
    payViaUpi: "UPI ద్వారా చెల్లించండి",
    creditLimitUsed: "క్రెడిట్ పరిమితి ఉపయోగం",
    recentEntries: "ఇటీవలి ఎంట్రీలు",
    noEntries: "ఇంకా ఎంట్రీలు నమోదు కాలేదు.",
    creditPurchase: "అప్పు కొనుగోలు",
    paymentSettled: "చెల్లింపు జమ",
    poweredBy: "శ్రుతిక్ డిజిటల్ ఖాతా ద్వారా",
  },
  ta: {
    invalidLink: "தவறான பாஸ்புக் இணைப்பு.",
    timeout: "கணக்கு சேவை பதிலளிக்க அதிக நேரம் எடுக்கிறது. மீண்டும் முயற்சிக்கவும்.",
    notFound: "கணக்கு இணைப்பு கிடைக்கவில்லை.",
    unavailableErr: "கணக்கு இணைப்பு கிடைக்கவில்லை அல்லது தற்காலிகமாக கிடைக்காது.",
    unavailTitle: "கணக்கு கிடைக்கவில்லை",
    expiredSub: "இந்த வாடிக்கையாளர் பாஸ்புக் இணைப்பு காலாவதியாகியிருக்கலாம்.",
    tryAgain: "மீண்டும் முயற்சி",
    liveLedger: "நேரலை வாடிக்கையாளர் கணக்கு",
    verified: "சரிபார்க்கப்பட்டது",
    pendingBal: "தற்போதைய பாக்கி தொகை",
    advCredit: "முன்பணம் வரவு",
    payViaUpi: "UPI மூலம் செலுத்து",
    creditLimitUsed: "கடன் வரம்பு பயன்பாடு",
    recentEntries: "சமீபத்திய பதிவுகள்",
    noEntries: "இன்னும் பதிவுகள் எதுவும் இல்லை.",
    creditPurchase: "கடன் கொள்முதல்",
    paymentSettled: "பணம் வரவு",
    poweredBy: "ஸ்ருதிக் டிஜிட்டல் கணக்கு மூலம்",
  },
  kn: {
    invalidLink: "ಅಮಾನ್ಯ ಪಾಸ್‌ಬುಕ್ ಲಿಂಕ್.",
    timeout: "ಖಾತಾ ಸೇವೆ ಪ್ರತಿಕ್ರಿಯಿಸಲು ಹೆಚ್ಚು ಸಮಯ ತೆಗೆದುಕೊಳ್ಳುತ್ತಿದೆ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
    notFound: "ಖಾತಾ ಲಿಂಕ್ ಕಂಡುಬಂದಿಲ್ಲ.",
    unavailableErr: "ಖಾತಾ ಲಿಂಕ್ ಕಂಡುಬಂದಿಲ್ಲ ಅಥವಾ ತಾತ್ಕಾಲಿಕವಾಗಿ ಲಭ್ಯವಿಲ್ಲ.",
    unavailTitle: "ಖಾತಾ ಲಭ್ಯವಿಲ್ಲ",
    expiredSub: "ಈ ಗ್ರಾಹಕ ಪಾಸ್‌ಬುಕ್ ಲಿಂಕ್ ಅವಧಿ ಮುಗಿದಿರಬಹುದು.",
    tryAgain: "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ",
    liveLedger: "ಲೈವ್ ಗ್ರಾಹಕ ಖಾತೆ",
    verified: "ಪರಿಶೀಲಿಸಲಾಗಿದೆ",
    pendingBal: "ಪ್ರಸ್ತುತ ಬಾಕಿ ಮೊತ್ತ",
    advCredit: "ಮುಂಗಡ ಜಮಾ",
    payViaUpi: "UPI ಮೂಲಕ ಪಾವತಿಸಿ",
    creditLimitUsed: "ಕ್ರೆಡಿಟ್ ಮಿತಿ ಬಳಕೆ",
    recentEntries: "ಇತ್ತೀಚಿನ ನಮೂದುಗಳು",
    noEntries: "ಇನ್ನೂ ಯಾವುದೇ ನಮೂದುಗಳಿಲ್ಲ.",
    creditPurchase: "ಉದ್ರಿ ಖರೀದಿ",
    paymentSettled: "ಪಾವತಿ ಜಮಾ",
    poweredBy: "ಶ್ರುತಿಕ್ ಡಿಜಿಟಲ್ ಖಾತಾ ಮೂಲಕ",
  },
  pa: {
    invalidLink: "ਗਲਤ ਪਾਸਬੁੱਕ ਲਿੰਕ।",
    timeout: "ਖਾਤਾ ਸੇਵਾ ਜਵਾਬ ਦੇਣ ਵਿੱਚ ਸਮਾਂ ਲੈ ਰਹੀ ਹੈ। ਮੁੜ ਕੋਸ਼ਿਸ਼ ਕਰੋ।",
    notFound: "ਖਾਤਾ ਲਿੰਕ ਨਹੀਂ ਮਿਲਿਆ।",
    unavailableErr: "ਖਾਤਾ ਲਿੰਕ ਨਹੀਂ ਮਿਲਿਆ ਜਾਂ ਇਸ ਵੇਲੇ ਉਪਲਬਧ ਨਹੀਂ।",
    unavailTitle: "ਖਾਤਾ ਉਪਲਬਧ ਨਹੀਂ",
    expiredSub: "ਇਹ ਗਾਹਕ ਪਾਸਬੁੱਕ ਲਿੰਕ ਮਿਆਦ ਪੁੱਗ ਚੁੱਕਾ ਹੋ ਸਕਦਾ ਹੈ।",
    tryAgain: "ਮੁੜ ਕੋਸ਼ਿਸ਼ ਕਰੋ",
    liveLedger: "ਲਾਈਵ ਗਾਹਕ ਖਾਤਾ",
    verified: "ਤਸਦੀਕਸ਼ੁਦਾ",
    pendingBal: "ਮੌਜੂਦਾ ਬਕਾਇਆ ਰਕਮ",
    advCredit: "ਅਗਾਊਂ ਜਮ੍ਹਾਂ",
    payViaUpi: "UPI ਰਾਹੀਂ ਭੁਗਤਾਨ ਕਰੋ",
    creditLimitUsed: "ਉਧਾਰ ਹੱਦ ਵਰਤੀ",
    recentEntries: "ਤਾਜ਼ਾ ਐਂਟਰੀਆਂ",
    noEntries: "ਅਜੇ ਕੋਈ ਐਂਟਰੀ ਦਰਜ ਨਹੀਂ।",
    creditPurchase: "ਉਧਾਰ ਖਰੀਦ",
    paymentSettled: "ਭੁਗਤਾਨ ਜਮ੍ਹਾਂ",
    poweredBy: "ਸ਼ਰੁਤਿਕ ਡਿਜੀਟਲ ਖਾਤਾ ਵੱਲੋਂ",
  },
  ml: {
    invalidLink: "അസാധുവായ പാസ്ബുക്ക് ലിങ്ക്.",
    timeout: "ഖാത സേവനം പ്രതികരിക്കാൻ കൂടുതൽ സമയമെടുക്കുന്നു. വീണ്ടും ശ്രമിക്കുക.",
    notFound: "ഖാത ലിങ്ക് കണ്ടെത്തിയില്ല.",
    unavailableErr: "ഖാത ലിങ്ക് കണ്ടെത്തിയില്ല അല്ലെങ്കിൽ ഇപ്പോൾ ലഭ്യമല്ല.",
    unavailTitle: "ഖാത ലഭ്യമല്ല",
    expiredSub: "ഈ ഉപഭോക്തൃ പാസ്ബുക്ക് ലിങ്കിന്റെ കാലാവധി കഴിഞ്ഞിരിക്കാം.",
    tryAgain: "വീണ്ടും ശ്രമിക്കുക",
    liveLedger: "ലൈവ് ഉപഭോക്തൃ ഖാത",
    verified: "പരിശോധിച്ചത്",
    pendingBal: "നിലവിലെ ബാക്കി തുക",
    advCredit: "അഡ്വാൻസ് ക്രെഡിറ്റ്",
    payViaUpi: "UPI വഴി അടയ്ക്കുക",
    creditLimitUsed: "ക്രെഡിറ്റ് പരിധി ഉപയോഗിച്ചത്",
    recentEntries: "സമീപകാല എൻട്രികൾ",
    noEntries: "ഇതുവരെ എൻട്രികളൊന്നുമില്ല.",
    creditPurchase: "കടം വാങ്ങൽ",
    paymentSettled: "പെയ്മെന്റ് തീർത്തു",
    poweredBy: "ശ്രുതിക് ഡിജിറ്റൽ ഖാത",
  },
  bho: {
    invalidLink: "गलत पासबुक लिंक।",
    timeout: "खाता सेवा जवाब देवे में समय लेत बिया। फेर कोशिश करीं।",
    notFound: "खाता लिंक नइखे मिलल।",
    unavailableErr: "खाता लिंक नइखे मिलल भा अभी बंद बा।",
    unavailTitle: "खाता उपलब्ध नइखे",
    expiredSub: "ई ग्राहक पासबुक लिंक खतम हो गइल हो सकेला।",
    tryAgain: "फेर कोशिश करीं",
    liveLedger: "लाइव ग्राहक खाता",
    verified: "सत्यापित",
    pendingBal: "अभी के बाकी पइसा",
    advCredit: "एडवांस जमा",
    payViaUpi: "UPI से भुगतान करीं",
    creditLimitUsed: "उधार सीमा उपयोग",
    recentEntries: "हाल के खाता",
    noEntries: "अभिन कवनो हिसाब नइखे लिखल।",
    creditPurchase: "उधार खरीद",
    paymentSettled: "भुगतान जमा",
    poweredBy: "श्रुतिक डिजिटल खाता द्वारा",
  },
  or: {
    invalidLink: "ଅବୈଧ ପାସବୁକ୍ ଲିଙ୍କ୍।",
    timeout: "ଖାତା ସେବା ଉତ୍ତର ଦେବାକୁ ଅଧିକ ସମୟ ନେଉଛି। ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।",
    notFound: "ଖାତା ଲିଙ୍କ୍ ମିଳିଲା ନାହିଁ।",
    unavailableErr: "ଖାତା ଲିଙ୍କ୍ ମିଳିଲା ନାହିଁ କିମ୍ବା ସାମୟିକ ଭାବେ ବନ୍ଦ ଅଛି।",
    unavailTitle: "ଖାତା ଉପଲବ୍ଧ ନାହିଁ",
    expiredSub: "ଏହି ଗ୍ରାହକ ପାସବୁକ୍ ଲିଙ୍କ୍‌ର ଅବଧି ସରିଯାଇଥାଇପାରେ।",
    tryAgain: "ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ",
    liveLedger: "ଲାଇଭ୍ ଗ୍ରାହକ ଖାତା",
    verified: "ଯାଞ୍ଚିତ",
    pendingBal: "ବର୍ତ୍ତମାନ ବାକି ଟଙ୍କା",
    advCredit: "ଅଗ୍ରୀମ ଜମା",
    payViaUpi: "UPI ଦ୍ୱାରା ପେମେଣ୍ଟ କରନ୍ତୁ",
    creditLimitUsed: "ବାକି ସୀମା ବ୍ୟବହାର",
    recentEntries: "ସାମ୍ପ୍ରତିକ ହିସାବ",
    noEntries: "ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ହିସାବ ଲେଖାଯାଇନାହିଁ।",
    creditPurchase: "ବାକି କ୍ରୟ",
    paymentSettled: "ପେମେଣ୍ଟ ଜମା",
    poweredBy: "ଶ୍ରୁତିକ ଡିଜିଟାଲ୍ ଖାତା ଦ୍ୱାରା",
  },
};

export default function PublicPassbookPage() {
  const { token } = useParams();
  const { lang } = useT();
  const pc = PASSBOOK_COPY[lang] || PASSBOOK_COPY.en;
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const loadPassbook = () => {
    if (!token) {
      setError(pc.invalidLink);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        setError(pc.timeout);
        setLoading(false);
      }
    }, 10000);

    apiClient
      .getPublicPassbook(token)
      .then((res) => {
        if (settled) return;
        settled = true;
        if (res?.success && res?.data) setData(res.data);
        else setError(res?.message || pc.notFound);
      })
      .catch((err) => {
        if (settled) return;
        settled = true;
        setError(err?.message || pc.unavailableErr);
      })
      .finally(() => {
        clearTimeout(timer);
        setLoading(false);
      });
  };

  useEffect(() => {
    loadPassbook();
  }, [token]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4F9FD] dark:bg-[#0D1117] flex items-center justify-center">
        <Loader />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#F4F9FD] dark:bg-[#0D1117] flex items-center justify-center p-4">
        <Card className="max-w-md w-full p-6 text-center space-y-3">
          <h1 className="text-base font-bold text-slate-900 dark:text-white">{pc.unavailTitle}</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {error || pc.expiredSub}
          </p>
          <button
            type="button"
            onClick={loadPassbook}
            className="px-4 py-2 rounded-xl bg-[#1579E6] hover:bg-[#0D3E7C] text-white text-xs font-bold cursor-pointer"
          >
            {pc.tryAgain}
          </button>
        </Card>
      </div>
    );
  }

  const { customer, shop, entries, upiPayLink } = data;
  const pct = customer.creditLimit > 0 ? Math.min(100, Math.round((customer.totalOwed / customer.creditLimit) * 100)) : 0;

  return (
    <div className="min-h-screen bg-[#F4F9FD] dark:bg-[#0D1117] py-8 px-4">
      <div className="max-w-xl mx-auto space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/30 text-[#1579E6] flex items-center justify-center border border-blue-200 dark:border-blue-900/40">
              <Store size={20} />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900 dark:text-white">{shop.shopName}</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {pc.liveLedger} · {customer.name}{customer.phoneMasked ? ` · ${customer.phoneMasked}` : ""}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            <ShieldCheck size={14} /> {pc.verified}
          </span>
        </div>

        <Card className="p-6 bg-gradient-to-br from-slate-900 to-slate-800 text-white border-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs text-slate-300">{pc.pendingBal}</p>
              <p className="text-3xl font-bold tabular-nums mt-1">
                ₹{Number(customer.totalOwed || 0).toLocaleString("en-IN")}
              </p>
              {Number(customer.advanceBalance || 0) > 0 && (
                <p className="text-xs font-semibold text-emerald-300 mt-1">
                  {pc.advCredit}: ₹{Number(customer.advanceBalance).toLocaleString("en-IN")}
                </p>
              )}
            </div>
            {upiPayLink && (
              <a
                href={upiPayLink}
                className="px-4 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#20bd5a] text-white text-xs font-bold flex items-center gap-1.5"
              >
                <IndianRupee size={14} /> {pc.payViaUpi}
              </a>
            )}
          </div>
          <div>
            <div className="flex justify-between text-[11px] text-slate-300 mb-1.5">
              <span>{pc.creditLimitUsed}</span>
              <span className="tabular-nums">
                ₹{Number(customer.totalOwed || 0).toLocaleString("en-IN")} / ₹{Number(customer.creditLimit || 10000).toLocaleString("en-IN")}
              </span>
            </div>
            <div className="h-2 rounded-full bg-white/15 overflow-hidden">
              <div className="h-full bg-[#3B82F6] rounded-full" style={{ width: `${pct}%` }} />
            </div>
          </div>
        </Card>

        <Card className="p-5 space-y-3">
          <h2 className="text-xs font-bold text-slate-500 dark:text-slate-400 tracking-normal">{pc.recentEntries}</h2>
          {entries.length === 0 ? (
            <p className="text-xs text-slate-400">{pc.noEntries}</p>
          ) : (
            entries.map((tx) => {
              const isCredit = tx.type === "credit";
              return (
                <div
                  key={tx._id}
                  className="flex items-center justify-between py-2.5 border-b border-slate-100 dark:border-slate-800 last:border-0"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                      {tx.note || (isCredit ? pc.creditPurchase : pc.paymentSettled)}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {new Date(tx.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                      {(tx.paymentMethod || tx.paymentMode) ? ` · ${(tx.paymentMethod || tx.paymentMode).toUpperCase()}` : ""}
                    </p>
                  </div>
                  <span
                    className={`text-sm font-bold tabular-nums flex items-center gap-1 ${
                      isCredit ? "text-red-600" : "text-emerald-700 dark:text-emerald-400"
                    }`}
                  >
                    {isCredit ? <ArrowUpRight size={14} /> : <ArrowDownLeft size={14} />}
                    ₹{Number(tx.amount).toLocaleString("en-IN")}
                  </span>
                </div>
              );
            })
          )}
        </Card>

        <p className="text-center text-xs text-slate-500">{pc.poweredBy}</p>
      </div>
    </div>
  );
}
