/**
 * assistantAiServer.js
 *
 * Server-side AI orchestration used strictly inside Next.js API routes (/api/*).
 * Connects to Google Gemini (@google/genai Interactions API with gemini-helium),
 * Groq, OpenRouter, and Mistral while preserving deterministic fallbacks and
 * strict non-entry query / GST math safeguards.
 */

import { GoogleGenAI } from "@google/genai";
import { getStore, isNonEntryQuery, parseVoiceTranscript } from "./mockBackend";
import { toISTDateKey, addDaysIST } from "./istDate";

const DEPRECATED_GEMINI_MODELS = new Set([
  "gemini-1.5-flash",
  "gemini-1.5-pro",
  "gemini-pro",
  "gemini-2.0-flash",
  "gemini-2.0-pro",
  "gemini-2.0-flash-thinking",
]);

function resolveGeminiModel() {
  const raw = (process.env.GEMINI_MODEL || "").trim();
  return !raw || DEPRECATED_GEMINI_MODELS.has(raw) ? "gemini-helium" : raw;
}

let cachedGemini = null;
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  if (!cachedGemini) {
    cachedGemini = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
  }
  return cachedGemini;
}

const INVALID_CUSTOMER_NAMES = new Set([
  "customer", "ग्राहक", "person", "someone", "somebody", "unknown", "none", "null", "na", "n/a", "व्यक्ति", "कोई",
]);

function sanitizeCustomerName(raw) {
  if (!raw) return null;
  let name = String(raw).trim();
  if (!name) return null;
  name = name.replace(/\s+(?:ji|bhai|saheb|sir)$/i, "").trim();
  name = name.replace(/(?:ने|ला|कडून|को|का|के|की|से|में)$/u, "").trim();
  if (!name || name.length < 2) return null;
  if (INVALID_CUSTOMER_NAMES.has(name.toLowerCase())) return null;
  return name;
}

function buildVoicePrompt(text) {
  const now = new Date();
  const today = toISTDateKey(now);
  const tomorrow = addDaysIST(1, now);
  const dayAfter = addDaysIST(2, now);
  const threeDays = addDaysIST(3, now);
  const nextWeek = addDaysIST(7, now);
  const yesterday = addDaysIST(-1, now);
  const dayBefore = addDaysIST(-2, now);
  return `You are a structured transaction extractor for an Indian shopkeeper digital khata app.
Today's IST date is: ${today}
Tomorrow's IST date is: ${tomorrow}
Day after tomorrow's IST date is: ${dayAfter}
Three days later (tarso) IST date is: ${threeDays}
Next week IST date is: ${nextWeek}
Yesterday's IST date is: ${yesterday}
Extract JSON ONLY (no markdown):
{
  "customerName": "<clean person/customer name in the same script WITHOUT ne/ko/la/ka/ki/ke/ji/kadun suffixes, or null>",
  "amount": <positive number in rupees or null if not stated>,
  "type": "<credit | payment | cashbook_in | cashbook_out | null>",
  "paymentMode": "<cash | upi | bank | other | null>",
  "transactionDate": "<YYYY-MM-DD in IST or null>",
  "dueDate": "<YYYY-MM-DD in IST or null>",
  "note": "<purpose/item reason or brief factual description in the same script/language as the transcript, or null>",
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
- If the transcript is a question, GST/percentage tax calculation, balance inquiry, or summary query ("3000 par 18% GST kitna hoga", "aaj ka galla batao"), set "isQuery": true, "amount": null, "type": null, "customerName": null, "items": [], "needsClarification": true.
- Never put generic placeholders like "customer", "ग्राहक", "unknown", "shadi", or verbs in "customerName". Extract the actual person's name carefully.
- CRITICAL for Purpose/Reason: If a reason/event/item is stated (e.g. "sunil ne Shadi ke liye 10000 ka udhar liya", "Ramesh ne dawai ke liye 500 liye"), set "customerName": "Sunil", "amount": 10000, "type": "credit", and preserve the purpose in "note" (e.g. "Shadi ke liye"). NEVER put purpose words like "Shadi" in customerName!
- CRITICAL for Hindi/Indian speech WITHOUT "ne" or "ko": Shopkeepers often speak the customer name directly at the start before the amount or verb! Examples:
  * "आयुष्मान ₹2000 लिया है परसों वापस देने वाला है" -> customerName: "आयुष्मान", amount: 2000, type: "credit", transactionDate: "${today}", dueDate: "${dayAfter}", needsClarification: false
  * "सुनील ने ₹4000 लिया है परसों वापस देगा" -> customerName: "सुनील", amount: 4000, type: "credit", transactionDate: "${today}", dueDate: "${dayAfter}", needsClarification: false
  * "सुरेश 500 उधार ले गया" -> customerName: "सुरेश", amount: 500, type: "credit"
  * "राहुल ₹300 वापस दिया" -> customerName: "राहुल", amount: 300, type: "payment"
- CRITICAL for Compound / Multi-Receipt PnC sentences: When ONE sentence includes balance deductions, part cash/UPI + remaining credit, installments, or multiple people, set "isMultiEntry": true and populate "items": [...]:
  * Prior balance cut / adjustment ("sunil ne 4000 ka udhar liya jisme uske phele ke 1000 ka balance cut gaya toh baki udhar 3000"):
    set "isMultiEntry": true, "netRemaining": 3000, "netSummary": "₹4,000 − ₹1,000 = ₹3,000", "items": [
      { "customerName": "Sunil", "amount": 4000, "type": "credit", "note": "नया उधार (₹4,000)" },
      { "customerName": "Sunil", "amount": 1000, "type": "payment", "paymentMode": "other", "note": "पिछला ₹1,000 बैलेंस कटौती · शेष उधार ₹3,000" }
    ].
  * Partial cash/UPI + remaining credit ("Sunil ne 5000 ka saman liya 2000 UPI diya baki 3000 udhaar"):
    set "isMultiEntry": true, "netRemaining": 3000, "netSummary": "₹5,000 − ₹2,000 = ₹3,000", "items": [
      { "customerName": "Sunil", "amount": 5000, "type": "credit", "note": "कुल बिल / सामान (₹5,000)" },
      { "customerName": "Sunil", "amount": 2000, "type": "payment", "paymentMode": "upi", "note": "तुरंत UPI भुगतान · शेष उधार ₹3,000" }
    ].
  * Old pending + new addition ("Sunil ka purana 1000 tha aaj 2000 liya total 3000"): output ONLY 1 entry for the new 2000 credit.
- Keep "note" in the SAME language/script as the transcript.
- "X ne Y diya/diye/wapas diya/wapas diye/wapas kiye/jama kiye" or "X gave/paid/sent/returned me Y" -> payment received from X ("payment").
- "X ko Y diye/udhaar diya" or "I gave X Y" or "X ne Y ka udhaar liya" or "X लिया है ... वापस देगा/देने वाला है" -> credit given to X ("credit").
- Future promise like "X will give/pay/return me Y tomorrow", "X kal/parso dega", or "X लिया है परसों वापस देगा" -> "credit" with transactionDate ${today} and dueDate ${tomorrow} (or ${dayAfter} for parso/परसों).
- "kal" with past verb or "yesterday" -> transactionDate ${yesterday} (dueDate: null); "day before yesterday" or past "parso" -> transactionDate ${dayBefore} (dueDate: null).
- "kal" with future promise or "tomorrow" -> dueDate ${tomorrow}; "day after tomorrow" or future "parso" -> dueDate ${dayAfter}; "tarso" -> ${threeDays}; "X din baad" -> add X days to ${today}.
Transcript: "${String(text).replace(/"/g, '\\"')}"`;
}

function normalizeVoiceSubItem(item, rawText, defaultTxDate) {
  if (!item || typeof item !== "object") return null;
  const validTypes = ["credit", "payment", "cashbook_in", "cashbook_out"];
  const type = validTypes.includes(item.type) ? item.type : null;
  const isCashbook = type === "cashbook_in" || type === "cashbook_out";
  let amount = item.amount;
  if (typeof amount === "string") amount = parseFloat(amount.replace(/,/g, ""));
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const customerName = isCashbook ? null : sanitizeCustomerName(item.customerName);
  if (!type || (!isCashbook && !customerName)) return null;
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
    customerName,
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
}

function normalizeVoiceAiOutput(parsed, rawText, source, userId) {
  if (!parsed || typeof parsed !== "object") return null;
  const todayKey = toISTDateKey(new Date());
  if (parsed.isQuery) {
    return {
      customerName: null,
      amount: null,
      type: null,
      paymentMode: null,
      transactionDate: todayKey,
      dueDate: null,
      note: null,
      isCashbook: false,
      isSupplierIntent: false,
      isQuery: true,
      isMultiEntry: false,
      items: [],
      needsClarification: true,
      confidence: 0.9,
      source,
      raw: rawText,
    };
  }

  const normalizedItems = Array.isArray(parsed.items)
    ? parsed.items.map((it) => normalizeVoiceSubItem(it, rawText, todayKey)).filter(Boolean)
    : [];
  if (normalizedItems.length >= 2) {
    const lead = normalizedItems[0];
    return {
      customerName: lead.customerName,
      amount: lead.amount,
      type: lead.type,
      paymentMode: lead.paymentMode,
      transactionDate: lead.transactionDate,
      dueDate: lead.dueDate,
      note: parsed.netSummary ? String(parsed.netSummary).trim() : lead.note,
      isCashbook: lead.isCashbook,
      isSupplierIntent: false,
      isQuery: false,
      isMultiEntry: true,
      items: normalizedItems.map((it) => ({ ...it, source })),
      netRemaining:
        Number(parsed.netRemaining) > 0 ? Math.round(Number(parsed.netRemaining) * 100) / 100 : null,
      netSummary: parsed.netSummary ? String(parsed.netSummary).trim() : null,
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

  const customerName = isCashbook ? null : sanitizeCustomerName(parsed.customerName);
  const validModes = ["cash", "upi", "bank", "other"];
  const paymentMode =
    type === "payment" || isCashbook
      ? validModes.includes(parsed.paymentMode)
        ? parsed.paymentMode
        : "cash"
      : null;

  let isSupplierIntent = false;
  if (userId && customerName) {
    const store = getStore();
    isSupplierIntent = store.suppliers.some(
      (s) => s.userId === userId && s.name.toLowerCase().includes(customerName.toLowerCase())
    );
  }

  const rawTxDate = parsed.transactionDate ? String(parsed.transactionDate).trim() : "";
  const rawDueDate = parsed.dueDate ? String(parsed.dueDate).trim() : "";
  const validTxDate = /^\d{4}-\d{2}-\d{2}$/.test(rawTxDate) ? rawTxDate : todayKey;
  const validDueDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDueDate) ? rawDueDate : null;

  return {
    customerName,
    amount: amount ? Math.round(amount * 100) / 100 : null,
    type,
    paymentMode,
    transactionDate: validTxDate,
    dueDate: type === "payment" ? null : validDueDate,
    note: parsed.note ? String(parsed.note).trim().slice(0, 500) : null,
    isCashbook,
    isSupplierIntent,
    isQuery: false,
    isMultiEntry: Boolean(parsed.isMultiEntry),
    items: [],
    needsClarification: Boolean(parsed.needsClarification || amount === null || !type || (!isCashbook && !customerName)),
    confidence:
      typeof parsed.confidence === "number"
        ? Math.min(1, Math.max(0, parsed.confidence))
        : amount && type && (isCashbook || customerName)
        ? 0.88
        : 0.4,
    source,
    raw: rawText,
  };
}

async function callOpenAiCompatibleChat({ endpoint, apiKey, model, messages, jsonMode = false, headers = {}, timeoutMs = 4500 }) {
  if (!apiKey) return null;
  const body = {
    model,
    temperature: jsonMode ? 0 : 0.2,
    messages,
    ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
  };
  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
      ...headers,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) return null;
  const data = await res.json();
  return (data.choices?.[0]?.message?.content || "").trim() || null;
}

function isCompleteVoiceAiResult(res) {
  return Boolean(
    res &&
      (res.isQuery ||
        (res.isMultiEntry && Array.isArray(res.items) && res.items.length >= 2) ||
        (Number(res.amount) > 0 &&
          ["credit", "payment", "cashbook_in", "cashbook_out"].includes(res.type) &&
          (res.isCashbook || Boolean(sanitizeCustomerName(res.customerName)))))
  );
}

function mergeVoiceFallback(primary, secondary) {
  if (!primary) return secondary;
  if (!secondary) return primary;
  if (primary.isQuery) return primary;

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
        transactionDate: it.transactionDate || secondary.transactionDate || toISTDateKey(new Date()),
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
    transactionDate: primary.transactionDate || secondary.transactionDate || toISTDateKey(new Date()),
    dueDate: mergedDue,
    note: mergedNote,
    needsClarification,
  };
}

export async function enhanceVoiceParseWithAI(text, userId = null) {
  const cleanText = String(text || "").trim();
  if (!cleanText) return parseVoiceTranscript("", userId);
  if (isNonEntryQuery(cleanText)) {
    return parseVoiceTranscript(cleanText, userId);
  }

  const localParsed = parseVoiceTranscript(cleanText, userId);
  const prompt = buildVoicePrompt(cleanText);
  const modelName = resolveGeminiModel();
  const isHelium = modelName.includes("helium");

  const providers = [
    {
      source: "groq",
      apiKey: process.env.GROQ_API_KEY,
      model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
      endpoint: "https://api.groq.com/openai/v1/chat/completions",
    },
    {
      source: "openrouter",
      apiKey: process.env.OPENROUTER_API_KEY,
      model: process.env.OPENROUTER_MODEL || "openrouter/auto",
      endpoint: "https://openrouter.ai/api/v1/chat/completions",
      headers: {
        "HTTP-Referer": process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
        "X-Title": "Srutik",
      },
    },
    {
      source: "mistral",
      apiKey: process.env.MISTRAL_API_KEY,
      model: process.env.MISTRAL_MODEL || "mistral-small-latest",
      endpoint: "https://api.mistral.ai/v1/chat/completions",
    },
  ].filter((p) => Boolean(p.apiKey));

  const partialResults = [];
  const tasks = [];
  const ai = getGeminiClient();
  if (ai) {
    tasks.push(
      (async () => {
        const interaction = await Promise.race([
          ai.interactions.create({
            model: modelName,
            input: prompt,
            store: false,
            ...(isHelium ? { generation_config: { thinking_level: "minimal" } } : {}),
            response_format: { type: "text", mime_type: "application/json" },
          }),
          new Promise((_, reject) => setTimeout(() => reject(new Error("Gemini voice timeout")), 4200)),
        ]);
        const raw = (interaction.output_text || "").trim();
        const jsonStr = raw.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
        const parsed = normalizeVoiceAiOutput(JSON.parse(jsonStr), cleanText, "gemini", userId);
        if (!parsed) throw new Error("gemini invalid");
        if (!isCompleteVoiceAiResult(parsed)) {
          partialResults.push(parsed);
          throw new Error("gemini incomplete");
        }
        return parsed;
      })()
    );
  }

  for (const p of providers) {
    tasks.push(
      (async () => {
        const raw = await callOpenAiCompatibleChat({
          endpoint: p.endpoint,
          apiKey: p.apiKey,
          model: p.model,
          messages: [{ role: "system", content: prompt }],
          jsonMode: true,
          headers: p.headers,
          timeoutMs: 3800,
        });
        if (!raw) throw new Error(`${p.source} empty`);
        const match = raw.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim().match(/\{[\s\S]*\}/);
        if (!match) throw new Error(`${p.source} no json`);
        const parsed = normalizeVoiceAiOutput(JSON.parse(match[0]), cleanText, p.source, userId);
        if (!parsed) throw new Error(`${p.source} invalid`);
        if (!isCompleteVoiceAiResult(parsed)) {
          partialResults.push(parsed);
          throw new Error(`${p.source} incomplete`);
        }
        return parsed;
      })()
    );
  }

  if (tasks.length > 0) {
    try {
      const winner = await Promise.any(tasks);
      return mergeVoiceFallback(winner, localParsed);
    } catch {
      if (partialResults.length > 0) {
        const bestPartial = partialResults.sort((a, b) => {
          const score = (x) => (x.customerName ? 3 : 0) + (x.amount ? 2 : 0) + (x.type ? 2 : 0) + (x.dueDate ? 1 : 0);
          return score(b) - score(a);
        })[0];
        return mergeVoiceFallback(bestPartial, localParsed);
      }
    }
  }

  return localParsed;
}

let cachedAudioGemini = null;
function getAudioGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  if (!cachedAudioGemini) {
    cachedAudioGemini = new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
  }
  return cachedAudioGemini;
}

const GEMINI_TTS_LANG_MAP = {
  en: "en-IN",
  hi: "hi-IN",
  mr: "mr-IN",
  gu: "gu-IN",
  bn: "bn-IN",
  te: "te-IN",
  ta: "ta-IN",
  kn: "kn-IN",
  pa: "pa-IN",
  ml: "ml-IN",
  bho: "hi-IN",
  or: "or-IN",
};

export async function synthesizeGeminiTtsAudio(text, langCode = "en") {
  const cleanText = String(text || "").trim().slice(0, 500);
  if (!cleanText) return null;
  const audioAi = getAudioGeminiClient();
  if (!audioAi) return null;
  const bcp47 = GEMINI_TTS_LANG_MAP[String(langCode).toLowerCase()] || "en-IN";
  try {
    const interaction = await Promise.race([
      audioAi.interactions.create({
        model: "gemini-3.8-flash-lite-tts",
        input: [
          {
            type: "text",
            text: cleanText,
            annotations: [
              {
                type: "speech_metadata",
                style: "Warm, natural, clear Indian shop assistant tone",
              },
            ],
          },
        ],
        response_format: { type: "audio" },
        generation_config: {
          speech_config: [{ language: bcp47, voice: "Kore" }],
        },
        store: false,
      }),
      new Promise((_, reject) => setTimeout(() => reject(new Error("Gemini TTS timeout")), 5500)),
    ]);
    const audio = interaction?.output_audio;
    if (!audio?.data) return null;
    return {
      buffer: Buffer.from(audio.data, "base64"),
      mimeType: "audio/wav",
    };
  } catch {
    return null;
  }
}

export async function enhanceChatReplyWithAI({ query, baseReply, storeContext = {}, parsedVoice = null }) {
  if (!baseReply) return baseReply;
  if (
    baseReply.offTopic ||
    baseReply.intent === "off_topic" ||
    baseReply.intent === "gst_calc" ||
    baseReply.intent === "create_entry_help" ||
    (parsedVoice?.amount > 0 && !parsedVoice?.isQuery)
  ) {
    return baseReply;
  }

  const shopName = storeContext?.user?.shopName || "Srutik Store";
  const lang = baseReply.language || "en";
  const systemInstruction = [
    `You are Srutik AI, a friendly shop assistant for "${shopName}".`,
    `Strict rules:`,
    `1. Answer ONLY about the shop's business using the exact facts below. Never invent any figure or customer.`,
    `2. Reply in language "${lang}" ONLY (if "hi", pure Devanagari Hindi; no mixed English labels).`,
    `3. Keep your response to 2-3 clear sentences.`,
    `Facts:`,
    JSON.stringify({
      intent: baseReply.intent,
      highlights: baseReply.highlights || [],
      baselineAnswer: baseReply.answer,
      customersCount: (storeContext.customers || []).length,
      suppliersCount: (storeContext.suppliers || []).length,
    }),
  ].join("\n");

  const modelName = resolveGeminiModel();
  const isHelium = modelName.includes("helium");
  const providers = [
    {
      source: "groq",
      apiKey: process.env.GROQ_API_KEY,
      model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
      endpoint: "https://api.groq.com/openai/v1/chat/completions",
    },
    {
      source: "openrouter",
      apiKey: process.env.OPENROUTER_API_KEY,
      model: process.env.OPENROUTER_MODEL || "openrouter/auto",
      endpoint: "https://openrouter.ai/api/v1/chat/completions",
    },
    {
      source: "mistral",
      apiKey: process.env.MISTRAL_API_KEY,
      model: process.env.MISTRAL_MODEL || "mistral-small-latest",
      endpoint: "https://api.mistral.ai/v1/chat/completions",
    },
  ].filter((p) => Boolean(p.apiKey));

  const tasks = [];
  const ai = getGeminiClient();
  if (ai) {
    tasks.push(
      (async () => {
        const interaction = await Promise.race([
          ai.interactions.create({
            model: modelName,
            system_instruction: systemInstruction,
            input: query,
            store: false,
            ...(isHelium ? { generation_config: { thinking_level: "minimal" } } : {}),
          }),
          new Promise((_, reject) => setTimeout(() => reject(new Error("Gemini chat timeout")), 3500)),
        ]);
        const text = (interaction.output_text || "").trim();
        if (text.length <= 5) throw new Error("gemini empty");
        return { ...baseReply, answer: text, aiProvider: "gemini" };
      })()
    );
  }

  for (const p of providers) {
    tasks.push(
      (async () => {
        const text = await callOpenAiCompatibleChat({
          endpoint: p.endpoint,
          apiKey: p.apiKey,
          model: p.model,
          messages: [
            { role: "system", content: systemInstruction },
            { role: "user", content: query },
          ],
          timeoutMs: 3500,
        });
        if (!text || text.length <= 5) throw new Error(`${p.source} empty`);
        return { ...baseReply, answer: text, aiProvider: p.source };
      })()
    );
  }

  if (tasks.length > 0) {
    try {
      return await Promise.any(tasks);
    } catch {
      return baseReply;
    }
  }

  return baseReply;
}
