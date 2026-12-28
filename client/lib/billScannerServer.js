/**
 * billScannerServer.js
 *
 * Server-side multimodal multilingual bill/parcha scanner for Next.js API route (/api/bills/scan).
 * Uses @google/genai Interactions API (gemini-helium, store: false, thinking_level: "minimal",
 * strict JSON schema) with deterministic arithmetic verification and text fallback.
 */

import { GoogleGenAI } from "@google/genai";
import { parseBillTextOCR, verifyBillArithmetic } from "./mlEngine";

const ALLOWED_IMAGE_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const BILL_SCAN_TIMEOUT_MS = 16_000;
const FALLBACK_VISION_TIMEOUT_MS = 14_000;
const DEPRECATED_GEMINI_MODELS = new Set([
  "gemini-1.5-flash",
  "gemini-1.5-pro",
  "gemini-pro",
  "gemini-2.0-flash",
  "gemini-2.0-pro",
  "gemini-2.0-flash-thinking",
]);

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

function resolveGeminiModel() {
  const raw = (process.env.GEMINI_MODEL || "").trim();
  return !raw || DEPRECATED_GEMINI_MODELS.has(raw) ? "gemini-helium" : raw;
}

export function extractInteractionText(interaction) {
  if (!interaction || typeof interaction !== "object") return "";
  if (typeof interaction.output_text === "string" && interaction.output_text.trim()) {
    return interaction.output_text.trim();
  }
  const chunks = [];
  if (Array.isArray(interaction.steps)) {
    for (const step of interaction.steps) {
      if (step?.type === "model_output" && Array.isArray(step.content)) {
        for (const part of step.content) {
          if (part?.type === "text" && typeof part.text === "string" && part.text.trim()) {
            chunks.push(part.text);
          }
        }
      }
    }
  }
  if (chunks.length === 0 && Array.isArray(interaction.outputs)) {
    for (const out of interaction.outputs) {
      if (out?.type === "text" && typeof out.text === "string" && out.text.trim()) {
        chunks.push(out.text);
      }
    }
  }
  return chunks.join("\n").trim();
}

export function parseBillModelJson(raw) {
  const cleaned = String(raw || "")
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  const objMatch = cleaned.match(/\{[\s\S]*\}/);
  if (!objMatch) {
    const err = new Error("Could not read clear bill details from this photo. Please try a clearer image.");
    err.status = 422;
    throw err;
  }
  try {
    return JSON.parse(objMatch[0]);
  } catch {
    const err = new Error("Could not read clear bill details from this photo. Please try a clearer image.");
    err.status = 422;
    throw err;
  }
}

const BILL_JSON_SCHEMA = {
  type: "object",
  properties: {
    partyName: { type: "string" },
    billNumber: { type: "string" },
    billDate: { type: "string" },
    gstin: { type: "string" },
    detectedLanguages: { type: "array", items: { type: "string" } },
    rawTranscript: { type: "string" },
    isSupplierBill: { type: "boolean" },
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          quantity: { type: "number" },
          unit: { type: "string" },
          unitPrice: { type: "number" },
          lineTotal: { type: "number" },
        },
        required: ["name", "lineTotal"],
      },
    },
    subtotal: { type: "number" },
    discount: { type: "number" },
    tax: { type: "number" },
    grandTotal: { type: "number" },
    confidence: { type: "number" },
    notes: { type: "string" },
  },
  required: ["items", "grandTotal", "detectedLanguages"],
};

const BILL_SYSTEM_INSTRUCTION = `You are a strict Indian kirana/retail bill and handwritten parcha OCR extractor.
Read EVERY line accurately in ALL Indian languages (English, Hindi, Marathi, Gujarati, Bengali, Telugu, Tamil, Kannada, Punjabi, Malayalam, Bhojpuri, Odia) AND mixed-script bills where half is English and half is Hindi/regional.
Convert all regional digits (०-९, ০-৯, ૦-૯, etc.) into standard Western digits (0-9).
Never invent items, prices, totals, or GSTINs. Read printed and handwritten values carefully.
If a line shows "qty x rate = total", extract quantity, unitPrice, and lineTotal separately so math can be audited.
Set isSupplierBill true only if it looks like a wholesale/supplier/tax invoice (GSTIN, Traders, Agency, Distributors, HSN, Tax Invoice).
Always output valid JSON matching the requested schema.`;

function buildScannedBillResult(parsed, { source, cleanText, fallbackConfidence = 0.9 }) {
  const verified = verifyBillArithmetic({
    items: parsed.items,
    subtotal: parsed.subtotal,
    discount: parsed.discount,
    tax: parsed.tax,
    grandTotal: parsed.grandTotal,
  });

  const summaryNote = verified.items.length
    ? `${verified.items.slice(0, 3).map((i) => `${i.name} ₹${i.amount}`).join(", ")}${verified.items.length > 3 ? ` +${verified.items.length - 3} more` : ""}`
    : (parsed.notes || "").trim();

  return {
    partyName: parsed.partyName ? String(parsed.partyName).trim() : null,
    billNumber: parsed.billNumber ? String(parsed.billNumber).trim() : null,
    billDate: parsed.billDate ? String(parsed.billDate).trim() : null,
    gstin: parsed.gstin ? String(parsed.gstin).trim().toUpperCase() : null,
    detectedLanguages:
      Array.isArray(parsed.detectedLanguages) && parsed.detectedLanguages.length
        ? parsed.detectedLanguages
        : ["Auto"],
    rawTranscript: parsed.rawTranscript ? String(parsed.rawTranscript).trim() : cleanText,
    suggestedEntryType: parsed.isSupplierBill ? "cashbook_out" : "credit",
    source,
    confidence:
      typeof parsed.confidence === "number"
        ? Math.min(1, Math.max(0, parsed.confidence))
        : fallbackConfidence,
    summaryNote,
    ...verified,
  };
}

async function callOpenAiCompatibleVision({ mimeType, base64Data, cleanText }) {
  const providers = [];
  if (process.env.OPENROUTER_API_KEY) {
    providers.push({
      source: "openrouter-vision",
      url: "https://openrouter.ai/api/v1/chat/completions",
      apiKey: process.env.OPENROUTER_API_KEY,
      model: process.env.OPENROUTER_VISION_MODEL || "qwen/qwen-2.5-vl-72b-instruct",
      headers: {
        "HTTP-Referer": process.env.NEXT_PUBLIC_APP_URL || "https://srutik.vercel.app",
        "X-Title": "Srutik Digital Khata",
      },
    });
  }
  if (process.env.GROQ_API_KEY) {
    providers.push({
      source: "groq-vision",
      url: "https://api.groq.com/openai/v1/chat/completions",
      apiKey: process.env.GROQ_API_KEY,
      model: process.env.GROQ_VISION_MODEL || "meta-llama/llama-4-scout-17b-16e-instruct",
      headers: {},
    });
  }

  let lastErr = null;
  for (const provider of providers) {
    try {
      const promptText =
        "Extract every line item, party name, GSTIN, bill number, bill date, subtotal, discount, tax, and grand total from this bill/parcha photo. Detect all languages/scripts present. Return ONLY valid JSON with keys: partyName, billNumber, billDate, gstin, detectedLanguages (string[]), rawTranscript, isSupplierBill (boolean), items ([{name, quantity, unit, unitPrice, lineTotal}]), subtotal, discount, tax, grandTotal, confidence, notes." +
        (cleanText ? `\nMerchant hint text:\n${cleanText}` : "");

      const res = await fetch(provider.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${provider.apiKey}`,
          ...provider.headers,
        },
        body: JSON.stringify({
          model: provider.model,
          temperature: 0,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: BILL_SYSTEM_INSTRUCTION },
            {
              role: "user",
              content: [
                { type: "text", text: promptText },
                {
                  type: "image_url",
                  image_url: { url: `data:${mimeType};base64,${base64Data}` },
                },
              ],
            },
          ],
        }),
        signal: AbortSignal.timeout(FALLBACK_VISION_TIMEOUT_MS),
      });

      if (!res.ok) {
        lastErr = new Error(`${provider.source} failed with HTTP ${res.status}`);
        lastErr.status = res.status === 429 ? 503 : 502;
        lastErr.code = "BILL_SCAN_FAILED";
        continue;
      }

      const data = await res.json();
      const rawContent = data?.choices?.[0]?.message?.content || "";
      const parsed = parseBillModelJson(rawContent);
      return buildScannedBillResult(parsed, {
        source: provider.source,
        cleanText,
        fallbackConfidence: 0.85,
      });
    } catch (err) {
      lastErr = err;
    }
  }
  return lastErr ? Promise.reject(lastErr) : null;
}

export async function scanBillWithAI({ imageBase64 = null, mimeType = "image/jpeg", rawText = "" } = {}) {
  const cleanText = String(rawText || "").trim();

  if (imageBase64) {
    let cleanMime = String(mimeType || "").toLowerCase().trim();
    if (cleanMime === "image/jpg" || cleanMime === "image/pjpeg") cleanMime = "image/jpeg";
    if (!ALLOWED_IMAGE_MIME.has(cleanMime)) {
      const err = new Error("Only JPG, PNG, or WebP bill images are allowed.");
      err.status = 400;
      throw err;
    }
    const stripped = String(imageBase64).replace(/^data:image\/[a-z+]+;base64,/i, "").trim();
    if (!stripped || stripped.length < 32) {
      const err = new Error("Invalid or empty image data.");
      err.status = 400;
      throw err;
    }
    if (Math.ceil((stripped.length * 3) / 4) > MAX_IMAGE_BYTES) {
      const err = new Error("Compressed bill photo must be smaller than 5 MB.");
      err.status = 400;
      throw err;
    }

    const ai = getGeminiClient();
    let primaryErr = null;
    if (ai) {
      const modelName = resolveGeminiModel();
      const isHelium = modelName.includes("helium");
      let timeoutHandle = null;
      try {
        const interaction = await Promise.race([
          ai.interactions.create({
            model: modelName,
            system_instruction: BILL_SYSTEM_INSTRUCTION,
            input: [
              {
                type: "image",
                mime_type: cleanMime,
                data: stripped,
              },
              {
                type: "text",
                text:
                  "Extract every line item, party name, GSTIN, bill number, bill date, subtotal, discount, tax, and grand total from this bill/parcha photo. Detect all languages/scripts present." +
                  (cleanText ? `\nMerchant hint text:\n${cleanText}` : ""),
              },
            ],
            store: false,
            ...(isHelium ? { generation_config: { thinking_level: "minimal" } } : {}),
            response_format: {
              type: "text",
              mime_type: "application/json",
              schema: BILL_JSON_SCHEMA,
            },
          }),
          new Promise((_, reject) => {
            timeoutHandle = setTimeout(() => {
              const timeoutErr = new Error("Bill scan timed out. Please try a clearer photo.");
              timeoutErr.status = 504;
              timeoutErr.code = "BILL_SCAN_TIMEOUT";
              reject(timeoutErr);
            }, BILL_SCAN_TIMEOUT_MS);
          }),
        ]);

        const raw = extractInteractionText(interaction);
        const parsed = parseBillModelJson(raw);
        return buildScannedBillResult(parsed, {
          source: "gemini-vision",
          cleanText,
          fallbackConfidence: 0.9,
        });
      } catch (err) {
        if (err?.status === 422) {
          throw err;
        }
        primaryErr = err;
      } finally {
        if (timeoutHandle) clearTimeout(timeoutHandle);
      }
    }

    if (process.env.OPENROUTER_API_KEY || process.env.GROQ_API_KEY) {
      try {
        const fallbackResult = await callOpenAiCompatibleVision({
          mimeType: cleanMime,
          base64Data: stripped,
          cleanText,
        });
        if (fallbackResult) return fallbackResult;
      } catch (fallbackErr) {
        if (fallbackErr?.status === 422) {
          throw fallbackErr;
        }
        if (!primaryErr) primaryErr = fallbackErr;
      }
    }

    if (cleanText) {
      return parseBillTextOCR(cleanText);
    }

    if (!ai && !process.env.OPENROUTER_API_KEY && !process.env.GROQ_API_KEY) {
      const err = new Error("Bill photo reading is not configured right now. You can paste bill text below.");
      err.status = 503;
      err.code = "BILL_SCAN_UNAVAILABLE";
      throw err;
    }

    if (primaryErr) {
      if (!primaryErr.status) primaryErr.status = 502;
      if (!primaryErr.code) {
        primaryErr.code = primaryErr.status === 504 ? "BILL_SCAN_TIMEOUT" : "BILL_SCAN_FAILED";
      }
      throw primaryErr;
    }
  }

  if (cleanText) {
    return parseBillTextOCR(cleanText);
  }

  const err = new Error("Attach a bill photo or paste bill text to scan.");
  err.status = 400;
  throw err;
}
