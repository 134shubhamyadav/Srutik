// Srutik AI, Natural 12-Language Shopkeeper Assistant
// Understands English, Hindi, Marathi, Gujarati, Bengali, Telugu, Tamil, Kannada, Punjabi, Malayalam, Bhojpuri & Odia
// Uses plain, friendly shopkeeper language (zero tech/ML jargon).

import { buildMLOverview } from "./mlEngine";
import { getLanguageMeta, normalizeLangCode } from "./languages";
import { toISTDateKey } from "./istDate";

// Strong signals that a query is genuinely about shop/ledger/business tasks.
// Deliberately excludes bare "aaj"/"today" so "Aaj kitni garmi hai" is denied.
const STRONG_BUSINESS_PATTERN =
  /\b(udhaar|udhar|baaki|bakaya|baki|vasuli|khata|ledger|bill|invoice|receipt|galla|cashbook|cash|upi|bank|payment|paid|pay|jama|diya|diye|mila|mile|wapas|vapas|credit|debit|due|overdue|owe|owes|balance|passbook|gst|cgst|sgst|tax|stock|inventory|rate|price|catalog|supplier|vyapari|wholesaler|distributor|customer|grahak|bikri|sale|sales|kamai|kharcha|expense|profit|loss|emi|installment|subscription|doodh|milk|water|tiffin|reminder|remind|hisab|hisaab|report|summary|forecast|collection|entry|likho|save|record)\b|₹|उधार|बाकी|बकाया|वसूली|खाता|बिल|गल्ला|बिक्री|कमाई|खर्च|व्यापारी|ग्राहक|जीएसटी|स्टॉक|रेट|हिसाब|पासबुक|जमा|रुपये|रुपए|पैसे|પૈસા|ઉધાર|બાકી|গ্লা|বাকি|జీఎస్టీ|బాకీ|ஜிஎஸ்டி|பாக்கி|ಜಿಎಸ್‌ಟಿ|ಬಾಕಿ|ਜੀਐਸਟੀ|ਬਾਕੀ|ജിഎസ്ടി|ബാക്കി|ଉଧାର|ବାକି|ଗଲ୍ଲା|ବିକ୍ରି|ଜିଏସଟି/i;

// Non-business / off-topic domains Srutik AI must politely refuse.
const OFF_TOPIC_PATTERNS = [
  // Weather / temperature / climate
  /\b(garmi|sardi|thand|thandi|barish|barsaat|baarish|weather|temperature|temp|humidity|mausam|mosam|monsoon|sunny|cloudy|heatwave|forecast\s+weather|rain\s+today|raining|dhup|dhoop|fog|kohra|hawa)\b|मौसम|गर्मी|सर्दी|ठंड|बारिश|बरसात|तापमान|पाऊस|हवामान|હવામાન|ગરમી|ઠંડી|વરસાદ|আবহাওয়া|বৃষ্টি|গরম|వాతావరణం|వర్షం|వేడి|வானிலை|மழை|வெயில்|ಹವಾಮಾನ|ಮಳೆ|ಬಿಸಿಲು|ਮੌਸਮ|ਮੀਂਹ|ਗਰਮੀ|കാലാവസ്ഥ|മഴ|ചൂട്|ପାଣିପାଗ|ବର୍ଷା|ଖରା|ଗରମ/i,
  // Nearby places / local maps / directions / non-shop institutions
  /\b(nearby|near\s+me|nearest|paas\s+me|paas\s+mein|aspaas|aas\s+paas|nazdeek|hospital|clinic|doctor|ambulance|medical\s+store|pharmacy|school|schools|college|university|tuition|restaurant|hotel|cafe|dhaba|cinema|theatre|theater|movie\s+hall|mall|park|zoo|temple|mandir|masjid|mosque|church|gurudwara|petrol\s+pump|atm|metro|bus\s+stop|railway\s+station|airport|directions|route|distance\s+to|google\s+map|traffic|police\s+station)\b|अस्पताल|हॉस्पिटल|डॉक्टर|स्कूल|विद्यालय|कॉलेज|आसपास|पास\s+में|नज़दीक|नजदीक|मंदिर|मस्जिद|रेलवे|हवाई\s+अड्डा|दवाखाना|शाळा|रुग्णालय|હૉસ્પિટલ|શાળા|হাসপাতাল|স্কুল|ఆసుపత్రి|స్కూల్|மருத்துவமனை|பள்ளி|ಆಸ್ಪತ್ರೆ|ಶಾಲೆ|ਹਸਪਤਾਲ|ਸਕੂਲ|ആശുപത്രി|സ്കൂൾ|ଡାକ୍ତରଖାନା|ସ୍କୁଲ/i,
  // News, politics, sports, entertainment, trivia, recipes, travel, coding, homework
  /\b(news|khabar|samachar|breaking\s+news|cricket|ipl|world\s+cup|match\s+score|live\s+score|football|fifa|movie|film|bollywood|hollywood|song|gaana|music|lyrics|youtube|instagram|facebook|tiktok|reel|joke|chutkula|story|kahani|poem|shayari|recipe|khana\s+banana|biryani|maggi|train\s+status|pnr|flight|ticket\s+booking|prime\s+minister|president|election|politics|modi|rahul|government\s+scheme|homework|essay|exam\s+paper|horoscope|rashifal|zodiac|astrology|kundli|capital\s+of|who\s+is|when\s+was|history\s+of|translate\s+to|write\s+code|python|javascript|java\s+code|html\s+code|girlfriend|boyfriend|love\s+tips|health\s+tips|medicine\s+for|fever|headache|cough|cold\s+cure)\b|समाचार|खबर|क्रिकेट|गाना|चुटकुला|जोक|रेसिपी|कहानी|फिल्म|शायरी|राशिफल|भविष्य|प्रधानमंत्री|राष्ट्रपति|बुखार|सिरदर्द|दवाई/i,
];

const GREETING_OR_META_PATTERN =
  /^(hi|hello|hey|namaste|namaskar|pranam|salaam|sat\s+sri\s+akal|vanakkam|help|madad|what\s+can\s+you\s+do|kya\s+kar\s+sakte\s+ho|kaise\s+use\s+kare|नमस्ते|नमस्कार|प्रणाम|मदद|क्या\s+कर\s+सकते\s+हो)[\s!.?]*$/i;

export function isOffTopicQuery(query) {
  const q = String(query || "").trim();
  if (!q) return false;
  if (GREETING_OR_META_PATTERN.test(q)) return false;

  // Explicit weather / nearby / trivia / entertainment check
  const matchesOffTopic = OFF_TOPIC_PATTERNS.some((re) => re.test(q));
  if (!matchesOffTopic) return false;

  // Allow genuine shop ledger entries mentioning a hospital/school/hotel as a customer/supplier
  // (e.g. "City Hospital ne 5000 diya" or "Sharma School ka bill baaki hai")
  const hasNearbyOrWeather =
    /\b(nearby|near\s+me|nearest|paas\s+me|paas\s+mein|aspaas|aas\s+paas|nazdeek|weather|garmi|sardi|barish|baarish|mausam|temperature|temp|traffic|directions|route|distance\s+to|news|cricket|ipl|score|joke|chutkula|recipe|movie|film|song|gaana|horoscope|rashifal|capital\s+of|who\s+is)\b|मौसम|गर्मी|सर्दी|बारिश|आसपास|पास\s+में|समाचार|क्रिकेट|जोक|रेसिपी|गाना|राशिफल/i.test(
      q
    );
  if (hasNearbyOrWeather) return true;

  // Otherwise only allow if there is a clear ledger/business action
  return !STRONG_BUSINESS_PATTERN.test(q);
}

export function getOffTopicDenial(lang = "en") {
  const map = {
    en: "Sorry, I can only help with your shop and business, like customer credit, payments, today's cash drawer, supplier bills, stock rates, and GST. I can't answer weather, nearby places, news, or other general questions.",
    hi: "माफ़ कीजिए, मैं केवल आपकी दुकान और व्यापार से जुड़े सवालों में मदद कर सकता हूँ, जैसे ग्राहक उधार, भुगतान, आज का गल्ला, व्यापारी बिल, स्टॉक/रेट और जीएसटी। मौसम, आसपास की जगहें (अस्पताल/स्कूल), समाचार या अन्य सामान्य सवालों का जवाब मैं नहीं दे सकता।",
    mr: "माफ करा, मी फक्त तुमच्या दुकानाच्या आणि व्यवसायाच्या प्रश्नांमध्ये मदत करू शकतो, जसे ग्राहकांची बाकी, पेमेंट, आजचा गल्ला, व्यापाऱ्याची बिले, स्टॉक आणि जीएसटी. हवामान, जवळपासची ठिकाणे किंवा इतर सामान्य प्रश्न मी सांगू शकत नाही.",
    gu: "માફ કરશો, હું ફક્ત તમારી દુકાન અને ધંધાને લગતા પ્રશ્નોમાં જ મદદ કરી શકું છું, જેમ કે ગ્રાહક ઉધાર, ચુકવણી, આજનો ગલ્લો, વેપારી બિલ, સ્ટોક અને GST. હવામાન, આસપાસના સ્થળો અથવા અન્ય સામાન્ય પ્રશ્નોના જવાબ હું આપી શકતો નથી.",
    bn: "দুঃখিত, আমি শুধু আপনার দোকান ও ব্যবসার প্রশ্নে সাহায্য করতে পারি, যেমন ক্রেতার বাকি, পেমেন্ট, আজকের ক্যাশবাক্স, মহাজনের বিল, স্টক ও জিএসটি। আবহাওয়া, কাছাকাছি জায়গা বা অন্যান্য সাধারণ প্রশ্নের উত্তর আমি দিতে পারি না।",
    te: "క్షమించండి, నేను మీ దుకాణం మరియు వ్యాపారానికి సంబంధించిన ప్రశ్నలలో మాత్రమే సహాయం చేయగలను, కస్టమర్ బాకీ, చెల్లింపులు, ఈరోజు గల్లా, సప్లయర్ బిల్లులు, స్టాక్ మరియు జీఎస్టీ. వాతావరణం, సమీప ప్రాంతాలు లేదా ఇతర సాధారణ ప్రశ్నలకు సమాధానం ఇవ్వలేను.",
    ta: "மன்னிக்கவும், உங்கள் கடை மற்றும் வியாபாரம் தொடர்பான கேள்விகளுக்கு மட்டுமே நான் உதவ முடியும், வாடிக்கையாளர் பாக்கி, கட்டணம், இன்றைய கல்லா, வியாபாரி பில், ஸ்டாக் மற்றும் ஜிஎஸ்டி. வானிலை, அருகிலுள்ள இடங்கள் அல்லது பொதுவான கேள்விகளுக்கு என்னால் பதில் சொல்ல முடியாது.",
    kn: "ಕ್ಷಮಿಸಿ, ನಾನು ನಿಮ್ಮ ಅಂಗಡಿ ಮತ್ತು ವ್ಯಾಪಾರಕ್ಕೆ ಸಂಬಂಧಿಸಿದ ಪ್ರಶ್ನೆಗಳಿಗೆ ಮಾತ್ರ ಸಹಾಯ ಮಾಡಬಲ್ಲೆ, ಗ್ರಾಹಕರ ಬಾಕಿ, ಪಾವತಿ, ಇಂದಿನ ಗಲ್ಲಾ, ವ್ಯಾಪಾರಿ ಬಿಲ್, ಸ್ಟಾಕ್ ಮತ್ತು GST. ಹವಾಮಾನ, ಹತ್ತಿರದ ಸ್ಥಳಗಳು ಅಥವಾ ಇತರ ಸಾಮಾನ್ಯ ಪ್ರಶ್ನೆಗಳಿಗೆ ಉತ್ತರಿಸಲಾರೆ.",
    pa: "ਮਾਫ਼ ਕਰਨਾ, ਮੈਂ ਸਿਰਫ਼ ਤੁਹਾਡੀ ਦੁਕਾਨ ਅਤੇ ਕਾਰੋਬਾਰ ਨਾਲ ਜੁੜੇ ਸਵਾਲਾਂ ਵਿੱਚ ਮਦਦ ਕਰ ਸਕਦਾ ਹਾਂ, ਜਿਵੇਂ ਗਾਹਕ ਉਧਾਰ, ਭੁਗਤਾਨ, ਅੱਜ ਦਾ ਗੱਲਾ, ਵਪਾਰੀ ਬਿੱਲ, ਸਟਾਕ ਅਤੇ GST। ਮੌਸਮ, ਨੇੜਲੀਆਂ ਥਾਵਾਂ ਜਾਂ ਹੋਰ ਆਮ ਸਵਾਲਾਂ ਦੇ ਜਵਾਬ ਮੈਂ ਨਹੀਂ ਦੇ ਸਕਦਾ।",
    ml: "ക്ഷമിക്കണം, നിങ്ങളുടെ കടയും ബിസിനസ്സുമായി ബന്ധപ്പെട്ട ചോദ്യങ്ങളിൽ മാത്രമേ എനിക്ക് സഹായിക്കാൻ കഴിയൂ, കസ്റ്റമർ ബാക്കി, പേയ്മെന്റ്, ഇന്നത്തെ ഗല്ല, വിതരണക്കാരുടെ ബില്ലുകൾ, സ്റ്റോക്ക്, GST. കാലാവസ്ഥ, അടുത്തുള്ള സ്ഥലങ്ങൾ അല്ലെങ്കിൽ മറ്റ് പൊതുവായ ചോദ്യങ്ങൾക്ക് ഉത്തരം നൽകാൻ കഴിയില്ല.",
    bho: "माफ़ करीं, हम खाली राउर दोकान आ कारोबार से जुड़ल सवाल में मदद कर सकेनी, जइसे ग्राहक उधार, भुगतान, आज के गल्ला, व्यापारी बिल, स्टॉक आ GST। मौसम, आसपास के जगह (अस्पताल/स्कूल) भा दोसर आम सवाल के जवाब हम ना दे सकेनी।",
    or: "କ୍ଷମା କରନ୍ତୁ, ମୁଁ କେବଳ ଆପଣଙ୍କ ଦୋକାନ ଓ ବ୍ୟବସାୟ ସମ୍ବନ୍ଧୀୟ ପ୍ରଶ୍ନରେ ସାହାଯ୍ୟ କରିପାରିବି, ଯେପରିକି ଗ୍ରାହକ ଉଧାର, ପେମେଣ୍ଟ, ଆଜିର ଗଲ୍ଲା, ବେପାରୀ ବିଲ୍, ଷ୍ଟକ୍ ଓ GST। ପାଣିପାଗ, ନିକଟସ୍ଥ ସ୍ଥାନ କିମ୍ବା ଅନ୍ୟ ସାଧାରଣ ପ୍ରଶ୍ନର ଉତ୍ତର ମୁଁ ଦେଇପାରିବି ନାହିଁ।",
  };
  return map[lang] || map.en;
}

const DOMAIN_INTENTS = [
  {
    intent: "gst_calc",
    keywords: [
      "gst", "cgst", "sgst", "tax", "exclusive", "inclusive", "percentage", "%", "percent",
      "जीएसटी", "टैक्स", "प्रतिशत", "ટકા", "শতাংশ", "జీఎస్టీ", "ஜிஎஸ்டி", "ಜಿಎಸ್‌ಟಿ", "ਜੀਐਸਟੀ", "ജിഎസ്ടി", "ଜିଏସଟି", "ପ୍ରତିଶତ",
    ],
  },
  {
    intent: "overdue_recovery",
    keywords: [
      "overdue", "pending", "baaki", "bakaya", "baki", "vasuli", "remind", "reminder", "risk",
      "who owes", "kiska", "kis par", "recover", "collection", "udhaar", "udhar", "kadan", "appu", "saala",
      "बाकी", "उधार", "बकाया", "वसूली", "कोणाकडे", "ઉધાર", "બાકી", "বাকি", "బాకీ", "అప్పు",
      "கடன்", "பாக்கி", "ಸಾಲ", "ಬಾಕಿ", "ਉਧਾਰ", "ਬਾਕੀ", "കടം", "ബാക്കി", "केकरा", "ଉଧାର", "ବାକି",
    ],
  },
  {
    intent: "supplier_payable",
    keywords: [
      "supplier", "vyapari", "wholesaler", "distributor", "payable", "dena", "maal", "agency", "agencies", "stockist",
      "सप्लायर", "व्यापारी", "होलसेलर", "माल", "देना", "વ્યાપારી", "মহাজন", "వ్యాపారి", "வியாபாரி", "ವ್ಯಾಪಾರಿ", "ਵਪਾਰੀ", "വ്യാപാരി", "ବେପାରୀ", "ମହାଜନ",
    ],
  },
  {
    intent: "galla_today",
    keywords: [
      "aaj", "today", "galla", "cash", "upi", "sale", "bikri", "kamai", "kharcha", "expense", "profit", "hisab", "summary", "report", "closing",
      "आज", "गल्ला", "बिक्री", "कमाई", "खर्च", "विक्री", "ગલ્લો", "વેચાણ", "ক্যাশবাক্স", "বিক্রি",
      "గల్లా", "అమ్మకం", "கல்லா", "விற்பனை", "ಗಲ್ಲಾ", "ವ್ಯಾಪಾರ", "ਗੱਲਾ", "ਵਿਕਰੀ", "ഗല്ല", "കച്ചവടം", "ଗଲ୍ଲା", "ବିକ୍ରି",
    ],
  },
  {
    intent: "ml_forecast",
    keywords: [
      "predict", "forecast", "next week", "this week", "hafta", "hafte", "7 day", "30 day", "inflow", "cashflow", "trend",
      "unusual", "alert", "chance", "kitna paisa aayega", "kitne paise", "aane", "आएंगे", "येतील", "આવશે", "আসতে",
      "రావచ్చు", "வரும்", "ಬರಬಹುದು", "ਆਉਣ", "വരാൻ", "आ सकेला", "ଆସିପାରେ", "ସପ୍ତାହ",
    ],
  },
  {
    intent: "catalog_stock",
    keywords: [
      "stock", "inventory", "rate", "price", "item", "catalog", "low stock", "milk", "water", "subscription", "doodh", "tiffin", "khatam",
      "स्टॉक", "रेट", "दूध", "सामान", "ખૂટી", "স্টক", "స్టాక్", "ஸ்டாக்", "ಸ್ಟಾಕ್", "ਸਟਾਕ", "സ്റ്റോക്ക്", "ଷ୍ଟକ୍", "ଦର",
    ],
  },
  {
    intent: "customer_lookup",
    keywords: [
      "customer", "grahak", "balance", "ledger", "khata", "passbook", "emi", "installment", "status", "history",
      "ग्राहक", "खाता", "पासबुक", "ગ્રાહક", "ক্রেতা", "కస్టమర్", "வாடிக்கையாளர்", "ಗ್ರಾಹಕ", "ਗਾਹਕ", "ഉപഭോക്താവ്", "ଗ୍ରାହକ", "ଖାତା",
    ],
  },
  {
    intent: "create_entry_help",
    keywords: [
      "likho", "add", "entry", "payment", "jama", "mila", "de diya", "record", "लिख", "जमा", "दिले", "લખો", "লেখো", "రాయండి", "எழுது", "ಬರೆಯಿರಿ", "ਲਿਖੋ", "എഴുതുക", "ଲେଖନ୍ତୁ", "ଜମା",
    ],
  },
];

function tokenize(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^\u0900-\u0D7Fa-z0-9%\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function detectEffectiveLang(query, preferredLang) {
  const norm = normalizeLangCode(preferredLang);
  const q = String(query || "");

  // If query is written in a specific regional script, reply in that natural language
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
    if (/\b(केकरा|बा|रउआ|राउर|पइसा|केतना)\b/.test(q)) return "bho";
    if (/\b(कोणाकडे|सांगा|येतील|आहे|झाले|रुपये दिले)\b/.test(q)) return "mr";
    return "hi";
  }

  return norm;
}

function classifyIntent(query, parsedVoice) {
  const tokens = tokenize(query);
  const joined = tokens.join(" ");

  const hasGstKeyword =
    /(?:gst|cgst|sgst|igst|जीएसटी|જીએસટી|জিএসটি|జీఎస్టీ|ஜிஎஸ்டி|ಜಿಎಸ್‌ಟಿ|ਜੀਐਸਟੀ|ജിഎസ്ടി|ଜିଏସଟି)/u.test(joined);
  if (/\d+\s*(?:%|percent|प्रतिशत|टक्के)/u.test(joined) || (hasGstKeyword && /\d+/.test(joined))) {
    return "gst_calc";
  }

  let bestIntent = "general_help";
  let bestScore = 0;

  for (const group of DOMAIN_INTENTS) {
    let score = 0;
    for (const kw of group.keywords) {
      if (joined.includes(kw)) {
        score += kw.includes(" ") ? 2.5 : 1.5;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestIntent = group.intent;
    }
  }

  if (bestIntent === "create_entry_help" && parsedVoice?.isQuery) {
    return "general_help";
  }
  if (bestScore < 1.5 && parsedVoice?.amount > 0 && parsedVoice?.customerName && !parsedVoice?.isQuery) {
    return "create_entry_help";
  }
  return bestIntent;
}

const fmt = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

function localizedLabels(lang) {
  const packs = {
    en: {
      totalExcl: "Total with GST", gstAmt: "GST Amount", halfSplit: "CGST + SGST",
      currentDue: "Current Due", paymentChance: "Timely Pay Chance", bestTime: "Best Call Time",
      totalReceivable: "To Collect", followUps: "Need Follow-up", avgChance: "Payment Health",
      totalPayable: "To Pay Suppliers", netBalance: "Net Shop Balance",
      cashDrawer: "Cash in Galla", upiBank: "UPI & Bank", expenses: "Expenses",
      weekInflow: "Expected (7 Days)", monthInflow: "Expected (30 Days)", alerts: "Checks Needed",
      items: "Rate Book Items", lowStock: "Low Stock", dailyPlans: "Daily Accounts",
      party: "Customer / Party", amount: "Amount", entryType: "Entry Type",
    },
    hi: {
      totalExcl: "जीएसटी सहित कुल", gstAmt: "जीएसटी राशि", halfSplit: "सीजीएसटी / एसजीएसटी",
      currentDue: "वर्तमान बकाया", paymentChance: "समय पर भुगतान उम्मीद", bestTime: "सही समय",
      totalReceivable: "कुल लेना है", followUps: "तकादा ज़रूरी", avgChance: "वसूली भरोसा",
      totalPayable: "व्यापारी को देना", netBalance: "शुद्ध हिसाब",
      cashDrawer: "गल्ले में नकद", upiBank: "यूपीआई और बैंक", expenses: "आज का खर्च",
      weekInflow: "7 दिन का अंदाज़ा", monthInflow: "30 दिन का अंदाज़ा", alerts: "ध्यान दें",
      items: "रेट लिस्ट आइटम", lowStock: "कम स्टॉक", dailyPlans: "रोज़ाना खाता",
      party: "ग्राहक / नाम", amount: "राशि", entryType: "प्रकार",
    },
    mr: {
      totalExcl: "जीएसटीसह एकूण", gstAmt: "जीएसटी रक्कम", halfSplit: "सीजीएसटी / एसजीएसटी",
      currentDue: "सध्याची बाकी", paymentChance: "वेळेवर येण्याची शक्यता", bestTime: "योग्य वेळ",
      totalReceivable: "एकूण येणे", followUps: "लक्ष द्या", avgChance: "वसुली स्थिती",
      totalPayable: "व्यापाऱ्याला देणे", netBalance: "निव्वळ शिल्लक",
      cashDrawer: "गल्ल्यातील रोख", upiBank: "यूपीआय आणि बँक", expenses: "आजचा खर्च",
      weekInflow: "७ दिवसांचा अंदाज", monthInflow: "३० दिवसांचा अंदाज", alerts: "सूचना",
      items: "दर पत्रक वस्तू", lowStock: "कमी स्टॉक", dailyPlans: "रोजचे खाते",
      party: "नाव", amount: "रक्कम", entryType: "प्रकार",
    },
    gu: {
      totalExcl: "GST સાથે કુલ", gstAmt: "GST રકમ", halfSplit: "CGST / SGST",
      currentDue: "હાલની બાકી", paymentChance: "સમયસર આવવાની શક્યતા", bestTime: "યોગ્ય સમય",
      totalReceivable: "કુલ લેવાના", followUps: "ધ્યાન આપો", avgChance: "વસૂલાત સ્થિતિ",
      totalPayable: "વેપારીને આપવાના", netBalance: "ચોખ્ખો હિસાબ",
      cashDrawer: "ગલ્લામાં રોકડ", upiBank: "UPI અને બેંક", expenses: "આજનો ખર્ચ",
      weekInflow: "7 દિવસનો અંદાજ", monthInflow: "30 દિવસનો અંદાજ", alerts: "સૂચનાઓ",
      items: "ભાવ યાદી", lowStock: "ઓછો સ્ટોક", dailyPlans: "રોજનું ખાતું",
      party: "નામ", amount: "રકમ", entryType: "પ્રકાર",
    },
    bn: {
      totalExcl: "জিএসটি সহ মোট", gstAmt: "জিএসটি পরিমাণ", halfSplit: "সিজিএসটি / এসজিএসটি",
      currentDue: "বর্তমান বাকি", paymentChance: "সময়মতো পাওয়ার সম্ভাবনা", bestTime: "সঠিক সময়",
      totalReceivable: "মোট পাওনা", followUps: "তাগাদা প্রয়োজন", avgChance: "আদায়ের অবস্থা",
      totalPayable: "মহাজনকে দেনা", netBalance: "নিট হিসাব",
      cashDrawer: "ক্যাশবাক্সে নগদ", upiBank: "ইউপিআই ও ব্যাংক", expenses: "আজকের খরচ",
      weekInflow: "৭ দিনের অনুমান", monthInflow: "৩০ দিনের অনুমান", alerts: "সতর্কতা",
      items: "দামের তালিকা", lowStock: "কম স্টক", dailyPlans: "দৈনিক খাতা",
      party: "নাম", amount: "টাকা", entryType: "ধরন",
    },
    te: {
      totalExcl: "జీఎస్టీతో మొత్తం", gstAmt: "జీఎస్టీ మొత్తం", halfSplit: "CGST / SGST",
      currentDue: "ప్రస్తుత బాకీ", paymentChance: "సమయానికి వచ్చే అవకాశం", bestTime: "మంచి సమయం",
      totalReceivable: "రావాల్సిన డబ్బు", followUps: "ఫాలో-అప్ అవసరం", avgChance: "వసూలు స్థితి",
      totalPayable: "సప్లయర్లకు ఇవ్వాల్సినది", netBalance: "నికర బ్యాలెన్స్",
      cashDrawer: "గల్లాలో నగదు", upiBank: "UPI మరియు బ్యాంక్", expenses: "ఈరోజు ఖర్చు",
      weekInflow: "7 రోజుల అంచనా", monthInflow: "30 రోజుల అంచనా", alerts: "గమనించండి",
      items: "రేట్ లిస్ట్ వస్తువులు", lowStock: "తక్కువ స్టాక్", dailyPlans: "రోజువారీ ఖాతా",
      party: "పేరు", amount: "మొత్తం", entryType: "రకం",
    },
    ta: {
      totalExcl: "ஜிஎஸ்டி உட்பட மொத்தம்", gstAmt: "ஜிஎஸ்டி தொகை", halfSplit: "CGST / SGST",
      currentDue: "தற்போதைய பாக்கி", paymentChance: "சரியான நேர வாய்ப்பு", bestTime: "நல்ல நேரம்",
      totalReceivable: "வர வேண்டியது", followUps: "கவனிக்க வேண்டியவை", avgChance: "வசூல் நிலை",
      totalPayable: "வியாபாரிக்கு தர வேண்டியது", netBalance: "நிகர கணக்கு",
      cashDrawer: "கல்லாவில் ரொக்கம்", upiBank: "UPI & வங்கி", expenses: "இன்றைய செலவு",
      weekInflow: "7 நாள் கணிப்பு", monthInflow: "30 நாள் கணிப்பு", alerts: "அறிவிப்புகள்",
      items: "பொருட்கள் பட்டியல்", lowStock: "குறைந்த ஸ்டாக்", dailyPlans: "தினசரி கணக்கு",
      party: "பெயர்", amount: "தொகை", entryType: "வகை",
    },
    kn: {
      totalExcl: "GST ಸೇರಿ ಒಟ್ಟು", gstAmt: "GST ಮೊತ್ತ", halfSplit: "CGST / SGST",
      currentDue: "ಪ್ರಸ್ತುತ ಬಾಕಿ", paymentChance: "ಸಮಯಕ್ಕೆ ಬರುವ ಸಾಧ್ಯತೆ", bestTime: "ಸೂಕ್ತ ಸಮಯ",
      totalReceivable: "ಬರಬೇಕಾದ ಹಣ", followUps: "ಗಮನಿಸಬೇಕಾದ ಖಾತೆಗಳು", avgChance: "ವಸೂಲಿ ಸ್ಥಿತಿ",
      totalPayable: "ವ್ಯಾಪಾರಿಗಳಿಗೆ ಕೊಡಬೇಕಾದದ್ದು", netBalance: "ನಿವ್ವಳ ಲೆಕ್ಕ",
      cashDrawer: "ಗಲ್ಲಾದಲ್ಲಿ ನಗದು", upiBank: "UPI ಮತ್ತು ಬ್ಯಾಂಕ್", expenses: "ಇಂದಿನ ಖರ್ಚು",
      weekInflow: "7 ದಿನಗಳ ಅಂದಾಜು", monthInflow: "30 ದಿನಗಳ ಅಂದಾಜು", alerts: "ಗಮನಿಸಿ",
      items: "ದರ ಪಟ್ಟಿ ವಸ್ತುಗಳು", lowStock: "ಕಡಿಮೆ ಸ್ಟಾಕ್", dailyPlans: "ದೈನಂದಿನ ಖಾತೆ",
      party: "ಹೆಸರು", amount: "ಮೊತ್ತ", entryType: "ವಿಧ",
    },
    pa: {
      totalExcl: "GST ਸਮੇਤ ਕੁੱਲ", gstAmt: "GST ਰਕਮ", halfSplit: "CGST / SGST",
      currentDue: "ਮੌਜੂਦਾ ਬਕਾਇਆ", paymentChance: "ਸਮੇਂ ਸਿਰ ਮਿਲਣ ਦੀ ਉਮੀਦ", bestTime: "ਸਹੀ ਸਮਾਂ",
      totalReceivable: "ਕੁੱਲ ਲੈਣਾ ਹੈ", followUps: "ਧਿਆਨ ਦੇਣ ਵਾਲੇ", avgChance: "ਵਸੂਲੀ ਭਰੋਸਾ",
      totalPayable: "ਵਪਾਰੀਆਂ ਨੂੰ ਦੇਣਾ", netBalance: "ਕੁੱਲ ਹਿਸਾਬ",
      cashDrawer: "ਗੱਲੇ ਵਿੱਚ ਨਕਦ", upiBank: "UPI ਅਤੇ ਬੈਂਕ", expenses: "ਅੱਜ ਦਾ ਖਰਚਾ",
      weekInflow: "7 ਦਿਨਾਂ ਦਾ ਅੰਦਾਜ਼ਾ", monthInflow: "30 ਦਿਨਾਂ ਦਾ ਅੰਦਾਜ਼ਾ", alerts: "ਧਿਆਨ ਦਿਓ",
      items: "ਰੇਟ ਲਿਸਟ", lowStock: "ਘੱਟ ਸਟਾਕ", dailyPlans: "ਰੋਜ਼ਾਨਾ ਖਾਤਾ",
      party: "ਨਾਮ", amount: "ਰਕਮ", entryType: "ਕਿਸਮ",
    },
    ml: {
      totalExcl: "GST ഉൾപ്പെടെ ആകെ", gstAmt: "GST തുക", halfSplit: "CGST / SGST",
      currentDue: "നിലവിലെ ബാക്കി", paymentChance: "കൃത്യസമയ സാധ്യത", bestTime: "നല്ല സമയം",
      totalReceivable: "കിട്ടാനുള്ളത്", followUps: "ശ്രദ്ധിക്കേണ്ടവ", avgChance: "പിരിവ് നില",
      totalPayable: "കൊടുക്കാനുള്ളത്", netBalance: "ആകെ ബാലൻസ്",
      cashDrawer: "ഗല്ലയിലെ പണം", upiBank: "UPI & ബാങ്ക്", expenses: "ഇന്നത്തെ ചെലവ്",
      weekInflow: "7 ദിവസത്തെ പ്രതീക്ഷ", monthInflow: "30 ദിവസത്തെ പ്രതീക്ഷ", alerts: "അറിയിപ്പുകൾ",
      items: "വിലവിവരപ്പട്ടിക", lowStock: "കുറഞ്ഞ സ്റ്റോക്ക്", dailyPlans: "ദൈനംദിന കണക്ക്",
      party: "പേര്", amount: "തുക", entryType: "തരം",
    },
    bho: {
      totalExcl: "GST जोड़ के कुल", gstAmt: "GST राशि", halfSplit: "CGST / SGST",
      currentDue: "अभी बाकी", paymentChance: "समय पर मिले के उम्मीद", bestTime: "नीक समय",
      totalReceivable: "कुल लेबे के बा", followUps: "ध्यान देबे के बा", avgChance: "वसूली भरोसा",
      totalPayable: "व्यापारी के देबे के बा", netBalance: "साफ हिसाब",
      cashDrawer: "गल्ला में नकद", upiBank: "UPI आ बैंक", expenses: "आज के खरचा",
      weekInflow: "7 दिन के अंदाजा", monthInflow: "30 दिन के अंदाजा", alerts: "ध्यान दीं",
      items: "रेट लिस्ट सामान", lowStock: "कम स्टॉक", dailyPlans: "रोज़ाना खाता",
      party: "ग्राहक नाम", amount: "पइसा", entryType: "प्रकार",
    },
    or: {
      totalExcl: "GST ସହ ମୋଟ", gstAmt: "GST ରାଶି", halfSplit: "CGST / SGST",
      currentDue: "ବର୍ତ୍ତମାନ ବାକି", paymentChance: "ସମୟରେ ମିଳିବା ସମ୍ଭାବନା", bestTime: "ଭଲ ସମୟ",
      totalReceivable: "ମୋଟ ଆଦାୟ ହେବ", followUps: "ଧ୍ୟାନ ଦେବାକୁ", avgChance: "ଆଦାୟ ଭରସା",
      totalPayable: "ବେପାରୀଙ୍କୁ ଦେବାକୁ", netBalance: "ନିଟ୍ ହିସାବ",
      cashDrawer: "ଗଲ୍ଲାରେ ନଗଦ", upiBank: "UPI ଓ ବ୍ୟାଙ୍କ", expenses: "ଆଜିର ଖର୍ଚ୍ଚ",
      weekInflow: "7 ଦିନର ଆଶା", monthInflow: "30 ଦିନର ଆଶା", alerts: "ସୂଚନା",
      items: "ରେଟ୍ ତାଲିକା", lowStock: "କମ୍ ଷ୍ଟକ୍", dailyPlans: "ଦୈନିକ ଖାତା",
      party: "ନାମ", amount: "ଟଙ୍କା", entryType: "ପ୍ରକାର",
    },
  };
  return packs[lang] || packs.en;
}

function buildAnswerText(intent, lang, ctx) {
  const {
    shopName, base, rate, total, gstAmt, half, inclusiveBase, inclusiveGst,
    matchedCustomer, owed, limit, onTimeProb, bestWindow,
    parsedVoice, topDebtors, totalPending, highRiskCount,
    matchedSupplier, topSup, totalPayable, suppliersCount,
    cashIn, digitalIn, exp, udhaar, netCash,
    weekInflow, monthInflow, alertCount,
    catalogCount, subCount, lowStockText,
    customersCount,
  } = ctx;

  if (intent === "gst_calc") {
    const b = fmt(base), t = fmt(total), g = fmt(gstAmt), h = fmt(half), ib = fmt(inclusiveBase), ig = fmt(inclusiveGst);
    const map = {
      en: `For ${b} at ${rate}% GST, total bill becomes ${t} (CGST ${h} + SGST ${h}). If ${b} already includes GST, item price is ${ib} and tax is ${ig}.`,
      hi: `${b} पर ${rate}% जीएसटी जोड़ने पर कुल बिल ${t} होगा (सीजीएसटी ${h} और एसजीएसटी ${h})। अगर ${b} में जीएसटी पहले से शामिल है, तो असली कीमत ${ib} और टैक्स ${ig} है।`,
      mr: `${b} वर ${rate}% जीएसटी लावल्यास एकूण बिल ${t} होते (सीजीएसटी ${h} आणि एसजीएसटी ${h}). जर ${b} मध्ये जीएसटी आधीच समाविष्ट असेल, तर मूळ किंमत ${ib} आणि कर ${ig} आहे.`,
      gu: `${b} પર ${rate}% જીએસટી સાથે કુલ બિલ ${t} થાય (CGST ${h} અને SGST ${h}). જો ${b} માં જીએસટી પહેલેથી સામેલ હોય, તો મૂળ કિંમત ${ib} અને ટેક્સ ${ig} છે.`,
      bn: `${b} এর ওপর ${rate}% জিএসটি যোগ করলে মোট বিল হবে ${t} (সিজিএসটি ${h} এবং এসজিএসটি ${h})। যদি ${b} আগে থেকেই জিএসটি সহ হয়, তবে মূল দাম ${ib} এবং কর ${ig}।`,
      te: `${b} పై ${rate}% జీఎస్టీ కలిపితే మొత్తం బిల్లు ${t} అవుతుంది (CGST ${h} మరియు SGST ${h}). ${b} లో జీఎస్టీ ముందే కలిసి ఉంటే, అసలు ధర ${ib} మరియు పన్ను ${ig}.`,
      ta: `${b} க்கு ${rate}% ஜிஎஸ்டி சேர்த்தால் மொத்த பில் ${t} ஆகும் (CGST ${h} மற்றும் SGST ${h}). ${b} ஏற்கனவே ஜிஎஸ்டி உள்ளடக்கியதாக இருந்தால், அடிப்படை விலை ${ib} மற்றும் வரி ${ig}.`,
      kn: `${b} ಗೆ ${rate}% ಜಿಎಸ್‌ಟಿ ಸೇರಿಸಿದರೆ ಒಟ್ಟು ಬಿಲ್ ${t} ಆಗುತ್ತದೆ (CGST ${h} ಮತ್ತು SGST ${h}). ${b} ನಲ್ಲಿ ಜಿಎಸ್‌ಟಿ ಈಗಾಗಲೇ ಸೇರಿದ್ದರೆ, ಮೂಲ ಬೆಲೆ ${ib} ಮತ್ತು ತೆರಿಗೆ ${ig}.`,
      pa: `${b} ਉੱਤੇ ${rate}% ਜੀਐਸਟੀ ਲਾਉਣ ਤੇ ਕੁੱਲ ਬਿੱਲ ${t} ਬਣੇਗਾ (CGST ${h} ਅਤੇ SGST ${h})। ਜੇ ${b} ਵਿੱਚ ਜੀਐਸਟੀ ਪਹਿਲਾਂ ਹੀ ਸ਼ਾਮਲ ਹੈ, ਤਾਂ ਅਸਲ ਕੀਮਤ ${ib} ਅਤੇ ਟੈਕਸ ${ig} ਹੈ।`,
      ml: `${b} രൂപയ്ക്ക് ${rate}% ജിഎസ്ടി ചേർത്താൽ ആകെ ബിൽ ${t} ആകും (CGST ${h}, SGST ${h}). ${b} എന്നതിൽ ജിഎസ്ടി ഉൾപ്പെട്ടിട്ടുണ്ടെങ്കിൽ യഥാർത്ഥ വില ${ib}, നികുതി ${ig}.`,
      bho: `${b} पर ${rate}% जीएसटी जोड़ला पर कुल बिल ${t} होई (CGST ${h} आ SGST ${h})। अगर ${b} में जीएसटी पहिले से जुड़ल बा, त सामान ${ib} के आ टैक्स ${ig} के बा।`,
      or: `${b} ଉପରେ ${rate}% ଜିଏସଟି ଯୋଡ଼ିଲେ ମୋଟ ବିଲ୍ ${t} ହେବ (CGST ${h} ଓ SGST ${h})। ଯଦି ${b} ରେ ଜିଏସଟି ପୂର୍ବରୁ ଅଛି, ତେବେ ମୂଳ ଦାମ ${ib} ଓ ଟ୍ୟାକ୍ସ ${ig} ଅଟେ।`,
    };
    return map[lang] || map.en;
  }

  if (intent === "customer_lookup" && matchedCustomer) {
    const o = fmt(owed), l = fmt(limit), name = matchedCustomer.name;
    const map = {
      en: `${name} currently has ${o} pending (udhaar limit ${l}). Based on past payments, there is a ${onTimeProb}% chance they pay on time. Best time to remind: ${bestWindow}.`,
      hi: `${name} जी पर अभी ${o} बकाया है (सीमा ${l})। पुराने हिसाब के अनुसार समय पर भुगतान की उम्मीद ${onTimeProb}% है। उन्हें याद दिलाने का सही समय ${bestWindow} है।`,
      mr: `${name} यांच्याकडे सध्या ${o} बाकी आहेत (मर्यादा ${l}). मागील व्यवहारांवरून वेळेवर पैसे मिळण्याची शक्यता ${onTimeProb}% आहे. आठवण करून देण्याची योग्य वेळ ${bestWindow} आहे.`,
      gu: `${name} પાસે હાલમાં ${o} બાકી છે (મર્યાદા ${l}). જૂના હિસાબ મુજબ સમયસર પૈસા આવવાની શક્યતા ${onTimeProb}% છે. યાદ અપાવવાનો યોગ્ય સમય ${bestWindow} છે.`,
      bn: `${name}-এর কাছে এখন ${o} বাকি আছে (সীমা ${l})। আগের লেনদেন অনুযায়ী সময়মতো টাকা পাওয়ার সম্ভাবনা ${onTimeProb}%। মনে করিয়ে দেওয়ার ভালো সময় ${bestWindow}।`,
      te: `${name} వద్ద ప్రస్తుతం ${o} బాకీ ఉంది (పరిమితి ${l}). పాత లెక్కల ప్రకారం సమయానికి డబ్బు వచ్చే అవకాశం ${onTimeProb}% ఉంది. గుర్తు చేయడానికి మంచి సమయం ${bestWindow}.`,
      ta: `${name} அவர்களிடம் தற்போது ${o} பாக்கி உள்ளது (வரம்பு ${l}). பழைய கணக்குப்படி சரியான நேரத்தில் பணம் வர ${onTimeProb}% வாய்ப்பு உள்ளது. நினைவூட்ட நல்ல நேரம் ${bestWindow}.`,
      kn: `${name} ಅವರ ಬಳಿ ಸದ್ಯ ${o} ಬಾಕಿ ಇದೆ (ಮಿತಿ ${l}). ಹಳೆಯ ಲೆಕ್ಕದ ಪ್ರಕಾರ ಸಮಯಕ್ಕೆ ಹಣ ಬರುವ ಸಾಧ್ಯತೆ ${onTimeProb}% ಇದೆ. ನೆನಪಿಸಲು ಸೂಕ್ತ ಸಮಯ ${bestWindow}.`,
      pa: `${name} ਵੱਲ ਇਸ ਵੇਲੇ ${o} ਰੁਪਏ ਬਕਾਇਆ ਹਨ (ਸੀਮਾ ${l})। ਪਿਛਲੇ ਹਿਸਾਬ ਮੁਤਾਬਕ ਸਮੇਂ ਸਿਰ ਪੈਸੇ ਮਿਲਣ ਦੀ ਉਮੀਦ ${onTimeProb}% ਹੈ। ਯਾਦ ਦਿਵਾਉਣ ਦਾ ਸਹੀ ਸਮਾਂ ${bestWindow} ਹੈ।`,
      ml: `${name}-ൽ നിന്ന് ഇപ്പോൾ ${o} രൂപ കിട്ടാനുണ്ട് (പരിധി ${l}). പഴയ കണക്കനുസരിച്ച് കൃത്യസമയത്ത് പണം ലഭിക്കാൻ ${onTimeProb}% സാധ്യതയുണ്ട്. ഓർമ്മിപ്പിക്കാൻ നല്ല സമയം ${bestWindow}.`,
      bho: `${name} जी पर अभी ${o} बाकी बा (सीमा ${l})। पिछला हिसाब से समय पर पइसा मिले के उम्मीद ${onTimeProb}% बा। याद करावे के नीक समय ${bestWindow} बा।`,
      or: `${name} ଙ୍କ ପାଖରେ ବର୍ତ୍ତମାନ ${o} ବାକି ଅଛି (ସୀମା ${l})। ପୂର୍ବ ହିସାବ ଅନୁସାରେ ସମୟରେ ଟଙ୍କା ମିଳିବାର ସମ୍ଭାବନା ${onTimeProb}% ଅଟେ। ମନେ ପକାଇବାର ଭଲ ସମୟ ${bestWindow}।`,
    };
    return map[lang] || map.en;
  }

  if (intent === "create_entry_help" && parsedVoice?.amount > 0) {
    const pName = parsedVoice.customerName || "Counter";
    const pAmt = fmt(parsedVoice.amount);
    const map = {
      en: `Got it! I prepared a ${pAmt} entry for ${pName}. Tap below to check and save it to your khata.`,
      hi: `समझ गया! ${pName} के लिए ${pAmt} की एंट्री तैयार है। नीचे बटन दबाकर जांच लें और खाते में सेव करें।`,
      mr: `समजले! ${pName} साठी ${pAmt} ची नोंद तयार आहे. खाली दाबून तपासा आणि खात्यात जतन करा.`,
      gu: `સમજી ગયો! ${pName} માટે ${pAmt} ની એન્ટ્રી તૈયાર છે. નીચે ક્લિક કરીને તપાસો અને ખાતામાં સાચવો.`,
      bn: `বুঝেছি! ${pName}-এর জন্য ${pAmt} টাকার এন্ট্রি তৈরি করেছি। নিচে ট্যাপ করে যাচাই করে খাতায় সেভ করুন।`,
      te: `అర్థమైంది! ${pName} కోసం ${pAmt} ఎంట్రీ సిద్ధం చేశాను. క్రింద నొక్కి తనిఖీ చేసి ఖాతాలో సేవ్ చేయండి.`,
      ta: `புரிந்தது! ${pName} பெயரில் ${pAmt} பதிவு தயார். கீழே தட்டி சரிபார்த்து கணக்கில் சேமிக்கவும்.`,
      kn: `ಅರ್ಥವಾಯಿತು! ${pName} ಅವರಿಗೆ ${pAmt} ನಮೂದು ಸಿದ್ಧವಾಗಿದೆ. ಕೆಳಗೆ ಒತ್ತಿ ಪರಿಶೀಲಿಸಿ ಖಾತೆಯಲ್ಲಿ ಉಳಿಸಿ.`,
      pa: `ਸਮਝ ਗਿਆ! ${pName} ਲਈ ${pAmt} ਦੀ ਐਂਟਰੀ ਤਿਆਰ ਹੈ। ਹੇਠਾਂ ਦਬਾ ਕੇ ਜਾਂਚ ਕਰੋ ਅਤੇ ਖਾਤੇ ਵਿੱਚ ਸੇਵ ਕਰੋ।`,
      ml: `മനസ്സിലായി! ${pName}-നായി ${pAmt} രൂപയുടെ എൻട്രി തയ്യാറാണ്. താഴെ ടാപ്പ് ചെയ്ത് പരിശോധിച്ച് സേവ് ചെയ്യൂ.`,
      bho: `बुझ गइनी! ${pName} खातिर ${pAmt} के एंट्री तैयार बा। नीचे बटन दबा के जांच लीं आ खाता में सेव करीं।`,
      or: `ବୁଝିଲି! ${pName} ଙ୍କ ପାଇଁ ${pAmt} ର ଏଣ୍ଟ୍ରି ପ୍ରସ୍ତୁତ ଅଛି। ତଳେ ଦବାଇ ଯାଞ୍ଚ କରନ୍ତୁ ଓ ଖାତାରେ ସେଭ୍ କରନ୍ତୁ।`,
    };
    return map[lang] || map.en;
  }

  if (intent === "overdue_recovery") {
    if (!topDebtors.length) {
      const clearMap = {
        en: `Good news! No customer dues are pending at ${shopName} right now.`,
        hi: `अच्छी खबर! ${shopName} में अभी किसी भी ग्राहक का उधार बाकी नहीं है।`,
        mr: `छान बातमी! ${shopName} मध्ये सध्या कोणाचीही बाकी शिल्लक नाही.`,
        gu: `સારા સમાચાર! ${shopName} માં હાલમાં કોઈ ગ્રાહકના પૈસા બાકી નથી.`,
        bn: `দারুণ খবর! ${shopName}-এ এখন কোনো ক্রেতার বাকি নেই।`,
        te: `శుభవార్త! ${shopName} లో ప్రస్తుతం ఎవరి బాకీ పెండింగ్‌లో లేదు.`,
        ta: `நல்ல செய்தி! ${shopName} கடையில் தற்போது யாருடைய பாக்கியும் இல்லை.`,
        kn: `ಸಿಹಿ ಸುದ್ದಿ! ${shopName} ನಲ್ಲಿ ಸದ್ಯ ಯಾವುದೇ ಗ್ರಾಹಕರ ಬಾಕಿ ಇಲ್ಲ.`,
        pa: `ਵਧੀਆ ਖ਼ਬਰ! ${shopName} ਵਿੱਚ ਇਸ ਵੇਲੇ ਕਿਸੇ ਗਾਹਕ ਦਾ ਉਧਾਰ ਬਾਕੀ ਨਹੀਂ ਹੈ।`,
        ml: `സന്തോഷവാർത്ത! ${shopName}-ൽ ഇപ്പോൾ ആരുടെയും കടം ബാക്കിയില്ല.`,
        bho: `नीक खबर! ${shopName} में अभी केहू ग्राहक के उधार बाकी नइखे।`,
        or: `ଭଲ ଖବର! ${shopName} ରେ ଏବେ କୌଣସି ଗ୍ରାହକଙ୍କ ଉଧାର ବାକି ନାହିଁ।`,
      };
      return clearMap[lang] || clearMap.en;
    }

    const listStr = topDebtors.map((c, i) => `${i + 1}. ${c.name}: ${fmt(c.totalOwed)}`).join(", ");
    const tot = fmt(totalPending);
    const map = {
      en: `Total pending from customers is ${tot}. Top accounts to follow up: ${listStr}.`,
      hi: `ग्राहकों से कुल ${tot} लेना बाकी है। सबसे ज़्यादा बकाया: ${listStr}। आप इन्हें व्हाट्सएप पर याद दिला सकते हैं।`,
      mr: `ग्राहकांकडून एकूण ${tot} येणे बाकी आहे. प्रमुख थकबाकीदार: ${listStr}. तुम्ही त्यांना व्हाट्सअपवरून आठवण करू शकता.`,
      gu: `ગ્રાહકો પાસેથી કુલ ${tot} લેવાના બાકી છે. સૌથી વધુ બાકી: ${listStr}. તમે વોટ્સએપ પર યાદ અપાવી શકો છો.`,
      bn: `ক্রেতাদের কাছ থেকে মোট ${tot} পাওনা আছে। সবচেয়ে বেশি বাকি: ${listStr}। আপনি হোয়াটসঅ্যাপে তাগাদা পাঠাতে পারেন।`,
      te: `కస్టమర్ల నుండి మొత్తం ${tot} రావాల్సి ఉంది. ఎక్కువ బాకీ ఉన్నవారు: ${listStr}. వాట్సాప్ ద్వారా గుర్తు చేయవచ్చు.`,
      ta: `வாடிக்கையாளர்களிடம் இருந்து மொத்தம் ${tot} வர வேண்டியுள்ளது. அதிக பாக்கி உள்ளவர்கள்: ${listStr}. வாட்ஸ்அப்பில் நினைவூட்டலாம்.`,
      kn: `ಗ್ರಾಹಕರಿಂದ ಒಟ್ಟು ${tot} ಬರಬೇಕಿದೆ. ಹೆಚ್ಚು ಬಾಕಿ ಇರುವವರು: ${listStr}. ವಾಟ್ಸಾಪ್ ಮೂಲಕ ನೆನಪಿಸಬಹುದು.`,
      pa: `ਗਾਹਕਾਂ ਤੋਂ ਕੁੱਲ ${tot} ਰੁਪਏ ਲੈਣੇ ਬਾਕੀ ਹਨ। ਸਭ ਤੋਂ ਵੱਧ ਬਕਾਇਆ: ${listStr}। ਤੁਸੀਂ ਵਟਸਐਪ ਤੇ ਯਾਦ ਦਿਵਾ ਸਕਦੇ ਹੋ।`,
      ml: `ഉപഭോക്താക്കളിൽ നിന്ന് ആകെ ${tot} രൂപ കിട്ടാനുണ്ട്. കൂടുതൽ ബാക്കിയുള്ളവർ: ${listStr}. വാട്സ്ആപ്പിൽ ഓർമ്മിപ്പിക്കാം.`,
      bho: `ग्राहकन से कुल ${tot} लेबे के बाकी बा। सबसे जादे बाकी: ${listStr}। रउआ व्हाट्सएप से याद दिला सकत बानी।`,
      or: `ଗ୍ରାହକଙ୍କଠାରୁ ମୋଟ ${tot} ଆଦାୟ ହେବାକୁ ବାକି ଅଛି। ସବୁଠାରୁ ଅଧିକ ବାକି: ${listStr}। ଆପଣ WhatsApp ରେ ମନେ ପକାଇପାରିବେ।`,
    };
    return map[lang] || map.en;
  }

  if (intent === "supplier_payable") {
    if (matchedSupplier) {
      const spDue = fmt(matchedSupplier.totalPayable);
      const map = {
        en: `${matchedSupplier.name} has ${spDue} payable${matchedSupplier.dueDate ? `, due by ${matchedSupplier.dueDate}` : ""}.`,
        hi: `${matchedSupplier.name} को ${spDue} देना बाकी है${matchedSupplier.dueDate ? ` (${matchedSupplier.dueDate} तक)` : ""}।`,
        mr: `${matchedSupplier.name} यांना ${spDue} देणे बाकी आहे.`,
        gu: `${matchedSupplier.name} ને ${spDue} ચૂકવવાના બાકી છે.`,
        bn: `${matchedSupplier.name}-কে ${spDue} দিতে বাকি আছে।`,
        te: `${matchedSupplier.name} కు ${spDue} చెల్లించాల్సి ఉంది.`,
        ta: `${matchedSupplier.name} அவர்களுக்கு ${spDue} தர வேண்டியுள்ளது.`,
        kn: `${matchedSupplier.name} ಅವರಿಗೆ ${spDue} ಕೊಡಬೇಕಿದೆ.`,
        pa: `${matchedSupplier.name} ਨੂੰ ${spDue} ਰੁਪਏ ਦੇਣੇ ਬਾਕੀ ਹਨ।`,
        ml: `${matchedSupplier.name}-ന് ${spDue} രൂപ നൽകാനുണ്ട്.`,
        bho: `${matchedSupplier.name} के ${spDue} देबे के बाकी बा।`,
        or: `${matchedSupplier.name} ଙ୍କୁ ${spDue} ଦେବାକୁ ବାକି ଅଛି।`,
      };
      return map[lang] || map.en;
    }
    const totSup = fmt(totalPayable);
    const listStr = topSup.map((s, i) => `${i + 1}. ${s.name}: ${fmt(s.totalPayable)}`).join(", ");
    const map = {
      en: topSup.length ? `Total payable to ${suppliersCount} suppliers is ${totSup}. Main bills: ${listStr}.` : `No supplier bills are pending right now.`,
      hi: topSup.length ? `${suppliersCount} व्यापारियों को कुल ${totSup} देना बाकी है: ${listStr}।` : `अभी किसी व्यापारी का बिल बाकी नहीं है।`,
      mr: topSup.length ? `${suppliersCount} व्यापाऱ्यांना एकूण ${totSup} देणे बाकी आहे: ${listStr}.` : `सध्या कोणत्याही व्यापाऱ्याचे बिल बाकी नाही.`,
      gu: topSup.length ? `${suppliersCount} વેપારીઓને કુલ ${totSup} ચૂકવવાના છે: ${listStr}.` : `હાલમાં કોઈ વેપારીનું બિલ બાકી નથી.`,
      bn: topSup.length ? `${suppliersCount} জন মহাজনকে মোট ${totSup} দিতে হবে: ${listStr}।` : `এখন কোনো মহাজনের বিল বাকি নেই।`,
      te: topSup.length ? `${suppliersCount} మంది సప్లయర్లకు మొత్తం ${totSup} ఇవ్వాల్సి ఉంది: ${listStr}.` : `ప్రస్తుతం ఏ సప్లయర్ బిల్లు పెండింగ్ లేదు.`,
      ta: topSup.length ? `${suppliersCount} வியாபாரிகளுக்கு மொத்தம் ${totSup} தர வேண்டும்: ${listStr}.` : `தற்போது எந்த வியாபாரி பாக்கியும் இல்லை.`,
      kn: topSup.length ? `${suppliersCount} ವ್ಯಾಪಾರಿಗಳಿಗೆ ಒಟ್ಟು ${totSup} ಕೊಡಬೇಕಿದೆ: ${listStr}.` : `ಸದ್ಯ ಯಾವುದೇ ವ್ಯಾಪಾರಿಯ ಬಿಲ್ ಬಾಕಿ ಇಲ್ಲ.`,
      pa: topSup.length ? `${suppliersCount} ਵਪਾਰੀਆਂ ਨੂੰ ਕੁੱਲ ${totSup} ਰੁਪਏ ਦੇਣੇ ਹਨ: ${listStr}।` : `ਇਸ ਵੇਲੇ ਕਿਸੇ ਵਪਾਰੀ ਦਾ ਬਿੱਲ ਬਾਕੀ ਨਹੀਂ ਹੈ।`,
      ml: topSup.length ? `${suppliersCount} വിതരണക്കാർക്ക് ആകെ ${totSup} രൂപ കൊടുക്കാനുണ്ട്: ${listStr}.` : `ഇപ്പോൾ വിതരണക്കാരുടെ ബിൽ ഒന്നും ബാക്കിയില്ല.`,
      bho: topSup.length ? `${suppliersCount} व्यापारी लोग के कुल ${totSup} देबे के बा: ${listStr}।` : `अभी कवनो व्यापारी के बिल बाकी नइखे।`,
      or: topSup.length ? `${suppliersCount} ଜଣ ବେପାରୀଙ୍କୁ ମୋଟ ${totSup} ଦେବାକୁ ବାକି ଅଛି: ${listStr}।` : `ଏବେ କୌଣସି ବେପାରୀଙ୍କ ବିଲ୍ ବାକି ନାହିଁ।`,
    };
    return map[lang] || map.en;
  }

  if (intent === "galla_today") {
    const c = fmt(cashIn), d = fmt(digitalIn), e = fmt(exp), u = fmt(udhaar), n = fmt(netCash);
    const map = {
      en: `Today's Galla: Cash collected ${c}, UPI/Bank ${d}, and shop expenses ${e}. Net cash in drawer is ${n}, and ${u} of new udhaar was written today.`,
      hi: `आज का गल्ला: नकद ${c} आया, यूपीआई और बैंक से ${d} मिले, और दुकान का खर्च ${e} हुआ। गल्ले में अभी ${n} नकद होना चाहिए और आज ${u} का नया उधार लिखा गया।`,
      mr: `आजचा गल्ला: रोख ${c} आले, यूपीआय व बँकेतून ${d} मिळाले, आणि खर्च ${e} झाला. गल्ल्यात ${n} रोख असायला हवे आणि आज ${u} चे नवीन उधार लिहिले आहे.`,
      gu: `આજનો ગલ્લો: રોકડ ${c} આવ્યા, UPI અને બેંકથી ${d} મળ્યા, અને ખર્ચ ${e} થયો. ગલ્લામાં હાલ ${n} રોકડ હોવા જોઈએ અને ${u} નું નવું ઉધાર લખાયું છે.`,
      bn: `আজকের ক্যাশবাক্স: নগদ ${c} এসেছে, ইউপিআই ও ব্যাংকে ${d} এসেছে, এবং খরচ ${e} হয়েছে। ক্যাশবাক্সে এখন ${n} থাকা উচিত এবং আজ ${u} বাকি লেখা হয়েছে।`,
      te: `ఈరోజు గల్లా: నగదు ${c} వచ్చింది, UPI మరియు బ్యాంకులో ${d} వచ్చింది, ఖర్చు ${e} అయింది. గల్లాలో ${n} నగదు ఉండాలి మరియు ఈరోజు ${u} కొత్త అప్పు రాశాము.`,
      ta: `இன்றைய கல்லா: ரொக்கம் ${c}, UPI மற்றும் வங்கி மூலம் ${d} வந்துள்ளது, செலவு ${e}. கல்லாவில் ${n} ரொக்கம் இருக்க வேண்டும், இன்று ${u} புதிய கடன் எழுதப்பட்டுள்ளது.`,
      kn: `ಇಂದಿನ ಗಲ್ಲಾ: ನಗದು ${c} ಬಂದಿದೆ, UPI ಮತ್ತು ಬ್ಯಾಂಕ್ ಮೂಲಕ ${d} ಬಂದಿದೆ, ಖರ್ಚು ${e} ಆಗಿದೆ. ಗಲ್ಲಾದಲ್ಲಿ ${n} ನಗದು ಇರಬೇಕು ಮತ್ತು ಇಂದು ${u} ಹೊಸ ಸಾಲ ಬರೆಯಲಾಗಿದೆ.`,
      pa: `ਅੱਜ ਦਾ ਗੱਲਾ: ਨਕਦ ${c} ਆਏ, UPI ਅਤੇ ਬੈਂਕ ਰਾਹੀਂ ${d} ਮਿਲੇ, ਅਤੇ ਖਰਚਾ ${e} ਹੋਇਆ। ਗੱਲੇ ਵਿੱਚ ${n} ਨਕਦ ਹੋਣੇ ਚਾਹੀਦੇ ਹਨ ਅਤੇ ਅੱਜ ${u} ਦਾ ਨਵਾਂ ਉਧਾਰ ਲਿਖਿਆ ਗਿਆ।`,
      ml: `ഇന്നത്തെ ഗല്ല: പണം ${c}, UPI-ലും ബാങ്കിലുമായി ${d} ലഭിച്ചു, ചെലവ് ${e}. ഗല്ലയിൽ ${n} രൂപയുണ്ടാകണം, ഇന്ന് ${u} പുതിയ കടം എഴുതിയിട്ടുണ്ട്.`,
      bho: `आज के गल्ला: नकद ${c} आइल, UPI आ बैंक से ${d} मिलल, आ खरचा ${e} भइल। गल्ला में अभी ${n} होखे के चाहीं आ आज ${u} के नया उधार लिखाइल बा।`,
      or: `ଆଜିର ଗଲ୍ଲା: ନଗଦ ${c} ଆସିଛି, UPI ଓ ବ୍ୟାଙ୍କରୁ ${d} ମିଳିଛି, ଏବଂ ଖର୍ଚ୍ଚ ${e} ହୋଇଛି। ଗଲ୍ଲାରେ ଏବେ ${n} ନଗଦ ରହିବା ଉଚିତ ଏବଂ ଆଜି ${u} ନୂଆ ଉଧାର ଲେଖାଯାଇଛି।`,
    };
    return map[lang] || map.en;
  }

  if (intent === "ml_forecast") {
    const w = fmt(weekInflow), m = fmt(monthInflow);
    const map = {
      en: `Based on your recent shop collections, you can expect around ${w} over the next 7 days and ${m} over the next 30 days. ${alertCount ? `There ${alertCount === 1 ? "is" : "are"} ${alertCount} account check(s) to review.` : "All customer limits look healthy."}`,
      hi: `आपके पिछले हिसाब के आधार पर अगले 7 दिनों में लगभग ${w} और 30 दिनों में ${m} आने की उम्मीद है। ${alertCount ? `${alertCount} खातों पर ध्यान देने की ज़रूरत है।` : "सभी खाते सामान्य चल रहे हैं।"}`,
      mr: `तुमच्या मागील वसुलीनुसार पुढच्या ७ दिवसांत अंदाजे ${w} आणि ३० दिवसांत ${m} येण्याची अपेक्षा आहे. ${alertCount ? `${alertCount} खात्यांकडे लक्ष देणे गरजेचे आहे.` : "सर्व खाती व्यवस्थित आहेत."}`,
      gu: `તમારા જૂના હિસાબ મુજબ આવતા 7 દિવસમાં અંદાજે ${w} અને 30 દિવસમાં ${m} આવવાની અપેક્ષા છે. ${alertCount ? `${alertCount} ખાતાઓ પર ધ્યાન આપવાની જરૂર છે.` : "બધા ખાતા બરાબર ચાલે છે."}`,
      bn: `আপনার আগের আদায় অনুযায়ী আগামী ৭ দিনে প্রায় ${w} এবং ৩০ দিনে ${m} আসার সম্ভাবনা আছে। ${alertCount ? `${alertCount}টি হিসাব একটু দেখে নেওয়া ভালো।` : "সব হিসাব ঠিকঠাক চলছে।"}`,
      te: `మీ గత వసూళ్ల ఆధారంగా రాబోయే 7 రోజుల్లో సుమారు ${w} మరియు 30 రోజుల్లో ${m} వచ్చే అవకాశం ఉంది. ${alertCount ? `${alertCount} ఖాతాలను ఒకసారి పరిశీలించండి.` : "అన్ని ఖాతాలు బాగానే ఉన్నాయి."}`,
      ta: `உங்கள் முந்தைய வசூல் அடிப்படையில் அடுத்த 7 நாட்களில் சுமார் ${w} மற்றும் 30 நாட்களில் ${m} வர வாய்ப்புள்ளது. ${alertCount ? `${alertCount} கணக்குகளை கவனிக்கவும்.` : "அனைத்து கணக்குகளும் சீராக உள்ளன."}`,
      kn: `ನಿಮ್ಮ ಹಿಂದಿನ ವಸೂಲಿ ಪ್ರಕಾರ ಮುಂದಿನ 7 ದಿನಗಳಲ್ಲಿ ಸುಮಾರು ${w} ಮತ್ತು 30 ದಿನಗಳಲ್ಲಿ ${m} ಬರುವ ನಿರೀಕ್ಷೆಯಿದೆ. ${alertCount ? `${alertCount} ಖಾತೆಗಳನ್ನು ಪರಿಶೀಲಿಸಿ.` : "ಎಲ್ಲಾ ಖಾತೆಗಳು ಸರಿಯಾಗಿವೆ."}`,
      pa: `ਤੁਹਾਡੇ ਪਿਛਲੇ ਹਿਸਾਬ ਮੁਤਾਬਕ ਅਗਲੇ 7 ਦਿਨਾਂ ਵਿੱਚ ਲਗਭਗ ${w} ਅਤੇ 30 ਦਿਨਾਂ ਵਿੱਚ ${m} ਆਉਣ ਦੀ ਉਮੀਦ ਹੈ। ${alertCount ? `${alertCount} ਖਾਤਿਆਂ ਤੇ ਧਿਆਨ ਦੇਣ ਦੀ ਲੋੜ ਹੈ।` : "ਸਾਰੇ ਖਾਤੇ ਵਧੀਆ ਚੱਲ ਰਹੇ ਹਨ।"}`,
      ml: `നിങ്ങളുടെ മുൻ പിരിവ് അനുസരിച്ച് അടുത്ത 7 ദിവസത്തിനുള്ളിൽ ഏകദേശം ${w} ഉം 30 ദിവസത്തിനുള്ളിൽ ${m} ഉം വരാൻ സാധ്യതയുണ്ട്. ${alertCount ? `${alertCount} അക്കൗണ്ടുകൾ പരിശോധിക്കുക.` : "എല്ലാ കണക്കുകളും ശരിയാണ്."}`,
      bho: `पिछला हिसाब देख के लागत बा कि आवे वाला 7 दिन में करीब ${w} आ 30 दिन में ${m} आ सकेला। ${alertCount ? `${alertCount} खाता पर ध्यान देबे के जरूरत बा।` : "सब खाता ठीक चलत बा।"}`,
      or: `ପୂର୍ବ ହିସାବ ଅନୁସାରେ ଆସନ୍ତା 7 ଦିନରେ ପ୍ରାୟ ${w} ଓ 30 ଦିନରେ ${m} ଆସିପାରେ। ${alertCount ? `${alertCount} ଟି ଖାତା ଉପରେ ଧ୍ୟାନ ଦେବା ଦରକାର।` : "ସବୁ ଖାତା ଠିକ୍ ଚାଲିଛି।"}`,
    };
    return map[lang] || map.en;
  }

  if (intent === "catalog_stock") {
    const map = {
      en: `You have ${catalogCount} items in your Rate Book and ${subCount} daily milk/water passbook(s) active. ${lowStockText ? `Running low on: ${lowStockText}.` : "All item stocks are fine."}`,
      hi: `आपकी रेट लिस्ट में ${catalogCount} सामान हैं और ${subCount} रोज़ाना दूध-पानी के खाते चल रहे हैं। ${lowStockText ? `ये सामान कम हो रहे हैं: ${lowStockText}।` : "सभी सामान का स्टॉक ठीक है।"}`,
      mr: `तुमच्या दर पत्रकात ${catalogCount} वस्तू आहेत आणि ${subCount} रोजची दूध-पाणी खाती सुरू आहेत. ${lowStockText ? `कमी असलेला माल: ${lowStockText}.` : "सर्व स्टॉक पुरेसा आहे."}`,
      gu: `તમારા ભાવ લિસ્ટમાં ${catalogCount} વસ્તુઓ છે અને ${subCount} રોજિંદા દૂધ-પાણીના ખાતા ચાલુ છે. ${lowStockText ? `આ વસ્તુઓ ઓછી છે: ${lowStockText}.` : "બધો સ્ટોક પૂરતો છે."}`,
      bn: `দামের তালিকায় ${catalogCount}টি জিনিস আছে এবং ${subCount}টি দৈনিক দুধ-জলের খাতা চলছে। ${lowStockText ? `কম স্টক আছে: ${lowStockText}।` : "সব স্টক ঠিক আছে।"}`,
      te: `రేట్ లిస్ట్‌లో ${catalogCount} వస్తువులు మరియు ${subCount} రోజువారీ పాలు-నీళ్ల ఖాతాలు ఉన్నాయి. ${lowStockText ? `తక్కువగా ఉన్నవి: ${lowStockText}.` : "స్టాక్ అంతా సరిపడా ఉంది."}`,
      ta: `விலைப் பட்டியலில் ${catalogCount} பொருட்கள் மற்றும் ${subCount} தினசரி பால்-தண்ணீர் கணக்குகள் உள்ளன. ${lowStockText ? `குறைவாக உள்ளவை: ${lowStockText}.` : "அனைத்து ஸ்டாக்கும் சரியாக உள்ளது."}`,
      kn: `ದರ ಪಟ್ಟಿಯಲ್ಲಿ ${catalogCount} ವಸ್ತುಗಳಿವೆ ಮತ್ತು ${subCount} ದೈನಂದಿನ ಹಾಲು-ನೀರಿನ ಖಾತೆಗಳು ನಡೆಯುತ್ತಿವೆ. ${lowStockText ? `ಕಡಿಮೆ ಇರುವ ವಸ್ತುಗಳು: ${lowStockText}.` : "ಎಲ್ಲಾ ಸ್ಟಾಕ್ ಸರಿಯಾಗಿದೆ."}`,
      pa: `ਰੇਟ ਲਿਸਟ ਵਿੱਚ ${catalogCount} ਚੀਜ਼ਾਂ ਹਨ ਅਤੇ ${subCount} ਰੋਜ਼ਾਨਾ ਦੁੱਧ-ਪਾਣੀ ਦੇ ਖਾਤੇ ਚੱਲ ਰਹੇ ਹਨ। ${lowStockText ? `ਘੱਟ ਸਟਾਕ ਵਾਲਾ ਸਮਾਨ: ${lowStockText}।` : "ਸਾਰਾ ਸਟਾਕ ਪੂਰਾ ਹੈ।"}`,
      ml: `വിലവിവരപ്പട്ടികയിൽ ${catalogCount} സാധനങ്ങളും ${subCount} ദൈനംദിന പാൽ-വെള്ളം അക്കൗണ്ടുകളുമുണ്ട്. ${lowStockText ? `കുറവുള്ളവ: ${lowStockText}.` : "എല്ലാ സ്റ്റോക്കും കൃത്യമാണ്."}`,
      bho: `रेट लिस्ट में ${catalogCount} सामान बा आ ${subCount} रोज़ के दूध-पानी वाला खाता चलत बा। ${lowStockText ? `ई सामान कम हो रहल बा: ${lowStockText}।` : "सब सामान के स्टॉक ठीक बा।"}`,
      or: `ରେଟ୍ ତାଲିକାରେ ${catalogCount} ଟି ସାମଗ୍ରୀ ଅଛି ଓ ${subCount} ଟି ଦୈନିକ କ୍ଷୀର-ପାଣି ଖାତା ଚାଲିଛି। ${lowStockText ? `ଏହି ସାମଗ୍ରୀ କମ୍ ଅଛି: ${lowStockText}।` : "ସବୁ ସାମଗ୍ରୀର ଷ୍ଟକ୍ ଠିକ୍ ଅଛି।"}`,
    };
    return map[lang] || map.en;
  }

  // General Help
  const rec = fmt(totalPending), pay = fmt(totalPayable);
  const map = {
    en: `Namaste! I am Srutik AI for ${shopName}. Right now you have ${customersCount} customers (${rec} to collect) and ${suppliersCount} suppliers (${pay} to pay). Ask me about any customer due, today's galla cash, stock, or GST.`,
    hi: `नमस्ते! मैं ${shopName} का श्रुतिक एआई हूँ। अभी ${customersCount} ग्राहकों से ${rec} लेना है और ${suppliersCount} व्यापारियों को ${pay} देना है। आप किसी भी ग्राहक का हिसाब, आज का गल्ला, स्टॉक या जीएसटी पूछ सकते हैं।`,
    mr: `नमस्कार! मी ${shopName} साठी श्रुतिक एआय आहे. सध्या ${customersCount} ग्राहकांकडून ${rec} येणे आणि ${suppliersCount} व्यापाऱ्यांना ${pay} देणे बाकी आहे. तुम्ही कोणत्याही ग्राहकाचा हिशोब, आजचा गल्ला किंवा जीएसटी विचारू शकता.`,
    gu: `નમસ્તે! હું ${shopName} નો શ્રુતિક AI છું. હાલમાં ${customersCount} ગ્રાહકો પાસેથી ${rec} લેવાના અને ${suppliersCount} વેપારીઓને ${pay} આપવાના છે. તમે કોઈપણ ગ્રાહકનો હિસાબ, આજનો ગલ્લો કે GST પૂછી શકો છો.`,
    bn: `নমস্কার! আমি ${shopName}-এর শ্রুতিক AI। এখন ${customersCount} জন ক্রেতার কাছে ${rec} পাওনা এবং ${suppliersCount} জন মহাজনকে ${pay} দেনা আছে। আপনি যেকোনো ক্রেতার হিসাব, আজকের ক্যাশবাক্স, স্টক বা জিএসটি জিজ্ঞেস করতে পারেন।`,
    te: `నమస్కారం! నేను ${shopName} కోసం శ్రుతిక్ AI ని. ప్రస్తుతం ${customersCount} మంది కస్టమర్ల నుండి ${rec} రావాల్సి ఉంది మరియు ${suppliersCount} మంది సప్లయర్లకు ${pay} ఇవ్వాల్సి ఉంది. కస్టమర్ బాకీ, ఈరోజు గల్లా, స్టాక్ లేదా జీఎస్టీ గురించి అడగవచ్చు.`,
    ta: `வணக்கம்! நான் ${shopName} கடையின் ஸ்ருதிக் AI. தற்போது ${customersCount} வாடிக்கையாளர்களிடம் இருந்து ${rec} வர வேண்டியுள்ளது, ${suppliersCount} வியாபாரிகளுக்கு ${pay} தர வேண்டியுள்ளது. வாடிக்கையாளர் கணக்கு, இன்றைய கல்லா, ஸ்டாக் அல்லது ஜிஎஸ்டி பற்றி கேட்கலாம்.`,
    kn: `ನಮಸ್ಕಾರ! ನಾನು ${shopName} ನ ಶ್ರುತಿಕ್ AI. ಸದ್ಯ ${customersCount} ಗ್ರಾಹಕರಿಂದ ${rec} ಬರಬೇಕಿದೆ ಮತ್ತು ${suppliersCount} ವ್ಯಾಪಾರಿಗಳಿಗೆ ${pay} ಕೊಡಬೇಕಿದೆ. ಗ್ರಾಹಕರ ಲೆಕ್ಕ, ಇಂದಿನ ಗಲ್ಲಾ, ಸ್ಟಾಕ್ ಅಥವಾ ಜಿಎಸ್‌ಟಿ ಬಗ್ಗೆ ಕೇಳಿ.`,
    pa: `ਸਤ ਸ੍ਰੀ ਅਕਾਲ! ਮੈਂ ${shopName} ਦਾ ਸ਼ਰੁਤਿਕ AI ਹਾਂ। ਇਸ ਵੇਲੇ ${customersCount} ਗਾਹਕਾਂ ਤੋਂ ${rec} ਲੈਣੇ ਅਤੇ ${suppliersCount} ਵਪਾਰੀਆਂ ਨੂੰ ${pay} ਦੇਣੇ ਹਨ। ਤੁਸੀਂ ਕਿਸੇ ਵੀ ਗਾਹਕ ਦਾ ਹਿਸਾਬ, ਅੱਜ ਦਾ ਗੱਲਾ, ਸਟਾਕ ਜਾਂ GST ਪੁੱਛ ਸਕਦੇ ਹੋ।`,
    ml: `നമസ്കാരം! ഞാൻ ${shopName}-ന്റെ ശ്രുതിക് AI ആണ്. ഇപ്പോൾ ${customersCount} ഉപഭോക്താക്കളിൽ നിന്ന് ${rec} കിട്ടാനും ${suppliersCount} വിതരണക്കാർക്ക് ${pay} കൊടുക്കാനുമുണ്ട്. ഏത് കണക്കിനെക്കുറിച്ചും ഇന്നത്തെ ഗല്ലയെക്കുറിച്ചും GST-യെക്കുറിച്ചും ചോദിക്കാം.`,
    bho: `प्रणाम! हम ${shopName} के श्रुतिक AI बानी। अभी ${customersCount} ग्राहक से ${rec} लेबे के बा आ ${suppliersCount} व्यापारी के ${pay} देबे के बा। रउआ कवनो ग्राहक के हिसाब, आज के गल्ला, स्टॉक भा GST पूछ सकत बानी।`,
    or: `ନମସ୍କାର! ମୁଁ ${shopName} ର ଶ୍ରୁତିକ AI। ଏବେ ${customersCount} ଜଣ ଗ୍ରାହକଙ୍କଠାରୁ ${rec} ଆଦାୟ ହେବ ଓ ${suppliersCount} ଜଣ ବେପାରୀଙ୍କୁ ${pay} ଦେବାକୁ ଅଛି। ଆପଣ କୌଣସି ଗ୍ରାହକଙ୍କ ହିସାବ, ଆଜିର ଗଲ୍ଲା, ଷ୍ଟକ୍ କିମ୍ବା GST ପଚାରିପାରିବେ।`,
  };
  return map[lang] || map.en;
}

export function runSrutikAI({ query, parsedVoice = null, preferredLang = "en", storeContext = {} }) {
  const q = String(query || "").trim();
  const lang = detectEffectiveLang(q, preferredLang);
  const L = localizedLabels(lang);
  const langMeta = getLanguageMeta(lang);

  const suggestions = langMeta.aiStarterPrompts || [];

  // 0. Strict Business-Only Domain Guard (denies weather, nearby hospital/school, trivia, etc.)
  if (isOffTopicQuery(q)) {
    return {
      model: "Srutik AI",
      language: lang,
      intent: "off_topic",
      offTopic: true,
      answer: getOffTopicDenial(lang),
      highlights: [],
      actions: [],
      suggestions,
    };
  }

  const customers = storeContext.customers || [];
  const entries = storeContext.entries || [];
  const suppliers = storeContext.suppliers || [];
  const catalog = storeContext.catalog || [];
  const subscriptions = storeContext.subscriptions || [];
  const shopName = storeContext.user?.shopName || "Srutik Store";

  const intent = classifyIntent(q, parsedVoice);
  const ml = buildMLOverview({ customers, entries });

  const totalPending = customers.reduce((s, c) => s + Number(c.totalOwed || 0), 0);
  const totalPayable = suppliers.reduce((s, sp) => s + Number(sp.totalPayable || 0), 0);

  const lowerQ = q.toLowerCase();
  const findWordMatch = (items) =>
    items.find((item) => {
      const first = String(item.name || "").trim().toLowerCase().split(/\s+/)[0];
      if (!first || first.length < 2) return false;
      const escaped = first.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp(`(?:^|\\s)${escaped}(?:$|\\s|[.,?!])`, "i").test(lowerQ);
    });
  const matchedCustomer = findWordMatch(customers);
  const matchedSupplier = findWordMatch(suppliers);

  const actions = [];

  // 1. GST Calculator
  if (intent === "gst_calc") {
    const rateMatch =
      q.match(/(\d+(?:\.\d+)?)\s*(?:%|percent|प्रतिशत|टक्के)/iu) ||
      q.match(/(\d+(?:\.\d+)?)\s*%/);
    const rate = rateMatch ? parseFloat(rateMatch[1]) : 18;
    const cleaned = rateMatch ? q.replace(rateMatch[0], " ") : q;
    const nums = cleaned.match(/(\d[\d,]*(?:\.\d+)?)/);
    const base = nums ? parseFloat(nums[1].replace(/,/g, "")) : 1000;
    const gstAmt = Math.round(((base * rate) / 100) * 100) / 100;
    const total = Math.round((base + gstAmt) * 100) / 100;
    const half = Math.round((gstAmt / 2) * 100) / 100;
    const inclusiveBase = Math.round((base / (1 + rate / 100)) * 100) / 100;
    const inclusiveGst = Math.round((base - inclusiveBase) * 100) / 100;

    return {
      model: "Srutik AI",
      language: lang,
      intent,
      isTransactionIntent: false,
      answer: buildAnswerText("gst_calc", lang, { base, rate, total, gstAmt, half, inclusiveBase, inclusiveGst }),
      highlights: [
        { label: L.totalExcl, value: fmt(total) },
        { label: `${L.gstAmt} (${rate}%)`, value: fmt(gstAmt) },
        { label: L.halfSplit, value: `${fmt(half)} + ${fmt(half)}` },
      ],
      actions: [{ label: "Open GST Calculator", href: "/dashboard" }],
      suggestions,
    };
  }

  // 2. Direct customer lookup
  if (matchedCustomer && intent !== "create_entry_help") {
    const mlScore = ml.customerScores.find((s) => s.customerId === String(matchedCustomer._id));
    const owed = Number(matchedCustomer.totalOwed || 0);
    const limit = Number(matchedCustomer.creditLimit || 10000);
    const onTimeProb = mlScore?.onTimeProbability ?? null;
    const bestWindow = mlScore?.bestReminderWindow || "Morning 10–12";
    actions.push({ label: `Open ${matchedCustomer.name}`, href: `/customers/${matchedCustomer._id}` });
    if (matchedCustomer.passbookToken) {
      actions.push({ label: "Share Live Passbook", href: `/passbook/${matchedCustomer.passbookToken}` });
    }
    return {
      model: "Srutik AI",
      language: lang,
      intent: "customer_lookup",
      isTransactionIntent: false,
      answer: buildAnswerText("customer_lookup", lang, { matchedCustomer, owed, limit, onTimeProb: onTimeProb ?? 0, bestWindow }),
      highlights: [
        { label: L.currentDue, value: fmt(owed) },
        { label: L.paymentChance, value: onTimeProb === null ? "0%" : `${onTimeProb}%` },
        { label: L.bestTime, value: bestWindow.split(" ")[0] },
      ],
      actions,
      suggestions,
    };
  }

  // 3. Voice / Quick Entry extraction help
  if (intent === "create_entry_help" && parsedVoice?.amount > 0 && !parsedVoice?.isQuery) {
    const qs = new URLSearchParams({
      name: parsedVoice.customerName || "",
      amount: String(parsedVoice.amount || 0),
      type: parsedVoice.type || "credit",
      transcript: q,
    }).toString();
    return {
      model: "Srutik AI",
      language: lang,
      intent: "create_entry_help",
      isTransactionIntent: true,
      answer: buildAnswerText("create_entry_help", lang, { parsedVoice }),
      highlights: [
        { label: L.party, value: parsedVoice.customerName || "Counter" },
        { label: L.amount, value: fmt(parsedVoice.amount) },
        { label: L.entryType, value: parsedVoice.type === "payment" ? "Payment Received" : parsedVoice.type === "credit" ? "Udhaar Given" : parsedVoice.type.toUpperCase() },
      ],
      actions: [{ label: "Check & Save Entry", href: `/confirm?${qs}` }],
      suggestions,
    };
  }

  // 4. Overdue & Recovery
  if (intent === "overdue_recovery") {
    const topDebtors = [...customers]
      .filter((c) => Number(c.totalOwed || 0) > 0)
      .sort((a, b) => Number(b.totalOwed || 0) - Number(a.totalOwed || 0))
      .slice(0, 3);

    actions.push({ label: "Send Payment Reminders", href: "/reminders" });
    if (topDebtors[0]) actions.push({ label: `Open ${topDebtors[0].name}`, href: `/customers/${topDebtors[0]._id}` });

    return {
      model: "Srutik AI",
      language: lang,
      intent,
      answer: buildAnswerText("overdue_recovery", lang, {
        shopName,
        topDebtors,
        totalPending,
        highRiskCount: ml.portfolioHealth.highRiskCustomers,
      }),
      highlights: [
        { label: L.totalReceivable, value: fmt(totalPending) },
        { label: L.followUps, value: String(ml.portfolioHealth.highRiskCustomers) },
        {
          label: L.avgChance,
          value:
            ml.portfolioHealth.avgRepaymentProbability === null ||
            ml.portfolioHealth.avgRepaymentProbability === undefined
              ? "0%"
              : `${ml.portfolioHealth.avgRepaymentProbability}%`,
        },
      ],
      actions,
      suggestions,
    };
  }

  // 5. Supplier Payable
  if (intent === "supplier_payable") {
    const topSup = [...suppliers]
      .sort((a, b) => Number(b.totalPayable || 0) - Number(a.totalPayable || 0))
      .slice(0, 3);
    actions.push({ label: "Open Suppliers Khata", href: "/suppliers" });

    return {
      model: "Srutik AI",
      language: lang,
      intent,
      answer: buildAnswerText("supplier_payable", lang, {
        matchedSupplier,
        topSup,
        totalPayable,
        suppliersCount: suppliers.length,
      }),
      highlights: [
        { label: L.totalPayable, value: fmt(totalPayable) },
        { label: L.netBalance, value: fmt(totalPending - totalPayable) },
      ],
      actions,
      suggestions,
    };
  }

  // 6. Galla Today & Daily Summary
  if (intent === "galla_today") {
    const todayISO = toISTDateKey(new Date());
    const todayEntries = entries.filter((e) => !e.deletedAt && toISTDateKey(e.createdAt) === todayISO);
    const sum = (fn) => todayEntries.filter(fn).reduce((a, e) => a + Number(e.amount || 0), 0);
    const cashIn = sum((e) => e.type === "payment" && (e.paymentMethod || e.paymentMode || "cash") === "cash") + sum((e) => e.type === "cashbook_in");
    const digitalIn = sum((e) => e.type === "payment" && ((e.paymentMethod || e.paymentMode) === "upi" || (e.paymentMethod || e.paymentMode) === "bank"));
    const exp = sum((e) => e.type === "cashbook_out");
    const udhaar = sum((e) => e.type === "credit");
    const netCash = cashIn - exp;

    actions.push({ label: "Open Daily Cash", href: "/galla" });
    actions.push({ label: "View Bill History", href: "/history" });

    return {
      model: "Srutik AI",
      language: lang,
      intent,
      answer: buildAnswerText("galla_today", lang, { cashIn, digitalIn, exp, udhaar, netCash }),
      highlights: [
        { label: L.cashDrawer, value: fmt(netCash) },
        { label: L.upiBank, value: fmt(digitalIn) },
        { label: L.expenses, value: fmt(exp) },
      ],
      actions,
      suggestions,
    };
  }

  // 7. Weekly Cash Estimate (formerly ML Forecast)
  if (intent === "ml_forecast") {
    actions.push({ label: "Open Shop Report", href: "/insights" });
    return {
      model: "Srutik AI",
      language: lang,
      intent,
      answer: buildAnswerText("ml_forecast", lang, {
        weekInflow: ml.cashflow7d.predictedInflowTotal,
        monthInflow: ml.cashflow30d.predictedInflowTotal,
        alertCount: ml.anomalies.length,
      }),
      highlights: [
        { label: L.weekInflow, value: fmt(ml.cashflow7d.predictedInflowTotal) },
        { label: L.monthInflow, value: fmt(ml.cashflow30d.predictedInflowTotal) },
        { label: L.alerts, value: String(ml.anomalies.length) },
      ],
      actions,
      suggestions,
    };
  }

  // 8. Catalog Stock & Daily Passbooks
  if (intent === "catalog_stock") {
    const lowStock = catalog.filter((i) => Number(i.stockQty || 0) <= Number(i.lowStockThreshold || 5));
    const lowStockText = lowStock.map((i) => `${i.name} (${i.stockQty} ${i.unit})`).join(", ");
    actions.push({ label: "Open Rates & Daily Milk", href: "/catalog" });
    return {
      model: "Srutik AI",
      language: lang,
      intent,
      answer: buildAnswerText("catalog_stock", lang, {
        catalogCount: catalog.length,
        subCount: subscriptions.length,
        lowStockText,
      }),
      highlights: [
        { label: L.items, value: String(catalog.length) },
        { label: L.lowStock, value: String(lowStock.length) },
        { label: L.dailyPlans, value: String(subscriptions.length) },
      ],
      actions,
      suggestions,
    };
  }

  // Default helpful summary
  actions.push(
    { label: "Open Shop Home", href: "/dashboard" },
    { label: "Shop Report", href: "/insights" },
    { label: "Suppliers Khata", href: "/suppliers" }
  );
  return {
    model: "Srutik AI",
    language: lang,
    intent: "general_help",
    answer: buildAnswerText("general_help", lang, {
      shopName,
      customersCount: customers.length,
      suppliersCount: suppliers.length,
      totalPending,
      totalPayable,
    }),
    highlights: [
      { label: L.totalReceivable, value: fmt(totalPending) },
      { label: L.totalPayable, value: fmt(totalPayable) },
      { label: L.weekInflow, value: fmt(ml.cashflow7d.predictedInflowTotal) },
    ],
    actions,
    suggestions,
  };
}

// Backward-compatible alias
export const runSrutikSLM = runSrutikAI;
