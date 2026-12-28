"use strict";

/**
 * assistantService.js
 *
 * Truthful, business-only Srutik AI assistant service for the canonical Express backend.
 * Connects to configured AI providers (Gemini via @google/genai Interactions API, Groq,
 * OpenRouter, Mistral) while grounding every figure in the merchant's real MongoDB ledger
 * and strictly blocking non-shop/off-topic questions (weather, nearby places, news, etc.).
 */

const appConfig = require("../config/appConfig");
const { toISTDateKey } = require("../utils/istDate");
const { paiseToRupees, rupeesToPaise } = require("../utils/money");
const { findCustomerInText } = require("../utils/nameMatcher");

let geminiClient = null;
let groqClient = null;

if (appConfig.geminiApiKey) {
  try {
    const { GoogleGenAI } = require("@google/genai");
    geminiClient = new GoogleGenAI({
      apiKey: appConfig.geminiApiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
  } catch (err) {
    console.warn("[AssistantService] Gemini client init failed:", err.message);
  }
}

if (appConfig.groqApiKey) {
  try {
    const Groq = require("groq-sdk");
    groqClient = new Groq({ apiKey: appConfig.groqApiKey });
  } catch (err) {
    console.warn("[AssistantService] Groq client init failed:", err.message);
  }
}

const STRONG_BUSINESS_PATTERN =
  /\b(udhaar|udhar|baaki|bakaya|baki|vasuli|khata|ledger|bill|invoice|receipt|galla|cashbook|cash|upi|bank|payment|paid|pay|jama|diya|diye|mila|mile|wapas|vapas|credit|debit|due|overdue|owe|owes|balance|passbook|gst|cgst|sgst|tax|stock|inventory|rate|price|catalog|supplier|vyapari|wholesaler|distributor|customer|grahak|bikri|sale|sales|kamai|kharcha|expense|profit|loss|emi|installment|subscription|doodh|milk|water|tiffin|reminder|remind|hisab|hisaab|report|summary|forecast|collection|entry|likho|save|record)\b|₹|उधार|बाकी|बकाया|वसूली|खाता|बिल|गल्ला|बिक्री|कमाई|खर्च|व्यापारी|ग्राहक|जीएसटी|स्टॉक|रेट|हिसाब|पासबुक|जमा|रुपये|रुपए|पैसे|પૈસા|ઉધાર|બાકી|গ্লা|বাকি|జీఎస్టీ|బాకీ|ஜிஎஸ்டி|பாக்கி|ಜಿಎಸ್‌ಟಿ|ಬಾಕಿ|ਜੀਐਸਟੀ|ਬਾਕੀ|ജിഎസ്ടി|ബാക്കി|ଉଧାର|ବାକି|ଗଲ୍ଲା|ବିକ୍ରି|ଜିଏସଟି/i;

const OFF_TOPIC_PATTERNS = [
  /\b(garmi|sardi|thand|thandi|barish|barsaat|baarish|weather|temperature|temp|humidity|mausam|mosam|monsoon|sunny|cloudy|heatwave|forecast\s+weather|rain\s+today|raining|dhup|dhoop|fog|kohra|hawa)\b|मौसम|गर्मी|सर्दी|ठंड|बारिश|बरसात|तापमान|पाऊस|हवामान|હવામાન|ગરમી|ઠંડી|વરસાદ|আবহাওয়া|বৃষ্টি|গরম|వాతావరణం|వర్షం|వేడి|வானிலை|மழை|வெயில்|ಹವಾಮಾನ|ಮಳೆ|ಬಿಸಿಲು|ਮੌਸਮ|ਮੀਂਹ|ਗਰਮੀ|കാലാവസ്ഥ|മഴ|ചൂട്|ପାଣିପାଗ|ବର୍ଷା|ଖରା|ଗରମ/i,
  /\b(nearby|near\s+me|nearest|paas\s+me|paas\s+mein|aspaas|aas\s+paas|nazdeek|hospital|clinic|doctor|ambulance|medical\s+store|pharmacy|school|schools|college|university|tuition|restaurant|hotel|cafe|dhaba|cinema|theatre|theater|movie\s+hall|mall|park|zoo|temple|mandir|masjid|mosque|church|gurudwara|petrol\s+pump|atm|metro|bus\s+stop|railway\s+station|airport|directions|route|distance\s+to|google\s+map|traffic|police\s+station)\b|अस्पताल|हॉस्पिटल|डॉक्टर|स्कूल|विद्यालय|कॉलेज|आसपास|पास\s+में|नज़दीक|नजदीक|मंदिर|मस्जिद|रेलवे|हवाई\s+अड्डा|दवाखाना|शाळा|रुग्णालय|હૉસ્પિટલ|શાળા|হাসপাতাল|স্কুল|ఆసుపత్రి|స్కూల్|மருத்துவமனை|பள்ளி|ಆಸ್ಪತ್ರೆ|ಶಾಲೆ|ਹਸਪਤਾਲ|ਸਕੂਲ|ആശുപത്രി|സ്കൂൾ|ଡାକ୍ତରଖାନା|ସ୍କୁଲ/i,
  /\b(news|khabar|samachar|breaking\s+news|cricket|ipl|world\s+cup|match\s+score|live\s+score|football|fifa|movie|film|bollywood|hollywood|song|gaana|music|lyrics|youtube|instagram|facebook|tiktok|reel|joke|chutkula|story|kahani|poem|shayari|recipe|khana\s+banana|biryani|maggi|train\s+status|pnr|flight|ticket\s+booking|prime\s+minister|president|election|politics|modi|rahul|government\s+scheme|homework|essay|exam\s+paper|horoscope|rashifal|zodiac|astrology|kundli|capital\s+of|who\s+is|when\s+was|history\s+of|translate\s+to|write\s+code|python|javascript|java\s+code|html\s+code|girlfriend|boyfriend|love\s+tips|health\s+tips|medicine\s+for|fever|headache|cough|cold\s+cure)\b|समाचार|खबर|क्रिकेट|गाना|चुटकुला|जोक|रेसिपी|कहानी|फिल्म|शायरी|राशिफल|भविष्य|प्रधानमंत्री|राष्ट्रपति|बुखार|सिरदर्द|दवाई/i,
];

const GREETING_OR_META_PATTERN =
  /^(hi|hello|hey|namaste|namaskar|pranam|salaam|sat\s+sri\s+akal|vanakkam|help|madad|what\s+can\s+you\s+do|kya\s+kar\s+sakte\s+ho|kaise\s+use\s+kare|नमस्ते|नमस्कार|प्रणाम|मदद|क्या\s+कर\s+सकते\s+हो)[\s!.?]*$/i;

const VALID_LANGS = new Set(["en", "hi", "mr", "gu", "bn", "te", "ta", "kn", "pa", "ml", "bho", "or"]);

function normalizeLang(lang) {
  const code = String(lang || "en").toLowerCase().trim();
  return VALID_LANGS.has(code) ? code : "en";
}

function detectEffectiveLang(query, preferredLang) {
  const norm = normalizeLang(preferredLang);
  const q = String(query || "");
  if (/[\u0A80-\u0AFF]/.test(q)) return "gu";
  if (/[\u0980-\u09FF]/.test(q)) return "bn";
  if (/[\u0C00-\u0C7F]/.test(q)) return "te";
  if (/[\u0B80-\u0BFF]/.test(q)) return "ta";
  if (/[\u0C80-\u0CFF]/.test(q)) return "kn";
  if (/[\u0A00-\u0A7F]/.test(q)) return "pa";
  if (/[\u0D00-\u0D7F]/.test(q)) return "ml";
  if (/[\u0B00-\u0B7F]/.test(q)) return "or";
  if (/[\u0900-\u097F]/.test(q)) {
    if (norm === "mr" || norm === "bho") return norm;
    if (/(?:केकरा|बा\b|रउआ|राउर|पइसा|केतना)/u.test(q)) return "bho";
    if (/(?:कोणाकडे|सांगा|येतील|आहे|झाले|रुपये दिले)/u.test(q)) return "mr";
    return "hi";
  }
  return norm;
}

function isOffTopicQuery(query) {
  const q = String(query || "").trim();
  if (!q) return false;
  if (GREETING_OR_META_PATTERN.test(q)) return false;

  const matchesOffTopic = OFF_TOPIC_PATTERNS.some((re) => re.test(q));
  if (!matchesOffTopic) return false;

  const hasExplicitNonShopTopic =
    /\b(nearby|near\s+me|nearest|paas\s+me|paas\s+mein|aspaas|aas\s+paas|nazdeek|weather|garmi|sardi|barish|baarish|mausam|temperature|temp|traffic|directions|route|distance\s+to|news|cricket|ipl|score|joke|chutkula|recipe|movie|film|song|gaana|horoscope|rashifal|capital\s+of|who\s+is)\b|मौसम|गर्मी|सर्दी|बारिश|आसपास|पास\s+में|समाचार|क्रिकेट|जोक|रेसिपी|गाना|राशिफल/i.test(
      q
    );
  if (hasExplicitNonShopTopic) return true;

  return !STRONG_BUSINESS_PATTERN.test(q);
}

function getOffTopicDenial(lang = "en") {
  const map = {
    en: "Sorry, I can only help with your shop and business, like customer credit, payments, today's cash drawer, supplier bills, stock rates, and GST. I can't answer weather, nearby places, news, or other general questions.",
    hi: "माफ़ कीजिए, मैं केवल आपकी दुकान और व्यापार से जुड़े सवालों में मदद कर सकता हूँ, जैसे ग्राहक उधार, भुगतान, आज का गल्ला, व्यापारी बिल, स्टॉक/रेट और जीएसटी। मौसम, आसपास की जगहें (अस्पताल/स्कूल), समाचार या अन्य सामान्य सवालों का जवाब मैं नहीं दे सकता।",
    mr: "माफ करा, मी फक्त तुमच्या दुकानाच्या आणि व्यवसायाच्या प्रश्नांमध्ये मदत करू शकतो, जसे ग्राहकांची बाकी, पेमेंट, आजचा गल्ला, व्यापाऱ्याची बिले, स्टॉक आणि जीएसटी. हवामान, जवळपासची ठिकाणे किंवा इतर सामान्य प्रश्न मी सांगू शकत नाही.",
    gu: "માફ કરશો, હું ફક્ત તમારી દુકાન અને ધંધાને લગતા પ્રશ્નોમાં જ મદદ કરી શકું છું, જેમ કે ગ્રાહક ઉધાર, ચુકવણી, આજનો ગલ્લો, વેપારી બિલ, સ્ટોક અને GST. હવામાન, આસપાસના સ્થળો અથવા અન્ય સામાન્ય પ્રશ્નોના જવાબ હું આપી શકતો નથી.",
    bn: "দুঃখিত, আমি শুধু আপনার দোকান ও ব্যবসার প্রশ্নে সাহায্য করতে পারি, যেমন ক্রেতার বাকি, পেমেন্ট, আজকের ক্যাশবাক্স, মহাজনের বিল, স্টক ও জিএসটি। আবহাওয়া, কাছাকাছি জায়গা বা অন্যান্য সাধারণ প্রশ্নের উত্তর আমি দিতে পারি না।",
    te: "క్షమించండి, నేను మీ దుకాణం మరియు వ్యాపారానికి సంబంధించిన ప్రశ్నలలో మాత్రమే సహాయం చేయగలను, కస్టమర్ బాకీ, చెల్లింపులు, ఈరోజు గల్లా, సప్లయర్ బిల్లులు, స్టాక్ మరియు జీఎస్టీ. వాతావరణం, సమీప ప్రాంతాలు లేదా ఇతర సాధారణ ప్రశ్నలకు సమాధానం ఇవ్వలేను.",
    ta: "மன்னிக்கவும், உங்கள் கடை மற்றும் வியாபாரம் தொடர்பான கேள்விகளுக்கு மட்டுமே நான் உதவ முடியும், வாடிக்கையாளர் பாக்கி, கட்டணம், இன்றைய கல்லா, வியாபாரி பில், ஸ்டாக் மற்றும் ஜிஎஸ்டி. வானிலை, அருகிலுள்ள இடங்கள் அல்லது பொதுவான கேள்விகளுக்கு என்னால் பதில் சொல்ல முடியாது.",
    kn: "ಕ್ಷಮಿಸಿ, ನಾನು ನಿಮ್ಮ ಅಂಗಡಿ ಮತ್ತು ವ್ಯಾಪಾರಕ್ಕೆ ಸಂಬಂಧಿಸಿದ ಪ್ರಶ್ನೆಗಳಿಗೆ ಮಾತ್ರ ಸಹಾಯ ಮಾಡಬಲ್ಲೆ, ಗ್ರಾಹಕರ ಬಾಕಿ, ಪಾವತಿ, ಇಂದಿನ ಗಲ್ಲಾ, ವ್ಯಾಪಾರಿ ಬಿಲ್, ಸ್ಟಾಕ್ ಮತ್ತು GST. ಹವಾಮಾನ, ಹತ್ತಿರದ ಸ್ಥಳಗಳು ಅಥವಾ ಇತರ ಸಾಮಾನ್ಯ ಪ್ರಶ್ನೆಗಳಿಗೆ ಉತ್ತರಿಸಲಾರೆ.",
    pa: "ਮਾਫ਼ ਕਰਨਾ, ਮੈਂ ਸਿਰਫ਼ ਤੁਹਾਡੀ ਦੁਕਾਨ ਅਤੇ ਕਾਰੋਬਾਰ ਨਾਲ ਜੁੜੇ ਸਵਾਲਾਂ ਵਿੱਚ ਮਦਦ ਕਰ ਸਕਦਾ ਹਾਂ, ਜਿਵੇਂ ਗਾਹਕ ਉਧਾਰ, ਭੁਗਤਾਨ, ਅੱਜ ਦਾ ਗੱਲਾ, ਵਪਾਰੀ ਬਿੱਲ, ਸਟਾਕ ਅਤੇ GST। ਮੌਸਮ, ਨੇੜਲੀਆਂ ਥਾਵਾਂ ਜਾਂ ਹੋਰ ਆਮ ਸਵਾਲਾਂ ਦੇ ਜੁਆਬ ਮੈਂ ਨਹੀਂ ਦੇ ਸਕਦਾ।",
    ml: "ക്ഷമിക്കണം, നിങ്ങളുടെ കടയും ബിസിനസ്സുമായി ബന്ധപ്പെട്ട ചോദ്യങ്ങളിൽ മാത്രമേ എനിക്ക് സഹായിക്കാൻ കഴിയൂ, കസ്റ്റമർ ബാക്കി, പേയ്മെന്റ്, ഇന്നത്തെ ഗല്ല, വിതരണക്കാരുടെ ബില്ലുകൾ, സ്റ്റോക്ക്, GST. കാലാവസ്ഥ, അടുത്തുള്ള സ്ഥലങ്ങൾ അല്ലെങ്കിൽ മറ്റ് പൊതുവായ ചോദ്യങ്ങൾക്ക് ഉത്തരം നൽകാൻ കഴിയില്ല.",
    bho: "माफ़ करीं, हम खाली राउर दोकान आ कारोबार से जुड़ल सवाल में मदद कर सकेनी, जइसे ग्राहक उधार, भुगतान, आज के गल्ला, व्यापारी बिल, स्टॉक आ GST। मौसम, आसपास के जगह (अस्पताल/स्कूल) भा दोसर आम सवाल के जवाब हम ना दे सकेनी।",
    or: "କ୍ଷମା କରନ୍ତୁ, ମୁଁ କେବଳ ଆପଣଙ୍କ ଦୋକାନ ଓ ବ୍ୟବସାୟ ସମ୍ବନ୍ଧୀୟ ପ୍ରଶ୍ନରେ ସାହାଯ୍ୟ କରିପାରିବି, ଯେପରିକି ଗ୍ରାହକ ଉଧାର, ପେମେଣ୍ଟ, ଆଜିର ଗଲ୍ଲା, ବେପାରୀ ବିଲ୍, ଷ୍ଟକ୍ ଓ GST। ପାଣିପାଗ, ନିକଟସ୍ଥ ସ୍ଥାନ କିମ୍ବା ଅନ୍ୟ ସାଧାରଣ ପ୍ରଶ୍ନର ଉତ୍ତର ମୁଁ ଦେଇପାରିବି ନାହିଁ।",
  };
  return map[lang] || map.en;
}

const fmt = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

function isGstQuery(query) {
  const q = String(query || "").toLowerCase();
  const hasGstKeyword =
    /(?:gst|cgst|sgst|igst|जीएसटी|જીએસટી|জিএসটি|జీఎస్టీ|ஜிஎஸ்டி|ಜಿಎಸ್‌ಟಿ|ਜੀਐਸਟੀ|ജിഎസ്ടി|ଜିଏସଟି)/u.test(q);
  return /\d+\s*(?:%|percent|प्रतिशत|टक्के)/u.test(q) || (hasGstKeyword && /\d+/.test(q));
}

function computeGstReply(query, lang) {
  const q = String(query || "");
  const rateMatch = q.match(/(\d+(?:\.\d+)?)\s*(?:%|percent|प्रतिशत|टक्के)/iu) || q.match(/(\d+(?:\.\d+)?)\s*%/);
  const rate = rateMatch ? parseFloat(rateMatch[1]) : 18;
  const cleaned = rateMatch ? q.replace(rateMatch[0], " ") : q;
  const nums = cleaned.match(/(\d[\d,]*(?:\.\d+)?)/);
  const base = nums ? parseFloat(nums[1].replace(/,/g, "")) : 1000;
  const gstAmt = Math.round(((base * rate) / 100) * 100) / 100;
  const total = Math.round((base + gstAmt) * 100) / 100;
  const half = Math.round((gstAmt / 2) * 100) / 100;
  const inclusiveBase = Math.round((base / (1 + rate / 100)) * 100) / 100;
  const inclusiveGst = Math.round((base - inclusiveBase) * 100) / 100;

  const b = fmt(base), g = fmt(gstAmt), t = fmt(total), h = fmt(half), ib = fmt(inclusiveBase), ig = fmt(inclusiveGst);
  const ansMap = {
    en: `For ${b} at ${rate}% GST (${g}), total bill becomes ${t} (CGST ${h} + SGST ${h}). If ${b} already includes GST, item price is ${ib} and tax is ${ig}.`,
    hi: `${b} पर ${rate}% जीएसटी (${g}) जोड़ने पर कुल बिल ${t} होगा (सीजीएसटी ${h} और एसजीएसटी ${h})। अगर ${b} में जीएसटी पहले से शामिल है, तो असली कीमत ${ib} और टैक्स ${ig} है।`,
    mr: `${b} वर ${rate}% जीएसटी (${g}) लावल्यास एकूण बिल ${t} होते (सीजीएसटी ${h} आणि एसजीएसटी ${h}). जर ${b} मध्ये जीएसटी आधीच समाविष्ट असेल, तर मूळ किंमत ${ib} आणि कर ${ig} आहे.`,
    gu: `${b} પર ${rate}% જીએસટી (${g}) સાથે કુલ બિલ ${t} થાય (CGST ${h} અને SGST ${h}). જો ${b} માં જીએસટી પહેલેથી સામેલ હોય, તો મૂળ કિંમત ${ib} અને ટેક્સ ${ig} છે.`,
    bn: `${b} এর ওপর ${rate}% জিএসটি (${g}) যোগ করলে মোট বিল হবে ${t} (সিজিএসটি ${h} এবং এসজিএসটি ${h})।`,
    te: `${b} పై ${rate}% జీఎస్టీ (${g}) కలిపితే మొత్తం బిల్లు ${t} అవుతుంది (CGST ${h} మరియు SGST ${h}).`,
    ta: `${b} க்கு ${rate}% ஜிஎஸ்டி (${g}) சேர்த்தால் மொத்த பில் ${t} ஆகும் (CGST ${h} மற்றும் SGST ${h}).`,
    kn: `${b} ಗೆ ${rate}% ಜಿಎಸ್‌ಟಿ (${g}) ಸೇರಿಸಿದರೆ ಒಟ್ಟು ಬಿಲ್ ${t} ಆಗುತ್ತದೆ (CGST ${h} ಮತ್ತು SGST ${h}).`,
    pa: `${b} ਉੱਤੇ ${rate}% ਜੀਐਸਟੀ (${g}) ਲਾਉਣ ਤੇ ਕੁੱਲ ਬਿੱਲ ${t} ਬਣੇਗਾ (CGST ${h} ਅਤੇ SGST ${h})।`,
    ml: `${b} രൂപയ്ക്ക് ${rate}% ജിഎസ്ടി (${g}) ചേർത്താൽ ആകെ ബിൽ ${t} ആകും (CGST ${h}, SGST ${h}).`,
    bho: `${b} पर ${rate}% जीएसटी (${g}) जोड़ला पर कुल बिल ${t} होई (CGST ${h} आ SGST ${h})।`,
    or: `${b} ଉପରେ ${rate}% ଜିଏସଟି (${g}) ଯୋଡ଼ିଲେ ମୋଟ ବିଲ୍ ${t} ହେବ (CGST ${h} ଓ SGST ${h})।`,
  };

  return {
    model: "Srutik AI",
    language: lang,
    intent: "gst_calc",
    isTransactionIntent: false,
    answer: ansMap[lang] || ansMap.en,
    highlights: [
      { label: lang === "hi" ? "जीएसटी सहित कुल" : "Total with GST", value: t },
      { label: `${lang === "hi" ? "जीएसटी राशि" : "GST Amount"} (${rate}%)`, value: g },
      { label: lang === "hi" ? "सीजीएसटी / एसजीएसटी" : "CGST + SGST", value: `${h} + ${h}` },
    ],
    actions: [{ label: "Open GST Calculator", href: "/dashboard" }],
    suggestions: [],
  };
}

function buildGroundedSummary({ user, customers, suppliers, entries, catalog, subscriptions }) {
  const todayISO = toISTDateKey(new Date());
  const activeEntries = (entries || []).filter((e) => !e.deletedAt);
  const todayEntries = activeEntries.filter((e) => toISTDateKey(e.createdAt) === todayISO);

  const sumRupees = (list, fn) =>
    paiseToRupees(list.filter(fn).reduce((s, e) => s + (e.amountPaise ?? rupeesToPaise(e.amount || 0)), 0));

  const cashIn =
    sumRupees(todayEntries, (e) => e.type === "payment" && (e.paymentMethod || e.paymentMode || "cash") === "cash") +
    sumRupees(todayEntries, (e) => e.type === "cashbook_in");
  const digitalIn = sumRupees(
    todayEntries,
    (e) => e.type === "payment" && ((e.paymentMethod || e.paymentMode) === "upi" || (e.paymentMethod || e.paymentMode) === "bank")
  );
  const exp = sumRupees(todayEntries, (e) => e.type === "cashbook_out");
  const udhaarToday = sumRupees(todayEntries, (e) => e.type === "credit");
  const netCash = cashIn - exp;

  const totalPending = (customers || []).reduce((s, c) => s + Number(c.totalOwed || 0), 0);
  const totalPayable = (suppliers || []).reduce((s, sp) => s + Number(sp.totalPayable || 0), 0);
  const topDebtors = [...(customers || [])]
    .filter((c) => Number(c.totalOwed || 0) > 0)
    .sort((a, b) => Number(b.totalOwed || 0) - Number(a.totalOwed || 0))
    .slice(0, 5)
    .map((c) => ({ id: String(c._id), name: c.name, totalOwed: Number(c.totalOwed || 0), daysOverdue: Number(c.daysOverdue || 0) }));

  const paymentDaySet = new Set(
    activeEntries
      .filter((e) => e.type === "payment" || e.type === "cashbook_in")
      .map((e) => toISTDateKey(e.createdAt))
  );
  const totalInflow = sumRupees(activeEntries, (e) => e.type === "payment" || e.type === "cashbook_in");
  const avgDailyInflow = paymentDaySet.size >= 5 ? Math.round(totalInflow / paymentDaySet.size) : 0;

  return {
    shopName: user?.shopName || appConfig.shopName || "Srutik Store",
    todayISO,
    customersCount: (customers || []).length,
    suppliersCount: (suppliers || []).length,
    catalogCount: (catalog || []).length,
    subscriptionsCount: (subscriptions || []).length,
    totalPending,
    totalPayable,
    topDebtors,
    today: { cashIn, digitalIn, expenses: exp, udhaarToday, netCash },
    observedCollectionDays: paymentDaySet.size,
    expected7dInflow: paymentDaySet.size >= 5 ? avgDailyInflow * 7 : null,
  };
}

function buildDeterministicBusinessReply({ query, lang, parsedVoice, summary, customers, suppliers }) {
  const lower = String(query || "").toLowerCase();
  const matchedCustomer = findCustomerInText(customers, query);
  const matchedSupplier = findCustomerInText(suppliers, query);

  if (matchedCustomer && !parsedVoice?.amount) {
    const owed = Number(matchedCustomer.totalOwed || 0);
    const limit = Number(matchedCustomer.creditLimit || 10000);
    return {
      model: "Srutik AI",
      language: lang,
      intent: "customer_lookup",
      isTransactionIntent: false,
      answer:
        lang === "hi"
          ? `${matchedCustomer.name} जी पर अभी ${fmt(owed)} बकाया है (अधिकतम सीमा ${fmt(limit)})।`
          : `${matchedCustomer.name} currently has ${fmt(owed)} pending (udhaar limit ${fmt(limit)}).`,
      highlights: [
        { label: lang === "hi" ? "वर्तमान बकाया" : "Current Due", value: fmt(owed) },
        { label: lang === "hi" ? "उधार सीमा" : "Udhaar Limit", value: fmt(limit) },
      ],
      actions: [{ label: `Open ${matchedCustomer.name}`, href: `/customers/${matchedCustomer._id}` }],
      suggestions: [],
    };
  }

  if (/\b(supplier|vyapari|wholesaler|payable)\b|व्यापारी|सप्लायर/iu.test(lower) || matchedSupplier) {
    return {
      model: "Srutik AI",
      language: lang,
      intent: "supplier_payable",
      isTransactionIntent: false,
      answer:
        lang === "hi"
          ? `व्यापारियों को कुल ${fmt(summary.totalPayable)} देना बाकी है।`
          : `Total payable across ${summary.suppliersCount} suppliers is ${fmt(summary.totalPayable)}.`,
      highlights: [
        { label: lang === "hi" ? "व्यापारी को देना" : "To Pay Suppliers", value: fmt(summary.totalPayable) },
        { label: lang === "hi" ? "शुद्ध हिसाब" : "Net Shop Balance", value: fmt(summary.totalPending - summary.totalPayable) },
      ],
      actions: [{ label: "Open Suppliers Khata", href: "/suppliers" }],
      suggestions: [],
    };
  }

  if (/\b(galla|today|aaj|cash|upi|bikri|kharcha|expense)\b|गल्ला|आज|बिक्री|खर्च/iu.test(lower)) {
    const t = summary.today;
    return {
      model: "Srutik AI",
      language: lang,
      intent: "galla_today",
      isTransactionIntent: false,
      answer:
        lang === "hi"
          ? `आज का गल्ला: नकद ${fmt(t.cashIn)}, यूपीआई/बैंक ${fmt(t.digitalIn)}, और खर्च ${fmt(t.expenses)}। गल्ले में शुद्ध नकद ${fmt(t.netCash)} है।`
          : `Today's Galla: Cash in ${fmt(t.cashIn)}, UPI/Bank ${fmt(t.digitalIn)}, expenses ${fmt(t.expenses)}. Net cash in drawer is ${fmt(t.netCash)}.`,
      highlights: [
        { label: lang === "hi" ? "गल्ले में नकद" : "Cash in Galla", value: fmt(t.netCash) },
        { label: lang === "hi" ? "यूपीआई और बैंक" : "UPI & Bank", value: fmt(t.digitalIn) },
        { label: lang === "hi" ? "आज का खर्च" : "Expenses", value: fmt(t.expenses) },
      ],
      actions: [{ label: "Open Daily Cash", href: "/galla" }],
      suggestions: [],
    };
  }

  if (/\b(udhaar|udhar|baaki|pending|overdue|who owes|kiska)\b|उधार|बाकी|बकाया/iu.test(lower)) {
    const topStr = summary.topDebtors.slice(0, 3).map((d, i) => `${i + 1}. ${d.name}: ${fmt(d.totalOwed)}`).join(", ");
    return {
      model: "Srutik AI",
      language: lang,
      intent: "overdue_recovery",
      isTransactionIntent: false,
      answer: summary.topDebtors.length
        ? lang === "hi"
          ? `ग्राहकों से कुल ${fmt(summary.totalPending)} लेना बाकी है। प्रमुख बकाया: ${topStr}।`
          : `Total pending from customers is ${fmt(summary.totalPending)}. Top accounts: ${topStr}.`
        : lang === "hi"
        ? `अच्छी खबर! ${summary.shopName} में अभी किसी ग्राहक का उधार बाकी नहीं है।`
        : `Good news! No customer dues are pending at ${summary.shopName} right now.`,
      highlights: [
        { label: lang === "hi" ? "कुल लेना है" : "To Collect", value: fmt(summary.totalPending) },
        { label: lang === "hi" ? "बकाया खाते" : "Accounts Due", value: String(summary.topDebtors.length) },
      ],
      actions: [{ label: "Send Payment Reminders", href: "/reminders" }],
      suggestions: [],
    };
  }

  if (/\b(forecast|predict|next\s+week|inflow)\b|आएंगे|अंदाज़ा/iu.test(lower)) {
    return {
      model: "Srutik AI",
      language: lang,
      intent: "ml_forecast",
      isTransactionIntent: false,
      answer:
        summary.expected7dInflow !== null
          ? lang === "hi"
            ? `पिछले ${summary.observedCollectionDays} दिनों के आधार पर अगले 7 दिनों में लगभग ${fmt(summary.expected7dInflow)} आने की उम्मीद है।`
            : `Based on ${summary.observedCollectionDays} active days, you can expect around ${fmt(summary.expected7dInflow)} over the next 7 days.`
          : lang === "hi"
          ? `सही अनुमान के लिए कम से कम 5 दिनों के असली कलेक्शन रिकॉर्ड जोड़ें (अभी ${summary.observedCollectionDays} दिन हैं)।`
          : `Add at least 5 active days of real collections for a cashflow estimate (currently ${summary.observedCollectionDays} day(s)).`,
      highlights: [
        {
          label: lang === "hi" ? "7 दिन का अंदाज़ा" : "Expected (7 Days)",
          value: summary.expected7dInflow !== null ? fmt(summary.expected7dInflow) : "—",
        },
        { label: lang === "hi" ? "कुल लेना है" : "To Collect", value: fmt(summary.totalPending) },
      ],
      actions: [{ label: "Open Shop Report", href: "/insights" }],
      suggestions: [],
    };
  }

  return {
    model: "Srutik AI",
    language: lang,
    intent: "general_help",
    isTransactionIntent: false,
    answer:
      lang === "hi"
        ? `नमस्ते! मैं ${summary.shopName} का श्रुतिक एआई हूँ। अभी ${summary.customersCount} ग्राहकों से ${fmt(summary.totalPending)} लेना और ${summary.suppliersCount} व्यापारियों को ${fmt(summary.totalPayable)} देना है।`
        : `Namaste! I am Srutik AI for ${summary.shopName}. Right now you have ${summary.customersCount} customers (${fmt(summary.totalPending)} to collect) and ${summary.suppliersCount} suppliers (${fmt(summary.totalPayable)} to pay).`,
    highlights: [
      { label: lang === "hi" ? "कुल लेना है" : "To Collect", value: fmt(summary.totalPending) },
      { label: lang === "hi" ? "व्यापारी को देना" : "To Pay", value: fmt(summary.totalPayable) },
    ],
    actions: [{ label: "Open Shop Home", href: "/dashboard" }],
    suggestions: [],
  };
}

async function generateAiShopReply({ query, lang, baseReply, summary }) {
  const systemPrompt = [
    `You are Srutik AI, a helpful Indian kirana/shop ledger assistant for "${summary.shopName}".`,
    `Strict rules:`,
    `1. Answer ONLY using the factual ledger numbers provided below. Never invent numbers, names, or forecasts.`,
    `2. Respond naturally in language code "${lang}" (if "hi", write pure natural Hindi in Devanagari).`,
    `3. Keep answers concise (2-3 short sentences max), friendly, with zero tech jargon.`,
    `4. Never answer non-shop topics (weather, nearby places, news, politics, recipes, trivia).`,
    `Ledger Facts (IST date ${summary.todayISO}):`,
    JSON.stringify({
      customersCount: summary.customersCount,
      suppliersCount: summary.suppliersCount,
      totalReceivableRupees: summary.totalPending,
      totalPayableRupees: summary.totalPayable,
      todayGalla: summary.today,
      topDebtors: summary.topDebtors,
      expected7dInflow: summary.expected7dInflow,
      baselineSummary: baseReply.answer,
    }),
  ].join("\n");

  const isHelium = String(appConfig.geminiModel || "gemini-helium").includes("helium");

  const openAiCompatible = async ({ apiKey, model, endpoint, source, headers = {} }) => {
    if (!apiKey) throw new Error(`${source} not configured`);
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        ...headers,
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: query },
        ],
      }),
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) throw new Error(`${source} HTTP ${res.status}`);
    const data = await res.json();
    const text = (data.choices?.[0]?.message?.content || "").trim();
    if (text.length <= 5) throw new Error(`${source} empty`);
    return { answer: text, aiProvider: source };
  };

  const tasks = [];
  if (geminiClient) {
    tasks.push(
      Promise.race([
        geminiClient.interactions.create({
          model: appConfig.geminiModel,
          system_instruction: systemPrompt,
          input: query,
          store: false,
          ...(isHelium ? { generation_config: { thinking_level: "minimal" } } : {}),
        }),
        new Promise((_, reject) => setTimeout(() => reject(new Error("Gemini timeout")), 3500)),
      ]).then((interaction) => {
        const text = (interaction.output_text || "").trim();
        if (text.length <= 5) throw new Error("gemini empty");
        return { answer: text, aiProvider: "gemini" };
      })
    );
  }
  if (groqClient) {
    tasks.push(
      Promise.race([
        groqClient.chat.completions.create({
          model: appConfig.groqModel,
          temperature: 0.2,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: query },
          ],
        }),
        new Promise((_, reject) => setTimeout(() => reject(new Error("Groq timeout")), 3500)),
      ]).then((completion) => {
        const text = (completion.choices?.[0]?.message?.content || "").trim();
        if (text.length <= 5) throw new Error("groq empty");
        return { answer: text, aiProvider: "groq" };
      })
    );
  }
  if (appConfig.openrouterApiKey) {
    tasks.push(
      openAiCompatible({
        apiKey: appConfig.openrouterApiKey,
        model: appConfig.openrouterModel,
        endpoint: "https://openrouter.ai/api/v1/chat/completions",
        source: "openrouter",
        headers: { "HTTP-Referer": appConfig.publicAppUrl, "X-Title": summary.shopName },
      })
    );
  }
  if (appConfig.mistralApiKey) {
    tasks.push(
      openAiCompatible({
        apiKey: appConfig.mistralApiKey,
        model: appConfig.mistralModel,
        endpoint: "https://api.mistral.ai/v1/chat/completions",
        source: "mistral",
      })
    );
  }

  if (tasks.length > 0) {
    try {
      return await Promise.any(tasks);
    } catch {
      return null;
    }
  }

  return null;
}

async function handleAssistantChat({
  query,
  preferredLang = "en",
  user = {},
  customers = [],
  suppliers = [],
  entries = [],
  catalog = [],
  subscriptions = [],
  parsedVoice = null,
}) {
  const cleanQuery = String(query || "").trim();
  const lang = detectEffectiveLang(cleanQuery, preferredLang || user?.language || "en");

  if (isOffTopicQuery(cleanQuery)) {
    return {
      model: "Srutik AI",
      language: lang,
      intent: "off_topic",
      offTopic: true,
      isTransactionIntent: false,
      answer: getOffTopicDenial(lang),
      highlights: [],
      actions: [],
      suggestions: [],
    };
  }

  if (isGstQuery(cleanQuery)) {
    return computeGstReply(cleanQuery, lang);
  }

  const summary = buildGroundedSummary({
    user,
    customers,
    suppliers,
    entries,
    catalog,
    subscriptions,
  });

  const baseReply = buildDeterministicBusinessReply({
    query: cleanQuery,
    lang,
    parsedVoice,
    summary,
    customers,
    suppliers,
  });

  if (parsedVoice?.amount > 0 && !parsedVoice?.isQuery) {
    return {
      ...baseReply,
      intent: "create_entry_help",
      isTransactionIntent: true,
    };
  }

  const aiResult = await generateAiShopReply({
    query: cleanQuery,
    lang,
    baseReply,
    summary,
  });

  if (aiResult?.answer) {
    return {
      ...baseReply,
      answer: aiResult.answer,
      aiProvider: aiResult.aiProvider,
    };
  }

  return baseReply;
}

module.exports = {
  handleAssistantChat,
  isOffTopicQuery,
  getOffTopicDenial,
};
