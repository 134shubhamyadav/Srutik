/**
 * geminiService.js
 * Genuine Google Gemini integration via @google/genai Interactions API.
 * Never returns fake confidence or regex results claiming to be Gemini.
 */

"use strict";

const appConfig = require("../../config/appConfig");

let geminiClient = null;
if (appConfig.geminiApiKey) {
  try {
    const { GoogleGenAI } = require("@google/genai");
    geminiClient = new GoogleGenAI({
      apiKey: appConfig.geminiApiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
  } catch (err) {
    console.warn("[GeminiService] Failed to load @google/genai:", err.message);
  }
}

/**
 * Returns null if GEMINI_API_KEY is not configured or the upstream call fails.
 */
const parseWithGemini = async (text) => {
  if (!geminiClient || !text || !String(text).trim()) return null;

  try {
    const interaction = await geminiClient.interactions.create({
      model: appConfig.geminiModel,
      input: `Extract JSON only for this Indian shop ledger utterance. Never guess an amount.\nUtterance: "${String(text).replace(/"/g, '\\"')}"`,
      system_instruction:
        'You extract Indian shop ledger transactions as strict JSON with keys customerName, amount, type ("credit"|"payment"|"cashbook_in"|"cashbook_out"|null), and note. Return null when uncertain.',
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            customerName: { type: ["string", "null"] },
            amount: { type: ["number", "null"] },
            type: { type: ["string", "null"] },
            note: { type: ["string", "null"] },
          },
          required: ["customerName", "amount", "type", "note"],
        },
      },
    });
    const raw = (interaction.output_text || "").trim();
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
