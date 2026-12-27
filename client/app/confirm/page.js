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
  }
};

export default function UnifiedTransactionForm() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const lang = user?.language && confirmTranslations[user.language] ? user.language : "en";
  const t = confirmTranslations[lang];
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
  const [ocrInfo, setOcrInfo] = useState(null);
  const [scanLoading, setScanLoading] = useState(false);
  const [scanError, setScanError] = useState("");
  const [showManualText, setShowManualText] = useState(false);
  const [catalogItems, setCatalogItems] = useState([]);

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
      const transcriptParam = searchParams.get('transcript');
      const scanParam = searchParams.get('scan');
      if (scanParam === '1' || scanParam === 'true') {
        setScanOpen(true);
      }

      const modeParam = searchParams.get("mode");
      const validModes = ["cash", "upi", "bank", "other"];
      const validTypes = ["credit", "payment", "cashbook_in", "cashbook_out"];
      const hasExplicitQuery = Boolean(nameParam || amountParam || transcriptParam || noteParam || (typeParam && validTypes.includes(typeParam)));
      const rawIntent = localStorage.getItem('voice_intent');

      if (hasExplicitQuery && (manualParam === 'true' || nameParam || amountParam || transcriptParam)) {
        setIsVoiceEntry(Boolean(transcriptParam));
        if (transcriptParam) setVoiceRawText(transcriptParam);
        if (nameParam) setCustomerName(nameParam);
        if (amountParam && Number(amountParam) > 0) setAmount(String(amountParam));
        if (noteParam) setNote(noteParam);
        if (modeParam && validModes.includes(modeParam)) setPaymentMode(modeParam);
        if (typeParam && validTypes.includes(typeParam)) {
          setTransactionType(typeParam);
        }
        setTransactionDate(toISTDateKey(new Date()));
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

          const toDateKeySafe = (val) => {
            if (!val || val === 'None' || val === 'No due date') return "";
            const s = String(val).trim();
            if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
            const d = new Date(s);
            return !isNaN(d.getTime()) ? toISTDateKey(d) || "" : "";
          };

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
      setErrorMsg(isCashbook ? "Category / Note is required." : "Customer name is required.");
      return;
    }

    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setErrorMsg("Please enter a valid positive amount.");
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
              setErrorMsg("Enter a valid 10-digit Indian mobile number (or leave phone blank).");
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
        setErrorMsg(response.message || "Could not save entry. Please check the details and try again.");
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
      setErrorMsg(err?.message || "Failed to save entry on the server. Please try again.");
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
          const maxDim = 1600;
          let { width, height } = img;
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
          const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
          URL.revokeObjectURL(url);
          resolve({ dataUrl, mimeType: "image/jpeg" });
        } catch (err) {
          URL.revokeObjectURL(url);
          reject(err);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("Could not read image file. Try another JPG, PNG, or WebP photo."));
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

  const handleBillFileUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const allowed = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];
    if (file.type && !allowed.includes(file.type) && !file.type.startsWith("image/")) {
      setScanError("Please select a valid bill photo (JPG, PNG, or WebP).");
      return;
    }
    setErrorMsg("");
    setScanError("");
    setScanLoading(true);
    setOcrInfo(null);
    try {
      const { dataUrl, mimeType } = await compressBillImage(file);
      setProofUrl(dataUrl);
      const response = await apiClient.scanBill({
        imageBase64: dataUrl,
        mimeType,
        rawText: ocrText.trim() || undefined,
      });
      if (response?.success && response.data) {
        applyScannedBill(response.data);
      } else {
        setScanError(response?.message || "Could not read the bill clearly. Try a brighter photo or paste text below.");
      }
    } catch (err) {
      setScanError(err?.message || "Could not read the bill photo. Try again with clearer lighting.");
    } finally {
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
            aria-label="Go back"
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
            <span>Bill Photo</span>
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
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">Smart Bill / Parcha Reader</p>
                  <p className="text-[11px] text-slate-500 leading-snug">Reads English, Hindi & mixed-language bills with total check</p>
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
                Sample
              </button>
            </div>

            {/* Two clear options: Camera & Album / Gallery */}
            <div className="grid grid-cols-2 gap-2.5">
              <label className={`h-11 px-3 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors ${scanLoading ? "opacity-60 pointer-events-none" : ""}`}>
                <Camera size={15} />
                <span>Take Photo</span>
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
                <span>Album / Gallery</span>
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
                      {scanLoading ? "Reading bill & verifying math..." : "Bill photo attached"}
                    </p>
                    <p className="text-[11px] text-slate-500">Compressed automatically for fast reading</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => { setProofUrl(""); setOcrInfo(null); setScanError(""); }}
                  className="text-[11px] font-bold text-rose-600 px-2 py-1 cursor-pointer shrink-0"
                >
                  Remove
                </button>
              </div>
            )}

            {scanLoading && (
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs font-semibold text-[#1D4ED8] flex items-center gap-2">
                <Loader2 size={15} className="animate-spin shrink-0" />
                <span>Scanning all languages and checking every line total...</span>
              </div>
            )}

            {scanError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 flex items-start gap-2">
                <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                <span>{scanError}</span>
              </div>
            )}

            {/* Strict Math Verification & Extracted Summary */}
            {!scanLoading && ocrInfo && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    {ocrInfo.mathVerified ? (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                        <ShieldCheck size={15} /> Total Verified
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-600">
                        <AlertTriangle size={15} /> Please Check Total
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
                    {ocrInfo.partyName ? `Party: ${ocrInfo.partyName}` : ""}
                    {ocrInfo.gstin ? ` · GSTIN ${ocrInfo.gstin}` : ""}
                    {ocrInfo.billDate ? ` · ${ocrInfo.billDate}` : ""}
                  </span>
                  <button
                    type="button"
                    onClick={() => applyScannedBill(ocrInfo)}
                    className="font-bold text-[#1D4ED8] hover:underline cursor-pointer shrink-0"
                  >
                    Re-apply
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
              <span>Paste or type bill text manually</span>
              {showManualText ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>

            {showManualText && (
              <div className="space-y-2">
                <textarea
                  rows={3}
                  value={ocrText}
                  onChange={(e) => setOcrText(e.target.value)}
                  placeholder="Paste mixed English / Hindi bill lines (e.g. चीनी 5kg 250, Oil 1L 180, कुल: 430)..."
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F8FB] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#1D4ED8]"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => handleRunOCR()}
                    disabled={!ocrText.trim() || scanLoading}
                    className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                  >
                    Fill & Verify Text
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
              <p className="font-bold">Udhaar Limit Alert</p>
              <p className="text-[11px] opacity-90 tabular-nums">
                {matchedCustomer.name} currently has ₹{Number(matchedCustomer.totalOwed || 0).toLocaleString("en-IN")} pending. Adding ₹{enteredAmtNum.toLocaleString("en-IN")} makes total ₹{projectedBalance.toLocaleString("en-IN")} (limit ₹{currentLimit.toLocaleString("en-IN")}).
              </p>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="bg-rose-500/10 border border-rose-500/20 text-rose-600 text-xs font-bold p-3 rounded-xl text-center">
            {errorMsg}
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
                      <span>New Customer: &ldquo;{customerName.trim()}&rdquo;</span>
                      <span className="text-[10px] font-bold text-[#1D4ED8]">(Will be added)</span>
                    </div>
                  </button>
                )}
              </div>
            )}
          </div>

          {isNewCustomerEntry && (
            <div className="mt-3">
              <label htmlFor="confirm-phone" className="block text-[10px] font-bold text-slate-500 tracking-normal mb-1.5">
                Phone Number for New Customer (Optional)
              </label>
              <input
                id="confirm-phone"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                placeholder="10-digit Indian mobile (e.g. 9876543210)"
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
                <span className="text-[10px] font-bold text-slate-500">Quick Item Rates</span>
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
            <span className="block text-[10px] font-bold text-slate-500 tracking-normal mb-2">Payment Mode</span>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: "cash", label: "Cash" },
                { id: "upi", label: "UPI" },
                { id: "bank", label: "Bank" },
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
                  Entry Date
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
                {transactionType === 'payment' ? "Payment Date" : t.dueDateLabel}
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
