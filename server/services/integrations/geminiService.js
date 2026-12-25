/**
 * geminiService.js
 * Genuine Google Gemini integration via @google/generative-ai.
 * Never returns fake confidence or regex results claiming to be Gemini.
 */

"use strict";

const appConfig = require("../../config/appConfig");

let geminiClient = null;
if (appConfig.geminiApiKey) {
  try {
    const { GoogleGenerativeAI } = require("@google/generative-ai");
    geminiClient = new GoogleGenerativeAI(appConfig.geminiApiKey);
  } catch (err) {
    console.warn("[GeminiService] Failed to load @google/generative-ai:", err.message);
  }
}

/**
 * Returns null if GEMINI_API_KEY is not configured or the upstream call fails.
 */
const parseWithGemini = async (text) => {
  if (!geminiClient || !text || !String(text).trim()) return null;

  try {
    const model = geminiClient.getGenerativeModel({ model: appConfig.geminiModel });
    const prompt = `Extract JSON only for this Indian shop ledger utterance. Return { "customerName": string|null, "amount": number|null, "type": "credit"|"payment"|"cashbook_in"|"cashbook_out"|null, "note": string|null }. Never guess an amount.\nUtterance: "${String(text).replace(/"/g, '\\"')}"`;
    const result = await model.generateContent(prompt);
    const raw = result.response.text() || "";
    const json = raw.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
    const parsed = JSON.parse(json);
    const amount = Number(parsed.amount);
    return {
      customerName: parsed.customerName ? String(parsed.customerName).trim() : null,
      amount: Number.isFinite(amount) && amount > 0 ? amount : null,
      type: ["credit", "payment", "cashbook_in", "cashbook_out"].includes(parsed.type)
        ? parsed.type
        : null,
      note: parsed.note ? String(parsed.note).trim() : null,
      model: appConfig.geminiModel,
      source: "gemini",
    };
  } catch (err) {
    console.warn("[GeminiService] Upstream Gemini call failed:", err.message);
    return null;
  }
};

module.exports = { parseWithGemini };
