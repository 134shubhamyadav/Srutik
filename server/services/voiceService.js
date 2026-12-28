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
Yesterday's IST date is: ${addDaysIST(-1)}
Extract JSON ONLY (no markdown):
{
  "customerName": "<clean person/customer name in the same script WITHOUT ne/ko/la/ka/ki/ke/ji/kadun suffixes, or null>",
  "amount": <positive number in rupees or null if not stated>,
  "type": "<credit | payment | cashbook_in | cashbook_out | null>",
  "transactionDate": "<YYYY-MM-DD in IST or null>",
  "dueDate": "<YYYY-MM-DD in IST or null>",
  "note": "<brief factual description in the same language/script as the transcript, or null>",
  "isAdvance": <boolean>,
  "isQuery": <boolean>,
  "needsClarification": <boolean>,
  "confidence": <0.0 to 1.0>
}
Rules:
- If the transcript is a QUESTION, GST/percentage tax calculation, balance inquiry, summary request, or forecast query (for example: "3000 par 18% GST kitna hoga", "aaj ka galla batao", "Ramesh ka kitna baaki hai"), set "isQuery": true, "amount": null, "type": null, "customerName": null, "needsClarification": true.
- Never put generic words like "customer", "ग्राहक", "person", "unknown", or verbs in "customerName". Extract the actual person's name carefully!
- CRITICAL for Hindi/Indian speech WITHOUT "ne" or "ko": Shopkeepers often speak the customer name directly at the start before the amount or verb! Example:
  * "आयुष्मान ₹2000 लिया है परसों वापस देने वाला है" -> customerName: "आयुष्मान", amount: 2000, type: "credit", transactionDate: "${toISTDateKey()}", dueDate: "${addDaysIST(2)}", needsClarification: false
  * "सुरेश 500 उधार ले गया" -> customerName: "सुरेश", amount: 500, type: "credit"
  * "राहुल ₹300 वापस दिया" -> customerName: "राहुल", amount: 300, type: "payment"
  * Even if the end of voice dictation is slightly cut off (e.g. "आयुष्मान ₹2000 लिया है परसों वापस देने वाल"), extract customerName "आयुष्मान", amount 2000, type "credit", dueDate "${addDaysIST(2)}".
- Keep "note" in the SAME language/script as the transcript (never translate Hindi/regional transcripts into English).
- "X ne Y diya/diye/wapas kiye/jama kiye" or "X gave/paid/sent/returned me Y" -> payment received from X ("payment").
- "Aaj X ko Y diye/udhaar diya" or "I gave X Y" or "X ne Y ka udhaar liya" or "X लिया है ... वापस देने वाला है" or "X se Y lene hain" -> credit given to X ("credit").
- Future promises like "X will give/pay/return me Y tomorrow", "X kal/parso dega", or "X लिया है परसों वापस देने वाला है" -> "credit" with transactionDate = ${toISTDateKey()} and dueDate = tomorrow (${addDaysIST(1)}) or day after tomorrow (${addDaysIST(2)}).
- "Kal" with past verb (liya/diya/diye/gaye) or "yesterday" -> transactionDate = yesterday (${addDaysIST(-1)}), dueDate = null.
- "Day before yesterday" or past "parso" -> transactionDate = ${addDaysIST(-2)}, dueDate = null.
- "Kal" with future verb (milenge/dega/dunga/vapas karega) or "tomorrow" -> dueDate = tomorrow (${addDaysIST(1)}).
- "Day after tomorrow" or future "parso" -> dueDate = ${addDaysIST(2)}.
- Shop expenses (chai, doodh cash mein, kiraya, petrol, rent, salary, kharcha) -> cashbook_out (customerName: null).
- Daily counter sales/income -> cashbook_in (customerName: null).
- "advance diye" -> payment with isAdvance: true.

Transcript: "${String(text).replace(/"/g, '\\"')}"
`;

const normalizeLlmOutput = (parsed, rawText, source) => {
  if (!parsed || typeof parsed !== "object") return null;
  if (parsed.isQuery) {
    return {
      customerName: null,
      amount: null,
      type: null,
      isCashbook: false,
      isAdvance: false,
      isQuery: true,
      transactionDate: toISTDateKey(),
      dueDate: null,
      note: null,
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
  const rawTxDate = parsed.transactionDate ? String(parsed.transactionDate).trim() : "";
  const rawDueDate = parsed.dueDate ? String(parsed.dueDate).trim() : "";
  const validTxDate = /^\d{4}-\d{2}-\d{2}$/.test(rawTxDate) ? rawTxDate : toISTDateKey();
  const validDueDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDueDate) ? rawDueDate : null;

  return {
    customerName: cleanName,
    amount: amount ? Math.round(amount * 100) / 100 : null,
    type,
    isCashbook,
    isQuery: false,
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
  "aaj", "today", "kal", "tomorrow", "yesterday", "parso", "parson", "parsoo", "pichle", "agle",
  "maine", "mene", "main", "mi", "tyane", "usne", "wo", "vo", "vah", "i", "me", "my", "he", "she", "we", "us", "our", "you", "your", "they", "them", "him", "her",
  "so", "like", "ok", "okay", "please", "hello", "hey", "sir", "madam", "person", "customer", "someone", "somebody", "some", "that", "this", "these", "those",
  "the", "a", "an", "and", "or", "to", "for", "from", "by", "in", "on", "at", "of", "with", "back", "after", "before",
  "will", "would", "shall", "should", "can", "could", "is", "are", "was", "were", "has", "have", "had", "going", "need", "needs",
  "give", "gave", "given", "take", "took", "taken", "pay", "paid", "return", "returned", "send", "sent", "got", "owes", "borrow", "borrowed", "lent",
  "money", "rupaye", "rupees", "rupee", "rs", "inr", "cash", "credit", "payment", "udhaar", "udhar", "advance",
  "doodh", "milk", "chai", "tea", "nashta", "chawal", "rice", "kiraya", "rent", "petrol", "kharcha", "expense",
  "hafta", "hafte", "hisaab", "hisab", "tarikh", "tareekh", "purana", "kilo", "kg", "g", "ltr", "liter", "bill",
  "bikri", "sales", "galla", "income", "kamai", "din", "days", "day", "week", "month", "ji", "bhai", "saheb",
  "ek", "do", "teen", "char", "chaar", "paanch", "panch", "chhe", "che", "saat", "aath", "nau", "das",
  "bees", "pachas", "pachaas", "sau", "sow", "hazaar", "hazar", "hajaar", "lakh", "crore",
  "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "hundred", "thousand",
  "dedh", "dhai", "sawa", "paune", "paise", "paisa", "amount", "total", "balance", "baaki", "baki",
  "आज", "कल", "परसों", "परसो", "अभी", "उधार", "पैसे", "रुपये", "रुपए", "रुपया", "खर्च", "खर्चा", "चाय", "दूध", "किराया", "बिक्री", "गल्ला",
  "लिया", "लिए", "ली", "दिया", "दिए", "दिये", "दे", "देगा", "देंगे", "देने", "वाला", "वाले", "वाली", "वाल", "वापस", "लौटाएगा", "लौटाने",
  "कर", "करो", "करेगा", "लिखो", "लिख", "है", "हैं", "था", "थी", "थे", "गया", "गई", "गए", "आया", "आए", "मिला", "मिले", "जमा", "बाकी",
  "ग्राहक", "नकद", "कैश", "राशि", "से", "को", "ने", "का", "के", "की", "में", "पर",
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

function extractDatesIST(text, baseDate = new Date()) {
  const lower = String(text || "").toLowerCase();
  const todayKey = toISTDateKey(baseDate);
  let transactionDate = todayKey;
  let dueDate = null;

  // Explicit ISO date
  const iso = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (iso) {
    return { transactionDate: iso[1], dueDate: iso[1] };
  }

  // "5 tarikh ko" -> day of current month (or next month if future)
  const tarikh = lower.match(/\b(\d{1,2})\s*(?:tarikh|tareekh|tariq|तारीख|tarke\s*la|tarakhela|तारखेला)\b/);
  if (tarikh) {
    const day = parseInt(tarikh[1], 10);
    if (day >= 1 && day <= 31) {
      const [y, m, d] = todayKey.split("-").map(Number);
      const isFuture = /\b(dega|dunga|milenge|milega|vapas\s*karega|wapas\s*karega|will\s+(?:give|pay|return|send)|dena\s*hai)\b/.test(lower);
      let year = y;
      let month = m;
      if (isFuture && day < d) {
        month += 1;
        if (month > 12) { month = 1; year += 1; }
      }
      const dateStr = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      if (isFuture) dueDate = dateStr;
      else transactionDate = dateStr;
    }
  }

  const isFutureCue =
    /\b(?:milenge|milega|dega|dunga|denge|vapas\s*karega|wapas\s*karega|wapas\s*dene\s*wal[ae]?|vapas\s*dene\s*wal[ae]?|dene\s*wal[ae]?|lautaega|lautayega|deil|karel|tak\s*dena|pay\s*back|return|will\s+(?:definitely\s+)?(?:give|pay|return|send|clear|settle)|(?:is|are)\s+going\s+to\s+(?:give|pay|return)|has\s+to\s+(?:give|pay|return))\b|मिलेगा|मिलेंगे|देगा|दूँगा|देंगे|वापस\s*करेगा|लौटाएगा|वापस\s*देने\s*वाल[ाेी]?|देने\s*वाल[ाेी]?|लौटाने\s*वाल[ाेी]?|वापस\s*देगा/u.test(lower);
  const isPastCue =
    /\b(?:liya|liye|gaye|diya|diye|kiya|kiye|aaya|aaye|mila|mile|jama|kharida|becha|kharch|hua|hui|tha|thi|the|ghetle|dile|gave|paid|took|borrowed|returned|received|sent)\b|लिया|दिया|दिए|दिये|आया|मिला|जमा|खर्च|हुआ|दिले|घेतले/u.test(lower);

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
    if (isFutureCue && !isPastCue) {
      dueDate = addDaysIST(1, baseDate);
    } else if (isPastCue && !isFutureCue) {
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

  // "X din baad / after X days / चार दिन बाद" (convert word numbers before matching digits & avoid ASCII \b on Devanagari)
  let daysText = lower;
  for (const [w, n] of Object.entries(NUMBER_WORDS)) {
    if (n >= 1 && n <= 90) {
      const esc = w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      daysText = daysText.replace(new RegExp(`(^|\\s)${esc}(?=\\s|$)`, "g"), `$1${n}`);
    }
  }
  const daysMatch =
    daysText.match(/(\d+)\s*(?:din|days?|divas|दिन|दिवस)\s*(?:baad|mein|me|later|nantar|बाद|में|नंतर)(?=$|[\s.,!?।])/u) ||
    daysText.match(/\b(?:after|in)\s+(\d+)\s*(?:days?|din|divas)\b/);
  if (daysMatch) {
    dueDate = addDaysIST(parseInt(daysMatch[1], 10), baseDate);
  }

  // "agle hafte / next week"
  if (/\b(?:next\s*week|agle\s*hafte|pudhchya\s*aathavdyat)\b|अगले\s+हफ्ते/u.test(lower)) {
    dueDate = addDaysIST(7, baseDate);
  }
  // "pichle hafte"
  if (/\b(?:pichle\s*hafte|last\s*week)\b|पिछले\s+हफ्ते/u.test(lower)) {
    transactionDate = addDaysIST(-7, baseDate);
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

  // Explicit shop cash expenses (no customer udhaar intent)
  const hasExplicitUdhaar = /\b(?:udhaar|udhar|credit|baaki|baki|lene\s+hain|lena\s+hai|owes|borrow|lent|took\s+credit|udhaar\s+likho)\b|उधार|बाकी|लेने\s+हैं/u.test(lower);
  if (isCashbookOut && !hasExplicitUdhaar) {
    return { type: "cashbook_out", isAdvance: false, isCashbook: true, ambiguous: false };
  }
  if (isCashbookIn && !hasExplicitUdhaar) {
    return { type: "cashbook_in", isAdvance: false, isCashbook: true, ambiguous: false };
  }

  // Advance payment from customer
  if (isAdvance && (/\b(?:diya|diye|mila|aaya|paid|jama|received)\b/u.test(lower) || /दिया|दिए|मिला|आया|जमा/u.test(lower))) {
    return { type: "payment", isAdvance: true, isCashbook: false, ambiguous: false };
  }

  // Future promise / receivable ("Kal 500 milenge", "vapas karega", "परसों वापस देने वाला है", "Ramesh will give me tomorrow 500")
  const hasFuturePromise =
    /\b(?:milenge|milega|dega|denge|vapas\s*karega|wapas\s*karega|wapas\s*dene\s*wal[ae]?|vapas\s*dene\s*wal[ae]?|dene\s*wal[ae]?|lautaega|lautayega|will\s+(?:definitely\s+)?(?:give|pay|return|send|clear|settle)|(?:is|are)\s+going\s+to\s+(?:give|pay|return|send)|has\s+to\s+(?:give|pay|return)|needs\s+to\s+(?:give|pay|return)|give\s+me\s+back|pay\s+(?:me\s+)?back|parat\s*karel|deil)\b|मिलेंगे|मिलेगा|वापस\s*करेगा|लौटाएगा|देगा|देंगे|लौटाएंगे|वापस\s*देने\s*वाल[ाेी]?|देने\s*वाल[ाेी]?|लौटाने\s*वाल[ाेी]?|वापस\s*देगा/u.test(lower);
  const hasPastReceiptBeforePromise =
    /\b(?:ne\s+(?:[\w₹.,\s]+\s+)?(?:diya|diye|bheja)|jama\s+kiye?|wapas\s+kiye?|gave\s+(?:me|us)|paid\s+(?:me|us)|sent\s+(?:me|us)|returned\s+(?:me|to\s+me))\b/u.test(lower) ||
    /(?:ने|जी\s*ने)\s+(?:[\d₹rs.,\s]+)?(?:दिया|दिए|दिये|भेजा)/u.test(lower);
  if (hasFuturePromise && !hasPastReceiptBeforePromise) {
    return { type: "credit", isAdvance: false, isCashbook: false, ambiguous: false };
  }

  // Explicit payment RECEIVED from customer ("रमेश ने ₹500 वापस दिए", "Suresh se 500 liye", "Ramesh gave me 500 yesterday")
  const hasSeLiyePayment =
    !hasExplicitUdhaar &&
    (/\bse\s+(?:[\w₹.,\s]+\s+)?(?:liya|liye|li|mile|mila|aaye|aaya|vasul|vasuli)\b/i.test(lower) ||
      /(?:^|[\s\u0900-\u097F])से\s+(?:[\u0900-\u097F\d₹rs.,\s]+)?(?:लिया|लिए|ली|मिले|मिला|आए|आया|वसूले|वसूल)(?=$|[\s.,!?।])/u.test(lower));

  const hasEnglishReceiptFromCustomer =
    /\b(?:gave|paid|sent|returned|transferred)\s+(?:me|us)\b/i.test(lower) ||
    (/\b(?:received|got|collected)\b/i.test(lower) && !/\b(?:took|borrowed|lent|udhaar|udhar|credit)\b/i.test(lower));

  const hasPaymentReceived =
    hasSeLiyePayment ||
    hasEnglishReceiptFromCustomer ||
    /\b(?:jama\s*(?:kiya|kiye|hua|hui|kar|zale)?|wapas\s*(?:kiya|kiye|diya|diye|aaya|aaye|mila|mile)|vapas\s*(?:kiya|kiye|diya|diye|aaya|aaye|mila|mile)|chuka\s*diya|chukta\s*kiya|vasuli|vasul|bharpai|mila|mile|aaya|aale|received|paid\s+me|paid\s+back|settled?|settle\s*kar\s*do|adjust\s*kar\s*do|cleared|kadun\s*aale)\b/u.test(lower) ||
    /जमा|वापस\s*(?:दिया|दिए|दिये|किया|किए|किये|मिला|मिले|आया|आए|लौटाया|लौटाए)|वसूली|मिला|आया|चुका\s*(?:दिया|दिए)|चुकता|भुगतान|परत\s*(?:दिले|आले)|आले/u.test(lower) ||
    (/\bne\s+(?:[\w₹.,\s]+\s+)?(?:diya|diye|bheja|bheje|jama|wapas|vapas)\b/i.test(lower) && !/\bne\s+(?:[\w₹.,\s]+\s+)?(?:udhaar|udhar|credit)\s+(?:liya|liye|diya|diye)\b/i.test(lower)) ||
    /(?:^|[\s\u0900-\u097F])(?:ने|जी\s+ने)\s+(?:[\u0900-\u097F\d₹rs.,\s]+)?(?:दिया|दिए|दिये|भेजा|भेजे|दिला|दिले)(?=$|[\s.,!?।])/u.test(lower);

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

  // Percentage / GST / tax math queries are NEVER ledger entries
  const hasPercentOrGst =
    /\d+\s*%/.test(lower) ||
    /\b(?:gst|cgst|sgst|igst|percent|percentage|tax\s+on|inclusive|exclusive)\b/i.test(lower) ||
    /जीएसटी|सीजीएसटी|एसजीएसटी|प्रतिशत|ટકા|শতাংশ|జీఎస్టీ|ஜிஎஸ்டி|ಜಿಎಸ್‌ಟಿ|ਜੀਐਸਟੀ|ജിഎസ്ടി|ଜିଏସଟି/u.test(raw);
  if (hasPercentOrGst) return true;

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

function ruleBasedParse(text, baseDate = new Date()) {
  const raw = String(text || "").trim();
  if (isNonEntryQuery(raw)) {
    return {
      customerName: null,
      amount: null,
      type: null,
      isCashbook: false,
      isAdvance: false,
      isQuery: true,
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

  // Detect multiple transactions in one utterance so single-entry mode never
  // silently drops the second customer or leaks direction words across clauses.
  const segments = raw
    .split(/(?:,|\n|;|\band\b|\baur\b|\bani\b|और|तथा|आणि)/i)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);
  const amountSegments = segments.filter((seg) => extractAmount(preProcessText(seg)) !== null);
  const isMultiEntry = amountSegments.length >= 2;

  const amount = extractAmount(processed);
  const customerName = extractCustomerName(processed);
  const { transactionDate, dueDate } = extractDatesIST(processed, baseDate);
  const cls = classifyType(processed, customerName);

  const resolvedType = cls.type;
  const needsClarification =
    isMultiEntry ||
    amount === null ||
    !resolvedType ||
    cls.ambiguous ||
    (!cls.isCashbook && !customerName);

  let confidence = 0.25;
  if (amount !== null) confidence += 0.30;
  if (resolvedType && !cls.ambiguous) confidence += 0.25;
  if (cls.isCashbook || customerName) confidence += 0.15;
  if (dueDate) confidence += 0.05;
  if (isMultiEntry) confidence = Math.min(confidence, 0.45);
  confidence = Math.min(0.95, parseFloat(confidence.toFixed(2)));

  let note = raw;
  if (isMultiEntry) {
    note = `Multiple entries detected — review separately: ${raw}`;
  } else if (cls.isAdvance) {
    note = `Advance payment: ${raw}`;
  } else if (/\badjust\b/i.test(raw)) {
    note = `Adjustment against old udhaar: ${raw}`;
  }

  return {
    customerName: cls.isCashbook ? null : customerName,
    amount,
    type: resolvedType,
    isCashbook: cls.isCashbook,
    isAdvance: cls.isAdvance,
    isQuery: false,
    isMultiEntry,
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
        (Number(res.amount) > 0 &&
          ["credit", "payment", "cashbook_in", "cashbook_out"].includes(res.type) &&
          (res.isCashbook || Boolean(sanitizeCustomerName(res.customerName)))))
  );

const mergeWithFallback = (primary, secondary) => {
  if (!primary) return secondary;
  if (!secondary) return primary;
  if (primary.isQuery) return primary;
  const mergedType = primary.type || secondary.type || null;
  const isCashbook = mergedType === "cashbook_in" || mergedType === "cashbook_out";
  const mergedAmount = Number(primary.amount) > 0 ? primary.amount : Number(secondary.amount) > 0 ? secondary.amount : null;
  const mergedName = isCashbook
    ? null
    : sanitizeCustomerName(primary.customerName) || sanitizeCustomerName(secondary.customerName) || null;
  const mergedDue = mergedType === "payment" ? null : primary.dueDate || secondary.dueDate || null;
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
  classifyType,
};
