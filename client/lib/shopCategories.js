/**
 * shopCategories.js
 *
 * Canonical taxonomy of Indian small-to-medium shopkeeper & local service categories
 * with structured Category -> Subcategory IDs for onboarding, branch management, and
 * future category-aware product recommendations.
 */

export const SHOP_CATEGORY_LABELS = {
  en: {
    categoryLabel: "Shop Category",
    subcategoryLabel: "Subcategory",
    selectCategory: "Select shop category...",
    selectSubcategory: "Select subcategory...",
    searchPh: "Search shop type (e.g. kirana, stationery, medical, xerox)...",
    noMatches: "No matching shop types found.",
    chooseCategoryFirst: "Choose a category first",
  },
  hi: {
    categoryLabel: "दुकान की श्रेणी",
    subcategoryLabel: "उप-श्रेणी",
    selectCategory: "दुकान की श्रेणी चुनें...",
    selectSubcategory: "उप-श्रेणी चुनें...",
    searchPh: "दुकान खोजें (जैसे किराना, स्टेशनरी, मेडिकल, ज़ेरॉक्स)...",
    noMatches: "कोई मिलती-जुलती दुकान नहीं मिली।",
    chooseCategoryFirst: "पहले श्रेणी चुनें",
  },
  mr: {
    categoryLabel: "दुकानाचा प्रकार (श्रेणी)",
    subcategoryLabel: "उप-श्रेणी",
    selectCategory: "दुकानाची श्रेणी निवडा...",
    selectSubcategory: "उप-श्रेणी निवडा...",
    searchPh: "दुकान शोधा (उदा. किराणा, स्टेशनरी, मेडिकल)...",
    noMatches: "जुळणारे दुकान प्रकार सापडले नाहीत.",
    chooseCategoryFirst: "आधी श्रेणी निवडा",
  },
  gu: {
    categoryLabel: "દુકાનની શ્રેણી",
    subcategoryLabel: "પેટા-શ્રેણી",
    selectCategory: "દુકાનની શ્રેણી પસંદ કરો...",
    selectSubcategory: "પેટા-શ્રેણી પસંદ કરો...",
    searchPh: "દુકાન શોધો (દા.ત. કિરાણા, સ્ટેશનરી, મેડિકલ)...",
    noMatches: "કોઈ મેળ ખાતી દુકાન મળી નથી.",
    chooseCategoryFirst: "પહેલા શ્રેણી પસંદ કરો",
  },
  bn: {
    categoryLabel: "দোকানের বিভাগ",
    subcategoryLabel: "উপ-বিভাগ",
    selectCategory: "দোকানের বিভাগ নির্বাচন করুন...",
    selectSubcategory: "উপ-বিভাগ নির্বাচন করুন...",
    searchPh: "দোকান খুঁজুন (যেমন মুদি, স্টেশনারি, মেডিকেল)...",
    noMatches: "কোনো মিল পাওয়া যায়নি।",
    chooseCategoryFirst: "প্রথমে বিভাগ নির্বাচন করুন",
  },
  te: {
    categoryLabel: "దుకాణం వర్గం",
    subcategoryLabel: "ఉప-వర్గం",
    selectCategory: "దుకాణం వర్గం ఎంచుకోండి...",
    selectSubcategory: "ఉప-వర్గం ఎంచుకోండి...",
    searchPh: "దుకాణం వెతకండి (ఉదా. కిరాణా, స్టేషనరీ, మెడికల్)...",
    noMatches: "సరిపోయే దుకాణం రకాలు లేవు.",
    chooseCategoryFirst: "ముందుగా వర్గం ఎంచుకోండి",
  },
  ta: {
    categoryLabel: "கடை வகை",
    subcategoryLabel: "துணை வகை",
    selectCategory: "கடை வகையைத் தேர்ந்தெடுக்கவும்...",
    selectSubcategory: "துணை வகையைத் தேர்ந்தெடுக்கவும்...",
    searchPh: "கடையை தேடவும் (எ.கா. மளிகை, ஸ்டேஷனரி, மெடிக்கல்)...",
    noMatches: "பொருந்தும் கடை வகை இல்லை.",
    chooseCategoryFirst: "முதலில் வகையைத் தேர்ந்தெடுக்கவும்",
  },
  kn: {
    categoryLabel: "ಅಂಗಡಿ ವಿಭಾಗ",
    subcategoryLabel: "ಉಪ-ವಿಭಾಗ",
    selectCategory: "ಅಂಗಡಿ ವಿಭಾಗವನ್ನು ಆಯ್ಕೆಮಾಡಿ...",
    selectSubcategory: "ಉಪ-ವಿಭಾಗವನ್ನು ಆಯ್ಕೆಮಾಡಿ...",
    searchPh: "ಅಂಗಡಿ ಹುಡುಕಿ (ಉದಾ. ಕಿರಾಣಿ, ಸ್ಟೇಷನರಿ, ಮೆಡಿಕಲ್)...",
    noMatches: "ಹೊಂದಾಣಿಕೆಯ ಅಂಗಡಿ ಪ್ರಕಾರಗಳಿಲ್ಲ.",
    chooseCategoryFirst: "ಮೊದಲು ವಿಭಾಗವನ್ನು ಆಯ್ಕೆಮಾಡಿ",
  },
  pa: {
    categoryLabel: "ਦੁਕਾਨ ਦੀ ਸ਼੍ਰੇਣੀ",
    subcategoryLabel: "ਉਪ-ਸ਼੍ਰੇਣੀ",
    selectCategory: "ਦੁਕਾਨ ਦੀ ਸ਼੍ਰੇਣੀ ਚੁਣੋ...",
    selectSubcategory: "ਉਪ-ਸ਼੍ਰੇਣੀ ਚੁਣੋ...",
    searchPh: "ਦੁਕਾਨ ਖੋਜੋ (ਜਿਵੇਂ ਕਿਰਾਨਾ, ਸਟੇਸ਼ਨਰੀ, ਮੈਡੀਕਲ)...",
    noMatches: "ਕੋਈ ਮਿਲਦੀ ਦੁਕਾਨ ਨਹੀਂ ਮਿਲੀ।",
    chooseCategoryFirst: "ਪਹਿਲਾਂ ਸ਼੍ਰੇਣੀ ਚੁਣੋ",
  },
  ml: {
    categoryLabel: "കട വിഭാഗം",
    subcategoryLabel: "ഉപവിഭാഗം",
    selectCategory: "കട വിഭാഗം തിരഞ്ഞെടുക്കുക...",
    selectSubcategory: "ഉപവിഭാഗം തിരഞ്ഞെടുക്കുക...",
    searchPh: "കട തിരയുക (ഉദാ. പലചരക്ക്, സ്റ്റേഷനറി, മെഡിക്കൽ)...",
    noMatches: "പൊരുത്തപ്പെടുന്ന കട തരങ്ങൾ ഇല്ല.",
    chooseCategoryFirst: "ആദ്യം വിഭാഗം തിരഞ്ഞെടുക്കുക",
  },
  bho: {
    categoryLabel: "दोकान के श्रेणी",
    subcategoryLabel: "उप-श्रेणी",
    selectCategory: "दोकान के श्रेणी चुनीं...",
    selectSubcategory: "उप-श्रेणी चुनीं...",
    searchPh: "दोकान खोजीं (जइसे किराना, स्टेशनरी, मेडिकल)...",
    noMatches: "कवनो मिलत-जुलत दोकान ना मिलल।",
    chooseCategoryFirst: "पहिले श्रेणी चुनीं",
  },
  or: {
    categoryLabel: "ଦୋକାନ ବର୍ଗ",
    subcategoryLabel: "ଉପ-ବର୍ଗ",
    selectCategory: "ଦୋକାନ ବର୍ଗ ବାଛନ୍ତୁ...",
    selectSubcategory: "ଉପ-ବର୍ଗ ବାଛନ୍ତୁ...",
    searchPh: "ଦୋକାନ ଖୋଜନ୍ତୁ (ଯେପରି କିରାନା, ଷ୍ଟେସନାରୀ, ମେଡିକାଲ)...",
    noMatches: "କୌଣସି ମେଳ ଖାଉଥିବା ଦୋକାନ ମିଳିଲା ନାହିଁ।",
    chooseCategoryFirst: "ପ୍ରଥମେ ବର୍ଗ ବାଛନ୍ତୁ",
  },
};

export const SHOP_CATEGORIES = [
  {
    id: "grocery_food",
    legacyType: "Kirana",
    labels: {
      en: "Grocery, Food & Daily Essentials",
      hi: "किराना, खाद्य और रोज़मर्रा का सामान",
      mr: "किराणा आणि दैनंदिन वस्तू",
      gu: "કિરાણા અને રોજિંદી વસ્તુઓ",
      bn: "মুদি ও নিত্যপ্রয়োজনীয় পণ্য",
      te: "కిరాణా మరియు నిత్యావసరాలు",
      ta: "மளிகை மற்றும் அத்தியாவசியப் பொருட்கள்",
      kn: "ಕಿರಾಣಿ ಮತ್ತು ದೈನಂದಿನ ವಸ್ತುಗಳು",
      pa: "ਕਿਰਾਨਾ ਅਤੇ ਰੋਜ਼ਾਨਾ ਸਮਾਨ",
      ml: "പലചരക്ക്, ദൈനംദിന ആവശ്യങ്ങൾ",
      bho: "किराना आ रोजमर्रा के सामान",
      or: "କିରାନା ଓ ଦୈନନ୍ଦିନ ସାମଗ୍ରୀ",
    },
    subcategories: [
      { id: "kirana", label: "Kirana / General Store", hi: "किराना / जनरल स्टोर", keywords: "grocery ration provision dukan rashan fmcg" },
      { id: "mini_mart", label: "Supermarket / Mini-Mart", hi: "सुपरमार्केट / मिनी-मार्ट", keywords: "departmental store mart" },
      { id: "dairy", label: "Dairy & Milk Booth", hi: "डेयरी / दूध बूथ", keywords: "milk paneer curd ghee doodh", legacyType: "Dairy" },
      { id: "fruits_veg", label: "Fruits & Vegetables", hi: "फल और सब्ज़ी दुकान", keywords: "sabzi phal green grocer mandi" },
      { id: "bakery_sweets", label: "Bakery, Confectionery & Sweets", hi: "बेकरी और मिठाई दुकान", keywords: "mithai cake biscuit bread namkeen" },
      { id: "spices_chakki", label: "Dry Fruits, Spices & Flour Mill", hi: "ड्राई फ्रूट, मसाला और आटा चक्की", keywords: "masala atta chakki flour nuts" },
      { id: "organic_health", label: "Organic & Health Food Store", hi: "ऑर्गेनिक / हेल्थ फूड", keywords: "millet natural health" },
      { id: "meat_fish", label: "Meat, Poultry & Fish Shop", hi: "मीट, चिकन और मछली दुकान", keywords: "chicken mutton egg fish" },
    ],
  },
  {
    id: "food_services",
    legacyType: "Tea / Hotel",
    labels: {
      en: "Food & Beverage Services",
      hi: "चाय, नाश्ता और होटल सेवा",
      mr: "चहा, नाश्ता आणि हॉटेल सेवा",
      gu: "ચા, નાસ્તો અને હોટેલ સેવા",
      bn: "চা, খাবার ও হোটেল সেবা",
      te: "టీ, ఆహారం మరియు హోటల్ సేవలు",
      ta: "தேநீர், உணவு மற்றும் உணவகங்கள்",
      kn: "ಟೀ, ಆಹಾರ ಮತ್ತು ಹೋಟೆಲ್ ಸೇವೆ",
      pa: "ਚਾਹ, ਖਾਣਾ ਅਤੇ ਹੋਟਲ ਸੇਵਾ",
      ml: "ചായ, ഭക്ഷണം, ഹോട്ടൽ സേവനങ്ങൾ",
      bho: "चाय, नाश्ता आ होटल सेवा",
      or: "ଚା, ଖାଦ୍ୟ ଓ ହୋଟେଲ ସେବା",
    },
    subcategories: [
      { id: "tea_stall", label: "Tea Stall, Juice & Snacks", hi: "चाय, जूस और नाश्ता", keywords: "chai tapri samosa juice coffee snacks", legacyType: "Tea / Hotel" },
      { id: "restaurant_dhaba", label: "Restaurant, Dhaba & Fast Food", hi: "रेस्टोरेंट, ढाबा और फास्ट फूड", keywords: "hotel eatery bhojnalaya tiffin cafe", legacyType: "Tea / Hotel" },
      { id: "tiffin_catering", label: "Tiffin / Mess & Catering", hi: "टिफिन / मेस और कैटरिंग", keywords: "dabba meal catering" },
      { id: "water_beverage", label: "Water Can & Cold Drink Supplier", hi: "पानी जार और कोल्ड ड्रिंक सप्लाई", keywords: "ro water jar bottle cold drink soda" },
    ],
  },
  {
    id: "medical_health",
    legacyType: "Medical",
    labels: {
      en: "Medical & Healthcare",
      hi: "मेडिकल और स्वास्थ्य सेवा",
      mr: "मेडिकल आणि आरोग्य सेवा",
      gu: "મેડિકલ અને આરોગ્ય સેવા",
      bn: "মেডিকেল ও স্বাস্থ্যসেবা",
      te: "మెడికల్ మరియు ఆరోగ్య సేవలు",
      ta: "மருத்துவம் மற்றும் சுகாதாரம்",
      kn: "ಮೆಡಿಕಲ್ ಮತ್ತು ಆರೋಗ್ಯ ಸೇವೆ",
      pa: "ਮੈਡੀਕਲ ਅਤੇ ਸਿਹਤ ਸੇਵਾ",
      ml: "മെഡിക്കൽ, ആരോഗ്യ സേവനങ്ങൾ",
      bho: "मेडिकल आ स्वास्थ्य सेवा",
      or: "ମେଡିକାଲ ଓ ସ୍ୱାସ୍ଥ୍ୟ ସେବା",
    },
    subcategories: [
      { id: "pharmacy", label: "Medical Store / Pharmacy / Chemist", hi: "मेडिकल स्टोर / दवा दुकान", keywords: "medicine dawai chemist drug store", legacyType: "Medical" },
      { id: "ayurvedic_herbal", label: "Ayurvedic, Homeopathic & Herbal", hi: "आयुर्वेदिक और होम्योपैथिक", keywords: "patanjali herbal wellness" },
      { id: "surgical_equip", label: "Surgical & Medical Equipment", hi: "सर्जिकल और मेडिकल उपकरण", keywords: "wheelchair bp monitor surgical" },
      { id: "optical", label: "Optical & Spectacles Shop", hi: "ऑप्टिकल / चश्मा दुकान", keywords: "chashma glasses lens eye" },
      { id: "clinic_lab", label: "Small Clinic / Pathology / Dental", hi: "क्लिनिक / लैब / डेंटल", keywords: "doctor pathology lab diagnostic" },
    ],
  },
  {
    id: "stationery_print",
    legacyType: "Stationery",
    labels: {
      en: "Stationery, Books & Digital Services",
      hi: "स्टेशनरी, किताबें और डिजिटल सेवा",
      mr: "स्टेशनरी, पुस्तके आणि डिजिटल सेवा",
      gu: "સ્ટેશનરી, પુસ્તકો અને ડિજિટલ સેવા",
      bn: "স্টেশনারি, বই ও ডিজিটাল সেবা",
      te: "స్టేషనరీ, పుస్తకాలు మరియు డిజిటల్ సేవలు",
      ta: "ஸ்டேஷனரி, புத்தகங்கள் & டிஜிட்டல்",
      kn: "ಸ್ಟೇಷನರಿ, ಪುಸ್ತಕಗಳು ಮತ್ತು ಡಿಜಿಟಲ್ ಸೇವೆ",
      pa: "ਸਟੇਸ਼ਨਰੀ, ਕਿਤਾਬਾਂ ਅਤੇ ਡਿਜੀਟਲ ਸੇਵਾ",
      ml: "സ്റ്റേഷനറി, പുസ്തകങ്ങൾ, ഡിജിറ്റൽ",
      bho: "स्टेशनरी, किताब आ डिजिटल सेवा",
      or: "ଷ୍ଟେସନାରୀ, ବହି ଓ ଡିଜିଟାଲ ସେବା",
    },
    subcategories: [
      { id: "stationery_art", label: "Stationery & Art Supplies", hi: "स्टेशनरी और आर्ट सामान", keywords: "stationary pen copy notebook school craft" },
      { id: "bookstore", label: "Bookstore & Textbooks", hi: "किताबों की दुकान", keywords: "books novel guide academic exam" },
      { id: "office_supplies", label: "Office Supplies & Consumables", hi: "ऑफिस सप्लाई और पेपर", keywords: "paper cartridge toner register file" },
      { id: "xerox_print", label: "Xerox, Print & Cyber Cafe", hi: "ज़ेरॉक्स, प्रिंट और साइबर कैफे", keywords: "photocopy lamination scan print cafe" },
      { id: "csc_fintech", label: "CSC / Online Form & Money Transfer", hi: "सीएससी / ऑनलाइन फॉर्म और मनी ट्रांसफर", keywords: "csc dmt aeps recharge online center" },
    ],
  },
  {
    id: "hardware_build",
    legacyType: "Hardware",
    labels: {
      en: "Hardware, Electricals & Building",
      hi: "हार्डवेयर, इलेक्ट्रिकल और बिल्डिंग मटेरियल",
      mr: "हार्डवेअर, इलेक्ट्रिकल आणि बांधकाम साहित्य",
      gu: "હાર્ડવેર, ઇલેક્ટ્રિકલ અને બિલ્ડિંગ મટિરિયલ",
      bn: "হার্ডওয়্যার, ইলেকট্রিক্যাল ও নির্মাণ সামগ্রী",
      te: "హార్డ్‌వేర్, ఎలక్ట్రికల్ మరియు నిర్మాణ సామగ్రి",
      ta: "ஹார்ட்வேர், எலக்ட்ரிக்கல் & கட்டுமானம்",
      kn: "ಹಾರ್ಡ್‌ವೇರ್, ಎಲೆಕ್ಟ್ರಿಕಲ್ ಮತ್ತು ಕಟ್ಟಡ ಸಾಮಗ್ರಿ",
      pa: "ਹਾਰਡਵੇਅਰ, ਇਲੈਕਟ੍ਰੀਕਲ ਅਤੇ ਬਿਲਡਿੰਗ ਸਮਾਨ",
      ml: "ഹാർഡ്‌വെയർ, ഇലക്ട്രിക്കൽ, നിർമ്മാണം",
      bho: "हार्डवेयर, इलेक्ट्रिकल आ बिल्डिंग सामान",
      or: "ହାର୍ଡୱେୟାର, ଇଲେକ୍ଟ୍ରିକାଲ ଓ ନିର୍ମାଣ ସାମଗ୍ରୀ",
    },
    subcategories: [
      { id: "hardware_plumbing", label: "Hardware, Sanitaryware & Plumbing", hi: "हार्डवेयर, सेनेटरी और प्लंबिंग", keywords: "pipe tap fittings lock tools sanitary" },
      { id: "electricals", label: "Electrical Goods & Lighting", hi: "इलेक्ट्रिकल सामान और लाइटिंग", keywords: "wire switch mcb fan led bulb" },
      { id: "paints", label: "Paints, Primer & Waterproofing", hi: "पेंट और वॉटरप्रूफिंग", keywords: "paint brush thinner asian paints" },
      { id: "timber_plywood", label: "Timber, Plywood & Laminates", hi: "लकड़ी, प्लाईवुड और सनमाइका", keywords: "wood plywood sunmica laminate" },
      { id: "tiles_cement", label: "Tiles, Marble, Cement & Sand", hi: "टाइल्स, मार्बल, सीमेंट और रेत", keywords: "cement sariya brick sand granite tile" },
      { id: "glass_aluminium", label: "Glass & Aluminium Fabrication", hi: "ग्लास और एल्यूमिनियम वर्क", keywords: "mirror window fabrication steel" },
    ],
  },
  {
    id: "apparel_fashion",
    legacyType: "Garments",
    labels: {
      en: "Clothing, Textiles & Footwear",
      hi: "कपड़े, वस्त्र और जूते-चप्पल",
      mr: "कपडे, कापड आणि चप्पल",
      gu: "કપડાં, કાપડ અને ચપ્પલ",
      bn: "পোশাক, বস্ত্র ও জুতা",
      te: "బట్టలు, వస్త్రాలు మరియు పాదరక్షలు",
      ta: "ஆடைகள், ஜவுளி மற்றும் காலணிகள்",
      kn: "ಬಟ್ಟೆ, ಜವಳಿ ಮತ್ತು ಪಾದರಕ್ಷೆಗಳು",
      pa: "ਕੱਪੜੇ ਅਤੇ ਜੁੱਤੇ",
      ml: "വസ്ത്രം, തുണി, പാദരക്ഷകൾ",
      bho: "कपड़ा आ जूता-चप्पल",
      or: "ପୋଷାକ, ବସ୍ତ୍ର ଓ ଜୋତା",
    },
    subcategories: [
      { id: "readymade_garments", label: "Garments / Readymade Clothing", hi: "रेडीमेड कपड़े की दुकान", keywords: "kapda shirt jeans kids wear clothes", legacyType: "Garments" },
      { id: "saree_boutique", label: "Saree, Ethnic Wear & Boutique", hi: "साड़ी और बुटीक", keywords: "saree suit lehenga kurti boutique" },
      { id: "innerwear_hosiery", label: "Innerwear & Hosiery", hi: "होज़री और इनरवियर", keywords: "hosiery socks underwear" },
      { id: "footwear", label: "Footwear (Shoes & Chappal)", hi: "जूते और चप्पल दुकान", keywords: "joota chappal shoes sandal" },
      { id: "fabric_tailoring", label: "Fabric / Cloth & Tailoring", hi: "कपड़ा कट-पीस और टेलरिंग", keywords: "tailor darzi stitching fabric cloth" },
      { id: "bags_luggage", label: "Bags, Luggage & Accessories", hi: "बैग और लगेज दुकान", keywords: "bag purse suitcase belt wallet" },
    ],
  },
  {
    id: "electronics_mobile",
    legacyType: "Electronics",
    labels: {
      en: "Electronics, Mobile & Repairs",
      hi: "मोबाइल, इलेक्ट्रॉनिक्स और रिपेयर",
      mr: "मोबाईल, इलेक्ट्रॉनिक्स आणि दुरुस्ती",
      gu: "મોબાઇલ, ઇલેક્ટ્રોનિક્સ અને રિપેર",
      bn: "মোবাইল, ইলেকট্রনিক্স ও মেরামত",
      te: "మొబైల్, ఎలక్ట్రానిక్స్ మరియు రిపేర్",
      ta: "மொபைல், எலக்ட்ரானிக்ஸ் & பழுதுபார்ப்பு",
      kn: "ಮೊಬೈಲ್, ಎಲೆಕ್ಟ್ರಾನಿಕ್ಸ್ ಮತ್ತು ರಿಪೇರಿ",
      pa: "ਮੋਬਾਈਲ, ਇਲੈਕਟ੍ਰਾਨਿਕਸ ਅਤੇ ਮੁਰੰਮਤ",
      ml: "മൊബൈൽ, ഇലക്ട്രോണിക്സ്, റിപ്പയർ",
      bho: "मोबाइल, इलेक्ट्रॉनिक्स आ रिपेयर",
      or: "ମୋବାଇଲ, ଇଲେକ୍ଟ୍ରୋନିକ୍ସ ଓ ମରାମତି",
    },
    subcategories: [
      { id: "mobile_accessories", label: "Mobile Phone, Recharge & Accessories", hi: "मोबाइल, रिचार्ज और एक्सेसरीज़", keywords: "smartphone charger cover tempered glass sim" },
      { id: "mobile_laptop_repair", label: "Mobile / Laptop Repair Shop", hi: "मोबाइल / लैपटॉप रिपेयर", keywords: "screen battery repair service" },
      { id: "home_appliances", label: "Home Appliances (TV, Fridge, Mixer)", hi: "घरेलू उपकरण (टीवी, फ्रिज, मिक्सी)", keywords: "tv fridge cooler washing machine mixer" },
      { id: "computer_cctv", label: "Computer, CCTV & IT Hardware", hi: "कंप्यूटर, सीसीटीवी और आईटी", keywords: "laptop printer cctv camera networking" },
      { id: "appliance_service", label: "Electrician / AC / Fridge / RO Service", hi: "इलेक्ट्रीशियन / एसी / आरओ सर्विस", keywords: "ac ro water purifier technician" },
    ],
  },
  {
    id: "home_lifestyle",
    legacyType: "Home & Lifestyle",
    labels: {
      en: "Home Utility, Gifts & Jewellery",
      hi: "बर्तन, फर्नीचर, गिफ्ट और ज्वैलरी",
      mr: "भांडी, फर्निचर, गिफ्ट आणि दागिने",
      gu: "વાસણ, ફર્નિચર, ગિફ્ટ અને જ્વેલરી",
      bn: "বাসন, আসবাব, গিফট ও গহনা",
      te: "పాత్రలు, ఫర్నిచర్, గిఫ్ట్ మరియు జ్యువెలరీ",
      ta: "பாத்திரம், தளபாடம், பரிசு & நகை",
      kn: "ಪಾತ್ರೆ, ಪೀಠೋಪಕರಣ, ಗಿಫ್ಟ್ ಮತ್ತು ಆಭರಣ",
      pa: "ਬਰਤਨ, ਫਰਨੀਚਰ, ਗਿਫਟ ਅਤੇ ਗਹਿਣੇ",
      ml: "പാത്രങ്ങൾ, ഫർണിച്ചർ, ഗിഫ്റ്റ്, ആഭരണം",
      bho: "बरतन, फर्नीचर, गिफ्ट आ गहना",
      or: "ବାସନ, ଫର୍ନିଚର, ଉପହାର ଓ ଗହଣା",
    },
    subcategories: [
      { id: "utensils_bartan", label: "Utensils & Kitchenware", hi: "बर्तन और किचन का सामान", keywords: "bartan steel copper brass cookware" },
      { id: "crockery_plastic", label: "Crockery & Plastic Goods", hi: "क्रॉकरी और प्लास्टिक सामान", keywords: "bucket bottle container dinner set" },
      { id: "furniture_furnishing", label: "Furniture, Mattress & Home Furnishings", hi: "फर्नीचर, गद्दे और पर्दे", keywords: "bed sofa mattress curtain bedsheet carpet" },
      { id: "gift_cosmetics", label: "Gifts, Toys, Cosmetics & Bangles", hi: "गिफ्ट, खिलौने, कॉस्मेटिक्स और चूड़ी", keywords: "toy beauty lipstick chudi novelty bangle" },
      { id: "jewellery", label: "Jewellery & Imitation Jewellery", hi: "ज्वैलरी और आर्टिफिशियल गहने", keywords: "gold silver sarafa imitation ornament" },
      { id: "watch_repair", label: "Watch Sales & Repair", hi: "घड़ी दुकान और रिपेयर", keywords: "watch clock ghadi battery" },
    ],
  },
  {
    id: "personal_services",
    legacyType: "Services",
    labels: {
      en: "Personal Care & Local Services",
      hi: "सैलून, लॉन्ड्री और स्थानीय सेवाएं",
      mr: "सलून, लॉन्ड्री आणि स्थानिक सेवा",
      gu: "સલૂન, લોન્ડ્રી અને સ્થાનિક સેવાઓ",
      bn: "সেলুন, লন্ড্রি ও স্থানীয় সেবা",
      te: "సెలూన్, లాండ్రీ మరియు స్థానిక సేవలు",
      ta: "சலூன், சலவை & உள்ளூர் சேவைகள்",
      kn: "ಸಲೂನ್, ಲಾಂಡ್ರಿ ಮತ್ತು ಸ್ಥಳೀಯ ಸೇವೆ",
      pa: "ਸੈਲੂਨ, ਲਾਂਡਰੀ ਅਤੇ ਸਥਾਨਕ ਸੇਵਾਵਾਂ",
      ml: "സലൂൺ, ലോൺഡ്രി, പ്രാദേശിക സേവനങ്ങൾ",
      bho: "सैलून, लॉन्ड्री आ स्थानीय सेवा",
      or: "ସେଲୁନ, ଲଣ୍ଡ୍ରି ଓ ସ୍ଥାନୀୟ ସେବା",
    },
    subcategories: [
      { id: "salon_parlour", label: "Salon, Barber & Beauty Parlour", hi: "सैलून और ब्यूटी पार्लर", keywords: "haircut barber parlour makeup spa" },
      { id: "laundry_dryclean", label: "Laundry, Ironing & Dry Cleaner", hi: "लॉन्ड्री, प्रेस और ड्राई क्लीनर", keywords: "dhobi press iron wash dry clean" },
      { id: "gym_fitness", label: "Gym, Fitness & Yoga Studio", hi: "जिम, फिटनेस और योग", keywords: "gym workout yoga health club" },
      { id: "coaching_tuition", label: "Coaching / Tuition Center", hi: "कोचिंग / ट्यूशन सेंटर", keywords: "classes tuition academy school" },
      { id: "photo_studio", label: "Photo Studio / Photographer", hi: "फोटो स्टूडियो / फोटोग्राफी", keywords: "camera passport photo wedding" },
    ],
  },
  {
    id: "auto_b2b",
    legacyType: "Auto / Wholesale",
    labels: {
      en: "Auto, Transport & Wholesale",
      hi: "ऑटो, ट्रांसपोर्ट और होलसेल / एजेंसी",
      mr: "ऑटो, वाहतूक आणि घाऊक व्यापार",
      gu: "ઓટો, ટ્રાન્સપોર્ટ અને હોલસેલ",
      bn: "অটো, পরিবহন ও পাইকারি",
      te: "ఆటో, ట్రాన్స్‌పోర్ట్ మరియు హోల్‌సేల్",
      ta: "ஆட்டோ, போக்குவரத்து & மொத்த வியாபாரம்",
      kn: "ಆಟೋ, ಸಾರಿಗೆ ಮತ್ತು ಹೋಲ್‌ಸೇಲ್",
      pa: "ਆਟੋ, ਟਰਾਂਸਪੋਰਟ ਅਤੇ ਹੋਲਸੇਲ",
      ml: "ഓട്ടോ, ഗതാഗതം, മൊത്തക്കച്ചവടം",
      bho: "ऑटो, ट्रांसपोर्ट आ थोक व्यापार",
      or: "ଅଟୋ, ପରିବହନ ଓ ପାଇକାରୀ",
    },
    subcategories: [
      { id: "auto_parts", label: "Auto Spare Parts & Engine Oil", hi: "ऑटो स्पेयर पार्ट्स और ऑयल", keywords: "bike car spare part oil mobil brake" },
      { id: "mechanic_tyre", label: "Mechanic, Garage, Tyre & Puncture", hi: "मैकेनिक, गैराज, टायर और पंचर", keywords: "garage service tyre tube puncture" },
      { id: "bicycle_shop", label: "Bicycle Sales & Repair", hi: "साइकिल दुकान और रिपेयर", keywords: "cycle bicycle repair" },
      { id: "auto_accessories", label: "Auto Accessories, Helmet & Battery", hi: "हेलमेट, बैटरी और ऑटो एक्सेसरीज़", keywords: "helmet battery inverter seat cover" },
      { id: "wholesale_distributor", label: "Wholesale / Distributor / Agency", hi: "होलसेल / डिस्ट्रीब्यूटर / एजेंसी", keywords: "stockist trader b2b thok agency" },
      { id: "transport_courier", label: "Transport / Tempo / Courier", hi: "ट्रांसपोर्ट / टेम्पो / कूरियर", keywords: "logistics tempo pickup courier parcel" },
    ],
  },
  {
    id: "specialty_rural",
    legacyType: "Other",
    labels: {
      en: "Specialty, Rural & Other",
      hi: "कृषि, विशेष और अन्य दुकानें",
      mr: "कृषी, विशेष आणि इतर दुकाने",
      gu: "કૃષિ, ખાસ અને અન્ય દુકાનો",
      bn: "কৃষি, বিশেষ ও অন্যান্য",
      te: "వ్యవసాయం, ప్రత్యేక మరియు ఇతరాలు",
      ta: "விவசாயம், சிறப்பு & மற்றவை",
      kn: "ಕೃಷಿ, ವಿಶೇಷ ಮತ್ತು ಇತರೆ",
      pa: "ਖੇਤੀਬਾੜੀ, ਖਾਸ ਅਤੇ ਹੋਰ",
      ml: "കൃഷി, പ്രത്യേക കടകൾ, മറ്റുള്ളവ",
      bho: "खेती, खास आ अउरी दोकान",
      or: "କୃଷି, ବିଶେଷ ଓ ଅନ୍ୟାନ୍ୟ",
    },
    subcategories: [
      { id: "agri_inputs", label: "Agri-Inputs (Seeds, Fertilizers)", hi: "बीज, खाद और कीटनाशक", keywords: "beej khad pesticide fertilizer farm krishi" },
      { id: "animal_feed_vet", label: "Animal Feed & Veterinary Store", hi: "पशु आहार और वेटरनरी", keywords: "cattle feed chara poultry vet" },
      { id: "pet_supplies", label: "Pet Food & Supplies", hi: "पेट फूड और सामान", keywords: "dog cat pet food" },
      { id: "pooja_flowers", label: "Pooja Samagri & Flower Shop", hi: "पूजा सामग्री और फूल दुकान", keywords: "agarbatti dhoop flower phool mala mandir" },
      { id: "paan_cold_drink", label: "Paan, Soft Drink & Confectionery", hi: "पान और कोल्ड ड्रिंक दुकान", keywords: "pan bidi cigarette cold drink gutka" },
      { id: "gas_agency", label: "Gas Agency & Stove Repair", hi: "गैस एजेंसी और चूल्हा रिपेयर", keywords: "lpg cylinder chulha gas stove" },
      { id: "sports_goods", label: "Sports Goods Shop", hi: "खेल सामग्री दुकान", keywords: "cricket bat football sports jersey" },
      { id: "nursery_garden", label: "Plant Nursery & Gardening", hi: "पौधा नर्सरी और बागवानी", keywords: "plant seed pot nursery garden" },
      { id: "scrap_recycling", label: "Scrap Dealer / Recycling", hi: "कबाड़ी / रीसाइक्लिंग", keywords: "kabadi scrap raddi iron plastic" },
      { id: "other", label: "Other Shop / Service", hi: "अन्य दुकान / सेवा", keywords: "other misc general", legacyType: "Other" },
    ],
  },
];

const LEGACY_MAP = {
  kirana: { category: "grocery_food", subcategory: "kirana" },
  medical: { category: "medical_health", subcategory: "pharmacy" },
  "tea / hotel": { category: "food_services", subcategory: "tea_stall" },
  tea: { category: "food_services", subcategory: "tea_stall" },
  hotel: { category: "food_services", subcategory: "restaurant_dhaba" },
  garments: { category: "apparel_fashion", subcategory: "readymade_garments" },
  dairy: { category: "grocery_food", subcategory: "dairy" },
  stationery: { category: "stationery_print", subcategory: "stationery_art" },
  stationary: { category: "stationery_print", subcategory: "stationery_art" },
  hardware: { category: "hardware_build", subcategory: "hardware_plumbing" },
  electronics: { category: "electronics_mobile", subcategory: "mobile_accessories" },
  services: { category: "personal_services", subcategory: "salon_parlour" },
  "auto / wholesale": { category: "auto_b2b", subcategory: "wholesale_distributor" },
  other: { category: "specialty_rural", subcategory: "other" },
};

export function getShopCategoryCopy(lang = "en") {
  return SHOP_CATEGORY_LABELS[lang] || SHOP_CATEGORY_LABELS.en;
}

export function getCategoryById(categoryId) {
  if (!categoryId) return null;
  return SHOP_CATEGORIES.find((c) => c.id === categoryId) || null;
}

export function getSubcategoryById(categoryId, subcategoryId) {
  const cat = getCategoryById(categoryId);
  if (!cat || !subcategoryId) return null;
  return cat.subcategories.find((s) => s.id === subcategoryId) || null;
}

export function getCategoryLabel(category, lang = "en") {
  if (!category) return "";
  return category.labels?.[lang] || category.labels?.en || category.id;
}

export function getSubcategoryLabel(sub, lang = "en") {
  if (!sub) return "";
  if ((lang === "hi" || lang === "bho") && sub.hi) return sub.hi;
  return sub.label;
}

export function getLegacyBusinessType(categoryId, subcategoryId) {
  const sub = getSubcategoryById(categoryId, subcategoryId);
  if (sub?.legacyType) return sub.legacyType;
  if (sub?.label) return sub.label.slice(0, 60);
  const cat = getCategoryById(categoryId);
  return cat?.legacyType || "Other";
}

export function resolveInitialCategory(record) {
  const catId = record?.businessCategory;
  const subId = record?.businessSubcategory;
  if (catId && getCategoryById(catId)) {
    const validSub = subId && getSubcategoryById(catId, subId) ? subId : "";
    return { category: catId, subcategory: validSub };
  }
  const legacyKey = String(record?.businessType || "").trim().toLowerCase();
  if (legacyKey && LEGACY_MAP[legacyKey]) {
    return { ...LEGACY_MAP[legacyKey] };
  }
  return { category: "", subcategory: "" };
}

export function formatShopCategoryLabel(categoryId, subcategoryId, legacyBusinessType = "", lang = "en") {
  const cat = getCategoryById(categoryId);
  const sub = getSubcategoryById(categoryId, subcategoryId);
  if (cat && sub) {
    return `${getCategoryLabel(cat, lang)} › ${getSubcategoryLabel(sub, lang)}`;
  }
  if (cat) {
    return getCategoryLabel(cat, lang);
  }
  if (legacyBusinessType) {
    const resolved = resolveInitialCategory({ businessType: legacyBusinessType });
    if (resolved.category) {
      const rCat = getCategoryById(resolved.category);
      const rSub = getSubcategoryById(resolved.category, resolved.subcategory);
      if (rCat && rSub) return `${getCategoryLabel(rCat, lang)} › ${getSubcategoryLabel(rSub, lang)}`;
    }
    return String(legacyBusinessType);
  }
  return "";
}

export function searchShopSubcategories(query, lang = "en", limit = 8) {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return [];
  const results = [];
  for (const cat of SHOP_CATEGORIES) {
    const catLabel = getCategoryLabel(cat, lang);
    const catHay = `${cat.labels.en} ${cat.labels.hi || ""} ${catLabel}`.toLowerCase();
    for (const sub of cat.subcategories) {
      const subLabel = getSubcategoryLabel(sub, lang);
      const hay = `${sub.label} ${sub.hi || ""} ${sub.keywords || ""} ${catHay}`.toLowerCase();
      if (hay.includes(q)) {
        results.push({
          categoryId: cat.id,
          subcategoryId: sub.id,
          categoryLabel: catLabel,
          subcategoryLabel: subLabel,
          score: sub.label.toLowerCase().startsWith(q) ? 2 : 1,
        });
      }
    }
  }
  results.sort((a, b) => b.score - a.score || a.subcategoryLabel.localeCompare(b.subcategoryLabel));
  return results.slice(0, limit);
}

export function isValidCategoryPair(categoryId, subcategoryId) {
  if (!categoryId) return true;
  const cat = getCategoryById(categoryId);
  if (!cat) return false;
  if (!subcategoryId) return true;
  return Boolean(getSubcategoryById(categoryId, subcategoryId));
}
