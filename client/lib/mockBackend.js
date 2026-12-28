// In-memory fallback backend store when MongoDB is offline.
// Preserves Srutik's exact API shapes, FIFO balance self-healing,
// multilingual voice parser, risk calculation, receipts, and WhatsApp links.

import crypto from "crypto";
import {
  getMultilingualReminder,
  REGIONAL_VOICE_KEYWORDS,
  REGIONAL_WORD_NUMBERS,
} from "./languages";

import { toISTDateKey, addDaysIST } from "./istDate";
import { toWhatsAppDigits, maskPhone } from "./phone";
import { computeFIFOBalancesPaise, rupeesToPaise, paiseToRupees } from "./money";

function getSessionSecret() {
  const envSecret = process.env.JWT_SECRET ? process.env.JWT_SECRET.trim() : "";
  if (envSecret.length >= 32) {
    return envSecret;
  }
  if (!globalThis.__srutikDevJwtSecret) {
    let fsMod = null;
    let secretFile = null;
    try {
      if (typeof window === "undefined" && typeof process?.getBuiltinModule === "function") {
        fsMod = process.getBuiltinModule("fs");
        const osMod = process.getBuiltinModule("os");
        const pathMod = process.getBuiltinModule("path");
        if (fsMod && osMod && pathMod) {
          secretFile = pathMod.join(osMod.tmpdir(), "srutik-dev-jwt-secret.key");
        }
      }
    } catch {
      fsMod = null;
    }

    try {
      if (fsMod && secretFile && fsMod.existsSync(secretFile)) {
        const persisted = fsMod.readFileSync(secretFile, "utf8").trim();
        if (persisted.length >= 64) {
          globalThis.__srutikDevJwtSecret = persisted;
        }
      }
    } catch {
      // Ignore filesystem read errors and fall back to generating in memory
    }
    if (!globalThis.__srutikDevJwtSecret) {
      const generated = crypto.randomBytes(32).toString("hex");
      globalThis.__srutikDevJwtSecret = generated;
      try {
        if (fsMod && secretFile) {
          fsMod.writeFileSync(secretFile, generated, { mode: 0o600 });
        }
      } catch {
        // Ignore read-only filesystem errors
      }
    }
  }
  return globalThis.__srutikDevJwtSecret;
}

const DUPLICATE_WINDOW_MS = 10 * 1000;

export function hashSecret(value) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(String(value), salt, 32).toString("hex");
  return `${salt}:${hash}`;
}

export function verifySecret(value, stored) {
  if (!stored || typeof stored !== "string" || !stored.includes(":")) return false;
  const [salt, keyHex] = stored.split(":");
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(String(value), salt, 32);
  const expected = Buffer.from(keyHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function generatePassbookToken() {
  return `pb_${crypto.randomBytes(24).toString("base64url")}`;
}

export { maskPhone };

// ─── Token helpers (no external jsonwebtoken dependency) ────────────────────

const base64url = (input) =>
  Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");

export function signSessionToken(payload) {
  const secret = getSessionSecret();
  const header = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30;
  const body = base64url(JSON.stringify({ ...payload, exp }));
  const sig = crypto
    .createHmac("sha256", secret)
    .update(`${header}.${body}`)
    .digest("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
  return `${header}.${body}.${sig}`;
}

export function verifySessionToken(token) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expected = crypto
    .createHmac("sha256", getSessionSecret())
    .update(`${header}.${body}`)
    .digest("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (decoded.exp && decoded.exp < Math.floor(Date.now() / 1000)) return null;
    return decoded;
  } catch {
    return null;
  }
}

export const OWNER_UNLOCK_TTL_SECONDS = 15 * 60;

export function signOwnerUnlockToken(userId) {
  const secret = getSessionSecret();
  const header = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const exp = Math.floor(Date.now() / 1000) + OWNER_UNLOCK_TTL_SECONDS;
  const body = base64url(JSON.stringify({ id: String(userId), purpose: "owner_unlock", exp }));
  const sig = crypto
    .createHmac("sha256", secret)
    .update(`${header}.${body}`)
    .digest("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
  return `${header}.${body}.${sig}`;
}

export function verifyOwnerUnlockToken(token, expectedUserId) {
  const decoded = verifySessionToken(token);
  return Boolean(
    decoded &&
      decoded.purpose === "owner_unlock" &&
      String(decoded.id) === String(expectedUserId)
  );
}

const makeId = () => crypto.randomBytes(12).toString("hex");

const daysAgoISO = (days) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString();
};

const daysFromNowISO = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString();
};

// ─── Store bootstrap & seeding ───────────────────────────────────────────────

export function getStore() {
  if (!globalThis.__srutikStore) {
    globalThis.__srutikStore = {
      users: [],
      customers: [],
      entries: [],
      reminders: [],
      suppliers: [],
      supplierEntries: [],
      catalog: [],
      subscriptions: [],
      installments: [],
      staffMembers: [],
      gallaSnapshots: [],
      branches: [],
      idempotencyMap: {},
      seededUserIds: new Set(),
    };
  }
  const s = globalThis.__srutikStore;
  if (!s.suppliers) s.suppliers = [];
  if (!s.supplierEntries) s.supplierEntries = [];
  if (!s.catalog) s.catalog = [];
  if (!s.subscriptions) s.subscriptions = [];
  if (!s.installments) s.installments = [];
  if (!s.staffMembers) s.staffMembers = [];
  if (!s.gallaSnapshots) s.gallaSnapshots = [];
  if (!s.branches) s.branches = [];
  if (!s.idempotencyMap) s.idempotencyMap = {};
  return s;
}

export function userPayload(user) {
  return {
    id: user._id,
    name: user.name,
    phone: user.phone || null,
    email: user.email || null,
    shopName: user.shopName || null,
    businessType: user.businessType || null,
    businessCategory: user.businessCategory || null,
    businessSubcategory: user.businessSubcategory || null,
    language: user.language || "en",
    profilePhoto: user.profilePhoto || null,
    upiId: user.upiId || null,
    onboardingIncomplete: Boolean(user.onboardingIncomplete),
    hasOwnerPin: Boolean(user.ownerPinHash),
    ownerLockEnabled: Boolean(user.ownerLockEnabled && user.ownerPinHash),
    ownerBiometricEnabled: Boolean(user.ownerBiometricEnabled && user.ownerBiometricCredentialId),
  };
}

export function seedMerchantData(userId) {
  const store = getStore();
  if (store.seededUserIds.has(userId)) return;
  store.seededUserIds.add(userId);
  // Zero mock demo data - merchant starts with a clean slate
}

// ─── Ledger helpers ──────────────────────────────────────────────────────────

export function selfHealCustomerBalances(customerId) {
  const store = getStore();
  const entries = store.entries
    .filter((e) => e.customerId === customerId && !e.deletedAt)
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

  const normalized = entries.map((e) => ({
    ...e,
    amountPaise: e.amountPaise !== undefined ? e.amountPaise : rupeesToPaise(e.amount),
  }));

  const { totalOwedPaise, advancePaise, updatedCredits } = computeFIFOBalancesPaise(normalized);
  const byId = new Map(updatedCredits.map((c) => [c._id, c]));

  for (const e of entries) {
    if (byId.has(e._id)) {
      const upd = byId.get(e._id);
      e.remainingPaise = upd.remainingPaise;
      e.remainingAmount = paiseToRupees(upd.remainingPaise);
      e.status = upd.status;
      if (upd.status === "paid" && !e.settledAt) {
        e.settledAt = new Date().toISOString();
      } else if (upd.status !== "paid") {
        e.settledAt = null;
      }
    }
  }

  const totalOwed = paiseToRupees(totalOwedPaise);
  const advanceBalance = paiseToRupees(advancePaise);

  const customer = store.customers.find((c) => c._id === customerId);
  if (customer) {
    customer.totalOwedPaise = totalOwedPaise;
    customer.totalOwed = totalOwed;
    customer.advancePaise = advancePaise;
    customer.advanceBalance = advanceBalance;
    customer.updatedAt = new Date().toISOString();
  }
  return totalOwed;
}

export function selfHealSupplierBalances(supplierId) {
  const store = getStore();
  const entries = store.supplierEntries.filter((e) => e.supplierId === supplierId);
  const purchased = entries.filter((e) => e.type === "purchase").reduce((s, e) => s + Number(e.amount || 0), 0);
  const paid = entries.filter((e) => e.type === "payment").reduce((s, e) => s + Number(e.amount || 0), 0);
  const totalPayable = Math.max(0, parseFloat((purchased - paid).toFixed(2)));
  const supplier = store.suppliers.find((sp) => sp._id === supplierId);
  if (supplier) {
    supplier.totalPayable = totalPayable;
    supplier.updatedAt = new Date().toISOString();
  }
  return totalPayable;
}

export function calculateRisk(customerId) {
  const store = getStore();
  const customer = store.customers.find((c) => c._id === customerId);
  if (!customer) return "low";

  const unpaidCredits = store.entries.filter(
    (e) => e.customerId === customerId && !e.deletedAt && e.type === "credit" && e.status !== "paid"
  );

  const nowMs = Date.now();
  let maxOverdueDays = 0;
  for (const e of unpaidCredits) {
    if (e.dueDate) {
      const days = Math.floor((nowMs - new Date(e.dueDate).getTime()) / (1000 * 60 * 60 * 24));
      if (days > maxOverdueDays) maxOverdueDays = days;
    }
  }

  let risk = "low";
  if (maxOverdueDays >= 10 || customer.totalOwed >= 4000) risk = "high";
  else if (maxOverdueDays >= 3 || customer.totalOwed >= 2000) risk = "medium";

  customer.riskScore = risk;
  return risk;
}

export function populateEntry(entry) {
  if (!entry) return null;
  const store = getStore();
  const customer = entry.customerId
    ? store.customers.find((c) => c._id === entry.customerId)
    : null;
  const mode = entry.paymentMethod ?? entry.paymentMode ?? null;
  return {
    ...entry,
    paymentMode: entry.type === "credit" ? null : mode,
    paymentMethod: entry.type === "credit" ? "cash" : mode,
    customerId: customer
      ? {
          _id: customer._id,
          name: customer.name,
          phone: customer.phone,
          totalOwed: customer.totalOwed,
          riskScore: customer.riskScore,
        }
      : null,
  };
}

export function populateReminder(reminder) {
  const store = getStore();
  const customer = store.customers.find((c) => c._id === reminder.customerId) || null;
  const entry = reminder.entryId
    ? store.entries.find((e) => e._id === reminder.entryId) || null
    : null;
  return {
    ...reminder,
    customerId: customer
      ? {
          _id: customer._id,
          name: customer.name,
          phone: customer.phone,
          totalOwed: customer.totalOwed,
          riskScore: customer.riskScore,
        }
      : null,
    entryId: entry
      ? {
          _id: entry._id,
          amount: entry.amount,
          remainingAmount: entry.remainingAmount,
          type: entry.type,
          status: entry.status,
          dueDate: entry.dueDate,
        }
      : null,
  };
}

export function buildWhatsAppLink(phone, message) {
  const encoded = encodeURIComponent(message || "");
  const waDigits = toWhatsAppDigits(phone);
  if (waDigits) return `https://wa.me/${waDigits}?text=${encoded}`;
  return `https://wa.me/?text=${encoded}`;
}

export function buildReminderMessage(lang, customerName, amount, shopName, tone = "polite") {
  return getMultilingualReminder(lang, customerName, amount, shopName || "Srutik Store", tone);
}

export function generateReceipt(entry, customer, user) {
  const suffix = crypto.randomBytes(4).toString("hex").toUpperCase();
  const date = new Date(entry.updatedAt || entry.createdAt || Date.now());
  const datePart = toISTDateKey(date).replace(/-/g, "");
  const receiptId = `SRK-${datePart}-${suffix}`;
  return {
    receiptId,
    shopName: user?.shopName || process.env.SHOP_NAME || "Srutik Shop",
    customerName: customer?.name || "Customer",
    customerPhone: customer?.phone || null,
    entryId: String(entry._id),
    amount: entry.amount,
    paidAmount:
      entry.type === "payment"
        ? entry.amount
        : paiseToRupees(rupeesToPaise(entry.amount) - rupeesToPaise(entry.remainingAmount ?? entry.amount)),
    remainingAmount: entry.remainingAmount ?? 0,
    type: entry.type,
    status: entry.status,
    upiId: user?.upiId || null,
    translatedType: entry.type === "credit" ? "Credit" : "Payment",
    translatedStatus: String(entry.status || "pending").toUpperCase(),
    title: "Payment Receipt",
    date: date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }),
    time: date.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }),
    issuedAt: date.toISOString(),
  };
}

export function getRelativeTimeString(date) {
  if (!date) return "Just now";
  const parsedDate = new Date(date);
  const now = new Date();
  const diffMins = Math.floor((now.getTime() - parsedDate.getTime()) / (1000 * 60));
  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins} min ago`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const timeStr = parsedDate.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
  if (parsedDate.toDateString() === now.toDateString()) return `Today ${timeStr}`;
  if (parsedDate.toDateString() === yesterday.toDateString()) return `Yesterday ${timeStr}`;
  return parsedDate.toLocaleDateString("en-IN", { day: "numeric", month: "short" }) + ` ${timeStr}`;
}

export function isDuplicateEntry(customerId, amount) {
  if (!customerId) return false;
  const store = getStore();
  const cutoff = Date.now() - DUPLICATE_WINDOW_MS;
  return store.entries.some(
    (e) =>
      !e.deletedAt &&
      e.customerId === customerId &&
      Number(e.amount) === Number(amount) &&
      new Date(e.createdAt).getTime() >= cutoff
  );
}

// ─── Multilingual Rule-Based Voice Parser (ported from server/services/voiceService.js) ─

const HINDI_NUMBERS = {
  ek: 1, do: 2, teen: 3, char: 4, paanch: 5, chhe: 6, chhah: 6, saat: 7, aath: 8, nau: 9,
  das: 10, gyarah: 11, barah: 12, terah: 13, chaudah: 14, pandrah: 15, solah: 16,
  satrah: 17, atharah: 18, unnis: 19, bees: 20, ikkees: 21, baees: 22, tees: 30,
  chalis: 40, pachaas: 50, saath: 60, sattar: 70, assi: 80, nabbe: 90,
  sau: 100, hazaar: 1000, hazar: 1000, lakh: 100000, crore: 10000000,
};
const HINDI_MULTIPLIERS = { sau: 100, hazaar: 1000, hazar: 1000, lakh: 100000, crore: 10000000 };

const ENGLISH_NUMBERS = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40,
  fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  hundred: 100, thousand: 1000, lakh: 100000, lakhs: 100000, crore: 10000000, crores: 10000000,
};
const ENGLISH_MULTIPLIERS = { hundred: 100, thousand: 1000, lakh: 100000, lakhs: 100000, crore: 10000000, crores: 10000000 };

const MARATHI_NUMBERS = {
  ek: 1, don: 2, teen: 3, char: 4, pach: 5, saha: 6, saat: 7, aath: 8, nau: 9,
  daha: 10, akra: 11, bara: 12, tera: 13, chaudha: 14, pandhra: 15, sola: 16,
  satra: 17, athara: 18, ekonis: 19, vis: 20, ekvis: 21, tis: 30,
  chalis: 40, pannas: 50, saath: 60, sattar: 70, ashi: 80, navvad: 90,
  shambhar: 100, she: 100, hajar: 1000, lakh: 100000,
};
const MARATHI_MULTIPLIERS = { shambhar: 100, she: 100, hajar: 1000, lakh: 100000 };

const DEVNAGARI_NUMBERS = {
  "एक": 1, "दोन": 2, "दो": 2, "तीन": 3, "चार": 4,
  "पाच": 5, "पांच": 5, "सहा": 6, "छह": 6, "सात": 7, "आठ": 8, "नऊ": 9, "नौ": 9,
  "दहा": 10, "दस": 10, "अकरा": 11, "ग्यारह": 11, "बारा": 12, "बारह": 12,
  "तेरा": 13, "तेरह": 13, "चौदा": 14, "चौदह": 14, "पंधरा": 15, "पंद्रह": 15,
  "सोळा": 16, "सोलह": 16, "सतरा": 17, "सत्रह": 17, "अठरा": 18, "अट्ठारह": 18,
  "एकोणीस": 19, "उन्नीस": 19, "वीस": 20, "बीस": 20,
  "तीस": 30, "चाळीस": 40, "चालीस": 40, "पन्नास": 50, "पचास": 50,
  "साठ": 60, "सत्तर": 70, "ऐंशी": 80, "अस्सी": 80, "नव्वद": 90, "नब्बे": 90,
  "शंभर": 100, "सौ": 100, "हजार": 1000, "लाख": 100000,
};
const DEVNAGARI_MULTIPLIERS = { "शंभर": 100, "सौ": 100, "हजार": 1000, "लाख": 100000 };

const COMPOUND_NUMBER_MAP = {
  pachshe: 500, panchshe: 500, donshe: 200, donashe: 200,
  teenshe: 300, charshe: 400, sahasha: 600, saatsha: 700,
  aathshe: 800, naushe: 900,
  "पाचशे": 500, "दोनशे": 200, "तीनशे": 300, "चारशे": 400,
  "सहाशे": 600, "सातशे": 700, "आठशे": 800, "नऊशे": 900,
  "पाचहजार": 5000, "दहाहजार": 10000,
};

const CASHBOOK_OUT_WORDS = [
  "expense", "spent", "bought", "paid for", "cost", "bill",
  "kharch", "kharch kiya", "kharcha", "lag gaya", "kharchale",
  "chai", "tea", "petrol", "fuel", "diesel", "rent", "bhada", "kiraaya", "bhade",
  "salary", "pagar", "wages", "electricity", "light bill",
  "samosa", "snack", "food", "transport", "maintenance",
  "kharcha zala", "gela",
];

const CASHBOOK_IN_WORDS = [
  "sales", "income", "revenue", "sold", "profit",
  "bikri", "galla", "aaj ki kamai", "kamai", "aamdani", "becha",
  "vikri", "utpanna", "dhanda", "milale", "daily sales", "collection",
];

const FUTURE_RETURN_PHRASES = [
  "will give me back", "will give back", "will give me", "will give", "will return", "give me back",
  "will pay back", "will pay me", "will pay", "will send", "pay me back", "pay back",
  "vapas karega", "wapas karega", "lautaega", "lautayega", "lotaega",
  "vapas dega", "wapas dega", "phir dega", "dega", "denge",
  "wapas dene wala", "vapas dene wala", "dene wala", "dene wale",
  "parat karel", "deil", "parat deil", "nantar deil",
  "वापस करेगा", "लौटाएगा", "देगा", "देंगे", "वापस देगा",
  "वापस देने वाला", "वापस देने वाले", "देने वाला", "देने वाले", "देने वाल", "लौटाने वाला",
  "परत करेल", "देईल", "परत देईल",
];

const CREDIT_PHRASES = [
  "udhaar", "udhar", "credit", "baki", "baaki",
  "ka udhaar", "ko udhaar", "liya", "le gaya", "le liya",
  "ghetle", "gheto", "diya", "diye", "de diya", "dile",
  "borrow", "lent", "gave", "give", "owes", "unpaid", "due",
  "karja", "thakbaki", "dena baki", "khatyame", "took credit", "took loan",
  "उधार", "उधार दिया", "उधार लिया", "उधार दिए", "बाकी", "लिया", "दिए", "दिया", "दिले", "घेतले",
];

const PAYMENT_PATTERNS = [
  /\b(?:mila|aaya|vasuli|vasul|mile|bharpai|jama|paid)\b/,
  /\b(?:gave|paid|sent|returned|transferred)\s+(?:me|us)\b/,
  /\b(?:ne\s+(?:[\d₹rs.,\s]+\s+)?(?:diya|diye|bheja)|wapas\s+(?:kiya|kiye|diya|diye)|vapas\s+(?:kiya|kiye|diya|diye))\b/,
  /\b(?:jama\s+kiya|jama\s+hua|chuka\s+diya|chukta\s+kiya|pay\s+kiya)\b/,
  /\b(?:settled|received|cleared|collected|recovered|refunded)\b/,
  /\b(?:paid\s+me|paid\s+back|paid\s+us)\b/,
  /मिला|आया|वसूली|आले|कडून|परत\s+दिले|परत\s+आले|भुगतान|जमा|चुकता|चुका\s*(?:दिया|दिए)/u,
  /वापस\s*(?:दिया|दिए|दिये|किया|किए|किये|मिला|मिले|आया|आए|लौटाया|लौटाए)/u,
  /(?:^|[\s\u0900-\u097F])(?:ने|जी\s*ने)\s+(?:[\d₹rs.,\s]+)?(?:दिया|दिए|दिये|भेजा|भेजे|दिले)(?=$|[\s.,!?।])/u,
  /\b(?:parat\s+dile|parat\s+aale|fitale|chukte\s+kele|phitle)\b/,
  /\b(?:jama\s+zale|kadun\s+aale)\b/,
];

const NAME_STOPWORDS = new Set([
  "i", "me", "my", "he", "she", "we", "they", "you", "him", "her", "us", "our", "your", "them",
  "back", "rupees", "rupee", "rs", "inr", "bucks", "money", "cash",
  "credit", "payment", "udhar", "udhaar", "aadhar", "loan",
  "aaj", "kal", "parso", "parson", "parsoo", "today", "tomorrow", "yesterday", "pichle", "agle",
  "din", "days", "day", "week", "month", "ago", "later", "after", "before",
  "of", "on", "at", "in", "to", "for", "from", "by", "and", "or", "the", "a", "an", "with",
  "so", "like", "ok", "okay", "please", "hello", "hey", "sir", "madam", "person", "customer", "someone", "somebody", "some", "that", "this", "these", "those",
  "took", "takes", "take", "give", "gave", "given", "pay", "paid", "return", "returned", "send", "sent", "got", "will", "would", "going", "need", "needs", "has",
  "have", "had", "is", "are", "was", "were", "owes", "borrow", "borrowed", "lent", "expense", "income", "sales",
  "main", "maine", "mene", "mujhe", "mujhse", "mera", "meri",
  "vah", "vo", "wo", "usne", "uska", "unka", "unhe",
  "mi", "tumi", "tyane", "tila", "aami", "amhi", "aaple", "yah", "ye",
  "aaya", "aale", "diya", "diye", "mila", "ji", "bhai", "saheb",
  "ek", "do", "teen", "char", "chaar", "paanch", "panch", "chhe", "saat", "aath", "nau", "das",
  "sau", "hazaar", "hazar", "hajaar", "lakh", "crore", "hundred", "thousand",
  "one", "two", "three", "four", "five", "paise", "paisa", "amount", "total", "balance", "baaki", "baki",
  "आज", "कल", "परसों", "परसो", "अभी", "उधार", "पैसे", "रुपये", "रुपए", "रुपया", "खर्च", "खर्चा", "चाय", "दूध", "किराया", "बिक्री", "गल्ला",
  "लिया", "लिए", "ली", "दिया", "दिए", "दिये", "दे", "देगा", "देंगे", "देने", "वाला", "वाले", "वाली", "वाल", "वापस", "लौटाएगा", "लौटाने",
  "कर", "करो", "करेगा", "लिखो", "लिख", "है", "हैं", "था", "थी", "थे", "गया", "गई", "गए", "आया", "आए", "मिला", "मिले", "जमा", "बाकी",
  "ग्राहक", "नकद", "कैश", "राशि", "से", "को", "ने", "का", "के", "की", "में", "पर",
  "एक", "दो", "दोन", "तीन", "चार", "पांच", "पाँच", "छह", "सात", "आठ", "नौ", "दस", "सौ", "हजार", "हज़ार", "लाख", "करोड़",
]);

function preProcessText(text) {
  let out = text;
  for (const [word, val] of Object.entries(COMPOUND_NUMBER_MAP)) {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(new RegExp(`(?:^|\\s)${escaped}(?=\\s|$)`, "gi"), ` ${val} `);
  }
  const scaleMap = {
    hazaar: 1000, hazar: 1000, thousand: 1000, thousands: 1000,
    lakh: 100000, lakhs: 100000, crore: 10000000, crores: 10000000,
    sau: 100, hundred: 100, hundreds: 100,
  };
  const scaleRegex = /(\d+(?:\.\d+)?)\s*(hazaar|hazar|thousand|thousands|lakh|lakhs|crore|crores|sau|hundred|hundreds)\b/gi;
  out = out.replace(scaleRegex, (_, numStr, scaleWord) =>
    (parseFloat(numStr) * scaleMap[scaleWord.toLowerCase()]).toString()
  );
  return out;
}

function extractAmount(text) {
  const currencyMatch =
    text.match(/(?:₹|rs\.?\s*|inr\s*)(\d[\d,]*(?:\.\d{1,2})?)/i) ||
    text.match(/(\d[\d,]*(?:\.\d{1,2})?)\s*(?:₹|rs\.?|inr|rupees?|rupe|रुपए|रुपये|रुपया|रु\.?)/i);
  if (currencyMatch) {
    const val = parseFloat(currencyMatch[1].replace(/,/g, ""));
    if (Number.isFinite(val) && val > 0) return Math.round(val * 100) / 100;
  }
  const stripped = text
    .replace(/\bday\s+(?:before\s+yesterday|after\s+tomorrow)\b/gi, " ")
    .replace(/\b\d{1,2}\s*(?:tarikh|tareekh|tariq|तारीख|tarke|tarakhela)\b/gi, " ")
    .replace(/\b\d+(?:\.\d+)?\s*(?:kilo|kg|gm|gram|g|ltr|liter|litre|pkt|packet|box|pcs|din|days?|divas|hafte|weeks?)\b/gi, " ")
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, " ");
  const numMatch = stripped.match(/(\d[\d,]*(?:\.\d{1,2})?)/);
  if (numMatch) {
    const val = parseFloat(numMatch[1].replace(/,/g, ""));
    if (Number.isFinite(val) && val > 0) return Math.round(val * 100) / 100;
  }
  const cleanText = text.toLowerCase().replace(/[^\u0900-\u097Fa-z\s]/g, "");
  const words = cleanText.split(/\s+/);
  const tryWordNumbers = (dict, multipliers) => {
    let total = 0, current = 0, found = false;
    for (const word of words) {
      if (dict[word] !== undefined) {
        found = true;
        const val = dict[word];
        if (multipliers[word]) {
          current = current === 0 ? val : current * val;
          total += current;
          current = 0;
        } else {
          current += val;
        }
      } else if (found) break;
    }
    return found ? total + current : 0;
  };
  return (
    tryWordNumbers(ENGLISH_NUMBERS, ENGLISH_MULTIPLIERS) ||
    tryWordNumbers(HINDI_NUMBERS, HINDI_MULTIPLIERS) ||
    tryWordNumbers(MARATHI_NUMBERS, MARATHI_MULTIPLIERS) ||
    tryWordNumbers(DEVNAGARI_NUMBERS, DEVNAGARI_MULTIPLIERS) ||
    (() => {
      const tokens = text.toLowerCase().split(/\s+/);
      for (const tok of tokens) {
        if (REGIONAL_WORD_NUMBERS[tok]) return REGIONAL_WORD_NUMBERS[tok];
      }
      return null;
    })() ||
    null
  );
}

const stripDevnagariSuffixes = (name) => {
  for (const suf of ["ने", "ला", "कडून", "को", "का", "के", "की", "से", "में"]) {
    if (name.endsWith(suf) && name.length > suf.length + 1) return name.slice(0, -suf.length);
  }
  return name;
};

const stripLatinSuffixes = (name) => name.replace(/(?:ne|la|ko|ke|ka|ki|ton|kadun)$/i, "");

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
  const t = text.trim();
  const devAttached = t.match(/^([\u0900-\u097F]+?)(?:ने|ला|कडून|को|का|के)(?:\s|$)/);
  if (devAttached) {
    const name = stripDevnagariSuffixes(devAttached[1]);
    if (name.length > 1 && !NAME_STOPWORDS.has(name)) return name;
  }
  const devSep = t.match(/([\u0900-\u097F]{2,})(?:\s+जी)?\s+(?:ने|को|का|के|की|से|ला|कडून)(?=$|\s|[.,!?])/u);
  if (devSep && !NAME_STOPWORDS.has(devSep[1])) return devSep[1];
  const devAfter = t.match(/(?:^|\s)(?:को|से|के|कडून)\s+([\u0900-\u097F]+)(?=$|\s|[.,!?])/u);
  if (devAfter && !NAME_STOPWORDS.has(devAfter[1])) return devAfter[1];
  const indicFirst = t.match(/^([\u0980-\u0D7F]+?)(?:কে|নে|ને|નુ|కి|కు|க்கு|ಗೆ|ਤੋਂ|ਨੂੰ|ന്)?(?:\s|$)/);
  if (indicFirst && indicFirst[1].length >= 2) return indicFirst[1];
  const latinBefore = t.match(/\b([A-Za-z][a-zA-Z]{1,})(?:\s+(?:ji|bhai|saheb))?\s+(?:ne|ko|ka|ke|ki|se|la|ton|kadun)\b/i);
  if (latinBefore) {
    const name = stripLatinSuffixes(latinBefore[1].trim());
    if (name.length >= 2 && !NAME_STOPWORDS.has(name.toLowerCase())) {
      return name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();
    }
  }
  const engSubjectRe =
    /\b([A-Za-z][a-zA-Z]{1,}(?:\s+[A-Za-z][a-zA-Z]{1,})?)(?:\s+(?:ji|bhai|saheb|sir|person))?\s+(?:will\s+(?:definitely\s+)?(?:give|pay|return|send|clear|settle)|(?:is|are)\s+going\s+to\s+(?:give|pay|return|send)|has\s+to\s+(?:give|pay|return)|needs\s+to\s+(?:give|pay|return)|took|paid|gave|owes|borrowed|returned|promised|sent)\b/gi;
  for (const m of t.matchAll(engSubjectRe)) {
    const picked = pickEnglishNameCandidate(m[1]);
    if (picked) return picked;
  }
  const engPrepRe =
    /\b(?:give|gave|paid|given|lent|credited|from|to|by)\s+([A-Za-z][a-zA-Z]{1,}(?:\s+[A-Za-z][a-zA-Z]{1,})?)(?:\s+(?:ji|bhai|saheb|sir|person))?\b/gi;
  for (const m of t.matchAll(engPrepRe)) {
    const picked = pickEnglishNameCandidate(m[1]);
    if (picked) return picked;
  }
  const firstCap = t.match(/\b([A-Z][a-z]{2,})\b/);
  if (firstCap && !NAME_STOPWORDS.has(firstCap[1].toLowerCase())) return firstCap[1];

  const tokens = t.split(/[\s,।]+/).filter(Boolean);
  let idx = 0;
  while (idx < tokens.length && NAME_STOPWORDS.has(tokens[idx].toLowerCase())) {
    idx += 1;
  }
  const devNameParts = [];
  while (idx < tokens.length && devNameParts.length < 2) {
    const tok = stripDevnagariSuffixes(tokens[idx].replace(/\s+(?:जी|भाई|साहब)$/u, ""));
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

  const firstDev = t.match(/^([\u0900-\u097F]+)/);
  if (firstDev) {
    const name = stripDevnagariSuffixes(firstDev[1]);
    if (name.length > 1 && !NAME_STOPWORDS.has(name)) return name;
  }
  return null;
}

function extractDatesIST(text, baseDate = new Date()) {
  const lower = String(text || "").toLowerCase();
  const todayKey = toISTDateKey(baseDate);
  let transactionDate = todayKey;
  let dueDate = null;

  const iso = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (iso) {
    return { transactionDate: iso[1], dueDate: iso[1] };
  }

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
  } else if (/\b(?:parso|parson|parsoo|terwa|parva)\b|परसों|परसो|परवा/u.test(datesClean)) {
    if (isPastCue && !isFutureCue) {
      transactionDate = addDaysIST(-2, baseDate);
    } else {
      dueDate = addDaysIST(2, baseDate);
    }
  }

  let daysText = lower;
  const numWords = {
    one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    fifteen: 15, twenty: 20, thirty: 30, ek: 1, do: 2, teen: 3, char: 4, paanch: 5, saat: 7, das: 10,
    don: 2, pach: 5, "एक": 1, "दो": 2, "दोन": 2, "तीन": 3, "चार": 4, "पांच": 5, "पाँच": 5,
    "पाच": 5, "छह": 6, "सहा": 6, "सात": 7, "आठ": 8, "नौ": 9, "नऊ": 9, "दस": 10, "दहा": 10,
    "पंद्रह": 15, "बीस": 20, "तीस": 30,
  };
  for (const [word, digit] of Object.entries(numWords)) {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    daysText = daysText.replace(new RegExp(`(^|\\s)${escaped}(?=\\s|$)`, "g"), `$1${digit}`);
  }
  const daysAfter =
    daysText.match(/(\d+)\s*(?:din|day|days|divas|दिन|दिवस)\s*(?:baad|mein|me|later|nantar|sat|बाद|में|नंतर)(?=$|[\s.,!?।])/u) ||
    daysText.match(/\b(?:after|in)\s+(\d+)\s+(?:days?|din|divas)\b/);
  if (daysAfter) {
    dueDate = addDaysIST(parseInt(daysAfter[1], 10), baseDate);
  }
  if (/\b(?:next\s*week|agle\s*hafte|hafte\s*mein|pudhchya\s*aathavdyat)\b|अगले\s+हफ्ते/u.test(lower)) {
    dueDate = addDaysIST(7, baseDate);
  }
  if (/\b(?:pichle\s*hafte|last\s*week)\b|पिछले\s+हफ्ते/u.test(lower)) {
    transactionDate = addDaysIST(-7, baseDate);
  }

  return { transactionDate, dueDate };
}

function detectType(text) {
  const t = text.toLowerCase();
  const hasWord = (w) => {
    if (/[^\x00-\x7F]/.test(w)) return t.includes(w);
    const esc = w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`\\b${esc}\\b`, "i").test(t);
  };
  const hasExplicitUdhaar =
    /\b(?:udhaar|udhar|credit|baaki|baki|lene\s+hain|lena\s+hai|owes|borrow|lent|took\s+credit|udhaar\s+likho)\b|उधार|बाकी|लेने\s+हैं/u.test(t);

  if ((CASHBOOK_OUT_WORDS.some(hasWord) || REGIONAL_VOICE_KEYWORDS.expense.some(hasWord)) && !hasExplicitUdhaar) {
    return "cashbook_out";
  }
  if ((CASHBOOK_IN_WORDS.some(hasWord) || t.includes("बेचा") || t.includes("बेची") || REGIONAL_VOICE_KEYWORDS.income.some(hasWord)) && !hasExplicitUdhaar) {
    return "cashbook_in";
  }

  const hasFuturePromiseRegex =
    /\b(?:will\s+(?:definitely\s+)?(?:give|pay|return|send|clear|settle)|(?:is|are)\s+going\s+to\s+(?:give|pay|return|send)|has\s+to\s+(?:give|pay|return)|needs\s+to\s+(?:give|pay|return))\b/i.test(t) ||
    FUTURE_RETURN_PHRASES.some(hasWord);
  const hasPastReceiptBeforePromise =
    /\b(?:ne\s+(?:[\w₹.,\s]+\s+)?(?:diya|diye|bheja)|jama\s+kiye?|wapas\s+kiye?|gave\s+(?:me|us)|paid\s+(?:me|us)|sent\s+(?:me|us)|returned\s+(?:me|to\s+me))\b/u.test(t) ||
    /(?:ने|जी\s*ने)\s+(?:[\d₹rs.,\s]+)?(?:दिया|दिए|दिये|भेजा)/u.test(t);
  if (hasFuturePromiseRegex && !hasPastReceiptBeforePromise) {
    return "credit";
  }

  const hasSeLiyePayment =
    !hasExplicitUdhaar &&
    (/\bse\s+(?:[\w₹.,\s]+\s+)?(?:liya|liye|li|mile|mila|aaye|aaya|vasul|vasuli)\b/i.test(t) ||
      /(?:^|[\s\u0900-\u097F])से\s+(?:[\u0900-\u097F\d₹rs.,\s]+)?(?:लिया|लिए|ली|मिले|मिला|आए|आया|वसूले|वसूल)(?=$|[\s.,!?।])/u.test(t));

  const hasEnglishReceiptFromCustomer =
    /\b(?:gave|paid|sent|returned|transferred)\s+(?:me|us)\b/i.test(t) ||
    (/\b(?:received|got|collected)\b/i.test(t) && !/\b(?:took|borrowed|lent|udhaar|udhar|credit)\b/i.test(t));

  const explicitCreditGiven =
    /(?:उधार\s*(?:लिया|लिए|ली|दिया|दिए|घेतले)|को\s+(?:[\d₹rs.,\s]+)?(?:उधार|दिया|दिए|दिये))|\b(?:udhaar\s+(?:liya|liye|diya|diye|likho)|ko\s+\d+.*(?:udhaar|diya|diye))\b/iu.test(
      t
    );
  if (
    !explicitCreditGiven &&
    (hasSeLiyePayment || hasEnglishReceiptFromCustomer || PAYMENT_PATTERNS.some((re) => re.test(t)) || REGIONAL_VOICE_KEYWORDS.payment.some(hasWord))
  ) {
    return "payment";
  }
  if (!hasSeLiyePayment && !hasEnglishReceiptFromCustomer && (CREDIT_PHRASES.some(hasWord) || REGIONAL_VOICE_KEYWORDS.credit.some(hasWord))) {
    return "credit";
  }
  return null;
}

export function detectPaymentMode(text) {
  const t = String(text || "").toLowerCase();
  if (/\b(?:upi|gpay|google\s*pay|phone\s*pe|paytm|bhim|online|qr)\b/.test(t)) return "upi";
  if (/\b(?:bank|neft|rtgs|imps|cheque|check|transfer|account)\b/.test(t)) return "bank";
  if (/\b(?:cash|nakad|rokda|rokh)\b|नकद|कैश/.test(t)) return "cash";
  return null;
}

export function isNonEntryQuery(text) {
  const raw = String(text || "").trim();
  if (!raw) return false;
  const lower = raw.toLowerCase();

  const hasPercentOrGst =
    /\d+\s*%/.test(lower) ||
    /\b(?:gst|cgst|sgst|igst|percent|percentage|tax\s+on|inclusive|exclusive)\b/i.test(lower) ||
    /जीएसटी|सीजीएसटी|एसजीएसटी|प्रतिशत|ટકા|শতাংশ|జీఎస్టీ|ஜிஎஸ்டி|ಜಿಎಸ್‌ಟಿ|ਜੀਐਸਟੀ|ജിഎസ്ടി|ଜିଏସଟି/u.test(raw);
  if (hasPercentOrGst) return true;

  const hasExplicitRecordCommand =
    /\b(?:likho|likh|add\s+entry|save\s+entry|record\s+entry|entry\s+kar|udhaar\s+likho)\b|लिखो|लिख\s+दो|लिख\s+दीं|एंट्री\s+कर/u.test(lower);
  if (hasExplicitRecordCommand) return false;

  if (/[?？]\s*$/.test(raw)) return true;

  return (
    /\b(?:how\s+much|how\s+many|what\s+is|what's|who\s+owes|which\s+customer|tell\s+me|show\s+me|check\s+balance|summary|forecast|predict|report|kitna|kitne|kitni|kiska|kiske|kisko|kon|kaun|kya\s+|batao|bataiye|dikhao|sanga|kone|kiti|ketla|koto|entha|evvalavu|eshtu|kinna|ethra|ketna|kete)\b/i.test(lower) ||
    /(?:कितना|कितने|कितनी|क्या|कौन|किसका|किसके|किसको|बताओ|बताइए|बताएं|बताएँ|दिखाओ|सांगा|किती|कोणाकडे|કેટલા|કોના|જણાવો|কত|কার|বলুন|ఎంత|ఎవరి|చెప్పండి|எவ்வளவு|யாரிடம்|சொல்லுங்கள்|ಎಷ್ಟು|ಯಾರ|ತಿಳಿಸಿ|ਕਿੰਨਾ|ਕਿਸ|ਦੱਸੋ|എത്ര|ആരിൽ|പറയൂ|केतना|केकरा|बताव|କେତେ|କାହା|କୁହନ୍ତୁ)/u.test(raw)
  );
}

export function parseVoiceTranscript(text, userId = null, baseDate = new Date()) {
  const raw = String(text || "").trim();
  if (isNonEntryQuery(raw)) {
    return {
      customerName: null,
      amount: null,
      type: null,
      paymentMode: null,
      transactionDate: toISTDateKey(baseDate),
      dueDate: null,
      note: null,
      isCashbook: false,
      isSupplierIntent: false,
      isQuery: true,
      needsClarification: true,
      confidence: 0.9,
      source: "rule-based",
      raw: text,
    };
  }

  const processed = preProcessText(text);
  const amount = extractAmount(processed);
  const customerName = extractCustomerName(processed);
  const type = detectType(processed);
  const paymentMode =
    type === "payment" || type === "cashbook_in" || type === "cashbook_out"
      ? detectPaymentMode(processed) || "cash"
      : null;
  const { transactionDate, dueDate } = extractDatesIST(processed, baseDate);
  const resolvedDueDate = type === "payment" ? null : dueDate || null;

  let isSupplierIntent = REGIONAL_VOICE_KEYWORDS.supplier.some((k) => processed.toLowerCase().includes(k));
  if (!isSupplierIntent && userId && customerName) {
    const store = getStore();
    isSupplierIntent = store.suppliers.some(
      (s) => s.userId === userId && s.name.toLowerCase().includes(customerName.toLowerCase())
    );
  }

  const segments = raw
    .split(/(?:,|\n|;|\band\b|\baur\b|\bani\b|और|तथा|आणि)/i)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);
  const amountSegments = segments.filter((seg) => extractAmount(preProcessText(seg)) > 0);
  const isMultiEntry = amountSegments.length >= 2;

  const needsClarification =
    isMultiEntry ||
    !amount ||
    amount <= 0 ||
    !type ||
    ((type === "credit" || type === "payment") && !customerName);
  let confidence = 0.4;
  if (amount) confidence += 0.25;
  if (customerName) confidence += 0.2;
  if (resolvedDueDate) confidence += 0.05;
  if (isMultiEntry) confidence = Math.min(confidence, 0.45);
  return {
    customerName: customerName || null,
    amount: amount && amount > 0 ? amount : null,
    type,
    paymentMode,
    transactionDate,
    dueDate: resolvedDueDate,
    note: isMultiEntry ? `Multiple entries detected — review separately: ${raw}` : null,
    isCashbook: type === "cashbook_in" || type === "cashbook_out",
    isSupplierIntent,
    isQuery: false,
    isMultiEntry,
    needsClarification,
    confidence: Math.min(0.9, confidence),
    source: "rule-based",
    raw: text,
  };
}

export function parseVoiceBatchTranscript(text) {
  const raw = String(text || "").trim();
  if (!raw) return { isBatch: false, items: [] };

  const segments = raw
    .split(/(?:,|\n|;|\band\b|\baur\b|\bani\b|और|तथा|आणि)/i)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);

  if (segments.length <= 1) {
    const single = parseVoiceTranscript(raw);
    return { isBatch: false, items: [single] };
  }

  const items = segments.slice(0, 10).map((seg) => {
    const item = parseVoiceTranscript(seg);
    const missingAmount = !(Number(item?.amount || 0) > 0);
    const missingType = !["credit", "payment", "cashbook_in", "cashbook_out"].includes(item?.type);
    const missingCustomer =
      !missingType &&
      (item.type === "credit" || item.type === "payment") &&
      !String(item.customerName || "").trim();
    return {
      ...item,
      raw: item.raw || seg,
      needsClarification: Boolean(item.needsClarification || missingAmount || missingType || missingCustomer),
    };
  });

  return { isBatch: items.length > 1, items };
}

export { makeId };
