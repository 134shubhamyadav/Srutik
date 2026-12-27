/**
 * appConfig.js
 *
 * Single source of truth for all feature flags and env-driven settings.
 * Fails closed in production when mandatory secrets/database settings are missing.
 */

"use strict";

const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");

const isProduction = process.env.NODE_ENV === "production";
const DEV_JWT_SECRET_FILE = path.join(os.tmpdir(), "srutik-dev-jwt-secret.key");

// CSPRNG secret for local development only — never a hardcoded literal.
// Persisted in os.tmpdir() so dev server restarts/updates keep active sessions valid.
// In production, JWT_SECRET MUST be configured as a strong random secret (>= 32 chars).
let resolvedJwtSecret = process.env.JWT_SECRET ? process.env.JWT_SECRET.trim() : "";

if (isProduction) {
  if (!resolvedJwtSecret || resolvedJwtSecret.length < 32) {
    throw new Error(
      "[FATAL CONFIG] JWT_SECRET must be set to a random string of at least 32 characters in production."
    );
  }
} else if (!resolvedJwtSecret) {
  try {
    if (fs.existsSync(DEV_JWT_SECRET_FILE)) {
      const persisted = fs.readFileSync(DEV_JWT_SECRET_FILE, "utf8").trim();
      if (persisted.length >= 64) {
        resolvedJwtSecret = persisted;
      }
    }
  } catch {
    // Ignore read errors
  }
  if (!resolvedJwtSecret) {
    resolvedJwtSecret = crypto.randomBytes(32).toString("hex");
    try {
      fs.writeFileSync(DEV_JWT_SECRET_FILE, resolvedJwtSecret, { mode: 0o600 });
    } catch {
      // Ignore write errors
    }
    console.warn(
      "[Config] JWT_SECRET not set in development — generated a local CSPRNG dev secret in tmpdir. " +
        "Set JWT_SECRET in .env for shared/custom sessions."
    );
  }
}

const rawCorsOrigins = (process.env.CORS_ORIGIN || "http://localhost:3000")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI || "";
if (isProduction && !mongoUri) {
  throw new Error("[FATAL CONFIG] MONGO_URI (or MONGODB_URI) is required in production.");
}

const appConfig = {
  isProduction,

  // Demo mode is strictly forbidden in production regardless of env flag.
  demoMode: !isProduction && process.env.DEMO_MODE === "true",

  // Server port
  port: parseInt(process.env.PORT, 10) || 5000,

  // MongoDB
  mongoUri: mongoUri || "mongodb://localhost:27017/srutik",

  // JWT signing secret (no hardcoded fallback)
  jwtSecret: resolvedJwtSecret,

  // AI provider credentials (truthful naming: Groq, Gemini, OpenRouter, and Mistral are distinct providers)
  groqApiKey: process.env.GROQ_API_KEY || null,
  groqModel: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
  geminiApiKey: process.env.GEMINI_API_KEY || null,
  geminiModel: (() => {
    const raw = (process.env.GEMINI_MODEL || "").trim();
    const deprecated = new Set([
      "gemini-1.5-flash",
      "gemini-1.5-pro",
      "gemini-pro",
      "gemini-2.0-flash",
      "gemini-2.0-pro",
      "gemini-2.0-flash-thinking",
    ]);
    return !raw || deprecated.has(raw) ? "gemini-helium" : raw;
  })(),
  openrouterApiKey: process.env.OPENROUTER_API_KEY || null,
  openrouterModel: process.env.OPENROUTER_MODEL || "openrouter/auto",
  mistralApiKey: process.env.MISTRAL_API_KEY || null,
  mistralModel: process.env.MISTRAL_MODEL || "mistral-small-latest",

  // Explicit allowlist of trusted CORS origins
  corsOrigins: rawCorsOrigins,

  // Shop default for receipts/reminders
  shopName: process.env.SHOP_NAME || "Srutik Store",

  // Public app URL for passbook links
  publicAppUrl: (process.env.PUBLIC_APP_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, ""),

  // Reminder duplicate-guard window (hours)
  reminderWindowHours: parseInt(process.env.REMINDER_WINDOW_HOURS, 10) || 12,

  // Passbook token lifetime (days)
  passbookExpiryDays: parseInt(process.env.PASSBOOK_EXPIRY_DAYS, 10) || 30,

  // Optional CSV list of demo phone numbers (only active when demoMode === true)
  demoPhoneNumbers: (process.env.DEMO_PHONE_NUMBERS || "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean),
};

module.exports = appConfig;
