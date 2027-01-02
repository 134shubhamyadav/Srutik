"use strict";

/**
 * voiceService.js
 *
 * Execution order in processVoiceInput:
 *   0. Non-entry query check & high-confidence deterministic fast path (<5ms)
 *   1. Google Gemini LLM (when GEMINI_API_KEY is set) -> source: "gemini"
 *   2. Parallel race across configured fallbacks (Groq / OpenRouter / Mistral) via Promise.any
 *   3. Deterministic rule-based fallback -> source: "rule-based"
 *
 * Key guarantees:
 *   - Never invents an amount when extraction fails (returns amount: null + needsClarification: true).
 *   - Distinguishes past-tense "kal" (yesterday -> transactionDate) from future-tense "kal" (tomorrow -> dueDate).
 *   - Uses word-boundary matching to avoid substring collisions ("bill", "tea", "gela").
 *   - Uses Asia/Kolkata (IST) dates exclusively.
 *   - Accurately classifies contextual Hindi/Marathi/Hinglish verbs ("diya", "diye", "jama", "wapas", "udhaar", "advance").
 */

const appConfig = require("../config/appConfig");
const { toISTDateKey, addDaysIST } = require("../utils/istDate");

let groqClient = null;
let geminiClient = null;

if (appConfig.groqApiKey) {
  try {
    const Groq = require("groq-sdk");
    groqClient = new Groq({ apiKey: appConfig.groqApiKey });
    console.log(`[VoiceService] Groq client initialized (model: ${appConfig.groqModel}).`);
  } catch (err) {
    console.warn("[VoiceService] Groq initialization failed:", err.message);
  }
}

if (appConfig.geminiApiKey) {
  try {
    const { GoogleGenAI } = require("@google/genai");
    geminiClient = new GoogleGenAI({
      apiKey: appConfig.geminiApiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
    console.log(`[VoiceService] Gemini client initialized (model: ${appConfig.geminiModel}).`);
  } catch (err) {
    console.warn("[VoiceService] Gemini initialization failed:", err.message);
  }
}

const INVALID_CUSTOMER_NAMES = new Set([
  "customer", "ग्राहक", "person", "someone", "somebody", "unknown", "none", "null", "na", "n/a", "व्यक्ति", "कोई",
]);

const sanitizeCustomerName = (raw) => {
  if (!raw) return null;
  let name = String(raw).trim();
  if (!name) return null;
  name = name.replace(/\s+(?:ji|bhai|saheb|sir)$/i, "").trim();
  name = name.replace(/(?:ने|ला|कडून|को|का|के|की|से|में)$/u, "").trim();
  if (!name || name.length < 2) return null;
  if (INVALID_CUSTOMER_NAMES.has(name.toLowerCase())) return null;
  return name;
};

const buildLlmPrompt = (text) => `
You are a structured transaction extractor for an Indian kirana merchant digital ledger (Khata).
Today's IST date is: ${toISTDateKey()}
Tomorrow's IST date is: ${addDaysIST(1)}
Day after tomorrow's IST date is: ${addDaysIST(2)}
Three days later (tarso) IST date is: ${addDaysIST(3)}
Next week IST date is: ${addDaysIST(7)}
Yesterday's IST date is: ${addDaysIST(-1)}
Extract JSON ONLY (no markdown):
{
  "customerName": "<clean person/customer name in the same script WITHOUT ne/ko/la/ka/ki/ke/ji/kadun suffixes, or null>",
  "amount": <positive number in rupees or null if not stated>,
  "type": "<credit | payment | cashbook_in | cashbook_out | null>",
  "paymentMode": "<cash | upi | bank | other | null>",
  "transactionDate": "<YYYY-MM-DD in IST or null>",
  "dueDate": "<YYYY-MM-DD in IST or null>",
  "note": "<purpose/item reason or brief factual description in the same language/script as the transcript, or null>",
  "isAdvance": <boolean>,
  "isQuery": <boolean>,
  "isMultiEntry": <boolean>,
  "netRemaining": <number or null>,
  "netSummary": "<short breakdown summary if compound/multi-receipt, or null>",
  "items": [
    {
      "customerName": "<string or null>",
      "amount": <number>,
      "type": "<credit | payment | cashbook_in | cashbook_out>",
      "paymentMode": "<cash | upi | bank | other | null>",
      "transactionDate": "<YYYY-MM-DD in IST>",
      "dueDate": "<YYYY-MM-DD in IST or null>",
      "note": "<string or null>"
    }
  ],
  "needsClarification": <boolean>,
  "confidence": <0.0 to 1.0>
}
Rules:
- If the transcript is a QUESTION, GST/percentage tax calculation, balance inquiry, summary request, or forecast query (for example: "3000 par 18% GST kitna hoga", "aaj ka galla batao", "Ramesh ka kitna baaki hai"), set "isQuery": true, "amount": null, "type": null, "customerName": null, "items": [], "needsClarification": true.
- Never put generic words like "customer", "ग्राहक", "person", "unknown", "shadi", or verbs in "customerName". Extract the actual person's name carefully!
- CRITICAL for Purpose/Reason extraction: If a reason, event, or item is stated (e.g., "sunil ne Shadi ke liye 10000 ka udhar liya", "Ramesh ne dawai ke liye 500 liye"), set "customerName": "Sunil", "amount": 10000, "type": "credit", and preserve the purpose in "note" (e.g. "Shadi ke liye" or "शादी के लिए"). NEVER put purpose words like "Shadi" in customerName, and NEVER classify a customer credit entry ("Sunil ne petrol/bill/doodh ke liye 500 udhar liya") as cashbook_out!
- CRITICAL for Hindi/Indian speech WITHOUT "ne" or "ko": Shopkeepers often speak the customer name directly at the start before the amount or verb! Examples:
  * "आयुष्मान ₹2000 लिया है परसों वापस देने वाला है" -> customerName: "आयुष्मान", amount: 2000, type: "credit", transactionDate: "${toISTDateKey()}", dueDate: "${addDaysIST(2)}", needsClarification: false
  * "सुनील ने ₹4000 लिया है परसों वापस देगा" -> customerName: "सुनील", amount: 4000, type: "credit", transactionDate: "${toISTDateKey()}", dueDate: "${addDaysIST(2)}", needsClarification: false
  * "सुरेश 500 उधार ले गया" -> customerName: "सुरेश", amount: 500, type: "credit"
  * "राहुल ₹300 वापस दिया" -> customerName: "राहुल", amount: 300, type: "payment"
  * Even if speech dictation cuts off slightly at the end (e.g. "आयुष्मान ₹2000 लिया है परसों वापस देने वाल"), extract customerName "आयुष्मान", amount 2000, type "credit", dueDate "${addDaysIST(2)}".
- CRITICAL for Compound / Multi-Receipt PnC sentences: When ONE sentence contains balance deductions, part cash/UPI + remaining credit, installments, or multiple people, return "isMultiEntry": true and populate "items": [...] so FIFO balances stay mathematically exact:
  * Prior balance cut / adjustment ("sunil ne 4000 ka udhar liya jisme uske phele ke 1000 ka balance cut gaya toh baki udhar 3000"):
    set "isMultiEntry": true, "netRemaining": 3000, "netSummary": "₹4,000 − ₹1,000 = ₹3,000", and "items": [
      { "customerName": "Sunil", "amount": 4000, "type": "credit", "note": "नया उधार (₹4,000)" },
      { "customerName": "Sunil", "amount": 1000, "type": "payment", "paymentMode": "other", "note": "पिछला ₹1,000 बैलेंस कटौती · शेष उधार ₹3,000" }
    ].
  * Partial cash/UPI + remaining credit ("Sunil ne 5000 ka saman liya 2000 UPI diya baki 3000 udhaar"):
    set "isMultiEntry": true, "netRemaining": 3000, "netSummary": "₹5,000 − ₹2,000 = ₹3,000", and "items": [
      { "customerName": "Sunil", "amount": 5000, "type": "credit", "note": "कुल बिल / सामान (₹5,000)" },
      { "customerName": "Sunil", "amount": 2000, "type": "payment", "paymentMode": "upi", "note": "तुरंत UPI भुगतान · शेष उधार ₹3,000" }
    ].
  * Old pending + new addition ("Sunil ka purana 1000 tha aaj 2000 liya total 3000"): do NOT double count! Output ONLY 1 entry for the new incremental 2000 credit with note explaining total 3000.
  * For single transactions, leave "items": [].
- Relative IST date rules:
  * "kal" with future verb (dega/milenge/vapas karega/लौटाएगा) or "tomorrow" -> dueDate = ${addDaysIST(1)}.
  * "parso" / "परसों" with future promise OR borrowed-now-returns-later ("लिया है परसों वापस देगा") -> dueDate = ${addDaysIST(2)}, transactionDate = ${toISTDateKey()}.
  * "kal" with past-only verb or "yesterday" -> transactionDate = ${addDaysIST(-1)}, dueDate = null.
  * "parso" / "day before yesterday" with past-only verb -> transactionDate = ${addDaysIST(-2)}, dueDate = null.
  * "tarso" / "तरसों" -> +3 days (${addDaysIST(3)}). "X din baad" -> add X days to ${toISTDateKey()}. "agle hafte" -> ${addDaysIST(7)}.
- Shop expenses without customer udhaar intent (chai, doodh cash mein, kiraya, petrol, rent, salary, kharcha) -> cashbook_out (customerName: null).
- Daily counter sales/income -> cashbook_in (customerName: null).
- "advance diye" -> payment with isAdvance: true.

Transcript: "${String(text).replace(/"/g, '\\"')}"
`;

const normalizeSubItem = (item, rawText, defaultTxDate) => {
  if (!item || typeof item !== "object") return null;
  const validTypes = ["credit", "payment", "cashbook_in", "cashbook_out"];
  const type = validTypes.includes(item.type) ? item.type : null;
  const isCashbook = type === "cashbook_in" || type === "cashbook_out";
  let amount = item.amount;
  if (typeof amount === "string") amount = parseFloat(amount.replace(/,/g, ""));
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const cleanName = isCashbook ? null : sanitizeCustomerName(item.customerName);
  if (!type || (!isCashbook && !cleanName)) return null;
  const validModes = ["cash", "upi", "bank", "other"];
  const paymentMode =
    type === "payment" || isCashbook
      ? validModes.includes(item.paymentMode)
        ? item.paymentMode
        : "cash"
      : null;
  const rawTxDate = item.transactionDate ? String(item.transactionDate).trim() : "";
  const rawDueDate = item.dueDate ? String(item.dueDate).trim() : "";
  return {
    customerName: cleanName,
    amount: Math.round(amount * 100) / 100,
    type,
    paymentMode,
    isCashbook,
    transactionDate: /^\d{4}-\d{2}-\d{2}$/.test(rawTxDate) ? rawTxDate : defaultTxDate,
    dueDate: type === "payment" ? null : /^\d{4}-\d{2}-\d{2}$/.test(rawDueDate) ? rawDueDate : null,
    note: item.note ? String(item.note).trim().slice(0, 500) : null,
    needsClarification: false,
    confidence: 0.9,
    raw: rawText,
  };
};

const normalizeLlmOutput = (parsed, rawText, source) => {
  if (!parsed || typeof parsed !== "object") return null;
  const todayKey = toISTDateKey();
  if (parsed.isQuery) {
    return {
      customerName: null,
      amount: null,
      type: null,
      paymentMode: null,
      isCashbook: false,
      isAdvance: false,
      isQuery: true,
      isMultiEntry: false,
      items: [],
      transactionDate: todayKey,
      dueDate: null,
      note: null,
      needsClarification: true,
      confidence: 0.9,
      source,
      raw: rawText,
    };
  }

  const normalizedItems = Array.isArray(parsed.items)
    ? parsed.items.map((it) => normalizeSubItem(it, rawText, todayKey)).filter(Boolean)
    : [];

  if (normalizedItems.length >= 2) {
    const lead = normalizedItems[0];
    return {
      customerName: lead.customerName,
      amount: lead.amount,
      type: lead.type,
      paymentMode: lead.paymentMode,
      isCashbook: lead.isCashbook,
      isQuery: false,
      isMultiEntry: true,
      items: normalizedItems.map((it) => ({ ...it, source })),
      netRemaining:
        Number(parsed.netRemaining) > 0 ? Math.round(Number(parsed.netRemaining) * 100) / 100 : null,
      netSummary: parsed.netSummary ? String(parsed.netSummary).trim() : null,
      transactionDate: lead.transactionDate,
      dueDate: lead.dueDate,
      note: parsed.netSummary ? String(parsed.netSummary).trim() : lead.note,
      isAdvance: Boolean(parsed.isAdvance),
      needsClarification: true,
      confidence: 0.9,
      source,
      raw: rawText,
    };
  }

  const validTypes = ["credit", "payment", "cashbook_in", "cashbook_out"];
  const type = validTypes.includes(parsed.type) ? parsed.type : null;
  const isCashbook = type === "cashbook_in" || type === "cashbook_out";
  let amount = parsed.amount;
  if (typeof amount === "string") amount = parseFloat(amount.replace(/,/g, ""));
  if (!Number.isFinite(amount) || amount <= 0) amount = null;

  const cleanName = isCashbook ? null : sanitizeCustomerName(parsed.customerName);
  const validModes = ["cash", "upi", "bank", "other"];
  const paymentMode =
    type === "payment" || isCashbook
      ? validModes.includes(parsed.paymentMode)
        ? parsed.paymentMode
        : "cash"
      : null;
  const rawTxDate = parsed.transactionDate ? String(parsed.transactionDate).trim() : "";
  const rawDueDate = parsed.dueDate ? String(parsed.dueDate).trim() : "";
  const validTxDate = /^\d{4}-\d{2}-\d{2}$/.test(rawTxDate) ? rawTxDate : todayKey;
  const validDueDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDueDate) ? rawDueDate : null;

  return {
    customerName: cleanName,
    amount: amount ? Math.round(amount * 100) / 100 : null,
    type,
    paymentMode,
    isCashbook,
    isQuery: false,
    isMultiEntry: Boolean(parsed.isMultiEntry),
    items: [],
    transactionDate: validTxDate,
    dueDate: type === "payment" ? null : validDueDate,
    note: parsed.note ? String(parsed.note).trim() : null,
    isAdvance: Boolean(parsed.isAdvance),
    needsClarification: Boolean(parsed.needsClarification || amount === null || !type || (!isCashbook && !cleanName)),
    confidence:
      typeof parsed.confidence === "number"
        ? Math.min(1, Math.max(0, parsed.confidence))
        : amount && type && (isCashbook || cleanName)
        ? 0.88
        : 0.35,
    source,
    raw: rawText,
  };
};

const parseWithGroq = async (text) => {
  if (!groqClient) return null;
  try {
    const completion = await Promise.race([
      groqClient.chat.completions.create({
        messages: [{ role: "system", content: buildLlmPrompt(text) }],
        model: appConfig.groqModel,
        temperature: 0,
        response_format: { type: "json_object" },
      }),
      new Promise((_, reject) => setTimeout(() => reject(new Error("Groq voice timeout")), 3800)),
    ]);
    const raw = completion.choices?.[0]?.message?.content || "";
    const json = raw.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
    return normalizeLlmOutput(JSON.parse(json), text, "groq");
  } catch (err) {
    console.warn("[VoiceService] Groq parse failed:", err.message);
    return null;
  }
};

const parseWithGemini = async (text) => {
  if (!geminiClient) return null;
  try {
    const modelName = String(appConfig.geminiModel || "gemini-helium");
    const isHelium = modelName.includes("helium");
    const interaction = await Promise.race([
      geminiClient.interactions.create({
        model: modelName,
        input: buildLlmPrompt(text),
        store: false,
        ...(isHelium ? { generation_config: { thinking_level: "minimal" } } : {}),
        response_format: { type: "text", mime_type: "application/json" },
      }),
      new Promise((_, reject) => setTimeout(() => reject(new Error("Gemini voice timeout")), 4200)),
    ]);
    const raw = (interaction.output_text || "").trim();
    const json = raw.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
    return normalizeLlmOutput(JSON.parse(json), text, "gemini");
  } catch (err) {
    console.warn("[VoiceService] Gemini parse failed:", err.message);
    return null;
  }
};

/**
 * Shared OpenAI-compatible chat-completions caller for OpenRouter and Mistral.
 */
const parseWithOpenAICompatible = async ({ text, apiKey, model, endpoint, source, extraHeaders = {} }) => {
  if (!apiKey) return null;
  const callUpstream = (includeJsonMode) => {
    const payload = {
      model,
      temperature: 0,
      messages: [{ role: "system", content: buildLlmPrompt(text) }],
      ...(includeJsonMode ? { response_format: { type: "json_object" } } : {}),
    };
    return fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        ...extraHeaders,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(3000),
    });
  };

  try {
    let res = await callUpstream(true);
    if (res.status === 400) {
      // Some routed models (e.g. via openrouter/auto) reject response_format: json_object
      res = await callUpstream(false);
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = await res.json();
    const raw = data.choices?.[0]?.message?.content || "";
    const jsonMatch = raw.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim().match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error("No JSON object in provider response");
    return normalizeLlmOutput(JSON.parse(jsonMatch[0]), text, source);
  } catch (err) {
    console.warn(`[VoiceService] ${source} parse failed:`, err.message);
    return null;
  }
};

const parseWithOpenRouter = (text) =>
  parseWithOpenAICompatible({
    text,
    apiKey: appConfig.openrouterApiKey,
    model: appConfig.openrouterModel,
    endpoint: "https://openrouter.ai/api/v1/chat/completions",
    source: "openrouter",
    extraHeaders: { "HTTP-Referer": appConfig.publicAppUrl, "X-Title": appConfig.shopName },
  });

const parseWithMistral = (text) =>
  parseWithOpenAICompatible({
    text,
    apiKey: appConfig.mistralApiKey,
    model: appConfig.mistralModel,
    endpoint: "https://api.mistral.ai/v1/chat/completions",
    source: "mistral",
  });

// ─── Rule-Based Parser ───────────────────────────────────────────────────────

const NUMBER_WORDS = {
  // English
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50,
  hundred: 100, thousand: 1000, lakh: 100000,
  // Hindi / Marathi (Romanized)
  ek: 1, do: 2, don: 2, teen: 3, char: 4, paanch: 5, pach: 5, chhe: 6, saha: 6, saat: 7, aath: 8, nau: 9,
  das: 10, daha: 10, pandrah: 15, bees: 20, vis: 20, tees: 30, tis: 30, chalis: 40, pachaas: 50, pannas: 50,
  sau: 100, shambhar: 100, hazaar: 1000, hazar: 1000,
  pachshe: 500, panchshe: 500, donshe: 200, teenshe: 300, charshe: 400,
  // Devanagari
  "एक": 1, "दो": 2, "दोन": 2, "तीन": 3, "चार": 4, "पांच": 5, "पाच": 5, "छह": 6, "सहा": 6,
  "सात": 7, "आठ": 8, "नौ": 9, "नऊ": 9, "दस": 10, "दहा": 10,
  "पचास": 50, "पन्नास": 50, "सौ": 100, "शंभर": 100, "हजार": 1000, "लाख": 100000,
  "पाचशे": 500, "दोनशे": 200, "तीनशे": 300, "चारशे": 400,
};

const MULTIPLIERS = new Set(["sau", "hundred", "shambhar", "hazaar", "hazar", "thousand", "lakh", "सौ", "शंभर", "हजार", "लाख"]);

const NAME_STOPWORDS = new Set([
  "aaj", "today", "kal", "tomorrow", "yesterday", "parso", "parson", "parsoo", "tarso", "tarson", "narso", "pichle", "agle",
  "maine", "mene", "main", "mi", "tyane", "usne", "uske", "uska", "wo", "vo", "vah", "i", "me", "my", "he", "she", "we", "us", "our", "you", "your", "they", "them", "him", "her",
  "so", "like", "ok", "okay", "please", "hello", "hey", "sir", "madam", "person", "customer", "someone", "somebody", "some", "that", "this", "these", "those",
  "the", "a", "an", "and", "or", "to", "for", "from", "by", "in", "on", "at", "of", "with", "back", "after", "before",
  "will", "would", "shall", "should", "can", "could", "is", "are", "was", "were", "has", "have", "had", "going", "need", "needs",
  "give", "gave", "given", "take", "took", "taken", "pay", "paid", "return", "returned", "send", "sent", "got", "owes", "borrow", "borrowed", "lent",
  "money", "rupaye", "rupees", "rupee", "rs", "inr", "cash", "credit", "payment", "udhaar", "udhar", "advance",
  "doodh", "milk", "chai", "tea", "nashta", "chawal", "rice", "kiraya", "rent", "petrol", "kharcha", "expense",
  "shadi", "shaadi", "wedding", "dawai", "medicine", "rashan", "ration", "fees", "fee", "bijli", "saman", "maal",
  "jisme", "usme", "toh", "to", "phir", "fir", "phele", "pehle", "pahle", "cut", "kat", "adjust", "discount", "chhut", "liye", "waste",
  "hafta", "hafte", "hisaab", "hisab", "tarikh", "tareekh", "purana", "kilo", "kg", "g", "ltr", "liter", "bill",
  "bikri", "sales", "galla", "income", "kamai", "din", "days", "day", "week", "month", "ji", "bhai", "saheb",
  "somvar", "mangalvar", "budhvar", "guruvar", "shukravar", "shanivar", "ravivar",
  "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday",
  "ek", "do", "teen", "char", "chaar", "paanch", "panch", "chhe", "che", "saat", "aath", "nau", "das",
  "bees", "pachas", "pachaas", "sau", "sow", "hazaar", "hazar", "hajaar", "lakh", "crore",
  "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "hundred", "thousand",
  "dedh", "dhai", "sawa", "paune", "paise", "paisa", "amount", "total", "balance", "baaki", "baki",
  "आज", "कल", "परसों", "परसो", "तरसों", "नरसों", "अभी", "उधार", "पैसे", "रुपये", "रुपए", "रुपया", "खर्च", "खर्चा", "चाय", "दूध", "किराया", "बिक्री", "गल्ला",
  "शादी", "दवाई", "राशन", "सामान", "माल", "बैलेंस", "कट", "पहले", "जिसमें", "उसमें", "तो", "फिर", "लिए", "वास्ते",
  "लिया", "लिए", "ली", "दिया", "दिए", "दिये", "दे", "देगा", "देंगे", "देने", "वाला", "वाले", "वाली", "वाल", "वापस", "लौटाएगा", "लौटाने",
  "कर", "करो", "करेगा", "लिखो", "लिख", "है", "हैं", "था", "थी", "थे", "गया", "गई", "गए", "आया", "आए", "मिला", "मिले", "जमा", "बाकी",
  "ग्राहक", "व्यापारी", "थोक", "होलसेल", "होलसेलर", "विक्रेता", "सप्लायर", "डिस्ट्रीब्यूटर", "मैं", "मैंने", "मेने", "नकद", "कैश", "राशि", "से", "को", "ने", "का", "के", "की", "में", "पर",
  "vyapari", "supplier", "wholesaler", "wholesale", "distributor", "vendor",
  "एक", "दो", "दोन", "तीन", "चार", "पांच", "पाँच", "छह", "सात", "आठ", "नौ", "दस", "बीस", "पचास", "सौ", "शंभर", "हजार", "हज़ार", "लाख", "करोड़",
]);

function stripHonorificsAndSuffixes(raw) {
  let name = String(raw || "").trim();
  name = name.replace(/\s+(?:ji|bhai|saheb|sir)$/i, "");
  name = name.replace(/(?:ने|ला|कडून|को|का|के|की|से|में)$/u, "");
  name = name.replace(/(?:ne|ko|ka|ke|ki|la|kadun)$/i, "");
  return name.trim();
}

function preProcessText(text) {
  let out = String(text || "").trim();
  // Replace "2 hazaar" -> "2000", "5 sau" -> "500"
  out = out.replace(
    /(\d+(?:\.\d+)?)\s*(hazaar|hazar|thousand|lakh|sau|hundred|हजार|सौ|लाख)\b/gi,
    (_, num, unit) => {
      const m = { hazaar: 1000, hazar: 1000, thousand: 1000, lakh: 100000, sau: 100, hundred: 100, "हजार": 1000, "सौ": 100, "लाख": 100000 };
      return String(Math.round(parseFloat(num) * (m[unit.toLowerCase()] || m[unit] || 1)));
    }
  );
  // Replace standalone Devanagari compounds
  out = out.replace(/(?:^|\s)(पाचशे|दोनशे|तीनशे|चारशे)(?=\s|$)/g, (m, w) => ` ${NUMBER_WORDS[w]} `);
  return out;
}

function extractAmount(text) {
  const s = String(text || "");
  // Priority 1: explicit currency marker (₹500, Rs 500, 500 rupaye, 500 ka)
  const currencyMatch =
    s.match(/(?:₹|rs\.?\s*|inr\s*)(\d[\d,]*(?:\.\d{1,2})?)/i) ||
    s.match(/(\d[\d,]*(?:\.\d{1,2})?)\s*(?:₹|rs\.?|inr|rupees?|rupaye|rupe|रुपए|रुपये|रुपया|रु\.?)/i);
  if (currencyMatch) {
    const val = parseFloat(currencyMatch[1].replace(/,/g, ""));
    if (Number.isFinite(val) && val > 0) return Math.round(val * 100) / 100;
  }

  // Priority 2: strip known non-amount numbers (dates like "5 tarikh", quantities like "5 kilo chawal")
  // Remove multi-word date idioms first so "500 day before yesterday" / "500 day after tomorrow" keeps 500.
  const stripped = s
    .replace(/\bday\s+(?:before\s+yesterday|after\s+tomorrow)\b/gi, " ")
    .replace(/\b\d{1,2}\s*(?:tarikh|tareekh|tariq|तारीख|tarke|tarakhela)\b/gi, " ")
    .replace(/\b\d+(?:\.\d+)?\s*(?:kilo|kg|gm|gram|g|ltr|liter|litre|pkt|packet|box|pcs|din|days?|divas|hafte|weeks?)\b/gi, " ")
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, " ");

  const numeric = stripped.match(/(\d[\d,]*(?:\.\d{1,2})?)/);
  if (numeric) {
    const val = parseFloat(numeric[1].replace(/,/g, ""));
    if (Number.isFinite(val) && val > 0) return Math.round(val * 100) / 100;
  }

  // Priority 3: word numbers
  const words = stripped.toLowerCase().replace(/[^\u0900-\u097Fa-z\s]/g, " ").split(/\s+/).filter(Boolean);
  let total = 0;
  let current = 0;
  let found = false;
  for (const w of words) {
    const val = NUMBER_WORDS[w];
    if (val !== undefined) {
      found = true;
      if (MULTIPLIERS.has(w)) {
        current = current === 0 ? val : current * val;
        total += current;
        current = 0;
      } else {
        current += val;
      }
    } else if (found) {
      break;
    }
  }
  const wordVal = total + current;
  return found && wordVal > 0 ? wordVal : null;
}

function pickEnglishNameCandidate(raw) {
  const words = String(raw || "").trim().split(/\s+/).filter(Boolean);
  while (words.length > 0 && NAME_STOPWORDS.has(words[0].toLowerCase())) {
    words.shift();
  }
  while (words.length > 0 && NAME_STOPWORDS.has(words[words.length - 1].toLowerCase())) {
    words.pop();
  }
  if (words.length === 0) return null;
  if (words.some((w) => w.length < 2 || NAME_STOPWORDS.has(w.toLowerCase()))) return null;
  return words
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

function extractCustomerName(text) {
  const t = String(text || "").trim();

  // Pattern 1: "[Name] (ji) ne/ko/ka/se/la/kadun" anywhere (handles "Aaj Ramesh ko 500 diye" & "Sharma ji ne 2000 diye")
  const latinMarker = t.match(/\b([A-Za-z][a-zA-Z]{1,})(?:\s+(?:ji|bhai|saheb))?\s+(?:ne|ko|ka|ke|ki|se|la|kadun)\b/i);
  if (latinMarker) {
    const candidate = stripHonorificsAndSuffixes(latinMarker[1]);
    if (candidate.length >= 2 && !NAME_STOPWORDS.has(candidate.toLowerCase())) {
      return candidate.charAt(0).toUpperCase() + candidate.slice(1).toLowerCase();
    }
  }

  // Pattern 2: Devanagari "[Name] (जी) ने/को/का/से/ला/कडून"
  const devMarker = t.match(/([\u0900-\u097F]{2,})(?:\s+जी)?\s+(?:ने|को|का|के|की|से|ला|कडून)/u);
  if (devMarker) {
    const candidate = stripHonorificsAndSuffixes(devMarker[1]);
    if (candidate.length >= 2 && !NAME_STOPWORDS.has(candidate)) {
      return candidate;
    }
  }

  // Pattern 3: Devanagari attached suffix "रमेशने"
  const devAttached = t.match(/^([\u0900-\u097F]{2,}?)(?:ने|ला|कडून|को)(?:\s|$)/u);
  if (devAttached) {
    const candidate = stripHonorificsAndSuffixes(devAttached[1]);
    if (candidate.length >= 2 && !NAME_STOPWORDS.has(candidate)) {
      return candidate;
    }
  }

  // Pattern 4: English subject before verb (including "will give/pay/return", "is going to give", "gave me", lowercase STT names, and filler prefixes like "we ...")
  const engSubjectRe =
    /\b([A-Za-z][a-zA-Z]{1,}(?:\s+[A-Za-z][a-zA-Z]{1,})?)(?:\s+(?:ji|bhai|saheb|sir|person))?\s+(?:will\s+(?:definitely\s+)?(?:give|pay|return|send|clear|settle)|(?:is|are)\s+going\s+to\s+(?:give|pay|return|send)|has\s+to\s+(?:give|pay|return)|needs\s+to\s+(?:give|pay|return)|took|paid|gave|owes|borrowed|returned|promised|sent)\b/gi;
  for (const m of t.matchAll(engSubjectRe)) {
    const picked = pickEnglishNameCandidate(m[1]);
    if (picked) return picked;
  }

  // Pattern 5: English preposition / object ("give Ramesh 500", "gave 500 to ramesh", "received 500 from suresh")
  const engPrepRe =
    /\b(?:give|gave|paid|lent|from|to|by)\s+([A-Za-z][a-zA-Z]{1,}(?:\s+[A-Za-z][a-zA-Z]{1,})?)(?:\s+(?:ji|bhai|saheb|sir|person))?\b/gi;
  for (const m of t.matchAll(engPrepRe)) {
    const picked = pickEnglishNameCandidate(m[1]);
    if (picked) return picked;
  }

  // Pattern 6: Devanagari / Indic person name without postposition (e.g., "आयुष्मान ₹2000 लिया है परसों वापस देने वाला है")
  const tokens = t.split(/[\s,।]+/).filter(Boolean);
  let idx = 0;
  while (idx < tokens.length && NAME_STOPWORDS.has(tokens[idx].toLowerCase())) {
    idx += 1;
  }
  const devNameParts = [];
  while (idx < tokens.length && devNameParts.length < 2) {
    const tok = stripHonorificsAndSuffixes(tokens[idx]);
    if (!/^[\u0900-\u097F]{2,}$/u.test(tok) || NAME_STOPWORDS.has(tok)) break;
    devNameParts.push(tok);
    idx += 1;
  }
  if (devNameParts.length > 0 && idx < tokens.length) {
    const rest = tokens.slice(idx).join(" ");
    if (/(?:₹|\d|लिया|लिए|ली|दिया|दिए|दिये|उधार|वापस|देगा|जमा|मिला|बेचा|ले\s*गया)/u.test(rest)) {
      return devNameParts.join(" ");
    }
  }
  const indicFirst = t.match(/^([\u0980-\u0D7F]{2,}?)(?:কে|নে|ને|નુ|కి|కు|க்கு|ಗೆ|ਤੋਂ|ਨੂੰ|ന്)?(?:\s|$)/u);
  if (indicFirst && !NAME_STOPWORDS.has(indicFirst[1])) {
    return indicFirst[1];
  }

  return null;
}

function detectPaymentMode(text) {
  const t = String(text || "").toLowerCase();
  if (/\b(?:upi|gpay|google\s*pay|phone\s*pe|phonepe|paytm|bhim|online|qr)\b/.test(t) || /यूपीआई|फोनपे|गूगल\s*पे|पेटीएम/u.test(t)) return "upi";
  if (/\b(?:bank|neft|rtgs|imps|cheque|check|transfer|account)\b/.test(t) || /बैंक|चेक|ट्रांसफर/u.test(t)) return "bank";
  if (/\b(?:cash|nakad|rokda|rokh)\b|नकद|कैश/u.test(t)) return "cash";
  return null;
}

function extractPurposeNote(text) {
  const raw = String(text || "").trim();
  if (!raw) return null;
  // Strip leading "<Name> ne/ko/se " prefix so only the actual reason/occasion remains
  const afterSubject = raw.replace(
    /^(?:[A-Za-z\u0900-\u097F]+(?:\s+(?:ji|bhai|saheb|जी|भाई|साहब))?\s+(?:ne|ko|se|ka|ke|ki|ने|को|से|का|के|की)\s+)/iu,
    ""
  );
  const hindiReason = afterSubject.match(
    /([A-Za-z\u0900-\u097F][\w\u0900-\u097F\s]{1,36}?)\s+(?:ke\s+liye|k\s+liye|ke\s+waste|ke\s+vaaste|ka\s+saman|ka\s+maal|ka\s+bill|के\s+लिए|के\s+वास्ते|का\s+सामान|का\s+माल|की\s+दवाई)(?=$|[\s,।.!?])/iu
  );
  if (hindiReason) {
    const clean = hindiReason[0].trim();
    const cleanedTokens = clean.split(/\s+/).filter((tok) => !/^(?:jisme|usme|aur|and)$/i.test(tok));
    if (cleanedTokens.length >= 2) {
      return cleanedTokens
        .map((w, idx) => (idx === 0 && /^[a-z]/.test(w) ? w.charAt(0).toUpperCase() + w.slice(1) : w))
        .join(" ");
    }
  }
  const engReason = afterSubject.match(
    /\bfor\s+([A-Za-z][A-Za-z\s]{1,30}?)(?=\s+(?:\d|₹|rs|inr|rupees?|credit|udhaar|udhar|on|tomorrow|kal|parso|due|$))/i
  );
  if (engReason) {
    return `For ${engReason[1].trim()}`;
  }
  return null;
}

function extractDatesIST(text, baseDate = new Date()) {
  const lower = String(text || "").toLowerCase();
  const todayKey = toISTDateKey(baseDate);
  let transactionDate = todayKey;
  let dueDate = null;

  const isFutureCue =
    /\b(?:milenge|milega|dega|de\s*dega|dedega|dunga|denge|bhej\s*dega|chuka\s*dega|lauta\s*dega|vapas\s*karega|wapas\s*karega|vapas\s*de\s*dega|wapas\s*de\s*dega|wapas\s*dene\s*wal[ae]?|vapas\s*dene\s*wal[ae]?|dene\s*wal[ae]?|lautaega|lautayega|deil|karel|tak\s*dena|dena\s*hai|pay\s*back|return|will\s+(?:definitely\s+)?(?:give|pay|return|send|clear|settle)|(?:is|are)\s+going\s+to\s+(?:give|pay|return)|has\s+to\s+(?:give|pay|return))\b|मिलेगा|मिलेंगे|देगा|दे\s*देगा|भेज\s*देगा|चुका\s*देगा|लौटा\s*देगा|दूँगा|देंगे|वापस\s*करेगा|लौटाएगा|वापस\s*देने\s*वाल[ाेी]?|देने\s*वाल[ाेी]?|लौटाने\s*वाल[ाेी]?|वापस\s*देगा|देना\s*है/u.test(lower);
  const isPastCue =
    /\b(?:liya|liye|gaye|diya|diye|kiya|kiye|aaya|aaye|mila|mile|jama|kharida|becha|kharch|hua|hui|tha|thi|the|ghetle|dile|gave|paid|took|borrowed|returned|received|sent)\b|लिया|दिया|दिए|दिये|आया|मिला|जमा|खर्च|हुआ|था|थी|थे|दिले|घेतले/u.test(lower);

  // Explicit ISO date
  const iso = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (iso) {
    return { transactionDate: iso[1], dueDate: iso[1] };
  }

  // Numeric DD/MM or DD/MM/YYYY or DD-MM-YYYY
  const dmy = text.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/);
  if (dmy) {
    const day = parseInt(dmy[1], 10);
    const month = parseInt(dmy[2], 10);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      const [curY, curM, curD] = todayKey.split("-").map(Number);
      let year = dmy[3] ? (dmy[3].length === 2 ? 2000 + parseInt(dmy[3], 10) : parseInt(dmy[3], 10)) : curY;
      if (!dmy[3] && isFutureCue && (month < curM || (month === curM && day < curD))) {
        year += 1;
      }
      const dateStr = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      if (isFutureCue) dueDate = dateStr;
      else transactionDate = dateStr;
    }
  }

  // "5 tarikh ko" -> day of current month (or next month if future)
  const tarikh = lower.match(/(\d{1,2})\s*(?:tarikh|tareekh|tariq|तारीख|tarke\s*la|tarakhela|तारखेला)/u);
  if (tarikh) {
    const day = parseInt(tarikh[1], 10);
    if (day >= 1 && day <= 31) {
      const [y, m, d] = todayKey.split("-").map(Number);
      let year = y;
      let month = m;
      if (isFutureCue && day < d) {
        month += 1;
        if (month > 12) { month = 1; year += 1; }
      }
      const maxDay = new Date(year, month, 0).getDate();
      const clampedDay = Math.min(day, maxDay);
      const dateStr = `${year}-${String(month).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`;
      if (isFutureCue) dueDate = dateStr;
      else transactionDate = dateStr;
    }
  }

  const hasDayBeforeYesterday = /\bday\s+before\s+yesterday\b/i.test(lower);
  const hasDayAfterTomorrow = /\bday\s+after\s+tomorrow\b/i.test(lower);
  const datesClean = lower
    .replace(/\bday\s+before\s+yesterday\b/gi, " ")
    .replace(/\bday\s+after\s+tomorrow\b/gi, " ");

  if (hasDayBeforeYesterday) {
    transactionDate = addDaysIST(-2, baseDate);
  }

  // Contextual "kal" disambiguation (past vs future!) — avoid ASCII \b around Devanagari "कल"
  const hasKal = /\bkal\b/u.test(datesClean) || /(?:^|[\s,।.])कल(?=$|[\s,।.!?])/u.test(datesClean);
  if (hasKal) {
    if (isFutureCue) {
      dueDate = addDaysIST(1, baseDate);
    } else if (isPastCue) {
      transactionDate = addDaysIST(-1, baseDate);
    } else {
      dueDate = addDaysIST(1, baseDate);
    }
  } else {
    if (/\b(?:tomorrow|udya|kale|bihaan)\b|उद्या|बिहान/u.test(datesClean)) {
      dueDate = addDaysIST(1, baseDate);
    }
    if (/\b(?:yesterday|kaal)\b/u.test(datesClean)) {
      transactionDate = addDaysIST(-1, baseDate);
    }
  }

  if (hasDayAfterTomorrow) {
    dueDate = addDaysIST(2, baseDate);
  } else if (/\b(?:parso|parson|parsoo|parva)\b|परसों|परसो|परवा/u.test(datesClean)) {
    if (isPastCue && !isFutureCue) {
      transactionDate = addDaysIST(-2, baseDate);
    } else {
      dueDate = addDaysIST(2, baseDate);
    }
  }

  // "tarso / तरसों" (+3 days) and "narso / नरसों" (+4 days)
  if (/\b(?:tarso|tarson|tarsoo)\b|तरसों|तरसो/u.test(datesClean)) {
    if (isPastCue && !isFutureCue) transactionDate = addDaysIST(-3, baseDate);
    else dueDate = addDaysIST(3, baseDate);
  } else if (/\b(?:narso|narsoo)\b|नरसों|नरसो/u.test(datesClean)) {
    if (isPastCue && !isFutureCue) transactionDate = addDaysIST(-4, baseDate);
    else dueDate = addDaysIST(4, baseDate);
  }

  // "X din baad / after X days / चार दिन बाद" (convert word numbers before matching digits & avoid ASCII \b on Devanagari)
  let daysText = lower;
  for (const [w, n] of Object.entries(NUMBER_WORDS)) {
    if (n >= 1 && n <= 90) {
      const esc = w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      daysText = daysText.replace(new RegExp(`(^|\\s)${esc}(?=\\s|$)`, "g"), `$1${n}`);
    }
  }
  const daysMatch =
    daysText.match(/(\d+)\s*(?:din|days?|divas|दिन|दिवस)\s*(?:baad|mein|me|tak|ke\s*baad|later|nantar|बाद|में|तक|नंतर)(?=$|[\s.,!?।])/u) ||
    daysText.match(/\b(?:after|in)\s+(\d+)\s*(?:days?|din|divas)\b/);
  if (daysMatch) {
    dueDate = addDaysIST(parseInt(daysMatch[1], 10), baseDate);
  }

  // Weeks / Months ("agle hafte / 2 weeks / agle mahine / 1 month")
  const weeksMatch = daysText.match(/(\d+)\s*(?:hafta|hafte|weeks?|हफ्ते|सप्ताह)\s*(?:baad|mein|me|tak|later|बाद|में|तक)?(?=$|[\s.,!?।])/u);
  if (weeksMatch) {
    dueDate = addDaysIST(parseInt(weeksMatch[1], 10) * 7, baseDate);
  } else if (/\b(?:next\s*week|agle\s*hafte|pudhchya\s*aathavdyat|is\s*hafte\s*ke\s*ant)\b|अगले\s+हफ्ते/u.test(lower)) {
    dueDate = addDaysIST(7, baseDate);
  }
  if (/\b(?:pichle\s*hafte|last\s*week)\b|पिछले\s+हफ्ते/u.test(lower)) {
    transactionDate = addDaysIST(-7, baseDate);
  }
  const monthsMatch = daysText.match(/(\d+)\s*(?:mahina|mahine|months?|महीना|महीने)\s*(?:baad|mein|me|tak|बाद|में|तक)?(?=$|[\s.,!?।])/u);
  if (monthsMatch) {
    dueDate = addDaysIST(parseInt(monthsMatch[1], 10) * 30, baseDate);
  } else if (/\b(?:next\s*month|agle\s*mahine|pudhchya\s*mahinyat)\b|अगले\s+महीने/u.test(lower)) {
    dueDate = addDaysIST(30, baseDate);
  }

  // Weekday target ("somvar ko", "next monday")
  const weekdayMap = [
    ["ravivar|sunday|रविवार|itwar|इतवार", 0],
    ["somvar|somwar|monday|सोमवार", 1],
    ["mangalvar|mangalwar|tuesday|मंगलवार", 2],
    ["budhvar|budhwar|wednesday|बुधवार", 3],
    ["guruvar|guruwar|brihaspativar|thursday|गुरुवार", 4],
    ["shukravar|shukrawar|friday|शुक्रवार", 5],
    ["shanivar|shaniwar|saturday|शनिवार", 6],
  ];
  for (const [pattern, targetDay] of weekdayMap) {
    if (new RegExp(`(?:^|[\\s,])${pattern}(?=$|[\\s,।.!?])`, "iu").test(lower)) {
      const istMid = new Date(`${todayKey}T12:00:00+05:30`);
      const curDay = istMid.getUTCDay();
      let delta = (targetDay - curDay + 7) % 7;
      if (delta === 0) delta = 7;
      if (isPastCue && !isFutureCue) transactionDate = addDaysIST(delta - 7, baseDate);
      else dueDate = addDaysIST(delta, baseDate);
      break;
    }
  }

  return { transactionDate, dueDate };
}

function classifyType(text, customerName) {
  const lower = String(text || "").toLowerCase();

  const isAdvance = /\badvance\b|अग्रिम|एडवांस/u.test(lower);
  const isCashbookOut =
    /\b(?:kharcha|kharch|expense|spent|bought|petrol|diesel|fuel|rent|kiraya|kiraaya|salary|pagar|wages|electricity|chai|tea|nashta|samosa|snack|transport|maintenance|bhada|bhade|doodh\s+ke.*cash|cash\s+mein\s+diye)\b/u.test(lower) ||
    /खर्च|खर्चा|किराया|पेट्रोल|सैलरी|भाडे|चाय|नाश्ता/u.test(lower);
  const isCashbookIn =
    /\b(?:sales|bikri|becha|bechi|income|revenue|kamai|aamdani|galla|vikri|utpanna|profit|dhanda)\b/u.test(lower) ||
    /बिक्री|बेचा|बेची|कमाई|गल्ला|उत्पन्न/u.test(lower);

  const hasExplicitUdhaar = /\b(?:udhaar|udhar|credit|baaki|baki|lene\s+hain|lena\s+hai|owes|borrow|lent|took\s+credit|udhaar\s+likho)\b|उधार|बाकी|लेने\s+हैं/u.test(lower);
  const hasNamedCustomerCreditIntent =
    Boolean(customerName) &&
    (/\b(?:ne|ko|ke\s+liye)\b|ने|को|के\s+लिए/u.test(lower)) &&
    (/\b(?:liya|liye|le\s+gaya|udhaar|udhar|dega|vapas|wapas)\b|लिया|लिए|उधार|देगा|वापस/u.test(lower)) &&
    !/\b(?:kharch|kharcha|expense|spent|bikri|sales|galla)\b|खर्च|खर्चा|बिक्री|गल्ला/u.test(lower);

  // Explicit shop cash expenses (no customer udhaar / customer loan-for-purpose intent)
  if (isCashbookOut && !hasExplicitUdhaar && !hasNamedCustomerCreditIntent) {
    return { type: "cashbook_out", isAdvance: false, isCashbook: true, ambiguous: false };
  }
  if (isCashbookIn && !hasExplicitUdhaar && !hasNamedCustomerCreditIntent) {
    return { type: "cashbook_in", isAdvance: false, isCashbook: true, ambiguous: false };
  }

  // Advance payment from customer
  if (isAdvance && (/\b(?:diya|diye|mila|aaya|paid|jama|received)\b/u.test(lower) || /दिया|दिए|मिला|आया|जमा/u.test(lower))) {
    return { type: "payment", isAdvance: true, isCashbook: false, ambiguous: false };
  }

  // Future promise / receivable ("Kal 500 milenge", "vapas karega", "परसों वापस देने वाला है", "सुनील ने 4000 लिया है परसों वापस देगा")
  const hasFuturePromise =
    /\b(?:milenge|milega|dega|de\s*dega|dedega|denge|bhej\s*dega|chuka\s*dega|vapas\s*karega|wapas\s*karega|vapas\s*de\s*dega|wapas\s*de\s*dega|wapas\s*dene\s*wal[ae]?|vapas\s*dene\s*wal[ae]?|dene\s*wal[ae]?|lautaega|lautayega|will\s+(?:definitely\s+)?(?:give|pay|return|send|clear|settle)|(?:is|are)\s+going\s+to\s+(?:give|pay|return|send)|has\s+to\s+(?:give|pay|return)|needs\s+to\s+(?:give|pay|return)|give\s+me\s+back|pay\s+(?:me\s+)?back|parat\s*karel|deil)\b|मिलेंगे|मिलेगा|वापस\s*करेगा|लौटाएगा|देगा|दे\s*देगा|भेज\s*देगा|चुका\s*देगा|देंगे|लौटाएंगे|वापस\s*देने\s*वाल[ाेी]?|देने\s*वाल[ाेी]?|लौटाने\s*वाल[ाेी]?|वापस\s*देगा/u.test(lower);
  const hasPastReceiptBeforePromise =
    /\b(?:ne\s+(?:[\w₹.,\s]+\s+)?(?:diya|diye|bheja)|jama\s+kiye?|wapas\s+kiye?|gave\s+(?:me|us)|paid\s+(?:me|us)|sent\s+(?:me|us)|returned\s+(?:me|to\s+me))\b/u.test(lower) ||
    /(?:ने|जी\s*ने)\s+(?:[\d₹rs.,\s]+)?(?:दिया|दिए|दिये|भेजा)/u.test(lower);
  if (hasFuturePromise && !hasPastReceiptBeforePromise) {
    return { type: "credit", isAdvance: false, isCashbook: false, ambiguous: false };
  }

  // Explicit payment RECEIVED from customer ("रमेश ने ₹500 वापस दिए", "Suresh se 500 liye", "Suresh se 1000 rupaye mil gaye", "Ramesh gave me 500 yesterday")
  const hasSeLiyePayment =
    !hasExplicitUdhaar &&
    (/\bse\s+(?:[\w₹.,\s]+\s+)?(?:liya|liye|li|mile|mila|mil\s*(?:gaya|gaye|gayi|gya)|aaye|aaya|vasul|vasuli)\b/i.test(lower) ||
      /(?:^|[\s\u0900-\u097F])से\s+(?:[\u0900-\u097F\d₹rs.,\s]+)?(?:लिया|लिए|ली|मिले|मिला|मिल\s*(?:गया|गए|गई)|आए|आया|वसूले|वसूल|प्राप्त)(?=$|[\s.,!?।])/u.test(lower));

  const hasEnglishReceiptFromCustomer =
    /\b(?:gave|paid|sent|returned|transferred)\s+(?:me|us)\b/i.test(lower) ||
    (/\b(?:received|got|collected)\b/i.test(lower) && !/\b(?:took|borrowed|lent|udhaar|udhar|credit)\b/i.test(lower));

  const hasPaymentReceived =
    hasSeLiyePayment ||
    hasEnglishReceiptFromCustomer ||
    /\b(?:jama\s*(?:kiya|kiye|hua|hui|kar|zale)?|wapas\s*(?:kiya|kiye|diya|diye|aaya|aaye|mila|mile)|vapas\s*(?:kiya|kiye|diya|diye|aaya|aaye|mila|mile)|chuka\s*diya|chukta\s*kiya|vasuli|vasul|bharpai|mil\s*(?:gaya|gaye|gayi|gya)|mila|mile|aaya|aale|received|paid\s+me|paid\s+back|settled?|settle\s*kar\s*do|adjust\s*kar\s*do|cleared|kadun\s*aale)\b/u.test(lower) ||
    /जमा|वापस\s*(?:दिया|दिए|दिये|किया|किए|किये|मिला|मिले|आया|आए|लौटाया|लौटाए)|वसूली|मिल\s*(?:गया|गए|गई)|मिला|मिले|आया|प्राप्त|चुका\s*(?:दिया|दिए)|चुकता|भुगतान|परत\s*(?:दिले|आले)|आले/u.test(lower) ||
    (/\bne\s+(?:[\w₹.,\s]+\s+)?(?:diya|diye|bheja|bheje|jama|wapas|vapas)\b/i.test(lower) && !/\bne\s+(?:[\w₹.,\s]+\s+)?(?:udhaar|udhar|credit)\s+(?:liya|liye|diya|diye)\b/i.test(lower)) ||
    /(?:^|[\s\u0900-\u097F])(?:ने|जी\s*ने)\s+(?:[\u0900-\u097F\d₹rs.,\s]+)?(?:दिया|दिए|दिये|भेजा|भेजे|दिला|दिले)(?=$|[\s.,!?।])/u.test(lower);

  // Explicit credit GIVEN to customer ("Ramesh ko 500 diye", "Ramesh ne udhaar liya", "I gave Ramesh 500")
  const hasCreditGiven =
    hasExplicitUdhaar ||
    (!hasSeLiyePayment &&
      !hasEnglishReceiptFromCustomer &&
      (/\b(?:ko\s+(?:[\d₹rs.,\s\w]+\s+)?(?:diya|diye|de\s+diya)|diya|diye|dile|ghetle|liya|liye|le\s+gaya|le\s+liya|lene\s+hain|lena\s+hai|owes|gave|give|borrowed|lent)\b/u.test(lower) ||
        /उधार|लिया|लिए|दे\s+दिया|लेने\s+हैं|को\s+(?:[\d₹rs.,\s]+)?(?:दिया|दिए|दिये)/u.test(lower)));

  // Priority: "X ne ... diya/diye/wapas", "X se <amt> liye", or "X gave me <amt>" -> payment
  if (
    hasPaymentReceived &&
    !/\b(?:udhaar\s+(?:liya|liye|diya|diye|likho)|ko\s+\d+.*(?:udhaar|diya|diye))\b/i.test(lower) &&
    !/(?:उधार\s*(?:लिया|लिए|ली|दिया|दिए|लिखो|घेतले)|को\s+(?:[\d₹rs.,\s]+)?(?:उधार|दिया|दिए|दिये))/u.test(lower)
  ) {
    return { type: "payment", isAdvance, isCashbook: false, ambiguous: false };
  }

  // If "Suresh ko 200 aur udhaar diya" or "Ramesh ne kal 500 ka udhaar liya" -> credit
  if (hasCreditGiven) {
    return { type: "credit", isAdvance: false, isCashbook: false, ambiguous: false };
  }

  // Ambiguous phrasing MUST stay null so the merchant explicitly confirms direction
  return {
    type: null,
    isAdvance: false,
    isCashbook: false,
    ambiguous: true,
  };
}

function isNonEntryQuery(text) {
  const raw = String(text || "").trim();
  if (!raw) return false;
  const lower = raw.toLowerCase();

  // Percentage / GST / tax math queries are NEVER ledger entries (unless explicit udhaar/discount entry action)
  const hasPercentOrGst =
    /\d+\s*%/.test(lower) ||
    /\b(?:gst|cgst|sgst|igst|percent|percentage|tax\s+on|inclusive|exclusive)\b/i.test(lower) ||
    /जीएसटी|सीजीएसटी|एसजीएसटी|प्रतिशत|ટકા|শতাংশ|జీఎస్టీ|ஜிஎஸ்டி|ಜಿಎಸ್‌ಟಿ|ਜੀਐਸਟੀ|ജിഎസ്ടി|ଜିଏସଟି/u.test(raw);
  if (hasPercentOrGst && !/\b(?:udhaar|udhar|baki|baaki|diya|liya)\b|उधार|बाकी|लिया|दिया/u.test(lower)) return true;

  // Explicit entry recording verbs bypass generic question detection
  const hasExplicitRecordCommand =
    /\b(?:likho|likh|add\s+entry|save\s+entry|record\s+entry|entry\s+kar|udhaar\s+likho)\b|लिखो|लिख\s+दो|लिख\s+दीं|एंट्री\s+कर/u.test(lower);
  if (hasExplicitRecordCommand) return false;

  if (/[?？]\s*$/.test(raw)) return true;

  const hasQuestionPhrase =
    /\b(?:how\s+much|how\s+many|what\s+is|what's|who\s+owes|which\s+customer|tell\s+me|show\s+me|check\s+balance|summary|forecast|predict|report|kitna|kitne|kitni|kiska|kiske|kisko|kon|kaun|kya\s+|batao|bataiye|dikhao|sanga|kone|kiti|ketla|koto|entha|evvalavu|eshtu|kinna|ethra|ketna|kete)\b/i.test(lower) ||
    /(?:कितना|कितने|कितनी|क्या|कौन|किसका|किसके|किसको|बताओ|बताइए|बताएं|बताएँ|दिखाओ|सांगा|किती|कोणाकडे|કેટલા|કોના|જણાવો|কত|কার|বলুন|ఎంత|ఎవరి|చెప్పండి|எவ்வளவு|யாரிடம்|சொல்லுங்கள்|ಎಷ್ಟು|ಯಾರ|ತಿಳಿಸಿ|ਕਿੰਨਾ|ਕਿਸ|ਦੱਸੋ|എത്ര|ആരിൽ|പറയൂ|केतना|केकरा|बताव|କେତେ|କାହା|କୁହନ୍ତୁ)/u.test(raw);

  return hasQuestionPhrase;
}

function splitCompoundClauses(raw) {
  return String(raw || "")
    .split(
      /(?:,|\n|;|\band\b|\baur\b|\bani\b|\bjisme(?:\s+se)?\b|\busme(?:\s+se)?\b|\btoh\b|\bphir\b|\bout\s+of\s+which\b|और|तथा|आणि|जिसमें(?:\s+से)?|उसमें(?:\s+से)?|तो(?=\s)|(?=\s*(?:\bbaki\b|\bbaaki\b|\bremaining\b|\brest\b|बाकी|शेष)\b)|(?<=\b(?:liya|liye|diya|diye|mila|mile|jama|dega|chhut|discount|paid|cut\s*gaya|kat\s*gaya|adjust|ka\s+maal|ka\s+saman|ka\s+bill)|लिया|लिए|दिया|दिए|मिला|जमा|देगा|छूट)\s+(?=(?:₹\s*)?\d[\d,]*(?!\s*(?:din|days?|hafta|hafte|weeks?|tarikh|tareekh|mahine|months?|%|percent))))/iu
    )
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);
}

function extractCompoundTransactions(raw, processed, baseDate = new Date()) {
  const lower = processed.toLowerCase();
  const { transactionDate, dueDate } = extractDatesIST(processed, baseDate);
  const sharedName = extractCustomerName(processed);
  const purposeNote = extractPurposeNote(raw);

  // PnC Pattern 1: Old pending balance + today's purchase = total combined ("purana 1000 tha aaj 2000 liya total 3000")
  const carryForwardMatch = lower.match(
    /(?:purana|pichla|phele\s*ka|pehle\s*ka|old|previous|पहले\s*का|पुराना|पिछला)[^\d₹]*(\d[\d,]*)[^\d]*(?:aaj|new|aur|today|आज|नया)[^\d₹]*(\d[\d,]*)[^\d]*(?:total|kul|milakar|कुल|मिलाकर)[^\d₹]*(\d[\d,]*)/iu
  );
  if (carryForwardMatch) {
    const oldAmt = parseFloat(carryForwardMatch[1].replace(/,/g, ""));
    const newAmt = parseFloat(carryForwardMatch[2].replace(/,/g, ""));
    const totalAmt = parseFloat(carryForwardMatch[3].replace(/,/g, ""));
    if (oldAmt > 0 && newAmt > 0 && Math.abs(oldAmt + newAmt - totalAmt) <= 1) {
      return {
        isCompoundSingle: true,
        item: {
          customerName: sharedName,
          amount: Math.round(newAmt * 100) / 100,
          type: "credit",
          paymentMode: null,
          isCashbook: false,
          isAdvance: false,
          transactionDate,
          dueDate,
          note: `आज नया उधार ₹${newAmt.toLocaleString("en-IN")} (पिछला ₹${oldAmt.toLocaleString("en-IN")} मिलाकर कुल ₹${totalAmt.toLocaleString("en-IN")})`,
        },
      };
    }
  }

  // PnC Pattern 2: Gross Credit / Bill − Deduction (Prior balance cut / cash paid / UPI paid / return / discount) => Remaining Udhaar
  // e.g. "sunil ne 4000 ka udhar liya jisme uske phele ke 1000 ka balance cut gaya toh baki udhar 3000"
  const clauses = splitCompoundClauses(processed);
  const amountsWithClause = clauses
    .map((seg) => ({ seg, amount: extractAmount(seg) }))
    .filter((x) => Number(x.amount) > 0);

  const hasDeductionStructure =
    /\b(?:jisme|usme|out\s+of\s+which|balance\s*(?:cut|kat|adjust|less|deduct|minus)|(?:cut|kat)\s*(?:gaya|gaye|gayi|hua)|adjust|chhut|discount|wapas\s*kar|jama|cash\s*(?:diya|diye|paid)|upi\s*(?:kiya|diya|paid)|baki\s*(?:udhar|udhaar)?|baaki|remaining|rest)\b|जिसमें|उसमें|कट\s*(?:गया|गए|गई)|समायोजन|छूट|जमा|वापस\s*कर|बाकी|शेष/iu.test(lower);

  if (
    amountsWithClause.length >= 2 &&
    hasDeductionStructure &&
    (!/\b(?:and|aur|ani)\b|और|तथा|आणि/iu.test(lower) ||
      /\b(?:jisme|usme|balance\s*cut|cut\s*gaya|kat\s*gaya|baki\s*udhar|baaki\s*udhaar|toh\s*baki|toh\s*baaki)\b|जिसमें|कट\s*गया|बाकी\s*उधार|तो\s*बाकी/iu.test(lower))
  ) {
    const gross = amountsWithClause[0].amount;
    const second = amountsWithClause[1].amount;
    const third = amountsWithClause[2]?.amount ?? null;
    const mathValid3 = third !== null && Math.abs(gross - second - third) <= 1 && gross > second;
    const secondIsRemainderMention =
      amountsWithClause.length === 2 &&
      (/\b(?:baki|baaki|remaining|rest)\b|बाकी|शेष/iu.test(amountsWithClause[1].seg) ||
        /\b(?:jisme|usme)\b.*?(?:cut|adjust|jama|cash|upi|paid|diya|discount|chhut)/iu.test(lower) === false);

    if (mathValid3 || (gross > second && !secondIsRemainderMention)) {
      const deductAmt = second;
      const netRem = mathValid3 ? third : Math.round((gross - deductAmt) * 100) / 100;
      const midLower = amountsWithClause[1].seg.toLowerCase();
      const isDiscount = /\b(?:discount|chhut|less|kam)\b|छूट|कम/iu.test(midLower);

      if (isDiscount) {
        return {
          isCompoundSingle: true,
          item: {
            customerName: sharedName,
            amount: netRem,
            type: "credit",
            paymentMode: null,
            isCashbook: false,
            isAdvance: false,
            transactionDate,
            dueDate,
            note: `₹${gross.toLocaleString("en-IN")} बिल − ₹${deductAmt.toLocaleString("en-IN")} छूट = शेष ₹${netRem.toLocaleString("en-IN")} उधार`,
          },
        };
      }

      const detectedMode = detectPaymentMode(midLower);
      const isInstantCashOrUpi =
        Boolean(detectedMode) &&
        !/\b(?:phele|pehle|pahle|purana|balance\s*cut|cut\s*gaya|kat\s*gaya|old|पहले|पुराना|कट)\b/iu.test(lower);
      const paymentMode = isInstantCashOrUpi ? detectedMode : "other";
      const isReturnGoods = /\b(?:wapas|vapas|return)\b|वापस/iu.test(midLower);

      const creditNote = purposeNote
        ? `${purposeNote} · कुल उधार ₹${gross.toLocaleString("en-IN")}`
        : `नया उधार (₹${gross.toLocaleString("en-IN")})`;
      const adjustNote = isReturnGoods
        ? `सामान वापसी कटौती (₹${deductAmt.toLocaleString("en-IN")}) · शेष उधार ₹${netRem.toLocaleString("en-IN")}`
        : isInstantCashOrUpi
        ? `तुरंत ${paymentMode.toUpperCase()} भुगतान · शेष उधार ₹${netRem.toLocaleString("en-IN")}`
        : `पिछला ₹${deductAmt.toLocaleString("en-IN")} बैलेंस कटौती / समायोजन · शेष उधार ₹${netRem.toLocaleString("en-IN")}`;

      const items = [
        {
          customerName: sharedName,
          amount: Math.round(gross * 100) / 100,
          type: "credit",
          paymentMode: null,
          isCashbook: false,
          transactionDate,
          dueDate,
          note: creditNote,
          needsClarification: !sharedName,
          confidence: sharedName ? 0.9 : 0.65,
          source: "rule-based",
          raw,
        },
        {
          customerName: sharedName,
          amount: Math.round(deductAmt * 100) / 100,
          type: "payment",
          paymentMode,
          isCashbook: false,
          transactionDate,
          dueDate: null,
          note: adjustNote,
          needsClarification: !sharedName,
          confidence: sharedName ? 0.9 : 0.65,
          source: "rule-based",
          raw,
        },
      ];

      return {
        isCompoundMulti: true,
        items,
        netRemaining: netRem,
        netSummary: `₹${gross.toLocaleString("en-IN")} − ₹${deductAmt.toLocaleString("en-IN")} = ₹${netRem.toLocaleString("en-IN")} शेष उधार`,
      };
    }
  }

  // PnC Pattern 3: Split Installments ("4000 liya, 2000 kal dega aur 2000 agle hafte dega")
  if (amountsWithClause.length === 3) {
    const g = amountsWithClause[0].amount;
    const p1 = amountsWithClause[1].amount;
    const p2 = amountsWithClause[2].amount;
    const d1 = extractDatesIST(amountsWithClause[1].seg, baseDate);
    const d2 = extractDatesIST(amountsWithClause[2].seg, baseDate);
    if (Math.abs(p1 + p2 - g) <= 1 && (d1.dueDate || d2.dueDate)) {
      const items = [
        {
          customerName: sharedName,
          amount: Math.round(p1 * 100) / 100,
          type: "credit",
          paymentMode: null,
          isCashbook: false,
          transactionDate,
          dueDate: d1.dueDate || dueDate,
          note: `किस्त 1/2 · कुल ₹${g.toLocaleString("en-IN")}`,
          needsClarification: !sharedName,
          confidence: sharedName ? 0.88 : 0.6,
          source: "rule-based",
          raw: amountsWithClause[1].seg,
        },
        {
          customerName: sharedName,
          amount: Math.round(p2 * 100) / 100,
          type: "credit",
          paymentMode: null,
          isCashbook: false,
          transactionDate,
          dueDate: d2.dueDate || dueDate,
          note: `किस्त 2/2 · कुल ₹${g.toLocaleString("en-IN")}`,
          needsClarification: !sharedName,
          confidence: sharedName ? 0.88 : 0.6,
          source: "rule-based",
          raw: amountsWithClause[2].seg,
        },
      ];
      return {
        isCompoundMulti: true,
        items,
        netRemaining: g,
        netSummary: `₹${p1.toLocaleString("en-IN")} + ₹${p2.toLocaleString("en-IN")} = ₹${g.toLocaleString("en-IN")} (2 किस्तें)`,
      };
    }
  }

  // PnC Pattern 4: Independent Multi-Customer / Multi-Action clauses (with customer name inheritance)
  const rawSegments = String(raw || "")
    .split(/(?:,|\n|;|\band\b|\baur\b|\bani\b|और|तथा|आणि)/iu)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);
  const richSegments = rawSegments.filter((seg) => extractAmount(preProcessText(seg)) !== null);
  if (richSegments.length >= 2) {
    let lastCustomer = sharedName;
    const items = richSegments.slice(0, 10).map((seg) => {
      const segProc = preProcessText(seg);
      const amt = extractAmount(segProc);
      const segName = extractCustomerName(segProc);
      const segDates = extractDatesIST(segProc, baseDate);
      const segCls = classifyType(segProc, segName || lastCustomer);
      const effectiveName = segCls.isCashbook ? null : segName || lastCustomer || null;
      if (segName && !segCls.isCashbook) lastCustomer = segName;
      const segMode =
        segCls.type === "payment" || segCls.isCashbook ? detectPaymentMode(segProc) || "cash" : null;
      const segPurpose = extractPurposeNote(seg);
      return {
        customerName: effectiveName,
        amount: amt ? Math.round(amt * 100) / 100 : null,
        type: segCls.type,
        paymentMode: segMode,
        isCashbook: segCls.isCashbook,
        transactionDate: segDates.transactionDate,
        dueDate: segCls.type === "payment" ? null : segDates.dueDate,
        note: segPurpose || seg,
        needsClarification: Boolean(!amt || !segCls.type || segCls.ambiguous || (!segCls.isCashbook && !effectiveName)),
        confidence: amt && segCls.type && (segCls.isCashbook || effectiveName) ? 0.88 : 0.5,
        source: "rule-based",
        raw: seg,
      };
    });
    return {
      isCompoundMulti: true,
      items,
      netRemaining: null,
      netSummary: null,
    };
  }

  return null;
}

function ruleBasedParse(text, baseDate = new Date()) {
  const raw = String(text || "").trim();
  if (isNonEntryQuery(raw)) {
    return {
      customerName: null,
      amount: null,
      type: null,
      paymentMode: null,
      isCashbook: false,
      isAdvance: false,
      isQuery: true,
      isMultiEntry: false,
      items: [],
      transactionDate: toISTDateKey(baseDate),
      dueDate: null,
      note: null,
      needsClarification: true,
      confidence: 0.9,
      source: "rule-based",
      raw,
    };
  }

  const processed = preProcessText(raw);
  const compound = extractCompoundTransactions(raw, processed, baseDate);

  if (compound?.isCompoundMulti && Array.isArray(compound.items) && compound.items.length >= 2) {
    const lead = compound.items[0];
    return {
      customerName: lead.customerName,
      amount: lead.amount,
      type: lead.type,
      paymentMode: lead.paymentMode,
      isCashbook: lead.isCashbook,
      isAdvance: false,
      isQuery: false,
      isMultiEntry: true,
      items: compound.items,
      netRemaining: compound.netRemaining ?? null,
      netSummary: compound.netSummary ?? null,
      transactionDate: lead.transactionDate,
      dueDate: lead.dueDate,
      note: compound.netSummary || `Multiple entries detected — review separately: ${raw}`,
      needsClarification: true,
      confidence: 0.88,
      source: "rule-based",
      raw,
    };
  }

  if (compound?.isCompoundSingle && compound.item) {
    const it = compound.item;
    return {
      ...it,
      isQuery: false,
      isMultiEntry: false,
      items: [],
      needsClarification: Boolean(!it.amount || !it.type || (!it.isCashbook && !it.customerName)),
      confidence: it.customerName && it.amount ? 0.9 : 0.65,
      source: "rule-based",
      raw,
    };
  }

  const amount = extractAmount(processed);
  const customerName = extractCustomerName(processed);
  const { transactionDate, dueDate } = extractDatesIST(processed, baseDate);
  // Detect Supplier / Vyapari / Wholesaler intent so it NEVER lands in the normal Customer ledger.
  const isSupplierIntent =
    /\b(?:vyapari|supplier|wholesal(?:e|er)|distributor|vendor|stockist)\b/i.test(raw) ||
    /व्यापारी|सप्लायर|होलसेल|थोक\s*विक्रेता|थोक|डिस्ट्रीब्यूटर/u.test(raw);
  const supplierPaymentCue =
    /\b(?:paid|payment|pay\s*kiya|bhugtan|diya|diye|chukaya|settle)\b/i.test(raw) ||
    /भुगतान|पे\s*किया|पेमेंट|चुकाया|चुका\s*दिया|जमा\s*किया/u.test(raw);
  const supplierPurchaseCue =
    /\b(?:udhaar\s*chhod[ae]|udhar\s*chhod[ae]|wholesale|maal\s*liya|stock\s*liya|purchase|bill|pending|baaki|baki)\b/i.test(raw) ||
    /उधार\s*छोड़[ाेे]|बाकी|होलसेल|थोक|माल\s*लिया|खरीद|स्टॉक/u.test(raw);
  const supplierAction = isSupplierIntent
    ? supplierPurchaseCue && !/भुगतान|पे\s*किया|पेमेंट|paid|bhugtan/iu.test(raw)
      ? "purchase"
      : supplierPaymentCue
      ? "payment"
      : "purchase"
    : null;

  const cls = classifyType(processed, isSupplierIntent ? null : customerName);
  const paymentMode =
    isSupplierIntent
      ? supplierAction === "payment"
        ? detectPaymentMode(processed) || "cash"
        : null
      : cls.type === "payment" || cls.isCashbook
      ? detectPaymentMode(processed) || "cash"
      : null;
  const purposeNote = extractPurposeNote(raw);

  const resolvedType = isSupplierIntent ? (supplierAction === "payment" ? "payment" : "credit") : cls.type;
  const needsClarification = isSupplierIntent
    ? amount === null
    : amount === null ||
      !resolvedType ||
      cls.ambiguous ||
      (!cls.isCashbook && !customerName);

  let confidence = 0.25;
  if (amount !== null) confidence += 0.30;
  if (resolvedType && !cls.ambiguous) confidence += 0.25;
  if (isSupplierIntent || cls.isCashbook || customerName) confidence += 0.15;
  if (dueDate) confidence += 0.05;
  confidence = Math.min(0.95, parseFloat(confidence.toFixed(2)));

  let note = purposeNote || raw;
  if (cls.isAdvance) {
    note = `Advance payment: ${purposeNote || raw}`;
  } else if (/\badjust\b/i.test(raw)) {
    note = `Adjustment against old udhaar: ${raw}`;
  }

  return {
    customerName: isSupplierIntent || cls.isCashbook ? null : customerName,
    supplierName: isSupplierIntent ? customerName || null : null,
    isSupplierIntent,
    supplierAction,
    amount,
    type: resolvedType,
    paymentMode,
    isCashbook: isSupplierIntent ? false : cls.isCashbook,
    isAdvance: isSupplierIntent ? false : cls.isAdvance,
    isQuery: false,
    isMultiEntry: false,
    items: [],
    transactionDate,
    dueDate: resolvedType === "payment" ? null : dueDate,
    note: note.slice(0, 500),
    needsClarification,
    confidence,
    source: "rule-based",
    raw,
  };
}

const isCompleteAiParse = (res) =>
  Boolean(
    res &&
      (res.isQuery ||
        (res.isMultiEntry && Array.isArray(res.items) && res.items.length >= 2) ||
        (Number(res.amount) > 0 &&
          ["credit", "payment", "cashbook_in", "cashbook_out"].includes(res.type) &&
          (res.isCashbook || Boolean(sanitizeCustomerName(res.customerName)))))
  );

const mergeWithFallback = (primary, secondary) => {
  if (!primary) return secondary;
  if (!secondary) return primary;
  if (primary.isQuery) return primary;

  // Prefer multi-receipt items if either LLM or deterministic PnC detected structured multiple receipts
  const primaryItems = Array.isArray(primary.items) && primary.items.length >= 2 ? primary.items : null;
  const secondaryItems = Array.isArray(secondary.items) && secondary.items.length >= 2 ? secondary.items : null;
  const mergedItems = primaryItems || secondaryItems;
  if (mergedItems) {
    const filledItems = mergedItems.map((it, idx) => {
      const fb = secondaryItems?.[idx] || secondary;
      const itType = it.type || fb?.type || null;
      return {
        ...it,
        customerName:
          itType === "cashbook_in" || itType === "cashbook_out"
            ? null
            : sanitizeCustomerName(it.customerName) || sanitizeCustomerName(fb?.customerName) || null,
        dueDate: itType === "payment" ? null : it.dueDate || (idx === 0 ? secondary.dueDate : fb?.dueDate) || null,
        transactionDate: it.transactionDate || secondary.transactionDate || toISTDateKey(),
      };
    });
    const lead = filledItems[0];
    return {
      ...secondary,
      ...primary,
      customerName: lead.customerName,
      amount: lead.amount,
      type: lead.type,
      paymentMode: lead.paymentMode,
      isCashbook: lead.isCashbook,
      isMultiEntry: true,
      items: filledItems,
      netRemaining: primary.netRemaining ?? secondary.netRemaining ?? null,
      netSummary: primary.netSummary || secondary.netSummary || null,
      transactionDate: lead.transactionDate,
      dueDate: lead.dueDate,
      note: primary.netSummary || secondary.netSummary || primary.note || secondary.note,
      needsClarification: true,
      confidence: Math.max(Number(primary.confidence || 0), 0.88),
    };
  }

  const mergedType = primary.type || secondary.type || null;
  const isCashbook = mergedType === "cashbook_in" || mergedType === "cashbook_out";
  const mergedAmount = Number(primary.amount) > 0 ? primary.amount : Number(secondary.amount) > 0 ? secondary.amount : null;
  const mergedName = isCashbook
    ? null
    : sanitizeCustomerName(primary.customerName) || sanitizeCustomerName(secondary.customerName) || null;
  const mergedDue = mergedType === "payment" ? null : primary.dueDate || secondary.dueDate || null;
  const genericNotes = new Set(["credit entry", "payment received", "credit", "payment", ""]);
  const primaryNoteClean = String(primary.note || "").trim();
  const mergedNote =
    !primaryNoteClean || genericNotes.has(primaryNoteClean.toLowerCase())
      ? secondary.note || primary.note || null
      : primary.note;
  const needsClarification = Boolean(
    primary.isMultiEntry ||
      secondary.isMultiEntry ||
      !mergedAmount ||
      !mergedType ||
      (!isCashbook && !mergedName)
  );
  return {
    ...secondary,
    ...primary,
    customerName: mergedName,
    amount: mergedAmount,
    type: mergedType,
    isCashbook,
    transactionDate: primary.transactionDate || secondary.transactionDate || toISTDateKey(),
    dueDate: mergedDue,
    note: mergedNote,
    needsClarification,
    confidence: needsClarification
      ? Math.min(0.65, Number(primary.confidence || secondary.confidence || 0.5))
      : Math.max(Number(primary.confidence || 0), Number(secondary.confidence || 0), 0.88),
  };
};

/**
 * processVoiceInput(text)
 * Rejects non-entry questions/GST math up front, otherwise lets configured LLM
 * providers parse concurrently via Promise.any (requiring a complete parse so a
 * fast partial provider never drops customerName), merging with local fallback if needed.
 */
const processVoiceInput = async (text) => {
  const local = ruleBasedParse(text);
  if (local.isQuery) {
    return local;
  }

  // Single parallel race across all configured AI providers via Promise.any (no serial waterfall)
  const partialResults = [];
  const acceptComplete = (r, label) => {
    if (isCompleteAiParse(r)) return r;
    if (r && (r.amount || r.type || r.customerName || r.dueDate)) {
      partialResults.push(r);
    }
    return Promise.reject(new Error(`${label} incomplete`));
  };

  const llmTasks = [];
  if (geminiClient) {
    llmTasks.push(parseWithGemini(text).then((r) => acceptComplete(r, "gemini")));
  }
  if (groqClient) {
    llmTasks.push(parseWithGroq(text).then((r) => acceptComplete(r, "groq")));
  }
  if (appConfig.openrouterApiKey) {
    llmTasks.push(parseWithOpenRouter(text).then((r) => acceptComplete(r, "openrouter")));
  }
  if (appConfig.mistralApiKey) {
    llmTasks.push(parseWithMistral(text).then((r) => acceptComplete(r, "mistral")));
  }

  if (llmTasks.length > 0) {
    try {
      const winner = await Promise.any(llmTasks);
      return mergeWithFallback(winner, local);
    } catch {
      if (partialResults.length > 0) {
        const bestPartial = partialResults.sort((a, b) => {
          const score = (x) => (x.customerName ? 3 : 0) + (x.amount ? 2 : 0) + (x.type ? 2 : 0) + (x.dueDate ? 1 : 0);
          return score(b) - score(a);
        })[0];
        return mergeWithFallback(bestPartial, local);
      }
      return local;
    }
  }

  return local;
};

module.exports = {
  processVoiceInput,
  ruleBasedParse,
  isNonEntryQuery,
  extractAmount,
  extractCustomerName,
  extractDatesIST,
  extractPurposeNote,
  extractCompoundTransactions,
  classifyType,
};
