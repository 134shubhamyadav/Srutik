"use strict";

/**
 * billScannerService.js
 *
 * Strict multimodal multilingual bill / parcha scanner powered by @google/genai
 * (gemini-helium via ai.interactions.create with store: false, thinking_level: "minimal",
 * and strict JSON Schema response_format) plus deterministic arithmetic verification.
 *
 * Handles printed & handwritten Indian bills in any of the 12 supported languages
 * and mixed-script bills (e.g. half English + half Hindi / Marathi / Gujarati / Tamil).
 */

const appConfig = require("../config/appConfig");
const { normalizeRegionalDigits } = require("../utils/nameMatcher");

const ALLOWED_IMAGE_MIME = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB decoded limit
const BILL_SCAN_TIMEOUT_MS = 16_000;
const FALLBACK_VISION_TIMEOUT_MS = 14_000;

let geminiClient = null;
if (appConfig.geminiApiKey) {
  try {
    const { GoogleGenAI } = require("@google/genai");
    geminiClient = new GoogleGenAI({
      apiKey: appConfig.geminiApiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
  } catch (err) {
    console.warn("[BillScanner] Gemini client init failed:", err.message);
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

function extractInteractionText(interaction) {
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

function parseBillModelJson(raw) {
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

function verifyBillArithmetic({ items = [], subtotal = null, discount = 0, tax = 0, grandTotal = 0 } = {}) {
  const warnings = [];
  const cleanItems = (Array.isArray(items) ? items : []).map((it) => {
    const qty = Number(it.qty ?? it.quantity ?? 1);
    const safeQty = Number.isFinite(qty) && qty > 0 ? qty : 1;
    const rawRate = it.rate ?? it.unitPrice;
    const rate = rawRate !== null && rawRate !== undefined && Number(rawRate) > 0 ? Number(rawRate) : null;
    const rawAmount = Number(it.amount ?? it.lineTotal ?? 0);
    const lineTotal = Number.isFinite(rawAmount) ? Math.round(rawAmount * 100) / 100 : 0;

    let itemMismatch = false;
    if (rate !== null && lineTotal > 0) {
      const expected = Math.round(safeQty * rate * 100) / 100;
      if (Math.abs(expected - lineTotal) > 1.0) {
        itemMismatch = true;
        warnings.push(`${it.name || "Item"}: ${safeQty} × ₹${rate} = ₹${expected}, bill shows ₹${lineTotal}`);
      }
    }
    return {
      name: String(it.name || "Item").trim(),
      qty: safeQty,
      unit: it.unit ? String(it.unit).trim() : "",
      rate: rate !== null ? Math.round(rate * 100) / 100 : lineTotal,
      amount: lineTotal,
      itemMismatch,
    };
  });

  const computedItemsSum =
    Math.round(cleanItems.reduce((s, it) => s + (Number(it.amount) || 0), 0) * 100) / 100;

  const numSubtotal = subtotal !== null && subtotal !== undefined && Number(subtotal) > 0
    ? Math.round(Number(subtotal) * 100) / 100
    : null;
  const numDiscount = Number(discount) > 0 ? Math.round(Number(discount) * 100) / 100 : 0;
  const numTax = Number(tax) > 0 ? Math.round(Number(tax) * 100) / 100 : 0;
  const numGrand = Number(grandTotal) > 0 ? Math.round(Number(grandTotal) * 100) / 100 : 0;

  const effectiveSubtotal = numSubtotal ?? (computedItemsSum > 0 ? computedItemsSum : 0);
  if (numSubtotal !== null && computedItemsSum > 0 && Math.abs(computedItemsSum - numSubtotal) > 1.0) {
    warnings.push(
      `Line items add up to ₹${computedItemsSum.toLocaleString("en-IN")}, bill subtotal says ₹${numSubtotal.toLocaleString("en-IN")}.`
    );
  }

  const expectedGrand =
    effectiveSubtotal > 0
      ? Math.round((effectiveSubtotal - numDiscount + numTax) * 100) / 100
      : 0;
  const mathDiff =
    expectedGrand > 0 && numGrand > 0
      ? Math.round((numGrand - expectedGrand) * 100) / 100
      : 0;

  if (expectedGrand > 0 && numGrand > 0 && Math.abs(mathDiff) > 1.0) {
    warnings.push(
      `Total check mismatch: calculated ₹${expectedGrand.toLocaleString("en-IN")} vs bill total ₹${numGrand.toLocaleString("en-IN")} (diff ₹${Math.abs(mathDiff).toLocaleString("en-IN")}).`
    );
  }

  const resolvedTotal = numGrand > 0 ? numGrand : expectedGrand > 0 ? expectedGrand : computedItemsSum;
  const hasLineMismatch = cleanItems.some((it) => it.itemMismatch);
  const mathVerified =
    !hasLineMismatch &&
    Math.abs(mathDiff) <= 1.0 &&
    (numSubtotal === null || computedItemsSum === 0 || Math.abs(computedItemsSum - numSubtotal) <= 1.0) &&
    resolvedTotal > 0;

  return {
    items: cleanItems,
    computedItemsSum,
    subtotal: numSubtotal ?? (computedItemsSum > 0 ? computedItemsSum : null),
    discount: numDiscount,
    tax: numTax,
    totalAmount: resolvedTotal,
    expectedGrandTotal: expectedGrand || resolvedTotal,
    mathVerified,
    mathDiff,
    warnings,
  };
}

function parseSafeNumber(raw) {
  const cleaned = normalizeRegionalDigits(String(raw ?? "")).replace(/[₹,rs.\s]/gi, "");
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

function parseBillTextFallback(rawText = "") {
  const normalized = normalizeRegionalDigits(String(rawText || "").trim());
  const lines = normalized.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  let partyName = null;
  for (const line of lines.slice(0, 4)) {
    if (!/(gstin|invoice|bill|date|total|qty|rate|tax|amount|mobile|ph|कुल|दिनांक|बिल|रसीद)/iu.test(line) && line.length >= 2) {
      partyName = line.replace(/[^\p{L}\p{N}\s.&'-]/gu, "").trim();
      if (partyName) break;
    }
  }

  const gstMatch = normalized.match(/\b(\d{2}[A-Z]{5}\d{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1})\b/i);
  const billNoMatch = normalized.match(/(?:bill|inv(?:oice)?|रसीद|बिल)\s*(?:no\.?|#|नंबर|नं\.?)?[:\s-]*([A-Z0-9\/-]{2,24})/i);
  const dateMatch = normalized.match(/(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}|\d{4}-\d{2}-\d{2})/);

  const items = [];
  let subtotal = null;
  let tax = 0;
  let discount = 0;

  for (const line of lines) {
    if (/^(sub\s*total|उप\s*कुल)/iu.test(line)) {
      const m = line.match(/(\d[\d,]*(?:\.\d+)?)\s*$/);
      if (m) subtotal = parseSafeNumber(m[1]);
      continue;
    }
    if (/(?:^|\s)(gst|cgst|sgst|igst|tax|टैक्स|कर|जीएसटी)/iu.test(line) && !/gstin/i.test(line)) {
      const m = line.match(/(\d[\d,]*(?:\.\d+)?)\s*$/);
      if (m) tax += parseSafeNumber(m[1]);
      continue;
    }
    if (/(?:^|\s)(discount|disc|छूट|कम|कमी)/iu.test(line)) {
      const m = line.match(/(\d[\d,]*(?:\.\d+)?)\s*$/);
      if (m) discount += parseSafeNumber(m[1]);
      continue;
    }
    if (/^(total|grand\s*total|net\s*amount|net\s*payable|कुल|जोड़|टोटल|एकूण|કુલ|মোট|మొత్తం|மொத்தம்|ಒಟ್ಟು|ਕੁੱਲ|ആകെ|ମୋଟ)/iu.test(line)) {
      continue;
    }
    const itemMatch = line.match(
      /^([\p{L}\p{N}\s.\-\/()]{2,42}?)\s+(?:(\d+(?:\.\d+)?)\s*(?:kg|g|gm|l|ltr|ml|pcs|pc|pkt|box|dz|किग्रा|किलो|ग्राम|लीटर|नग|पैकेट)?\s*[x×*@]\s*(\d+(?:\.\d+)?)\s*=?\s*)?(?:₹|rs\.?\s*|रु\.?\s*|INR\s*)?(\d[\d,]*(?:\.\d+)?)\s*$/iu
    );
    if (itemMatch) {
      const name = itemMatch[1].trim();
      const qty = itemMatch[2] ? parseFloat(itemMatch[2]) : 1;
      const rate = itemMatch[3] ? parseFloat(itemMatch[3]) : null;
      const lineTotal = parseSafeNumber(itemMatch[4]);
      if (lineTotal > 0 && name.length >= 2) {
        items.push({ name, qty, rate: rate ?? lineTotal, amount: lineTotal });
      }
    }
  }

  const totalMatch =
    normalized.match(/(?:grand\s*total|net\s*payable|total\s*amount|total|bill\s*amt|कुल\s*राशि|कुल\s*योग|कुल|टोटल|एकूण|કુલ|মোট|మొత్తం|மொத்தம்|ಒಟ್ಟು|ਕੁੱਲ|ആകെ|ମୋଟ)[:\s=-]*(?:₹|rs\.?\s*|रु\.?\s*)?(\d[\d,]*(?:\.\d+)?)/iu) ||
    normalized.match(/(?:₹|rs\.?\s*|रु\.?\s*)(\d[\d,]*(?:\.\d+)?)\s*(?:only|total|रु|रुपये)?$/im);

  const verified = verifyBillArithmetic({
    items,
    subtotal,
    discount,
    tax,
    grandTotal: totalMatch ? parseSafeNumber(totalMatch[1]) : 0,
  });

  return {
    partyName,
    gstin: gstMatch ? gstMatch[1].toUpperCase() : null,
    billNumber: billNoMatch ? billNoMatch[1] : null,
    billDate: dateMatch ? dateMatch[1] : null,
    detectedLanguages: ["Auto"],
    rawTranscript: normalized,
    suggestedEntryType: /(wholesale|agency|agencies|traders|distributors|gstin|tax\s*invoice|hsn)/iu.test(normalized)
      ? "cashbook_out"
      : "credit",
    source: "text-parser",
    confidence: verified.items.length > 0 ? 0.72 : 0.4,
    summaryNote: verified.items.length
      ? `${verified.items.slice(0, 3).map((i) => `${i.name} ₹${i.amount}`).join(", ")}${verified.items.length > 3 ? ` +${verified.items.length - 3} more` : ""}`
      : lines.slice(0, 2).join(" · "),
    ...verified,
  };
}

function validateAndStripBase64(rawBase64, mimeType) {
  let cleanMime = String(mimeType || "").toLowerCase().trim();
  if (cleanMime === "image/jpg" || cleanMime === "image/pjpeg") cleanMime = "image/jpeg";
  if (!ALLOWED_IMAGE_MIME.has(cleanMime)) {
    return { valid: false, message: "Only JPG, PNG, or WebP bill images are allowed." };
  }
  const stripped = String(rawBase64 || "").replace(/^data:image\/[a-z+]+;base64,/i, "").trim();
  if (!stripped || stripped.length < 32) {
    return { valid: false, message: "Invalid or empty image data." };
  }
  const estimatedBytes = Math.ceil((stripped.length * 3) / 4);
  if (estimatedBytes > MAX_IMAGE_BYTES) {
    return { valid: false, message: "Compressed bill photo must be smaller than 5 MB." };
  }
  return { valid: true, mimeType: cleanMime, data: stripped };
}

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
  if (appConfig.openrouterApiKey) {
    providers.push({
      source: "openrouter-vision",
      url: "https://openrouter.ai/api/v1/chat/completions",
      apiKey: appConfig.openrouterApiKey,
      model: process.env.OPENROUTER_VISION_MODEL || "qwen/qwen-2.5-vl-72b-instruct",
      headers: {
        "HTTP-Referer": appConfig.publicAppUrl || "https://srutik.vercel.app",
        "X-Title": "Srutik Digital Khata",
      },
    });
  }
  if (appConfig.groqApiKey) {
    providers.push({
      source: "groq-vision",
      url: "https://api.groq.com/openai/v1/chat/completions",
      apiKey: appConfig.groqApiKey,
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
      console.warn(`[BillScanner] ${provider.source} fallback failed:`, err?.message || err);
    }
  }
  return lastErr ? Promise.reject(lastErr) : null;
}

async function scanBillDocument({ imageBase64 = null, mimeType = "image/jpeg", rawText = "" } = {}) {
  const cleanText = String(rawText || "").trim();

  if (imageBase64) {
    const check = validateAndStripBase64(imageBase64, mimeType);
    if (!check.valid) {
      const err = new Error(check.message);
      err.status = 400;
      throw err;
    }

    let primaryErr = null;
    if (geminiClient) {
      const modelName = String(appConfig.geminiModel || "gemini-helium");
      const isHelium = modelName.includes("helium");
      let timeoutHandle = null;
      try {
        const interaction = await Promise.race([
          geminiClient.interactions.create({
            model: modelName,
            system_instruction: BILL_SYSTEM_INSTRUCTION,
            input: [
              {
                type: "image",
                mime_type: check.mimeType,
                data: check.data,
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
        console.warn("[BillScanner] Gemini vision failed:", err?.message || err);
      } finally {
        if (timeoutHandle) clearTimeout(timeoutHandle);
      }
    }

    if (appConfig.openrouterApiKey || appConfig.groqApiKey) {
      try {
        const fallbackResult = await callOpenAiCompatibleVision({
          mimeType: check.mimeType,
          base64Data: check.data,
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
      return parseBillTextFallback(cleanText);
    }

    if (!geminiClient && !appConfig.openrouterApiKey && !appConfig.groqApiKey) {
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
    return parseBillTextFallback(cleanText);
  }

  const err = new Error("Attach a bill photo or paste bill text to scan.");
  err.status = 400;
  throw err;
}

module.exports = {
  scanBillDocument,
  verifyBillArithmetic,
  validateAndStripBase64,
  extractInteractionText,
  parseBillModelJson,
};
