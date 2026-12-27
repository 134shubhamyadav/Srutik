"use client";
import { useT } from "@/lib/i18n";

const NF_COPY = {
  en: { title: "Page Not Found", sub: "The page you are looking for does not exist.", btn: "Go to Dashboard" },
  hi: { title: "पेज नहीं मिला", sub: "आप जिस पेज को खोज रहे हैं वह मौजूद नहीं है।", btn: "डैशबोर्ड पर जाएँ" },
  mr: { title: "पृष्ठ सापडले नाही", sub: "तुम्ही शोधत असलेले पृष्ठ अस्तित्वात नाही.", btn: "डॅशबोर्डवर जा" },
  gu: { title: "પેજ મળ્યું નથી", sub: "તમે જે પેજ શોધી રહ્યા છો તે અસ્તિત્વમાં નથી.", btn: "ડેશબોર્ડ પર જાઓ" },
  bn: { title: "পেজ পাওয়া যায়নি", sub: "আপনি যে পেজটি খুঁজছেন তা পাওয়া যায়নি।", btn: "ড্যাশবোর্ডে যান" },
  te: { title: "పేజీ కనుగొనబడలేదు", sub: "మీరు వెతుకుతున్న పేజీ లేదు.", btn: "డాష్‌బోర్డ్‌కు వెళ్ళండి" },
  ta: { title: "பக்கம் கிடைக்கவில்லை", sub: "நீங்கள் தேடும் பக்கம் இல்லை.", btn: "முகப்புப் பக்கத்திற்குச் செல்" },
  kn: { title: "ಪುಟ ಕಂಡುಬಂದಿಲ್ಲ", sub: "ನೀವು ಹುಡುಕುತ್ತಿರುವ ಪುಟ ಅಸ್ತಿತ್ವದಲ್ಲಿಲ್ಲ.", btn: "ಡ್ಯಾಶ್‌ಬೋರ್ಡ್‌ಗೆ ಹೋಗಿ" },
  pa: { title: "ਪੰਨਾ ਨਹੀਂ ਮਿਲਿਆ", sub: "ਜੋ ਪੰਨਾ ਤੁਸੀਂ ਲੱਭ ਰਹੇ ਹੋ ਉਹ ਮੌਜੂਦ ਨਹੀਂ ਹੈ।", btn: "ਡੈਸ਼ਬੋਰਡ ਤੇ ਜਾਓ" },
  ml: { title: "പേജ് കണ്ടെത്തിയില്ല", sub: "നിങ്ങൾ തിരയുന്ന പേജ് നിലവിലില്ല.", btn: "ഡാഷ്ബോർഡിലേക്ക് പോകുക" },
  bho: { title: "पन्ना नइखे मिलल", sub: "रउआ जवन पन्ना खोजत बानी उ मौजूद नइखे।", btn: "डैशबोर्ड पर जाईं" },
  or: { title: "ପୃଷ୍ଠା ମିଳିଲା ନାହିଁ", sub: "ଆପଣ ଖୋଜୁଥିବା ପୃଷ୍ଠାଟି ଉପଲବ୍ଧ ନାହିଁ।", btn: "ଡ୍ୟାଶବୋର୍ଡକୁ ଯାଆନ୍ତୁ" },
};

export default function NotFound() {
  const { lang } = useT();
  const nf = NF_COPY[lang] || NF_COPY.en;
  return (
    <div className="min-h-screen bg-[#F6F8FB] dark:bg-[#0D1117] flex items-center justify-center p-4">
      <div className="text-center space-y-3">
        <h1 className="text-2xl font-bold font-display">{nf.title}</h1>
        <p className="text-sm text-slate-500">{nf.sub}</p>
        <a href="/dashboard" className="inline-block px-4 py-2 bg-[#1D4ED8] text-white text-xs font-bold rounded-xl">
          {nf.btn}
        </a>
      </div>
    </div>
  );
}
