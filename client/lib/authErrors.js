import { normalizeLangCode } from "./languages.js";

const AUTH_ERROR_MESSAGES = {
  en: {
    popupBlocked: "Popup was blocked by your browser. Switching to Google sign-in...",
    popupCancelled: "Google sign-in was cancelled.",
    unauthorizedDomain: "This app domain is not authorized in Firebase Auth settings yet. Add it under Authentication > Settings > Authorized domains.",
    envUnsupported: "This browser does not allow sign-in popups. Trying another sign-in method...",
    operationNotAllowed: "This sign-in method is not enabled in Firebase Authentication yet.",
    invalidApiKey: "Sign-in configuration error. Please check Firebase settings.",
    captchaFailed: "Security verification (reCAPTCHA) failed. Please refresh and try again.",
    quotaExceeded: "SMS OTP limit reached for now. Please try Google sign-in or wait a few minutes.",
    billingRequired: "Live SMS OTP is not enabled on this project yet. Use Google sign-in or test numbers.",
    invalidPhone: "Please enter a valid 10-digit Indian mobile number.",
    invalidOtp: "Invalid OTP code. Please check and try again.",
    otpExpired: "OTP session expired. Please request a new OTP.",
    tooManyRequests: "Too many attempts. Please wait a minute and try again.",
    accountExists: "An account already exists with this email using another sign-in method.",
    networkError: "Network connection issue during sign-in. Please check your internet and try again.",
    serverWaking: "Server is waking up. Please wait a few seconds and try again.",
    genericLogin: "Sign-in failed. Please try again.",
  },
  hi: {
    popupBlocked: "ब्राउज़र ने पॉपअप ब्लॉक कर दिया। गूगल साइन-इन पेज खोला जा रहा है...",
    popupCancelled: "गूगल साइन-इन रद्द कर दिया गया।",
    unauthorizedDomain: "यह डोमेन अभी Firebase Auth में अधिकृत नहीं है। कृपया इसे Firebase Console के Authorized domains में जोड़ें।",
    envUnsupported: "यह ब्राउज़र पॉपअप की अनुमति नहीं देता। दूसरा तरीका आज़माया जा रहा है...",
    operationNotAllowed: "यह साइन-इन विकल्प अभी Firebase में चालू नहीं है।",
    invalidApiKey: "साइन-इन सेटिंग्स में समस्या है। कृपया कॉन्फ़िगरेशन जांचें।",
    captchaFailed: "सुरक्षा जांच (reCAPTCHA) पूरी नहीं हो सकी। कृपया फिर प्रयास करें।",
    quotaExceeded: "अभी SMS OTP की सीमा पूरी हो गई है। कृपया गूगल से लॉगिन करें या कुछ देर बाद प्रयास करें।",
    billingRequired: "इस प्रोजेक्ट पर लाइव SMS OTP अभी चालू नहीं है। कृपया गूगल साइन-इन उपयोग करें।",
    invalidPhone: "कृपया सही 10 अंकों का भारतीय मोबाइल नंबर दर्ज करें।",
    invalidOtp: "गलत ओटीपी कोड। कृपया जांचकर फिर से डालें।",
    otpExpired: "ओटीपी का समय समाप्त हो गया। कृपया नया ओटीपी मंगाएं।",
    tooManyRequests: "बहुत अधिक प्रयास हुए। कृपया एक मिनट बाद फिर कोशिश करें।",
    accountExists: "इस ईमेल से पहले से दूसरे तरीके से खाता बना हुआ है।",
    networkError: "साइन-इन के दौरान नेटवर्क समस्या आई। कृपया इंटरनेट जांचें और फिर प्रयास करें।",
    serverWaking: "सर्वर शुरू हो रहा है। कृपया कुछ सेकंड रुककर फिर प्रयास करें।",
    genericLogin: "लॉगिन नहीं हो सका। कृपया फिर प्रयास करें।",
  },
  mr: {
    popupBlocked: "ब्राउझरने पॉपअप ब्लॉक केले. गुगल साइन-इन उघडत आहे...",
    popupCancelled: "गुगल साइन-इन रद्द केले.",
    unauthorizedDomain: "हे डोमेन Firebase Auth मध्ये अधिकृत नाही. कृपया ते Authorized domains मध्ये जोडा.",
    envUnsupported: "या ब्राउझरमध्ये पॉपअप चालत नाही. दुसरी पद्धत वापरत आहे...",
    operationNotAllowed: "हा साइन-इन पर्याय Firebase मध्ये अद्याप सुरू नाही.",
    invalidApiKey: "साइन-इन सेटिंग्जमध्ये त्रुटी आहे.",
    captchaFailed: "सुरक्षा तपासणी (reCAPTCHA) अयशस्वी. कृपया पुन्हा प्रयत्न करा.",
    quotaExceeded: "SMS OTP मर्यादा संपली आहे. कृपया गुगल साइन-इन वापरा.",
    billingRequired: "लाइव्ह SMS OTP अद्याप सुरू नाही. कृपया गुगल साइन-इन वापरा.",
    invalidPhone: "कृपया वैध 10 अंकी भारतीय मोबाईल नंबर टाका.",
    invalidOtp: "चुकीचा OTP कोड. कृपया तपासून पुन्हा टाका.",
    otpExpired: "OTP वेळ संपला. कृपया नवीन OTP मागवा.",
    tooManyRequests: "खूप वेळा प्रयत्न झाले. कृपया एक मिनिटाने पुन्हा प्रयत्न करा.",
    accountExists: "या ईमेलवर आधीच दुसऱ्या पद्धतीने खाते आहे.",
    networkError: "नेटवर्क त्रुटी आली. कृपया इंटरनेट तपासा आणि पुन्हा प्रयत्न करा.",
    serverWaking: "सर्व्हर सुरू होत आहे. कृपया काही सेकंदांनी पुन्हा प्रयत्न करा.",
    genericLogin: "लॉगिन अयशस्वी. कृपया पुन्हा प्रयत्न करा.",
  },
  gu: {
    popupBlocked: "બ્રાઉઝરે પોપઅપ બ્લોક કર્યું છે. ગૂગલ સાઇન-ઇન ખોલી રહ્યા છીએ...",
    popupCancelled: "ગૂગલ સાઇન-ઇન રદ કરવામાં આવ્યું.",
    unauthorizedDomain: "આ ડોમેન હજુ Firebase Auth માં અધિકૃત નથી. કૃપા કરીને તેને Authorized domains માં ઉમેરો.",
    envUnsupported: "આ બ્રાઉઝરમાં પોપઅપ સમર્થિત નથી. બીજી રીત અજમાવી રહ્યા છીએ...",
    operationNotAllowed: "આ સાઇન-ઇન પદ્ધતિ Firebase માં હજુ ચાલુ નથી.",
    invalidApiKey: "સાઇન-ઇન સેટિંગ્સમાં ભૂલ છે.",
    captchaFailed: "સુરક્ષા ચકાસણી (reCAPTCHA) નિષ્ફળ ગઈ. કૃપા કરીને ફરી પ્રયાસ કરો.",
    quotaExceeded: "SMS OTP મર્યાદા પૂરી થઈ ગઈ છે. કૃપા કરીને ગૂગલ સાઇન-ઇન વાપરો.",
    billingRequired: "લાઇવ SMS OTP હજુ ચાલુ નથી. કૃપા કરીને ગૂગલ સાઇન-ઇન વાપરો.",
    invalidPhone: "કૃપા કરીને સાચો 10 અંકનો મોબાઇલ નંબર દાખલ કરો.",
    invalidOtp: "ખોટો OTP કોડ. કૃપા કરીને તપાસી ફરી પ્રયાસ કરો.",
    otpExpired: "OTP સમય પૂરો થઈ ગયો. નવો OTP મંગાવો.",
    tooManyRequests: "ઘણા બધા પ્રયાસો થયા. કૃપા કરીને એક મિનિટ પછી પ્રયાસ કરો.",
    accountExists: "આ ઇમેઇલથી બીજા માધ્યમથી પહેલેથી ખાતું બનેલું છે.",
    networkError: "નેટવર્ક ખામી આવી. કૃપા કરીને ઇન્ટરનેટ તપાસો અને ફરી પ્રયાસ કરો.",
    serverWaking: "સર્વર શરૂ થઈ રહ્યું છે. કૃપા કરીને થોડી સેકન્ડ પછી ફરી પ્રયાસ કરો.",
    genericLogin: "લોગિન નિષ્ફળ ગયું. કૃપા કરીને ફરી પ્રયાસ કરો.",
  },
  bn: {
    popupBlocked: "ব্রাউজার পপআপ ব্লক করেছে। গুগল সাইন-ইন পেজ খোলা হচ্ছে...",
    popupCancelled: "গুগল সাইন-ইন বাতিল করা হয়েছে।",
    unauthorizedDomain: "এই ডোমেইনটি এখনও Firebase Auth-এ অনুমোদিত নয়। অনুগ্রহ করে এটি Authorized domains-এ যোগ করুন।",
    envUnsupported: "এই ব্রাউজারে পপআপ অনুমোদিত নয়। অন্য পদ্ধতি চেষ্টা করা হচ্ছে...",
    operationNotAllowed: "এই সাইন-ইন পদ্ধতি এখনও Firebase-এ চালু করা হয়নি।",
    invalidApiKey: "সাইন-ইন কনফিগারেশনে সমস্যা রয়েছে।",
    captchaFailed: "নিরাপত্তা যাচাই (reCAPTCHA) ব্যর্থ হয়েছে। আবার চেষ্টা করুন।",
    quotaExceeded: "SMS OTP সীমা পূর্ণ হয়েছে। গুগল সাইন-ইন ব্যবহার করুন।",
    billingRequired: "লাইভ SMS OTP এখনও চালু নয়। গুগল সাইন-ইন ব্যবহার করুন।",
    invalidPhone: "সঠিক ১০ সংখ্যার মোবাইল নম্বর দিন।",
    invalidOtp: "ভুল OTP কোড। অনুগ্রহ করে আবার চেষ্টা করুন।",
    otpExpired: "OTP মেয়াদ শেষ হয়েছে। নতুন OTP নিন।",
    tooManyRequests: "অনেকবার চেষ্টা হয়েছে। এক মিনিট পর আবার চেষ্টা করুন।",
    accountExists: "এই ইমেইলে অন্য পদ্ধতিতে ইতিমধ্যে অ্যাকাউন্ট রয়েছে।",
    networkError: "নেটওয়ার্ক সমস্যা হয়েছে। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।",
    serverWaking: "সার্ভার চালু হচ্ছে। কয়েক সেকেন্ড পর আবার চেষ্টা করুন।",
    genericLogin: "সাইন-ইন ব্যর্থ হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।",
  },
  te: {
    popupBlocked: "బ్రౌజర్ పాప్-అప్‌ను బ్లాక్ చేసింది. గూగుల్ సైన్-ఇన్ తెరుస్తున్నాము...",
    popupCancelled: "గూగుల్ సైన్-ఇన్ రద్దు చేయబడింది.",
    unauthorizedDomain: "ఈ డొమైన్ ఇంకా Firebase Auth లో అనుమతించబడలేదు. దయచేసి దీన్ని Authorized domains లో జోడించండి.",
    envUnsupported: "ఈ బ్రౌజర్ పాప్-అప్‌లను అనుమతించదు. మరొక విధానం ప్రయత్నిస్తున్నాము...",
    operationNotAllowed: "ఈ సైన్-ఇన్ విధానం Firebase లో ఇంకా ఆన్ చేయబడలేదు.",
    invalidApiKey: "సైన్-ఇన్ సెట్టింగ్స్‌లో లోపం ఉంది.",
    captchaFailed: "భద్రతా తనిఖీ (reCAPTCHA) విఫలమైంది. దయచేసి మళ్లీ ప్రయత్నించండి.",
    quotaExceeded: "SMS OTP పరిమితి ముగిసింది. గూగుల్ సైన్-ఇన్ ఉపయోగించండి.",
    billingRequired: "లైవ్ SMS OTP ఇంకా ప్రారంభించబడలేదు. గూగుల్ సైన్-ఇన్ ఉపయోగించండి.",
    invalidPhone: "దయచేసి సరైన 10 అంకెల మొబైల్ నంబర్ నమోదు చేయండి.",
    invalidOtp: "తప్పు OTP కోడ్. దయచేసి మళ్లీ ప్రయత్నించండి.",
    otpExpired: "OTP గడువు ముగిసింది. కొత్త OTP పొందండి.",
    tooManyRequests: "చాలా ప్రయత్నాలు జరిగాయి. ఒక నిమిషం తర్వాత మళ్లీ ప్రయత్నించండి.",
    accountExists: "ఈ ఇమెయిల్‌తో వేరే సైన్-ఇన్ పద్ధతిలో ఖాతా ఉంది.",
    networkError: "నెట్‌వర్క్ సమస్య వచ్చింది. ఇంటర్నెట్ తనిఖీ చేసి మళ్లీ ప్రయత్నించండి.",
    serverWaking: "సర్వర్ ప్రారంభమవుతోంది. కొన్ని సెకన్ల తర్వాత మళ్లీ ప్రయత్నించండి.",
    genericLogin: "లాగిన్ విఫలమైంది. దయచేసి మళ్లీ ప్రయత్నించండి.",
  },
  ta: {
    popupBlocked: "உலாவி பாப்-அப்பைத் தடுத்தது. கூகுள் உள்நுழைவு பக்கத்திற்கு மாறுகிறது...",
    popupCancelled: "கூகுள் உள்நுழைவு ரத்து செய்யப்பட்டது.",
    unauthorizedDomain: "இந்த டொமைன் இன்னும் Firebase Auth-இல் அங்கீகரிக்கப்படவில்லை.",
    envUnsupported: "இந்த உலாவியில் பாப்-அப் ஆதரிக்கப்படவில்லை. வேறு வழியில் முயற்சிக்கிறோம்...",
    operationNotAllowed: "இந்த உள்நுழைவு முறை Firebase-இல் இன்னும் இயக்கப்படவில்லை.",
    invalidApiKey: "உள்நுழைவு அமைப்பில் பிழை உள்ளது.",
    captchaFailed: "பாதுகாப்புச் சரிபார்ப்பு (reCAPTCHA) தோல்வியடைந்தது. மீண்டும் முயற்சிக்கவும்.",
    quotaExceeded: "SMS OTP வரம்பு முடிந்தது. கூகுள் உள்நுழைவைப் பயன்படுத்தவும்.",
    billingRequired: "நேரலை SMS OTP இன்னும் இயக்கப்படவில்லை. கூகுள் உள்நுழைவைப் பயன்படுத்தவும்.",
    invalidPhone: "சரியான 10 இலக்க மொபைல் எண்ணை உள்ளிடவும்.",
    invalidOtp: "தவறான OTP குறியீடு. சரிபார்த்து மீண்டும் முயற்சிக்கவும்.",
    otpExpired: "OTP காலாவதியானது. புதிய OTP பெறவும்.",
    tooManyRequests: "அதிக முயற்சிகள். ஒரு நிமிடம் கழித்து மீண்டும் முயற்சிக்கவும்.",
    accountExists: "இந்த மின்னஞ்சலில் வேறு முறையில் ஏற்கனவே கணக்கு உள்ளது.",
    networkError: "இணையப் பிழை ஏற்பட்டது. இணைப்பைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்.",
    serverWaking: "சர்வர் தொடங்குகிறது. சில நொடிகள் கழித்து மீண்டும் முயற்சிக்கவும்.",
    genericLogin: "உள்நுழைவு தோல்வியடைந்தது. மீண்டும் முயற்சிக்கவும்.",
  },
  kn: {
    popupBlocked: "ಬ್ರೌಸರ್ ಪಾಪ್-ಅಪ್ ಅನ್ನು ತಡೆದಿದೆ. ಗೂಗಲ್ ಸೈನ್-ಇನ್ ತೆರೆಯಲಾಗುತ್ತಿದೆ...",
    popupCancelled: "ಗೂಗಲ್ ಸೈನ್-ಇನ್ ರದ್ದುಗೊಳಿಸಲಾಗಿದೆ.",
    unauthorizedDomain: "ಈ ಡೊಮೇನ್ ಇನ್ನೂ Firebase Auth ನಲ್ಲಿ ಅಧಿಕೃತವಾಗಿಲ್ಲ.",
    envUnsupported: "ಈ ಬ್ರೌಸರ್ ಪಾಪ್-ಅಪ್ ಬೆಂಬಲಿಸುವುದಿಲ್ಲ. ಬೇರೆ ವಿಧಾನ ಪ್ರಯತ್ನಿಸಲಾಗುತ್ತಿದೆ...",
    operationNotAllowed: "ಈ ಸೈನ್-ಇನ್ ವಿಧಾನ ಇನ್ನೂ Firebase ನಲ್ಲಿ ಸಕ್ರಿಯವಾಗಿಲ್ಲ.",
    invalidApiKey: "ಸೈನ್-ಇನ್ ಸೆಟ್ಟಿಂಗ್‌ಗಳಲ್ಲಿ ದೋಷವಿದೆ.",
    captchaFailed: "ಭದ್ರತಾ ಪರಿಶೀಲನೆ (reCAPTCHA) ವಿಫಲವಾಗಿದೆ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
    quotaExceeded: "SMS OTP ಮಿತಿ ಪೂರ್ಣವಾಗಿದೆ. ಗೂಗಲ್ ಸೈನ್-ಇನ್ ಬಳಸಿ.",
    billingRequired: "ಲೈವ್ SMS OTP ಇನ್ನೂ ಸಕ್ರಿಯವಾಗಿಲ್ಲ. ಗೂಗಲ್ ಸೈನ್-ಇನ್ ಬಳಸಿ.",
    invalidPhone: "ದಯವಿಟ್ಟು ಮಾನ್ಯವಾದ 10 ಅಂಕಿಯ ಮೊಬೈಲ್ ಸಂಖ್ಯೆ ನಮೂದಿಸಿ.",
    invalidOtp: "ತಪ್ಪಾದ OTP ಕೋಡ್. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
    otpExpired: "OTP ಅವಧಿ ಮುಗಿದಿದೆ. ಹೊಸ OTP ಪಡೆಯಿರಿ.",
    tooManyRequests: "ಹೆಚ್ಚು ಪ್ರಯತ್ನಗಳು ನಡೆದಿವೆ. ಒಂದು ನಿಮಿಷದ ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
    accountExists: "ಈ ಇಮೇಲ್‌ನಲ್ಲಿ ಬೇರೆ ವಿಧಾನದಲ್ಲಿ ಈಗಾಗಲೇ ಖಾತೆ ಇದೆ.",
    networkError: "ನೆಟ್‌ವರ್ಕ್ ದೋಷವಾಗಿದೆ. ಇಂಟರ್ನೆಟ್ ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
    serverWaking: "ಸರ್ವರ್ ಪ್ರಾರಂಭವಾಗುತ್ತಿದೆ. ಕೆಲವು ಸೆಕೆಂಡ್‌ಗಳ ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
    genericLogin: "ಲಾಗಿನ್ ವಿಫಲವಾಗಿದೆ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
  },
  pa: {
    popupBlocked: "ਬ੍ਰਾਊਜ਼ਰ ਨੇ ਪੌਪਅੱਪ ਬਲੌਕ ਕੀਤਾ। ਗੂਗਲ ਸਾਈਨ-ਇਨ ਖੋਲ੍ਹਿਆ ਜਾ ਰਿਹਾ ਹੈ...",
    popupCancelled: "ਗੂਗਲ ਸਾਈਨ-ਇਨ ਰੱਦ ਕੀਤਾ ਗਿਆ।",
    unauthorizedDomain: "ਇਹ ਡੋਮੇਨ ਅਜੇ Firebase Auth ਵਿੱਚ ਮਨਜ਼ੂਰ ਨਹੀਂ ਹੈ।",
    envUnsupported: "ਇਸ ਬ੍ਰਾਊਜ਼ਰ ਵਿੱਚ ਪੌਪਅੱਪ ਨਹੀਂ ਚੱਲਦਾ। ਦੂਜਾ ਤਰੀਕਾ ਅਜ਼ਮਾ ਰਹੇ ਹਾਂ...",
    operationNotAllowed: "ਇਹ ਸਾਈਨ-ਇਨ ਵਿਧੀ Firebase ਵਿੱਚ ਚਾਲੂ ਨਹੀਂ ਹੈ।",
    invalidApiKey: "ਸਾਈਨ-ਇਨ ਸੈਟਿੰਗਾਂ ਵਿੱਚ ਗਲਤੀ ਹੈ।",
    captchaFailed: "ਸੁਰੱਖਿਆ ਜਾਂਚ (reCAPTCHA) ਅਸਫਲ ਰਹੀ। ਕਿਰਪਾ ਕਰਕੇ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।",
    quotaExceeded: "SMS OTP ਸੀਮਾ ਪੂਰੀ ਹੋ ਗਈ। ਗੂਗਲ ਸਾਈਨ-ਇਨ ਵਰਤੋ।",
    billingRequired: "ਲਾਈਵ SMS OTP ਅਜੇ ਚਾਲੂ ਨਹੀਂ ਹੈ। ਗੂਗਲ ਸਾਈਨ-ਇਨ ਵਰਤੋ।",
    invalidPhone: "ਕਿਰਪਾ ਕਰਕੇ ਸਹੀ 10 ਅੰਕਾਂ ਦਾ ਮੋਬਾਈਲ ਨੰਬਰ ਦਰਜ ਕਰੋ।",
    invalidOtp: "ਗਲਤ OTP ਕੋਡ। ਕਿਰਪਾ ਕਰਕੇ ਜਾਂਚ ਕੇ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।",
    otpExpired: "OTP ਦੀ ਮਿਆਦ ਖਤਮ ਹੋ ਗਈ। ਨਵਾਂ OTP ਮੰਗਵਾਓ।",
    tooManyRequests: "ਬਹੁਤ ਵਾਰ ਕੋਸ਼ਿਸ਼ ਹੋਈ। ਇੱਕ ਮਿੰਟ ਬਾਅਦ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।",
    accountExists: "ਇਸ ਈਮੇਲ ਨਾਲ ਪਹਿਲਾਂ ਹੀ ਕਿਸੇ ਹੋਰ ਤਰੀਕੇ ਨਾਲ ਖਾਤਾ ਬਣਿਆ ਹੋਇਆ ਹੈ।",
    networkError: "ਨੈੱਟਵਰਕ ਗਲਤੀ ਆਈ। ਇੰਟਰਨੈੱਟ ਜਾਂਚ ਕੇ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।",
    serverWaking: "ਸਰਵਰ ਸ਼ੁਰੂ ਹੋ ਰਿਹਾ ਹੈ। ਕੁਝ ਸਕਿੰਟ ਰੁਕ ਕੇ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।",
    genericLogin: "ਲੌਗਇਨ ਅਸਫਲ। ਕਿਰਪਾ ਕਰਕੇ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।",
  },
  ml: {
    popupBlocked: "ബ്രൗസർ പോപ്പ്അപ്പ് തടഞ്ഞു. ഗൂഗിൾ സൈൻ-ഇൻ തുറക്കുന്നു...",
    popupCancelled: "ഗൂഗിൾ സൈൻ-ഇൻ റദ്ദാക്കി.",
    unauthorizedDomain: "ഈ ഡൊമെയ്ൻ ഇതുവരെ Firebase Auth-ൽ അനുമതിച്ചിട്ടില്ല.",
    envUnsupported: "ഈ ബ്രൗസറിൽ പോപ്പ്അപ്പ് പിന്തുണയില്ല. മറ്റൊരു രീതി ശ്രമിക്കുന്നു...",
    operationNotAllowed: "ഈ സൈൻ-ഇൻ രീതി Firebase-ൽ പ്രവർത്തനക്ഷമമല്ല.",
    invalidApiKey: "സൈൻ-ഇൻ ക്രമീകരണങ്ങളിൽ പിശകുണ്ട്.",
    captchaFailed: "സുരക്ഷാ പരിശോധന (reCAPTCHA) പരാജയപ്പെട്ടു. വീണ്ടും ശ്രമിക്കുക.",
    quotaExceeded: "SMS OTP പരിധി കഴിഞ്ഞു. ഗൂഗിൾ സൈൻ-ഇൻ ഉപയോഗിക്കുക.",
    billingRequired: "ലൈവ് SMS OTP ഇതുവരെ സജ്ജമല്ല. ഗൂഗിൾ സൈൻ-ഇൻ ഉപയോഗിക്കുക.",
    invalidPhone: "ശരിയായ 10 അക്ക മൊബൈൽ നമ്പർ നൽകുക.",
    invalidOtp: "തെറ്റായ OTP കോഡ്. പരിശോധിച്ച് വീണ്ടും ശ്രമിക്കുക.",
    otpExpired: "OTP സമയം കഴിഞ്ഞു. പുതിയ OTP ആവശ്യപ്പെടുക.",
    tooManyRequests: "കൂടുതൽ ശ്രമങ്ങൾ. ഒരു മിനിറ്റിന് ശേഷം വീണ്ടും ശ്രമിക്കുക.",
    accountExists: "ഈ ഇമെയിലിൽ മറ്റൊരു രീതിയിൽ അക്കൗണ്ട് നിലവിലുണ്ട്.",
    networkError: "നെറ്റ്‌വർക്ക് പിശക്. ഇന്റർനെറ്റ് പരിശോധിച്ച് വീണ്ടും ശ്രമിക്കുക.",
    serverWaking: "സെർവർ തുടങ്ങുന്നു. കുറച്ച് സെക്കൻഡുകൾക്ക് ശേഷം വീണ്ടും ശ്രമിക്കുക.",
    genericLogin: "ലോഗിൻ പരാജയപ്പെട്ടു. ദയവായി വീണ്ടും ശ്രമിക്കുക.",
  },
  bho: {
    popupBlocked: "ब्राउज़र पॉपअप रोक दिहलस। गूगल साइन-इन खुल रहल बा...",
    popupCancelled: "गूगल साइन-इन रद्द कर दिहल गइल।",
    unauthorizedDomain: "ई डोमेन अभी Firebase Auth में अधिकृत नइखे। कृपया एकरा के Authorized domains में जोड़ीं।",
    envUnsupported: "एह ब्राउज़र में पॉपअप नइखे चलत। दोसर तरीका से कोशिश होत बा...",
    operationNotAllowed: "ई लॉगिन तरीका अभी Firebase में चालू नइखे।",
    invalidApiKey: "साइन-इन सेटिंग में दिक्कत बा।",
    captchaFailed: "reCAPTCHA जांच पूरा ना हो सकल। फिर से कोशिश करीं।",
    quotaExceeded: "SMS OTP लिमिट पूरा हो गइल बा। गूगल से लॉगिन करीं।",
    billingRequired: "लाइव SMS OTP अभी चालू नइखे। गूगल साइन-इन इस्तेमाल करीं।",
    invalidPhone: "सही 10 अंक के मोबाइल नंबर डालीं।",
    invalidOtp: "गलत OTP कोड। जांच के फिर से कोशिश करीं।",
    otpExpired: "OTP समय खत्म हो गइल। नया OTP मंगाईं।",
    tooManyRequests: "बहुत बेसी कोशिश भइल। एक मिनट बाद फिर कोशिश करीं।",
    accountExists: "एह ईमेल से दोसरा तरीका से पहिले से खाता बनल बा।",
    networkError: "नेटवर्क में दिक्कत आइल। इंटरनेट जांच के फिर कोशिश करीं।",
    serverWaking: "सर्वर चालू हो रहल बा। कुछ सेकंड रुक के फिर कोशिश करीं।",
    genericLogin: "लॉगिन फेल भइल। फिर से कोशिश करीं।",
  },
  or: {
    popupBlocked: "ବ୍ରାଉଜର୍ ପପ୍-ଅପ୍ ବ୍ଲକ୍ କରିଛି। ଗୁଗୁଲ୍ ସାଇନ୍-ଇନ୍ ଖୋଲାଯାଉଛି...",
    popupCancelled: "ଗୁଗୁଲ୍ ସାଇନ୍-ଇନ୍ ବାତିଲ୍ ହେଲା।",
    unauthorizedDomain: "ଏହି ଡୋମେନ୍ ଏପର୍ଯ୍ୟନ୍ତ Firebase Auth ରେ ଅନୁମୋଦିତ ନୁହେଁ।",
    envUnsupported: "ଏହି ବ୍ରାଉଜରରେ ପପ୍-ଅପ୍ କାମ କରୁନାହିଁ। ଅନ୍ୟ ଉପାୟ ଚେଷ୍ଟା କରାଯାଉଛି...",
    operationNotAllowed: "ଏହି ସାଇନ୍-ଇନ୍ ଉପାୟ Firebase ରେ ସକ୍ରିୟ ନାହିଁ।",
    invalidApiKey: "ସାଇନ୍-ଇନ୍ ସେଟିଂରେ ତ୍ରୁଟି ଅଛି।",
    captchaFailed: "ସୁରକ୍ଷା ଯାଞ୍ଚ (reCAPTCHA) ବିଫଳ ହେଲା। ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।",
    quotaExceeded: "SMS OTP ସୀମା ଶେଷ ହୋଇଛି। ଗୁଗୁଲ୍ ସାଇନ୍-ଇନ୍ ବ୍ୟବହାର କରନ୍ତୁ।",
    billingRequired: "ଲାଇଭ୍ SMS OTP ଏପର୍ଯ୍ୟନ୍ତ ସକ୍ରିୟ ନାହିଁ। ଗୁଗୁଲ୍ ସାଇନ୍-ଇନ୍ ବ୍ୟବହାର କରନ୍ତୁ।",
    invalidPhone: "ସଠିକ୍ 10 ଅଙ୍କର ମୋବାଇଲ୍ ନମ୍ବର ଦିଅନ୍ତୁ।",
    invalidOtp: "ଭୁଲ୍ OTP କୋଡ୍। ଯାଞ୍ଚ କରି ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।",
    otpExpired: "OTP ସମୟ ସରିଗଲା। ନୂଆ OTP ମାଗନ୍ତୁ।",
    tooManyRequests: "ଅଧିକ ଚେଷ୍ଟା ହୋଇଛି। ଏକ ମିନିଟ୍ ପରେ ଚେଷ୍ଟା କରନ୍ତୁ।",
    accountExists: "ଏହି ଇମେଲରେ ଅନ୍ୟ ଉପାୟରେ ପୂର୍ବରୁ ଖାତା ଅଛି।",
    networkError: "ନେଟୱାର୍କ ତ୍ରୁଟି ହେଲା। ଇଣ୍ଟରନେଟ୍ ଯାଞ୍ଚ କରି ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।",
    serverWaking: "ସର୍ଭର ଆରମ୍ଭ ହେଉଛି। କିଛି ସେକେଣ୍ଡ ପରେ ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।",
    genericLogin: "ଲଗଇନ୍ ବିଫଳ ହେଲା। ଦୟାକରି ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।",
  },
};

export function isIframeContext() {
  if (typeof window === "undefined") return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function shouldFallbackToRedirect(err) {
  const code = String(err?.code || "");
  return (
    code === "auth/popup-blocked" ||
    code === "auth/operation-not-supported-in-this-environment"
  );
}

export function getFirebaseAuthErrorMessage(err, langCode = "en") {
  const lang = normalizeLangCode(langCode);
  const pack = AUTH_ERROR_MESSAGES[lang] || AUTH_ERROR_MESSAGES.en;
  const code = String(err?.code || err?.data?.code || "");
  const msg = String(err?.message || "");

  if (code === "auth/popup-blocked") return pack.popupBlocked;
  if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
    return pack.popupCancelled;
  }
  if (code === "auth/unauthorized-domain") {
    const host = typeof window !== "undefined" && window.location?.hostname ? window.location.hostname : "";
    return host ? `${pack.unauthorizedDomain} (${host})` : pack.unauthorizedDomain;
  }
  if (code === "auth/operation-not-supported-in-this-environment") return pack.envUnsupported;
  if (code === "auth/operation-not-allowed") return pack.operationNotAllowed;
  if (code === "auth/invalid-api-key" || code === "auth/app-not-authorized") return pack.invalidApiKey;
  if (code === "auth/invalid-app-credential" || code === "auth/captcha-check-failed" || /recaptcha/i.test(msg)) {
    return pack.captchaFailed;
  }
  if (code === "auth/quota-exceeded") return pack.quotaExceeded;
  if (code === "auth/billing-not-enabled") return pack.billingRequired;
  if (code === "auth/missing-phone-number" || code === "auth/invalid-phone-number") return pack.invalidPhone;
  if (
    code === "auth/invalid-verification-code" ||
    code === "auth/invalid-verification-id" ||
    msg === "Invalid test OTP"
  ) {
    return pack.invalidOtp;
  }
  if (code === "auth/code-expired" || code === "auth/session-expired") return pack.otpExpired;
  if (code === "auth/too-many-requests" || err?.status === 429) return pack.tooManyRequests;
  if (code === "auth/account-exists-with-different-credential" || code === "ACCOUNT_CONFLICT") {
    return pack.accountExists;
  }
  if (
    code === "auth/network-request-failed" ||
    err?.isNetworkError ||
    /network|fetch failed|internet/i.test(msg)
  ) {
    return pack.networkError;
  }
  if (
    code === "DB_CONNECTING" ||
    code === "UPSTREAM_WAKING" ||
    code === "UPSTREAM_UNREACHABLE" ||
    err?.isTimeout ||
    [502, 503, 504].includes(err?.status) ||
    /request failed \(http 50\d\)/i.test(msg)
  ) {
    return pack.serverWaking;
  }
  if (code === "LOGIN_ERROR" || code.startsWith("LOGIN_ERROR_")) {
    return `${pack.genericLogin} (${code})`;
  }
  if (/unable to complete login right now/i.test(msg)) {
    return pack.genericLogin;
  }
  if (msg && !/^Firebase:\s*Error\s*\(auth\//i.test(msg)) {
    return msg;
  }
  if (code && code.startsWith("auth/")) {
    return `${pack.genericLogin} (${code})`;
  }
  return pack.genericLogin;
}
