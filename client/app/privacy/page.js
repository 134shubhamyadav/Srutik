"use client";
import { useRouter } from "next/navigation";
import { ArrowLeft, Shield, Eye, Lock, RefreshCw } from "lucide-react";
import { motion } from "framer-motion";
import { FloatingBlobs } from "@/components/ui";
import { useT } from "@/lib/i18n";

const PRIVACY_COPY = {
  en: {
    badge: "Legal Framework",
    title: "Privacy Policy",
    updated: "Last Updated: May 2026",
    footer: "If you have questions regarding data privacy or want to request account deletion, please email support at shubhamyadavcodes@gmail.com",
    sections: [
      { title: "1. Information We Collect", content: "We collect merchant profile details (owner name, shop name, business type, language choice) and transaction ledger records (amount, notes, due dates). Voice queries are processed solely to record ledger entries accurately." },
      { title: "2. How We Use Information", content: "All collected data is used exclusively to maintain your shop ledger, generate business visiting cards, keep balances synced, and prepare WhatsApp payment reminders." },
      { title: "3. Data Sharing & Privacy", content: "Srutik respects your ledger privacy. We do not sell, rent, or trade merchant ledger logs or customer phone numbers. WhatsApp reminders are sent directly from your own device." },
      { title: "4. Security & Persistence", content: "Ledger records are stored securely with strict access controls and ACID transactions so credit and payment entries stay consistent until you choose to delete your account." }
    ]
  },
  hi: {
    badge: "कानूनी जानकारी",
    title: "गोपनीयता नीति",
    updated: "अंतिम अपडेट: मई 2026",
    footer: "डेटा गोपनीयता या खाता हटाने से जुड़े किसी भी प्रश्न के लिए shubhamyadavcodes@gmail.com पर ईमेल करें।",
    sections: [
      { title: "1. हम कौन-सी जानकारी लेते हैं", content: "हम दुकानदार प्रोफ़ाइल विवरण (मालिक का नाम, दुकान का नाम, व्यवसाय प्रकार, भाषा) और लेन-देन खाता रिकॉर्ड (राशि, विवरण, देय तिथि) सुरक्षित रखते हैं।" },
      { title: "2. जानकारी का उपयोग", content: "एकत्रित डेटा का उपयोग केवल आपका दुकान खाता बनाए रखने, दुकान कार्ड बनाने, बैलेंस सिंक रखने और व्हाट्सएप रिमाइंडर तैयार करने के लिए किया जाता है।" },
      { title: "3. डेटा साझा व गोपनीयता", content: "श्रुतिक आपकी गोपनीयता का सम्मान करता है। हम आपका खाता डेटा या ग्राहकों के फोन नंबर किसी को नहीं बेचते या साझा नहीं करते। व्हाट्सएप रिमाइंडर सीधे आपके फोन से भेजे जाते हैं।" },
      { title: "4. सुरक्षा व संरक्षण", content: "आपका खाता डेटा एन्क्रिप्शन और सुरक्षित लेन-देन नियमों से सुरक्षित रहता है जब तक आप स्वयं खाता हटाने का अनुरोध न करें।" }
    ]
  },
  mr: {
    badge: "कायदेशीर माहिती",
    title: "गोपनीयता धोरण",
    updated: "अंतिम अद्यतन: मे 2026",
    footer: "डेटा गोपनीयतेबाबत प्रश्नांसाठी shubhamyadavcodes@gmail.com वर ईमेल करा.",
    sections: [
      { title: "1. आम्ही कोणती माहिती घेतो", content: "आम्ही दुकान प्रोफाइल तपशील (मालकाचे नाव, दुकानाचे नाव, व्यवसाय प्रकार, भाषा) आणि व्यवहार नोंदी जतन करतो." },
      { title: "2. माहितीचा वापर", content: "सर्व माहिती केवळ तुमचे दुकान खाते, दुकान कार्ड आणि व्हॉट्सॲप स्मरणपत्रे चालवण्यासाठी वापरली जाते." },
      { title: "3. गोपनीयता व डेटा संरक्षण", content: "श्रुतिक तुमचे खाते तपशील किंवा ग्राहकांचे नंबर कधीही विकत नाही किंवा इतरांना देत नाही." },
      { title: "4. सुरक्षितता", content: "खाते सुरक्षित एन्क्रिप्शनसह जतन केले जाते." }
    ]
  },
  gu: {
    badge: "કાનૂની માહિતી",
    title: "ગોપનીયતા નીતિ",
    updated: "છેલ્લો સુધારો: મે 2026",
    footer: "ડેટા ગોપનીયતા અથવા ખાતું કાઢવા અંગે પ્રશ્ન હોય તો shubhamyadavcodes@gmail.com પર ઇમેઇલ કરો.",
    sections: [
      { title: "1. અમે કઈ માહિતી એકત્ર કરીએ છીએ", content: "અમે દુકાન પ્રોફાઇલ વિગતો (માલિકનું નામ, દુકાનનું નામ, ભાષા) અને ખાતાની લેવડદેવડની વિગતો સાચવીએ છીએ." },
      { title: "2. માહિતીનો ઉપયોગ", content: "આ માહિતી ફક્ત તમારું દુકાન ખાતું, બિઝનેસ કાર્ડ અને વોટ્સએપ રિમાઇન્ડર ચલાવવા માટે વપરાય છે." },
      { title: "3. ડેટા સુરક્ષા", content: "શ્રુતિક તમારા ગ્રાહકોના નંબર કે ખાતાની વિગતો ક્યારેય કોઈને વેચતું કે આપતું નથી." },
      { title: "4. સુરક્ષિત સંગ્રહ", content: "તમારો ડેટા સુરક્ષિત એન્ક્રિપ્શન સાથે સાચવવામાં આવે છે." }
    ]
  },
  bn: {
    badge: "আইনি তথ্য",
    title: "গোপনীয়তা নীতি",
    updated: "সর্বশেষ আপডেট: মে ২০২৬",
    footer: "তথ্যের গোপনীয়তা বা অ্যাকাউন্ট মুছে ফেলার জন্য shubhamyadavcodes@gmail.com-এ ইমেল করুন।",
    sections: [
      { title: "১. আমরা কী তথ্য সংগ্রহ করি", content: "আমরা দোকানের প্রোফাইল তথ্য (মালিকের নাম, দোকানের নাম, ভাষা) এবং লেনদেনের খাতা রেকর্ড সংরক্ষণ করি।" },
      { title: "২. তথ্যের ব্যবহার", content: "সংগৃহীত তথ্য কেবল আপনার খাতা পরিচালনা, দোকান কার্ড তৈরি ও হোয়াটসঅ্যাপ রিমাইন্ডার পাঠাতে ব্যবহৃত হয়।" },
      { title: "৩. ডেটা সুরক্ষা ও গোপনীয়তা", content: "শ্রুতিক কখনোই আপনার খাতার তথ্য বা ক্রেতার নম্বর বিক্রি বা শেয়ার করে না।" },
      { title: "৪. নিরাপত্তা", content: "আপনার সমস্ত লেনদেনের তথ্য সুরক্ষিত এনক্রিপশনের মাধ্যমে সংরক্ষিত থাকে।" }
    ]
  },
  te: {
    badge: "చట్టపరమైన సమాచారం",
    title: "గోప్యతా విధానం",
    updated: "చివరి అప్‌డేట్: మే 2026",
    footer: "డేటా గోప్యత లేదా ఖాతా తొలగింపు కోసం shubhamyadavcodes@gmail.com కు ఇమెయిల్ చేయండి.",
    sections: [
      { title: "1. మేము సేకరించే సమాచారం", content: "మేము దుకాణం ప్రొఫైల్ వివరాలు మరియు ఖాతా లావాదేవీ రికార్డులను భద్రపరుస్తాము." },
      { title: "2. సమాచార వినియోగం", content: "మీ దుకాణం ఖాతా నిర్వహణ, షాప్ కార్డ్ మరియు వాట్సాప్ రిమైండర్ల కోసం మాత్రమే ఈ డేటా ఉపయోగించబడుతుంది." },
      { title: "3. గోప్యత", content: "శ్రుతిక్ మీ ఖాతా వివరాలను లేదా కస్టమర్ నంబర్లను ఎవరితోనూ పంచుకోదు లేదా విక్రయించదు." },
      { title: "4. భద్రత", content: "మీ లావాదేవీలన్నీ సురక్షితమైన ఎన్‌క్రిప్షన్‌తో భద్రపరచబడతాయి." }
    ]
  },
  ta: {
    badge: "சட்ட விவரங்கள்",
    title: "தனியுரிமைக் கொள்கை",
    updated: "கடைசி புதுப்பிப்பு: மே 2026",
    footer: "தரவு தனியுரிமை குறித்த கேள்விகளுக்கு shubhamyadavcodes@gmail.com என்ற முகவரிக்கு மின்னஞ்சல் செய்யவும்.",
    sections: [
      { title: "1. சேகரிக்கும் தகவல்கள்", content: "கடை சுயவிவர விவரங்கள் மற்றும் கணக்குப் பதிவுகளை மட்டும் நாங்கள் சேமிக்கிறோம்." },
      { title: "2. தகவல் பயன்பாடு", content: "உங்கள் கணக்குப் புத்தகம், கடை கார்டு மற்றும் வாட்ஸ்அப் நினைவூட்டல்களுக்கு மட்டுமே இவை பயன்படுத்தப்படுகின்றன." },
      { title: "3. தரவுப் பாதுகாப்பு", content: "உங்கள் வாடிக்கையாளர் எண்கள் அல்லது கணக்கு விவரங்களை நாங்கள் யாரிடமும் பகிர்வதில்லை." },
      { title: "4. பாதுகாப்பு", content: "உங்கள் பதிவுகள் பாதுகாப்பான முறையில் சேமிக்கப்படுகின்றன." }
    ]
  },
  kn: {
    badge: "ಕಾನೂನು ಮಾಹಿತಿ",
    title: "ಗೌಪ್ಯತಾ ನೀತಿ",
    updated: "ಕೊನೆಯ ನವೀಕರಣ: ಮೇ 2026",
    footer: "ಡೇಟಾ ಗೌಪ್ಯತೆ ಕುರಿತು ಪ್ರಶ್ನೆಗಳಿದ್ದರೆ shubhamyadavcodes@gmail.com ಗೆ ಇಮೇಲ್ ಮಾಡಿ.",
    sections: [
      { title: "1. ನಾವು ಸಂಗ್ರಹಿಸುವ ಮಾಹಿತಿ", content: "ನಿಮ್ಮ ಅಂಗಡಿ ಪ್ರೊಫೈಲ್ ಮತ್ತು ಖಾತಾ ವಹಿವಾಟು ದಾಖಲೆಗಳನ್ನು ಮಾತ್ರ ನಾವು ಸಂಗ್ರಹಿಸುತ್ತೇವೆ." },
      { title: "2. ಮಾಹಿತಿಯ ಬಳಕೆ", content: "ನಿಮ್ಮ ಖಾತಾ ನಿರ್ವಹಣೆ, ಶಾಪ್ ಕಾರ್ಡ್ ಮತ್ತು ವಾಟ್ಸಾಪ್ ಜ್ಞಾಪನೆಗಳಿಗಾಗಿ ಮಾತ್ರ ಈ ಮಾಹಿತಿಯನ್ನು ಬಳಸಲಾಗುತ್ತದೆ." },
      { title: "3. ಗೌಪ್ಯತೆ", content: "ಶ್ರುತಿಕ್ ನಿಮ್ಮ ಗ್ರಾಹಕರ ಸಂಖ್ಯೆ ಅಥವಾ ಖಾತಾ ವಿವರಗಳನ್ನು ಯಾರೊಂದಿಗೂ ಹಂಚಿಕೊಳ್ಳುವುದಿಲ್ಲ." },
      { title: "4. ಭದ್ರತೆ", content: "ನಿಮ್ಮ ಎಲ್ಲಾ ದಾಖಲೆಗಳು ಸುರಕ್ಷಿತವಾಗಿ ಸಂಗ್ರಹಿಸಲ್ಪಡುತ್ತವೆ." }
    ]
  },
  pa: {
    badge: "ਕਾਨੂੰਨੀ ਜਾਣਕਾਰੀ",
    title: "ਗੋਪਨੀਯਤਾ ਨੀਤੀ",
    updated: "ਆਖਰੀ ਅੱਪਡੇਟ: ਮਈ 2026",
    footer: "ਡੇਟਾ ਗੋਪਨੀਯਤਾ ਬਾਰੇ ਕਿਸੇ ਵੀ ਸਵਾਲ ਲਈ shubhamyadavcodes@gmail.com ਤੇ ਈਮੇਲ ਕਰੋ।",
    sections: [
      { title: "1. ਅਸੀਂ ਕਿਹੜੀ ਜਾਣਕਾਰੀ ਲੈਂਦੇ ਹਾਂ", content: "ਅਸੀਂ ਦੁਕਾਨ ਪ੍ਰੋਫਾਈਲ ਵੇਰਵੇ ਅਤੇ ਖਾਤਾ ਲੈਣ-ਦੇਣ ਰਿਕਾਰਡ ਸੁਰੱਖਿਅਤ ਰੱਖਦੇ ਹਾਂ।" },
      { title: "2. ਜਾਣਕਾਰੀ ਦੀ ਵਰਤੋਂ", content: "ਇਹ ਡੇਟਾ ਸਿਰਫ਼ ਤੁਹਾਡੇ ਖਾਤੇ, ਦੁਕਾਨ ਕਾਰਡ ਅਤੇ ਵਟਸਐਪ ਰੀਮਾਈਂਡਰ ਲਈ ਵਰਤਿਆ ਜਾਂਦਾ ਹੈ।" },
      { title: "3. ਗੋਪਨੀਯਤਾ", content: "ਸ਼ਰੁਤਿਕ ਤੁਹਾਡੇ ਗਾਹਕਾਂ ਦੇ ਨੰਬਰ ਜਾਂ ਖਾਤਾ ਵੇਰਵੇ ਕਿਸੇ ਨਾਲ ਸਾਂਝੇ ਨਹੀਂ ਕਰਦਾ।" },
      { title: "4. ਸੁਰੱਖਿਆ", content: "ਤੁਹਾਡਾ ਸਾਰਾ ਡੇਟਾ ਸੁਰੱਖਿਅਤ ਤਰੀਕੇ ਨਾਲ ਸੰਭਾਲਿਆ ਜਾਂਦਾ ਹੈ।" }
    ]
  },
  ml: {
    badge: "നിയമ വിവരങ്ങൾ",
    title: "സ്വകാര്യതാ നയം",
    updated: "അവസാന പുതുക്കൽ: മെയ് 2026",
    footer: "സ്വകാര്യതാ സംശയങ്ങൾക്ക് shubhamyadavcodes@gmail.com എന്ന വിലാസത്തിൽ ഇമെയിൽ ചെയ്യുക.",
    sections: [
      { title: "1. ഞങ്ങൾ ശേഖരിക്കുന്ന വിവരങ്ങൾ", content: "കടയുടെ പ്രൊഫൈൽ വിവരങ്ങളും ഇടപാട് രേഖകളും മാത്രമാണ് ഞങ്ങൾ സൂക്ഷിക്കുന്നത്." },
      { title: "2. വിവരങ്ങളുടെ ഉപയോഗം", content: "നിങ്ങളുടെ ഖാതാ കൈകാര്യം ചെയ്യാനും ഷോപ്പ് കാർഡ്, വാട്സ്ആപ്പ് ഓർമ്മപ്പെടുത്തലുകൾ എന്നിവയ്ക്കായും മാത്രമാണ് ഇത് ഉപയോഗിക്കുന്നത്." },
      { title: "3. സ്വകാര്യത", content: "ശ്രുതിക് നിങ്ങളുടെ ഉപഭോക്താക്കളുടെ നമ്പറുകളോ കണക്കുകളോ ആരുമായും പങ്കിടില്ല." },
      { title: "4. സുരക്ഷ", content: "എല്ലാ രേഖകളും സുരക്ഷിതമായി സംരക്ഷിക്കപ്പെടുന്നു." }
    ]
  },
  bho: {
    badge: "कानूनी जानकारी",
    title: "गोपनीयता नीति",
    updated: "अंतिम अपडेट: मई 2026",
    footer: "डेटा गोपनीयता भा खाता हटावे खातिर shubhamyadavcodes@gmail.com पर ईमेल करीं।",
    sections: [
      { title: "1. हमनी का कवन जानकारी लेनी जा", content: "हमनी के दुकान प्रोफाइल आ लेन-देन खाता रिकॉर्ड सुरक्षित रखल जाला।" },
      { title: "2. जानकारी के इस्तेमाल", content: "ई डेटा खाली राउर खाता चलावे, दुकान कार्ड बनावे आ व्हाट्सएप रिमाइंडर खातिर इस्तेमाल होला।" },
      { title: "3. गोपनीयता", content: "श्रुतिक रउआ ग्राहकन के नंबर भा खाता डेटा केहू से साझा ना करेला।" },
      { title: "4. सुरक्षा", content: "राउर पूरा डेटा सुरक्षित एन्क्रिप्शन में रखल जाला।" }
    ]
  },
  or: {
    badge: "ଆଇନଗତ ସୂଚନା",
    title: "ଗୋପନୀୟତା ନୀତି",
    updated: "ଶେଷ ଅପଡେଟ୍: ମଇ 2026",
    footer: "ତଥ୍ୟ ଗୋପନୀୟତା କିମ୍ବା ଆକାଉଣ୍ଟ୍ ବିଷୟରେ ପ୍ରଶ୍ନ ଥିଲେ shubhamyadavcodes@gmail.com ରେ ଇମେଲ୍ କରନ୍ତୁ।",
    sections: [
      { title: "1. ଆମେ କେଉଁ ସୂଚନା ସଂଗ୍ରହ କରୁ", content: "ଆମେ ଦୋକାନ ପ୍ରୋଫାଇଲ୍ ଓ ଖାତା କାରବାର ବିବରଣୀ ସଂରକ୍ଷଣ କରୁ।" },
      { title: "2. ସୂଚନାର ବ୍ୟବହାର", content: "ଏହି ତଥ୍ୟ କେବଳ ଆପଣଙ୍କ ଖାତା ପରିଚାଳନା, ଦୋକାନ କାର୍ଡ ଓ ହ୍ୱାଟ୍ସଆପ୍ ରିମାଇଣ୍ଡର ପାଇଁ ବ୍ୟବହୃତ ହୁଏ।" },
      { title: "3. ଗୋପନୀୟତା", content: "ଶ୍ରୁତିକ୍ ଆପଣଙ୍କ ଗ୍ରାହକ ନମ୍ବର କିମ୍ବା ଖାତା ତଥ୍ୟ କାହାକୁ ବିକ୍ରି କିମ୍ବା ସେୟାର କରେ ନାହିଁ।" },
      { title: "4. ସୁରକ୍ଷା", content: "ଆପଣଙ୍କ ସମସ୍ତ କାରବାର ତଥ୍ୟ ସୁରକ୍ଷିତ ଭାବରେ ରଖାଯାଏ।" }
    ]
  }
};

const SECTION_ICONS = [Eye, RefreshCw, Shield, Lock];

export default function PrivacyPolicyPage() {
  const router = useRouter();
  const { lang, t } = useT();
  const copy = PRIVACY_COPY[lang] || PRIVACY_COPY.en;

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
