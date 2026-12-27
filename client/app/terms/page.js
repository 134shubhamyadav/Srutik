"use client";
import { useRouter } from "next/navigation";
import { ArrowLeft, ShieldCheck, Scale, Globe, BookOpen } from "lucide-react";
import { motion } from "framer-motion";
import { FloatingBlobs } from "@/components/ui";
import { useT } from "@/lib/i18n";

const TERMS_COPY = {
  en: {
    badge: "Legal Framework",
    title: "Terms of Service",
    updated: "Last Updated: May 2026",
    footer: "If you have any questions regarding these merchant terms, please email our security team at shubhamyadavcodes@gmail.com",
    sections: [
      { title: "1. Acceptance of Terms", content: "By creating an account, accessing, or using Srutik, you agree to be bound by these Terms of Service. If you do not agree to these terms, you may not access or use the services. These terms apply to all merchants, shop owners, and users of the application." },
      { title: "2. Description of Service", content: "Srutik provides a voice-first bookkeeping assistant for Indian merchants. The service enables voice transcription of transaction entries, ledger recording, WhatsApp payment reminders, and business visiting card creation." },
      { title: "3. User Account Security", content: "You are responsible for maintaining the confidentiality of your mobile login codes, Google accounts, and PINs. You agree to accept responsibility for all bookkeeping entries, transactions, and WhatsApp reminders recorded under your merchant profile." },
      { title: "4. Permitted Use & Data Accuracy", content: "Merchant ledger entries must reflect genuine credit and payment details. You confirm that all entries recorded by voice or manual inputs are accurate and lawfully recorded." }
    ]
  },
  hi: {
    badge: "कानूनी जानकारी",
    title: "सेवा की शर्तें",
    updated: "अंतिम अपडेट: मई 2026",
    footer: "इन शर्तों से जुड़े किसी भी प्रश्न के लिए हमारी टीम को shubhamyadavcodes@gmail.com पर ईमेल करें।",
    sections: [
      { title: "1. शर्तों की स्वीकृति", content: "श्रुतिक में खाता बनाकर या उपयोग करके आप इन सेवा शर्तों से सहमत होते हैं। ये शर्तें सभी दुकानदारों, व्यापारियों और ऐप उपयोगकर्ताओं पर लागू होती हैं।" },
      { title: "2. सेवा का विवरण", content: "श्रुतिक भारतीय व्यापारियों के लिए बोलकर खाता लिखने की सुविधा देता है। इसमें आवाज़ से एंट्री, उधार खाता, व्हाट्सएप रिमाइंडर और दुकान कार्ड बनाने की सुविधा शामिल है।" },
      { title: "3. खाता सुरक्षा", content: "अपने मोबाइल लॉगिन कोड, गूगल खाते और पिन को सुरक्षित रखना आपकी जिम्मेदारी है। आपके प्रोफ़ाइल से दर्ज की गई सभी एंट्री और रिमाइंडर की जिम्मेदारी आपकी होगी।" },
      { title: "4. सही उपयोग व डेटा सटीकता", content: "खाते में दर्ज सभी उधार और भुगतान की प्रविष्टियां वास्तविक होनी चाहिए। बोलकर या हाथ से दर्ज की गई सभी जानकारी सही और वैध होनी चाहिए।" }
    ]
  },
  mr: {
    badge: "कायदेशीर माहिती",
    title: "सेवेच्या अटी",
    updated: "अंतिम अद्यतन: मे 2026",
    footer: "या अटींबाबत काही प्रश्न असल्यास shubhamyadavcodes@gmail.com वर ईमेल करा.",
    sections: [
      { title: "1. अटींची स्वीकृती", content: "श्रुतिक वापरून किंवा खाते तयार करून तुम्ही या सेवा अटींशी सहमत होता. या अटी सर्व दुकानदार, व्यापारी आणि वापरकर्त्यांना लागू आहेत." },
      { title: "2. सेवेचे वर्णन", content: "श्रुतिक भारतीय व्यापाऱ्यांसाठी बोलून खाते नोंदवण्याची सुविधा देते. यात आवाज नोंदी, उधार खाते, व्हॉट्सॲप स्मरणपत्रे आणि दुकान कार्डचा समावेश आहे." },
      { title: "3. खाते सुरक्षा", content: "तुमचे मोबाइल लॉगिन कोड, गुगल खाते आणि पिन सुरक्षित ठेवणे तुमची जबाबदारी आहे." },
      { title: "4. डेटा अचूकता", content: "खात्यातील सर्व उधार आणि देयक नोंदी खऱ्या आणि अचूक असाव्यात." }
    ]
  },
  gu: {
    badge: "કાનૂની માહિતી",
    title: "સેવાની શરતો",
    updated: "છેલ્લો સુધારો: મે 2026",
    footer: "આ શરતો અંગે કોઈ પ્રશ્ન હોય તો shubhamyadavcodes@gmail.com પર ઇમેઇલ કરો.",
    sections: [
      { title: "1. શરતોની સ્વીકૃતિ", content: "શ્રુતિક એપનો ઉપયોગ કરીને તમે આ સેવાની શરતો સાથે સંમત થાઓ છો. આ શરતો તમામ દુકાનદારો અને વેપારીઓને લાગુ પડે છે." },
      { title: "2. સેવાની વિગત", content: "શ્રુતિક વેપારીઓ માટે અવાજથી ખાતા લખવાની સુવિધા આપે છે, જેમાં ઉધાર નોંધ, વોટ્સએપ રિમાઇન્ડર અને બિઝનેસ કાર્ડ સામેલ છે." },
      { title: "3. ખાતાની સુરક્ષા", content: "તમારા મોબાઇલ કોડ, ગૂગલ ખાતું અને પિન સુરક્ષિત રાખવાની જવાબદારી તમારી છે." },
      { title: "4. માહિતીની ચોકસાઈ", content: "ખાતામાં નોંધાયેલી તમામ ઉધાર અને ચુકવણીની વિગતો સાચી અને કાયદેસર હોવી જોઈએ." }
    ]
  },
  bn: {
    badge: "আইনি তথ্য",
    title: "পরিষেবার শর্তাবলী",
    updated: "সর্বশেষ আপডেট: মে ২০২৬",
    footer: "এই শর্তাবলী নিয়ে কোনো প্রশ্ন থাকলে shubhamyadavcodes@gmail.com-এ ইমেল করুন।",
    sections: [
      { title: "১. শর্তাবলী গ্রহণ", content: "শ্রুতিক অ্যাপ ব্যবহার করে বা অ্যাকাউন্ট খুলে আপনি এই পরিষেবার শর্তাবলী মেনে নিচ্ছেন। এগুলো সকল দোকানদার ও ব্যবসায়ীর জন্য প্রযোজ্য।" },
      { title: "২. পরিষেবার বিবরণ", content: "শ্রুতিক ব্যবসায়ীদের জন্য ভয়েস ভিত্তিক খাতা লেখার সুবিধা দেয়, যেখানে বাকি হিসাব, হোয়াটসঅ্যাপ রিমাইন্ডার ও দোকান কার্ড অন্তর্ভুক্ত।" },
      { title: "৩. অ্যাকাউন্টের নিরাপত্তা", content: "আপনার মোবাইল লগইন কোড, গুগল অ্যাকাউন্ট এবং পিন সুরক্ষিত রাখার দায়িত্ব আপনার।" },
      { title: "৪. তথ্যের নির্ভুলতা", content: "খাতায় লেখা সমস্ত বাকি ও পেমেন্ট এন্ট্রি সঠিক এবং প্রকৃত হতে হবে।" }
    ]
  },
  te: {
    badge: "చట్టపరమైన సమాచారం",
    title: "సేవా నిబంధనలు",
    updated: "చివరి అప్‌డేట్: మే 2026",
    footer: "ఈ నిబంధనలపై ఏవైనా ప్రశ్నలు ఉంటే shubhamyadavcodes@gmail.com కు ఇమెయిల్ చేయండి.",
    sections: [
      { title: "1. నిబంధనల అంగీకారం", content: "శ్రుతిక్ యాప్‌ను ఉపయోగించడం ద్వారా మీరు ఈ సేవా నిబంధనలకు అంగీకరిస్తున్నారు. ఇవి అన్ని వ్యాపారులు మరియు వినియోగదారులకు వర్తిస్తాయి." },
      { title: "2. సేవ వివరాలు", content: "శ్రుతిక్ వ్యాపారుల కోసం వాయిస్ ఆధారిత ఖాతా సహాయం, అప్పు వివరాలు, వాట్సాప్ రిమైండర్లు మరియు షాప్ కార్డ్ సదుపాయాన్ని అందిస్తుంది." },
      { title: "3. ఖాతా భద్రత", content: "మీ మొబైల్ లాగిన్ కోడ్, గూగుల్ ఖాతా మరియు పిన్ భద్రంగా ఉంచడం మీ బాధ్యత." },
      { title: "4. డేటా ఖచ్చితత్వం", content: "ఖాతాలో నమోదు చేసే అన్ని అప్పు మరియు చెల్లింపు వివరాలు నిజమైనవిగా ఉండాలి." }
    ]
  },
  ta: {
    badge: "சட்ட விவரங்கள்",
    title: "சேவை விதிமுறைகள்",
    updated: "கடைசி புதுப்பிப்பு: மே 2026",
    footer: "இந்த விதிமுறைகள் குறித்து கேள்விகள் இருந்தால் shubhamyadavcodes@gmail.com என்ற முகவரிக்கு மின்னஞ்சல் செய்யவும்.",
    sections: [
      { title: "1. விதிமுறைகளை ஏற்றல்", content: "ஸ்ருதிக் செயலியைப் பயன்படுத்துவதன் மூலம் இந்த சேவை விதிமுறைகளுக்கு நீங்கள் சம்மதிக்கிறீர்கள்." },
      { title: "2. சேவை விளக்கம்", content: "ஸ்ருதிக் வியாபாரிகளுக்கான குரல் கணக்குப் புத்தகம், கடன் பதிவு, வாட்ஸ்அப் நினைவூட்டல்கள் மற்றும் கடை கார்டு வசதியை வழங்குகிறது." },
      { title: "3. கணக்குப் பாதுகாப்பு", content: "உங்கள் மொபைல் குறியீடு, கூகுள் கணக்கு மற்றும் பின் எண்ணை பாதுகாப்பாக வைத்திருப்பது உங்கள் பொறுப்பு." },
      { title: "4. தரவுத் துல்லியம்", content: "கணக்கில் பதியப்படும் கடன் மற்றும் வரவு விவரங்கள் உண்மையானவையாக இருக்க வேண்டும்." }
    ]
  },
  kn: {
    badge: "ಕಾನೂನು ಮಾಹಿತಿ",
    title: "ಸೇವಾ ನಿಯಮಗಳು",
    updated: "ಕೊನೆಯ ನವೀಕರಣ: ಮೇ 2026",
    footer: "ಈ ನಿಯಮಗಳ ಕುರಿತು ಪ್ರಶ್ನೆಗಳಿದ್ದರೆ shubhamyadavcodes@gmail.com ಗೆ ಇಮೇಲ್ ಮಾಡಿ.",
    sections: [
      { title: "1. ನಿಯಮಗಳ ಸಮ್ಮತಿ", content: "ಶ್ರುತಿಕ್ ಅಪ್ಲಿಕೇಶನ್ ಬಳಸುವ ಮೂಲಕ ನೀವು ಈ ಸೇವಾ ನಿಯಮಗಳಿಗೆ ಒಪ್ಪುತ್ತೀರಿ." },
      { title: "2. ಸೇವೆಯ ವಿವರಣೆ", content: "ಶ್ರುತಿಕ್ ವ್ಯಾಪಾರಿಗಳಿಗೆ ಧ್ವನಿ ಆಧಾರಿತ ಖಾತಾ, ಉಧಾರ್ ದಾಖಲೆ, ವಾಟ್ಸಾಪ್ ಜ್ಞಾಪನೆಗಳು ಮತ್ತು ಶಾಪ್ ಕಾರ್ಡ್ ಸೌಲಭ್ಯವನ್ನು ನೀಡುತ್ತದೆ." },
      { title: "3. ಖಾತೆ ಭದ್ರತೆ", content: "ನಿಮ್ಮ ಮೊಬೈಲ್ ಕೋಡ್, ಗೂಗಲ್ ಖಾತೆ ಮತ್ತು ಪಿನ್ ಸುರಕ್ಷಿತವಾಗಿರಿಸುವುದು ನಿಮ್ಮ ಜವಾಬ್ದಾರಿ." },
      { title: "4. ಡೇಟಾ ನಿಖರತೆ", content: "ಖಾತೆಯಲ್ಲಿ ದಾಖಲಿಸಿದ ಎಲ್ಲಾ ಉಧಾರ್ ಮತ್ತು ಪಾವತಿ ವಿವರಗಳು ನಿಜವಾಗಿರಬೇಕು." }
    ]
  },
  pa: {
    badge: "ਕਾਨੂੰਨੀ ਜਾਣਕਾਰੀ",
    title: "ਸੇਵਾ ਦੀਆਂ ਸ਼ਰਤਾਂ",
    updated: "ਆਖਰੀ ਅੱਪਡੇਟ: ਮਈ 2026",
    footer: "ਇਨ੍ਹਾਂ ਸ਼ਰਤਾਂ ਬਾਰੇ ਕਿਸੇ ਵੀ ਸਵਾਲ ਲਈ shubhamyadavcodes@gmail.com ਤੇ ਈਮੇਲ ਕਰੋ।",
    sections: [
      { title: "1. ਸ਼ਰਤਾਂ ਦੀ ਸਵੀਕਾਰਤਾ", content: "ਸ਼ਰੁਤਿਕ ਐਪ ਦੀ ਵਰਤੋਂ ਕਰਕੇ ਤੁਸੀਂ ਇਨ੍ਹਾਂ ਸੇਵਾ ਸ਼ਰਤਾਂ ਨਾਲ ਸਹਿਮਤ ਹੁੰਦੇ ਹੋ।" },
      { title: "2. ਸੇਵਾ ਦਾ ਵੇਰਵਾ", content: "ਸ਼ਰੁਤਿਕ ਦੁਕਾਨਦਾਰਾਂ ਨੂੰ ਬੋਲ ਕੇ ਖਾਤਾ ਲਿਖਣ, ਵਟਸਐਪ ਰੀਮਾਈਂਡਰ ਅਤੇ ਦੁਕਾਨ ਕਾਰਡ ਬਣਾਉਣ ਦੀ ਸਹੂਲਤ ਦਿੰਦਾ ਹੈ।" },
      { title: "3. ਖਾਤੇ ਦੀ ਸੁਰੱਖਿਆ", content: "ਆਪਣੇ ਮੋਬਾਈਲ ਕੋਡ, ਗੂਗਲ ਖਾਤੇ ਅਤੇ ਪਿੰਨ ਨੂੰ ਸੁਰੱਖਿਅਤ ਰੱਖਣਾ ਤੁਹਾਡੀ ਜ਼ਿੰਮੇਵਾਰੀ ਹੈ।" },
      { title: "4. ਡੇਟਾ ਦੀ ਸ਼ੁੱਧਤਾ", content: "ਖਾਤੇ ਵਿੱਚ ਦਰਜ ਸਾਰੀਆਂ ਉਧਾਰ ਅਤੇ ਭੁਗਤਾਨ ਦੀਆਂ ਐਂਟਰੀਆਂ ਸੱਚੀਆਂ ਹੋਣੀਆਂ ਚਾਹੀਦੀਆਂ ਹਨ।" }
    ]
  },
  ml: {
    badge: "നിയമ വിവരങ്ങൾ",
    title: "സേവന നിബന്ധനകൾ",
    updated: "അവസാന പുതുക്കൽ: മെയ് 2026",
    footer: "ഈ നിബന്ധനകളെക്കുറിച്ച് സംശയങ്ങളുണ്ടെങ്കിൽ shubhamyadavcodes@gmail.com എന്ന വിലാസത്തിൽ ഇമെയിൽ ചെയ്യുക.",
    sections: [
      { title: "1. നിബന്ധനകളുടെ അംഗീകാരം", content: "ശ്രുതിക് ഉപയോഗിക്കുന്നതിലൂടെ നിങ്ങൾ ഈ സേവന നിബന്ധനകൾ അംഗീകരിക്കുന്നു." },
      { title: "2. സേവന വിവരണം", content: "ശ്രുതിക് വ്യാപാരികൾക്ക് ശബ്ദത്തിലൂടെയുള്ള ഖാതാ, വാട്സ്ആപ്പ് ഓർമ്മപ്പെടുത്തലുകൾ, ഷോപ്പ് കാർഡ് എന്നിവ നൽകുന്നു." },
      { title: "3. അക്കൗണ്ട് സുരക്ഷ", content: "നിങ്ങളുടെ മൊബൈൽ കോഡും ഗൂഗിൾ അക്കൗണ്ടും പിന്നും സുരക്ഷിതമായി സൂക്ഷിക്കേണ്ടതാണ്." },
      { title: "4. ഡാറ്റയുടെ കൃത്യത", content: "ഖാതയിൽ രേഖപ്പെടുത്തുന്ന എല്ലാ ഇടപാടുകളും യഥാർത്ഥവും കൃത്യവുമായിരിക്കണം." }
    ]
  },
  bho: {
    badge: "कानूनी जानकारी",
    title: "सेवा के शर्तें",
    updated: "अंतिम अपडेट: मई 2026",
    footer: "एह शर्त से जुड़ल कवनो सवाल खातिर shubhamyadavcodes@gmail.com पर ईमेल करीं।",
    sections: [
      { title: "1. शर्तन के मंजूरी", content: "श्रुतिक ऐप इस्तेमाल करके रउआ एह सेवा के शर्तन से सहमत बानी।" },
      { title: "2. सेवा के विवरण", content: "श्रुतिक व्यापारियन खातिर बोल के खाता लिखे, व्हाट्सएप याददिहानी आ दुकान कार्ड के सुविधा देला।" },
      { title: "3. खाता सुरक्षा", content: "आपन मोबाइल कोड, गूगल खाता आ पिन सुरक्षित राखल राउर जिम्मेदारी ह।" },
      { title: "4. डेटा के सच्चाई", content: "खाता में लिखल सगरी उधार आ भुगतान के एंट्री असली आ सही होखे के चाहीं।" }
    ]
  },
  or: {
    badge: "ଆଇନଗତ ସୂଚନା",
    title: "ସେବା ସର୍ତ୍ତାବଳୀ",
    updated: "ଶେଷ ଅପଡେଟ୍: ମଇ 2026",
    footer: "ଏହି ସର୍ତ୍ତାବଳୀ ବିଷୟରେ କୌଣସି ପ୍ରଶ୍ନ ଥିଲେ shubhamyadavcodes@gmail.com ରେ ଇମେଲ୍ କରନ୍ତୁ।",
    sections: [
      { title: "1. ସର୍ତ୍ତାବଳୀ ଗ୍ରହଣ", content: "ଶ୍ରୁତିକ୍ ବ୍ୟବହାର କରି ଆପଣ ଏହି ସେବା ସର୍ତ୍ତାବଳୀରେ ସମ୍ମତ ହେଉଛନ୍ତି।" },
      { title: "2. ସେବାର ବିବରଣୀ", content: "ଶ୍ରୁତିକ୍ ବ୍ୟବସାୟୀମାନଙ୍କ ପାଇଁ କଥା କହି ଖାତା ଲେଖିବା, ହ୍ୱାଟ୍ସଆପ୍ ରିମାଇଣ୍ଡର ଓ ଦୋକାନ କାର୍ଡ ସୁବିଧା ପ୍ରଦାନ କରେ।" },
      { title: "3. ଆକାଉଣ୍ଟ୍ ସୁରକ୍ଷା", content: "ଆପଣଙ୍କ ମୋବାଇଲ୍ କୋଡ୍, ଗୁଗୁଲ୍ ଆକାଉଣ୍ଟ୍ ଓ ପିନ୍ ସୁରକ୍ଷିତ ରଖିବା ଆପଣଙ୍କ ଦାୟିତ୍ୱ।" },
      { title: "4. ତଥ୍ୟର ସଠିକତା", content: "ଖାତାରେ ଲେଖାଯାଇଥିବା ସମସ୍ତ ଉଧାର ଓ ପୈଠ ବିବରଣୀ ପ୍ରକୃତ ଓ ସଠିକ୍ ହେବା ଆବଶ୍ୟକ।" }
    ]
  }
};

const SECTION_ICONS = [Scale, BookOpen, ShieldCheck, Globe];

export default function TermsOfServicePage() {
  const router = useRouter();
  const { lang, t } = useT();
  const copy = TERMS_COPY[lang] || TERMS_COPY.en;

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B0F19] text-slate-800 dark:text-white pb-16 relative overflow-hidden transition-colors duration-200">
      <FloatingBlobs />

      <div className="absolute w-72 h-72 bg-[#4285F4]/5 rounded-full blur-[80px] top-10 right-10 pointer-events-none" />
      <div className="absolute w-72 h-72 bg-slate-500/5 rounded-full blur-[80px] bottom-10 left-10 pointer-events-none" />

      <div className="relative z-10 px-6 pt-12 pb-4 max-w-[500px] mx-auto">
        <div className="flex items-center justify-between mb-8">
          <button
            type="button"
            aria-label={t("back", "Back")}
            onClick={() => router.push("/")}
            className="w-8 h-8 bg-white dark:bg-white/5 border border-slate-100 dark:border-white/10 rounded-lg flex items-center justify-center cursor-pointer outline-none focus:outline-none transition-all hover:bg-slate-50 dark:hover:bg-white/10 shadow-sm dark:shadow-none"
          >
            <ArrowLeft size={15} className="text-slate-400" />
          </button>
          <span className="text-[10px] text-[#4285F4] font-bold tracking-normal">{copy.badge}</span>
        </div>

        <div className="mb-8">
          <h1 className="text-2xl font-bold text-slate-800 dark:text-white leading-tight font-display tracking-tight">
            {copy.title}
          </h1>
          <p className="text-[10px] text-slate-500 font-semibold tracking-normal mt-1.5">{copy.updated}</p>
        </div>

        <div className="space-y-5 mb-8">
          {copy.sections.map(({ title, content }, idx) => {
            const Icon = SECTION_ICONS[idx % SECTION_ICONS.length];
            return (
              <motion.div
                key={title}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.08 }}
                className="bg-white dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800/80 rounded-2xl p-4.5 shadow-sm dark:shadow-none"
              >
                <div className="flex items-center gap-2.5 mb-2.5">
                  <div className="w-7 h-7 bg-[#4285F4]/10 rounded-lg flex items-center justify-center text-[#4285F4] flex-shrink-0">
                    <Icon size={14} />
                  </div>
                  <h3 className="text-xs font-bold text-slate-800 dark:text-white tracking-normal">{title}</h3>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed font-semibold">{content}</p>
              </motion.div>
            );
          })}
        </div>

        <div className="text-center bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-4 shadow-sm dark:shadow-none">
          <p className="text-slate-500 text-[10px] leading-relaxed font-semibold">
            {copy.footer}
          </p>
        </div>
      </div>
    </div>
  );
}
