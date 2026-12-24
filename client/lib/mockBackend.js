// In-memory backend store for AI Studio runtime (when MongoDB is offline).
// Preserves VoiceKhata's exact API shapes, FIFO balance self-healing,
// multilingual voice parser, risk calculation, receipts, and WhatsApp links.

import crypto from "crypto";

const SECRET = process.env.JWT_SECRET || "vk-local-inmemory-secret";
const DUPLICATE_WINDOW_MS = 10 * 1000;

// ─── Token helpers (no external jsonwebtoken dependency) ────────────────────

const base64url = (input) =>
  Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");

export function signSessionToken(payload) {
  const header = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30;
  const body = base64url(JSON.stringify({ ...payload, exp }));
  const sig = crypto
    .createHmac("sha256", SECRET)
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
    .createHmac("sha256", SECRET)
    .update(`${header}.${body}`)
    .digest("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
  if (sig !== expected) return null;
  try {
    const decoded = JSON.parse(Buffer.from(body, "base64").toString("utf8"));
    if (decoded.exp && decoded.exp < Math.floor(Date.now() / 1000)) return null;
    return decoded;
  } catch {
    return null;
  }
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
  if (!globalThis.__voiceKhataStore) {
    globalThis.__voiceKhataStore = {
      users: [],
      customers: [],
      entries: [],
      reminders: [],
      seededUserIds: new Set(),
    };
  }
  return globalThis.__voiceKhataStore;
}

export function userPayload(user) {
  return {
    id: user._id,
    name: user.name,
    phone: user.phone || null,
    email: user.email || null,
    shopName: user.shopName || null,
    businessType: user.businessType || null,
    language: user.language || "en",
    profilePhoto: user.profilePhoto || null,
    upiId: user.upiId || null,
    onboardingIncomplete: Boolean(user.onboardingIncomplete),
  };
}

export function seedMerchantData(userId) {
  const store = getStore();
  if (store.seededUserIds.has(userId)) return;
  store.seededUserIds.add(userId);

  const now = new Date().toISOString();
  const c1 = { _id: makeId(), userId, name: "Ramesh Yadav", phone: "+919876543210", totalOwed: 0, riskScore: "high", isActive: true, createdAt: daysAgoISO(30), updatedAt: daysAgoISO(2) };
  const c2 = { _id: makeId(), userId, name: "Priya Sharma", phone: "+918765432109", totalOwed: 0, riskScore: "low", isActive: true, createdAt: daysAgoISO(25), updatedAt: daysAgoISO(1) };
  const c3 = { _id: makeId(), userId, name: "Suresh Patel", phone: "+917654321098", totalOwed: 0, riskScore: "high", isActive: true, createdAt: daysAgoISO(40), updatedAt: daysAgoISO(5) };
  const c4 = { _id: makeId(), userId, name: "Meena Agarwal", phone: "+916543210987", totalOwed: 0, riskScore: "low", isActive: true, createdAt: daysAgoISO(14), updatedAt: now };
  const c5 = { _id: makeId(), userId, name: "Yaksh Store", phone: "+915432109876", totalOwed: 0, riskScore: "medium", isActive: true, createdAt: daysAgoISO(20), updatedAt: daysAgoISO(3) };
  const c6 = { _id: makeId(), userId, name: "Shubham Verma", phone: "+914321098765", totalOwed: 0, riskScore: "low", isActive: true, createdAt: daysAgoISO(18), updatedAt: now };

  store.customers.push(c1, c2, c3, c4, c5, c6);

  const seedEntries = [
    { customerId: c1._id, amount: 2500, type: "credit", note: "Monthly stock", dueDate: daysAgoISO(12), createdAt: daysAgoISO(22) },
    { customerId: c1._id, amount: 1500, type: "payment", note: "Partial payment", dueDate: null, createdAt: daysAgoISO(10) },
    { customerId: c1._id, amount: 3500, type: "credit", note: "Grocery items", dueDate: daysAgoISO(4), createdAt: daysAgoISO(6) },

    { customerId: c2._id, amount: 3000, type: "credit", note: "Vegetables & spices", dueDate: daysAgoISO(15), createdAt: daysAgoISO(20) },
    { customerId: c2._id, amount: 3000, type: "payment", note: "Full payment", dueDate: null, createdAt: daysAgoISO(14) },
    { customerId: c2._id, amount: 1200, type: "credit", note: "Daily provisions", dueDate: daysFromNowISO(3), createdAt: daysAgoISO(1) },

    { customerId: c3._id, amount: 5000, type: "credit", note: "Bulk purchase", dueDate: daysAgoISO(21), createdAt: daysAgoISO(35) },
    { customerId: c3._id, amount: 3900, type: "credit", note: "Festival stock", dueDate: daysAgoISO(9), createdAt: daysAgoISO(16) },

    { customerId: c4._id, amount: 650, type: "credit", note: "Daily items", dueDate: daysFromNowISO(2), createdAt: daysAgoISO(1) },

    { customerId: c5._id, amount: 3300, type: "credit", note: "Weekly supplies", dueDate: daysAgoISO(7), createdAt: daysAgoISO(12) },

    { customerId: c6._id, amount: 9000, type: "credit", note: "Wholesale order", dueDate: daysAgoISO(5), createdAt: daysAgoISO(15) },
    { customerId: c6._id, amount: 9000, type: "payment", note: "Full clearance", dueDate: null, createdAt: daysAgoISO(1) },
  ];

  for (const e of seedEntries) {
    store.entries.push({
      _id: makeId(),
      userId,
      customerId: e.customerId,
      amount: e.amount,
      remainingAmount: e.type === "credit" ? e.amount : 0,
      type: e.type,
      status: e.type === "credit" ? "pending" : "paid",
      dueDate: e.dueDate,
      note: e.note,
      voiceTranscript: null,
      proofUrl: null,
      createdAt: e.createdAt,
      updatedAt: e.createdAt,
    });
  }

  for (const c of [c1, c2, c3, c4, c5, c6]) {
    selfHealCustomerBalances(c._id);
    calculateRisk(c._id);
  }

  store.reminders.push(
    {
      _id: makeId(),
      customerId: c1._id,
      entryId: store.entries.find((e) => e.customerId === c1._id && e.type === "credit" && e.status !== "paid")?._id || null,
      message: "Namaste Ramesh Yadav,\n\nThis is a reminder from VoiceKhata Demo Store.\n\nYour pending amount is ₹4,500.\n\nPlease complete the payment.\n\nSupported by VoiceKhata",
      whatsappLink: buildWhatsAppLink(c1.phone, "Ramesh bhai, ₹4,500 baaki hai. Kripya payment karein."),
      tone: "friendly",
      type: "overdue",
      channel: "WhatsApp",
      status: "delivered",
      sentAt: daysAgoISO(0.1),
      createdAt: daysAgoISO(0.1),
      snapshot: { customerName: c1.name, customerPhone: c1.phone, amount: c1.totalOwed, entryType: "credit", entryStatus: "overdue" },
    },
    {
      _id: makeId(),
      customerId: c3._id,
      entryId: store.entries.find((e) => e.customerId === c3._id && e.type === "credit")?._id || null,
      message: "Namaste Suresh Patel,\n\nThis is a reminder from VoiceKhata Demo Store.\n\nYour pending amount is ₹8,900.\n\nPlease complete the payment.\n\nSupported by VoiceKhata",
      whatsappLink: buildWhatsAppLink(c3.phone, "Suresh bhai, ₹8,900 ka payment pending hai."),
      tone: "firm",
      type: "overdue",
      channel: "WhatsApp",
      status: "sent",
      sentAt: daysAgoISO(0.5),
      createdAt: daysAgoISO(0.5),
      snapshot: { customerName: c3.name, customerPhone: c3.phone, amount: c3.totalOwed, entryType: "credit", entryStatus: "overdue" },
    }
  );
}

// ─── Ledger helpers ──────────────────────────────────────────────────────────

export function selfHealCustomerBalances(customerId) {
  const store = getStore();
  const entries = store.entries
    .filter((e) => e.customerId === customerId)
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

  const credits = entries.filter((e) => e.type === "credit");
  const payments = entries.filter((e) => e.type === "payment");
  const nowMs = Date.now();

  for (const credit of credits) {
    credit.remainingAmount = credit.amount;
    credit.status = credit.dueDate && new Date(credit.dueDate).getTime() < nowMs ? "overdue" : "pending";
  }

  for (const payment of payments) {
    let remainingPayment = payment.amount;
    for (const credit of credits) {
      if (remainingPayment <= 0) break;
      if (credit.remainingAmount <= 0) continue;
      if (remainingPayment >= credit.remainingAmount) {
        remainingPayment = parseFloat((remainingPayment - credit.remainingAmount).toFixed(2));
        credit.remainingAmount = 0;
        credit.status = "paid";
      } else {
        credit.remainingAmount = parseFloat((credit.remainingAmount - remainingPayment).toFixed(2));
        credit.status = "partial";
        remainingPayment = 0;
      }
    }
  }

  const totalOwed = credits.reduce(
    (sum, e) => parseFloat((sum + (e.remainingAmount ?? e.amount)).toFixed(2)),
    0
  );

  const customer = store.customers.find((c) => c._id === customerId);
  if (customer) {
    customer.totalOwed = totalOwed;
    customer.updatedAt = new Date().toISOString();
  }
  return totalOwed;
}

export function calculateRisk(customerId) {
  const store = getStore();
  const customer = store.customers.find((c) => c._id === customerId);
  if (!customer) return "low";

  const unpaidCredits = store.entries.filter(
    (e) => e.customerId === customerId && e.type === "credit" && e.status !== "paid"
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
  return {
    ...entry,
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
  if (phone) {
    const normalized = String(phone).replace(/^(\+91|91|0)/, "").replace(/\D/g, "");
    if (normalized) return `https://wa.me/91${normalized}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}

export function buildReminderMessage(lang, customerName, amount, shopName) {
  const formatted = `₹${Number(amount || 0).toLocaleString("en-IN")}`;
  const templates = {
    en: `Namaste ${customerName},\n\nThis is a reminder from ${shopName}.\n\nYour pending amount is ${formatted}.\n\nPlease complete the payment.\n\nSupported by VoiceKhata`,
    hi: `नमस्ते ${customerName},\n\nयह ${shopName} की तरफ से एक रिमाइंडर है।\n\nआपकी लंबित राशि ${formatted} है।\n\nकृपया भुगतान पूरा करें।\n\nSupported by VoiceKhata`,
    mr: `नमस्ते ${customerName},\n\nहा ${shopName} कडून एक स्मरणपत्र आहे.\n\nतुमची प्रलंबित रक्कम ${formatted} आहे.\n\nकृपया पेमेंट पूर्ण करा.\n\nSupported by VoiceKhata`,
    gu: `નમસ્તે ${customerName},\n\nઆ ${shopName} તરફથી રીમાઇન્ડર છે.\n\nતમારી બાકી રકમ ${formatted} છે.\n\nકૃપા કરીને ચુકવણી પૂર્ણ કરો.\n\nSupported by VoiceKhata`,
    ta: `வணக்கம் ${customerName},\n\nஇது ${shopName} இலிருந்து ஒரு நினைவூட்டல் ஆகும்.\n\nஉங்கள் நிலுவையில் உள்ள தொகை ${formatted} ஆகும்.\n\nதயவுசெய்து கட்டணத்தை முடிக்கவும்.\n\nSupported by VoiceKhata`,
    bho: `प्रणाम ${customerName},\n\nई ${shopName} के तरफ से एगो रिमाइंडर बा।\n\nराउर बाकी रुपया ${formatted} बा।\n\nकृपया भुगतान पूरा करीं।\n\nSupported by VoiceKhata`,
  };
  return templates[lang] || templates.en;
}

export function generateReceipt(entry, customer, user) {
  const receiptId = `RCP-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
  const date = new Date(entry.updatedAt || entry.createdAt || Date.now());
  return {
    receiptId,
    shopName: user?.shopName || process.env.SHOP_NAME || "VoiceKhata Shop",
    customerName: customer?.name || "Customer",
    customerPhone: customer?.phone || null,
    entryId: String(entry._id),
    amount: entry.amount,
    paidAmount:
      entry.type === "payment"
        ? entry.amount
        : entry.amount - (entry.remainingAmount ?? entry.amount),
    remainingAmount: entry.remainingAmount ?? 0,
    type: entry.type,
    status: entry.status,
    translatedType: entry.type === "credit" ? "Credit" : "Payment",
    translatedStatus: String(entry.status || "pending").toUpperCase(),
    title: "Payment Receipt",
    date: date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }),
    time: date.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true }),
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
  "will give me back", "will give back", "will return", "give me back",
  "will pay back", "pay me back", "pay back",
  "vapas karega", "wapas karega", "lautaega", "lautayega", "lotaega",
  "vapas dega", "wapas dega", "phir dega",
  "parat karel", "deil", "parat deil", "nantar deil",
  "वापस करेगा", "लौटाएगा", "देगा", "वापस देगा",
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
  /\b(?:mila|aaya|vasuli|vasul|mile|bharpai)\b/,
  /\b(?:ne\s+diya|ne\s+diye|ne\s+bheja)\b/,
  /\b(?:jama\s+kiya|jama\s+hua|chuka\s+diya|chukta\s+kiya|pay\s+kiya)\b/,
  /\b(?:settled|received|cleared|collected|recovered|refunded)\b/,
  /\b(?:paid\s+me|paid\s+back|paid\s+us)\b/,
  /मिला|आया|वसूली|आले|कडून|परत\s+दिले|परत\s+आले|भुगतान/,
  /\b(?:parat\s+dile|parat\s+aale|fitale|chukte\s+kele|phitle)\b/,
  /\b(?:jama\s+zale|kadun\s+aale)\b/,
];

const NAME_STOPWORDS = new Set([
  "i", "me", "my", "he", "she", "we", "they", "you", "him", "her", "us",
  "back", "rupees", "rupee", "rs", "inr", "bucks", "money", "cash",
  "credit", "payment", "udhar", "udhaar", "aadhar", "loan",
  "din", "days", "day", "week", "month", "ago", "later", "after",
  "of", "on", "at", "in", "to", "for", "from", "by", "and", "the", "a",
  "took", "takes", "take", "give", "gave", "paid", "got", "will", "has",
  "have", "is", "are", "was", "were", "expense", "income", "sales", "return",
  "main", "maine", "mene", "mujhe", "mujhse", "mera", "meri",
  "vah", "vo", "wo", "usne", "uska", "unka", "unhe",
  "mi", "tumi", "tyane", "tila", "aami", "amhi", "aaple", "yah", "ye",
  "aaya", "aale", "diya", "diye", "mila",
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
  const numMatch =
    text.match(/(?:₹|rs\.?\s*|inr\s*)(\d[\d,]*(?:\.\d+)?)/i) ||
    text.match(/(\d[\d,]*(?:\.\d+)?)\s*(?:₹|rs\.?|inr|rupees?|rupe|रुपए|रुपये|रुपया|रु\.?)/i) ||
    text.match(/(\d[\d,]*(?:\.\d+)?)/);
  if (numMatch) {
    const val = parseFloat(numMatch[1].replace(/,/g, ""));
    if (val > 0) return Math.round(val);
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
    null
  );
}

const stripDevnagariSuffixes = (name) => {
  for (const suf of ["ने", "ला", "कडून", "को", "का", "के", "की", "से", "में"]) {
    if (name.endsWith(suf) && name.length > suf.length + 1) return name.slice(0, -suf.length);
  }
  return name;
};

const stripLatinSuffixes = (name) => name.replace(/(?:ne|la|ko|ke|ka|ki|kadun)$/i, "");

function extractCustomerName(text) {
  const t = text.trim();
  const devAttached = t.match(/^([\u0900-\u097F]+?)(?:ने|ला|कडून|को|का|के)(?:\s|$)/);
  if (devAttached) {
    const name = stripDevnagariSuffixes(devAttached[1]);
    if (name.length > 1 && !NAME_STOPWORDS.has(name)) return name;
  }
  const devSep = t.match(/^([\u0900-\u097F]+)\s+(?:ने|को|का|के|की|ला|कडून)\b/);
  if (devSep && !NAME_STOPWORDS.has(devSep[1])) return devSep[1];
  const devAfter = t.match(/\b(?:को|से|के|कडून)\s+([\u0900-\u097F]+)\b/);
  if (devAfter && !NAME_STOPWORDS.has(devAfter[1])) return devAfter[1];
  const latinBefore = t.match(/^([A-Za-z][a-zA-Z]*)(?:\s+|\b)(?:ne|ko|ka|ke|la|kadun)\b/i);
  if (latinBefore) {
    const name = stripLatinSuffixes(latinBefore[1].trim());
    if (name.length > 2 && !NAME_STOPWORDS.has(name.toLowerCase())) {
      return name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();
    }
  }
  const nameSubject = t.match(/^([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\s+(?:took|paid|gave|owes|borrowed|returned|has)\b/);
  if (nameSubject && !NAME_STOPWORDS.has(nameSubject[1].toLowerCase())) return nameSubject[1];
  const afterVerb = t.match(/\b(?:give|gave|paid|given|lent|credited)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\b/);
  if (afterVerb && !NAME_STOPWORDS.has(afterVerb[1].toLowerCase())) return afterVerb[1];
  const firstCap = t.match(/\b([A-Z][a-z]{2,})\b/);
  if (firstCap && !NAME_STOPWORDS.has(firstCap[1].toLowerCase())) return firstCap[1];
  const firstDev = t.match(/^([\u0900-\u097F]+)/);
  if (firstDev) {
    const name = stripDevnagariSuffixes(firstDev[1]);
    if (name.length > 1 && !NAME_STOPWORDS.has(name)) return name;
  }
  return null;
}

function extractDueDate(text) {
  const today = new Date();
  const todayISO = today.toISOString().split("T")[0];
  const addDays = (d) => {
    const dt = new Date(today);
    dt.setDate(dt.getDate() + d);
    return dt.toISOString().split("T")[0];
  };
  let t = text.toLowerCase();
  const numWords = {
    one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    fifteen: 15, twenty: 20, thirty: 30, ek: 1, do: 2, teen: 3, char: 4, paanch: 5, saat: 7, das: 10,
    don: 2, pach: 5, "तीन": 3, "दोन": 2, "पाच": 5, "सात": 7, "दस": 10,
  };
  for (const [word, digit] of Object.entries(numWords)) {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    t = t.replace(new RegExp(`(^|\\s)${escaped}(?=\\s|$)`, "g"), `$1${digit}`);
  }
  if (/\b(?:aaj|today|aaja|aaje)\b|आज/.test(t)) return todayISO;
  if (/\b(?:kal|tomorrow|udya|kale|bihaan)\b|कल|उद्या|बिहान/.test(t)) return addDays(1);
  if (/\b(?:parso|parson|parsoo|day\s*after|terwa|parva)\b|परसों|परसो|परवा/.test(t)) return addDays(2);
  if (/\b(?:next\s*week|agle\s*hafte|hafte\s*mein|pudhchya\s*aathavdyat)\b|हफ्ते|सप्ताह|आठवड/.test(t)) return addDays(7);
  if (/\b(?:next\s*month|agle\s*mahine|mahine\s*mein|pudhchya\s*mahinyat)\b|महीने|महीना|महिन्यात/.test(t)) return addDays(30);
  const daysAfter = t.match(/(\d+)\s*(?:din|day|days|divas|दिन|दिवस)\s*(?:baad|mein|me|later|nantar|sat|बाद|में|नंतर)/);
  if (daysAfter) return addDays(parseInt(daysAfter[1], 10));
  const daysPrefix = t.match(/(?:after|in)\s+(\d+)\s+(?:days?|din|divas)/);
  if (daysPrefix) return addDays(parseInt(daysPrefix[1], 10));
  const daysFallback = t.match(/(\d+)\s+days?/);
  if (daysFallback) return addDays(parseInt(daysFallback[1], 10));
  const iso = text.match(/(\d{4}-\d{2}-\d{2})/);
  if (iso) return iso[1];
  return null;
}

function detectType(text) {
  const t = text.toLowerCase();
  if (CASHBOOK_OUT_WORDS.some((w) => t.includes(w)) || /खर्च|सैलरी|किराया|पेट्रोल|भाडे/.test(t)) return "cashbook_out";
  if (CASHBOOK_IN_WORDS.some((w) => t.includes(w)) || /बिक्री|कमाई|गल्ला|उत्पन्न/.test(t)) return "cashbook_in";
  if (FUTURE_RETURN_PHRASES.some((p) => t.includes(p))) return "credit";
  if (CREDIT_PHRASES.some((p) => t.includes(p)) || /उधार|लिया|बाकी|दिले|घेतले/.test(t)) return "credit";
  if (PAYMENT_PATTERNS.some((re) => re.test(t))) return "payment";
  return "credit";
}

export function parseVoiceTranscript(text) {
  const processed = preProcessText(text);
  const amount = extractAmount(processed);
  const customerName = extractCustomerName(processed);
  const type = detectType(processed);
  let dueDate = extractDueDate(processed);
  if (type === "payment" && !dueDate) {
    dueDate = new Date().toISOString().split("T")[0];
  }
  let confidence = 0.6;
  if (amount) confidence += 0.15;
  if (customerName) confidence += 0.1;
  if (dueDate) confidence += 0.05;
  return {
    customerName: customerName || null,
    amount: amount || 0,
    type,
    dueDate: dueDate || null,
    note: null,
    confidence: Math.min(0.9, confidence),
    source: "rule-based",
    raw: text,
  };
}

export { makeId };
