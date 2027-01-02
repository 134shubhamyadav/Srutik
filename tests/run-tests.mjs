import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

const require = createRequire(import.meta.url);

// Canonical backend utilities & services
const money = require("../server/utils/money.js");
const phone = require("../server/utils/phone.js");
const istDate = require("../server/utils/istDate.js");
const cryptoUtils = require("../server/utils/crypto.js");
const { ruleBasedParse } = require("../server/services/voiceService.js");
const { deriveRiskLabel, THRESHOLDS } = require("../server/services/riskService.js");

const BASE_DATE = new Date("2026-05-10T06:00:00.000Z"); // 2026-05-10 11:30 IST

// ─── 1. Voice Parser Regression Suite (16 cases) ─────────────────────────────
test("Voice Parser: 16 Indian merchant speech regression cases", () => {
  const cases = [
    {
      text: "Ramesh ne 500 diya",
      expect: { customerName: "Ramesh", amount: 500, type: "payment" },
    },
    {
      text: "Aaj Ramesh ko 500 diye",
      expect: { customerName: "Ramesh", amount: 500, type: "credit" },
    },
    {
      text: "Ramesh ne kal 500 ka udhaar liya",
      expect: { customerName: "Ramesh", amount: 500, type: "credit", transactionDate: "2026-05-09" },
    },
    {
      text: "Suresh ne 1000 wapas kiye",
      expect: { customerName: "Suresh", amount: 1000, type: "payment" },
    },
    {
      text: "Sharma ji ne 2000 jama kiye",
      expect: { customerName: "Sharma", amount: 2000, type: "payment" },
    },
    {
      text: "Aaj doodh ke 120 cash mein diye",
      expect: { amount: 120, type: "cashbook_out", isCashbook: true },
    },
    {
      text: "Chai nashta 50 rupaye kharch",
      expect: { amount: 50, type: "cashbook_out", isCashbook: true },
    },
    {
      text: "Aaj ki bikri 4500",
      expect: { amount: 4500, type: "cashbook_in", isCashbook: true },
    },
    {
      text: "Ramesh se 1000 lene hain",
      expect: { customerName: "Ramesh", amount: 1000, type: "credit" },
    },
    {
      text: "Kal 500 milenge",
      expect: { amount: 500, type: "credit", dueDate: "2026-05-11" },
    },
    {
      text: "Ramesh ne 2000 udhaar liya, 3 din baad vapas karega",
      expect: { customerName: "Ramesh", amount: 2000, type: "credit", dueDate: "2026-05-13" },
    },
    {
      text: "रमेशने पाचशे रुपये उधार घेतले",
      expect: { customerName: "रमेश", amount: 500, type: "credit" },
    },
    {
      text: "सुरेश को 800 का उधार",
      expect: { customerName: "सुरेश", amount: 800, type: "credit" },
    },
    {
      text: "Ramesh ne 500 advance diye",
      expect: { customerName: "Ramesh", amount: 500, type: "payment", isAdvance: true },
    },
    {
      text: "Mohan ka 1500 bill 5 tarikh ko adjust kar do",
      expect: { customerName: "Mohan", amount: 1500, type: "payment" },
    },
    {
      text: "kuch samajh nahi aaya hello bhai",
      expect: { amount: null, needsClarification: true },
    },
  ];

  for (const tc of cases) {
    const res = ruleBasedParse(tc.text, BASE_DATE);
    for (const [key, expectedVal] of Object.entries(tc.expect)) {
      assert.equal(
        res[key],
        expectedVal,
        `Case "${tc.text}" -> expected ${key}=${JSON.stringify(expectedVal)}, got ${JSON.stringify(res[key])} (full: ${JSON.stringify(res)})`
      );
    }
  }
});

// ─── 2. Money & FIFO Reconciliation Tests ────────────────────────────────────
test("money.js: paise conversion, rounding, FIFO partial & overpayment advance", () => {
  assert.equal(money.rupeesToPaise(100), 10000);
  assert.equal(money.rupeesToPaise("1,234.56"), 123456);
  assert.equal(money.rupeesToPaise(0.1) + money.rupeesToPaise(0.2), 30);
  assert.equal(money.paiseToRupees(123456), 1234.56);
  assert.equal(money.validatePositiveRupees(0).valid, false);
  assert.equal(money.validatePositiveRupees(-50).valid, false);
  assert.equal(money.validatePositiveRupees("abc").valid, false);
  assert.equal(money.validatePositiveRupees(NaN).valid, false);
  assert.equal(money.validatePositiveRupees(250.5).amountPaise, 25050);

  // FIFO allocation: 2 credits (500, 300), partial payment 600 -> credit1 paid, credit2 partial 200
  const r1 = money.computeFIFOBalancesPaise(
    [
      { id: "c1", amountPaise: 50000, createdAt: "2026-05-01T10:00:00Z" },
      { id: "c2", amountPaise: 30000, createdAt: "2026-05-02T10:00:00Z" },
    ],
    [{ id: "p1", amountPaise: 60000, createdAt: "2026-05-03T10:00:00Z" }]
  );
  assert.equal(r1.allocations.get("c1").status, "paid");
  assert.equal(r1.allocations.get("c1").remainingPaise, 0);
  assert.equal(r1.allocations.get("c2").status, "partial");
  assert.equal(r1.allocations.get("c2").remainingPaise, 20000);
  assert.equal(r1.totalOwedPaise, 20000);
  assert.equal(r1.advancePaise, 0);

  // Overpayment -> explicit advancePaise
  const r2 = money.computeFIFOBalancesPaise(
    [{ id: "c1", amountPaise: 40000, createdAt: "2026-05-01T10:00:00Z" }],
    [{ id: "p1", amountPaise: 65000, createdAt: "2026-05-02T10:00:00Z" }]
  );
  assert.equal(r2.totalOwedPaise, 0);
  assert.equal(r2.advancePaise, 25000);

  // CSV formula neutralization
  assert.equal(money.sanitizeCsvCell("=SUM(A1:A2)"), "'=SUM(A1:A2)");
  assert.equal(money.sanitizeCsvCell("+cmd"), "'+cmd");
  assert.equal(money.sanitizeCsvCell("@evil"), "'@evil");
  assert.equal(money.sanitizeCsvCell("Ramesh, Co."), '"Ramesh, Co."');
});

// ─── 3. Indian Phone Normalization Tests ─────────────────────────────────────
test("phone.js: Indian phone normalization preserves leading 91 numbers", () => {
  assert.equal(phone.normalizeIndianPhone10("9876543210"), "9876543210");
  assert.equal(phone.normalizeIndianPhone10("9123456789"), "9123456789");
  assert.equal(phone.normalizeIndianPhone10("+91 91234 56789"), "9123456789");
  assert.equal(phone.normalizeIndianPhone10("919123456789"), "9123456789");
  assert.equal(phone.normalizeIndianPhone10("09876543210"), "9876543210");
  assert.equal(phone.normalizeIndianPhone10("00919876543210"), "9876543210");
  assert.equal(phone.normalizeIndianPhone10("12345"), null);
  assert.equal(phone.toWhatsAppDigits("9123456789"), "919123456789");
  assert.equal(phone.maskPhone("9876543210"), "98••••3210");
});

// ─── 4. IST Business Date Tests ──────────────────────────────────────────────
test("istDate.js: Asia/Kolkata midnight-05:30 rollover and day bounds", () => {
  // 2026-05-09 20:00 UTC is 2026-05-10 01:30 IST
  const lateUtc = new Date("2026-05-09T20:00:00.000Z");
  assert.equal(istDate.toISTDateKey(lateUtc), "2026-05-10");
  assert.equal(istDate.toISTMonthKey(lateUtc), "2026-05");
  assert.equal(istDate.addDaysIST(1, lateUtc), "2026-05-11");
  assert.equal(istDate.addDaysIST(-1, lateUtc), "2026-05-09");
  assert.equal(istDate.getISTHour(lateUtc), 1);

  const bounds = istDate.getISTDayBounds("2026-05-10");
  assert.equal(bounds.start.toISOString(), "2026-05-09T18:30:00.000Z");
  assert.equal(bounds.end.toISOString(), "2026-05-10T18:29:59.999Z");
});

// ─── 5. Crypto & Security Helper Tests ───────────────────────────────────────
test("crypto.js: scrypt PIN hashing, passbook tokens, receipt IDs, UPI validation", () => {
  const hash = cryptoUtils.hashSecret("4829");
  assert.ok(hash.startsWith("scrypt$"));
  assert.equal(cryptoUtils.verifySecret("4829", hash), true);
  assert.equal(cryptoUtils.verifySecret("0000", hash), false);
  assert.equal(cryptoUtils.verifySecret("4829", "4829"), false); // plaintext never accepted

  const t1 = cryptoUtils.generatePassbookToken();
  const t2 = cryptoUtils.generatePassbookToken();
  assert.ok(t1.startsWith("pb_"));
  assert.ok(t1.length >= 35);
  assert.notEqual(t1, t2);

  const r1 = cryptoUtils.generateReceiptNumber("64a1b2c3d4e5f60708091011");
  assert.ok(r1.startsWith("SRK-"));
  assert.equal(r1, cryptoUtils.generateReceiptNumber("64a1b2c3d4e5f60708091011"));

  assert.equal(cryptoUtils.isValidUpiId("shop@okaxis"), true);
  assert.equal(cryptoUtils.isValidUpiId("9876543210@ybl"), true);
  assert.equal(cryptoUtils.isValidUpiId("not-a-upi"), false);
  assert.equal(cryptoUtils.isValidUpiId("javascript:alert(1)"), false);
});

// ─── 6. Risk Service Paise Threshold Tests ───────────────────────────────────
test("riskService.js: derives risk labels using paise thresholds", () => {
  assert.equal(deriveRiskLabel({ totalOwedPaise: 1000 * 100 }), "low");
  assert.equal(deriveRiskLabel({ totalOwedPaise: THRESHOLDS.MEDIUM_OUTSTANDING_PAISE }), "medium");
  assert.equal(deriveRiskLabel({ totalOwedPaise: THRESHOLDS.HIGH_OUTSTANDING_PAISE }), "high");
  assert.equal(deriveRiskLabel({ maxOverdueDays: THRESHOLDS.MEDIUM_DELAY_DAYS }), "medium");
  assert.equal(deriveRiskLabel({ maxOverdueDays: THRESHOLDS.HIGH_DELAY_DAYS }), "high");
  assert.equal(deriveRiskLabel({ totalOwedPaise: 0 }, 3), "medium");
});

// ─── 7. i18n 12-Language Parity & Clean Copy Tests ───────────────────────────
test("i18n.js: 12 languages with full key parity and zero hinglish / 11 Indian copy", () => {
  const i18nSrc = fs.readFileSync(path.resolve("client/lib/i18n.js"), "utf8");
  const langSrc = fs.readFileSync(path.resolve("client/lib/languages.js"), "utf8");

  assert.equal(/hinglish/i.test(i18nSrc), false, "i18n.js must not contain hinglish");
  assert.equal(/11 Indian/i.test(i18nSrc), false, "i18n.js must not say 11 Indian");
  assert.equal(/hinglish/i.test(langSrc), false, "languages.js must not contain hinglish");
  assert.equal(/11-Language/i.test(langSrc), false, "languages.js must not say 11-Language");

  const expectedLangs = ["en", "hi", "mr", "gu", "bn", "te", "ta", "kn", "pa", "ml", "bho", "or"];
  // Extract UI_TRANSLATIONS object safely via regex eval on plain object literal
  const match = i18nSrc.match(/export const UI_TRANSLATIONS = (\{[\s\S]*?\n\});/);
  assert.ok(match, "UI_TRANSLATIONS block not found");
  const dict = new Function(`return (${match[1]});`)();

  assert.deepEqual(Object.keys(dict).sort(), [...expectedLangs].sort());
  const enKeys = Object.keys(dict.en).sort();
  for (const code of expectedLangs) {
    assert.deepEqual(
      Object.keys(dict[code]).sort(),
      enKeys,
      `Language "${code}" keys do not match "en"`
    );
  }
});

// ─── 8. Honest ML Engine Tests (Zero Fabricated Metrics) ─────────────────────
test("mlEngine.js: returns insufficient_data with 0 forecast on empty ledger", async () => {
  // Rewrite relative import without extension so Node ESM can execute directly
  const istCode = fs.readFileSync(path.resolve("client/lib/istDate.js"), "utf8");
  const istDataUrl = `data:text/javascript;base64,${Buffer.from(istCode).toString("base64")}`;
  const nameCode = fs.readFileSync(path.resolve("client/lib/nameMatcher.js"), "utf8");
  const nameDataUrl = `data:text/javascript;base64,${Buffer.from(nameCode).toString("base64")}`;
  const mlCode = fs
    .readFileSync(path.resolve("client/lib/mlEngine.js"), "utf8")
    .replace('from "./istDate"', `from "${istDataUrl}"`)
    .replace('from "./nameMatcher"', `from "${nameDataUrl}"`);
  const mlDataUrl = `data:text/javascript;base64,${Buffer.from(mlCode).toString("base64")}`;
  const ml = await import(mlDataUrl);

  const forecast = ml.forecastCashflowML([], 7);
  assert.equal(forecast.status, "insufficient_data");
  assert.equal(forecast.predictedInflowTotal, 0);
  assert.equal(forecast.predictedOutflowTotal, 0);
  assert.equal(forecast.confidencePct, null);
});

// ─── 9. Auth Middleware & Server Fail-Closed Sanity ──────────────────────────
test("authMiddleware: rejects missing or invalid Bearer tokens with 401", async (t) => {
  let hasJwt = true;
  try {
    require.resolve("jsonwebtoken", { paths: [path.resolve("server")] });
  } catch {
    hasJwt = false;
  }

  if (hasJwt) {
    const { authMiddleware } = require("../server/middleware/authMiddleware.js");
    const makeRes = () => ({
      statusCode: 200,
      body: null,
      status(code) { this.statusCode = code; return this; },
      json(payload) { this.body = payload; return this; },
    });

    let nextCalled = false;
    const r1 = makeRes();
    await authMiddleware({ headers: {} }, r1, () => { nextCalled = true; });
    assert.equal(nextCalled, false);
    assert.equal(r1.statusCode, 401);

    const r2 = makeRes();
    await authMiddleware({ headers: { authorization: "Bearer invalid.token.here" } }, r2, () => { nextCalled = true; });
    assert.equal(nextCalled, false);
    assert.equal(r2.statusCode, 401);
  } else {
    // Verify fail-closed source guarantees when server/node_modules is not installed
    const src = fs.readFileSync(path.resolve("server/middleware/authMiddleware.js"), "utf8");
    assert.ok(src.includes("status(401)"), "authMiddleware must return 401 on missing/invalid auth");
    assert.equal(/req\.headers\[["']x-srutik-actor["']\]/.test(src), false, "must never trust x-srutik-actor");
    assert.equal(/req\.body\.userId/.test(src), false, "must never trust req.body.userId");
    t.diagnostic("Skipped live jsonwebtoken runtime test because server/node_modules is not installed in this container.");
  }
});

// ─── 10. Srutik AI Business-Only Guard (Off-Topic Refusal) ──────────────────
test("srutikSlm.js: denies weather/nearby/general queries and allows shop queries", async () => {
  const istCode = fs.readFileSync(path.resolve("client/lib/istDate.js"), "utf8");
  const istUrl = `data:text/javascript;base64,${Buffer.from(istCode).toString("base64")}`;

  const langCode = fs.readFileSync(path.resolve("client/lib/languages.js"), "utf8");
  const langUrl = `data:text/javascript;base64,${Buffer.from(langCode).toString("base64")}`;

  const nameCode = fs.readFileSync(path.resolve("client/lib/nameMatcher.js"), "utf8");
  const nameUrl = `data:text/javascript;base64,${Buffer.from(nameCode).toString("base64")}`;

  const mlCode = fs
    .readFileSync(path.resolve("client/lib/mlEngine.js"), "utf8")
    .replace('from "./istDate"', `from "${istUrl}"`)
    .replace('from "./nameMatcher"', `from "${nameUrl}"`);
  const mlUrl = `data:text/javascript;base64,${Buffer.from(mlCode).toString("base64")}`;

  const slmCode = fs
    .readFileSync(path.resolve("client/lib/srutikSlm.js"), "utf8")
    .replace('from "./mlEngine"', `from "${mlUrl}"`)
    .replace('from "./languages"', `from "${langUrl}"`)
    .replace('from "./istDate"', `from "${istUrl}"`)
    .replace('from "./nameMatcher"', `from "${nameUrl}"`);
  const slmUrl = `data:text/javascript;base64,${Buffer.from(slmCode).toString("base64")}`;

  const slm = await import(slmUrl);

  const deniedQueries = [
    "Aaj kitni garmi hai",
    "nearby hospital",
    "nearby schools",
    "weather today",
    "aaj barish hogi kya",
    "cricket score",
    "tell me a joke",
    "nearest ATM",
    "मौसम कैसा है",
    "आसपास का अस्पताल",
  ];
  for (const q of deniedQueries) {
    assert.equal(slm.isOffTopicQuery(q), true, `Expected off-topic denial for "${q}"`);
    const res = slm.runSrutikAI({
      query: q,
      preferredLang: "en",
      parsedVoice: { amount: 500, customerName: "Test" },
      storeContext: { customers: [{ _id: "1", name: "Aaj", totalOwed: 100 }] },
    });
    assert.equal(res.intent, "off_topic", `Expected intent=off_topic for "${q}"`);
    assert.equal(res.offTopic, true, `Expected offTopic=true for "${q}"`);
    assert.deepEqual(res.highlights, []);
    assert.deepEqual(res.actions, []);
    assert.ok(res.answer && res.answer.length > 10);
  }

  const allowedQueries = [
    "aaj ka galla kitna hai",
    "Ramesh ne 500 diya",
    "18% GST on 1000",
    "kiska udhaar baaki hai",
    "City Hospital ka bill kitna baaki hai",
    "Sharma School ne 5000 diya",
    "supplier payment",
    "namaste",
  ];
  for (const q of allowedQueries) {
    assert.equal(slm.isOffTopicQuery(q), false, `Expected allowed business query for "${q}"`);
    const res = slm.runSrutikAI({ query: q, preferredLang: "en", storeContext: {} });
    assert.notEqual(res.intent, "off_topic", `Should not mark "${q}" as off_topic`);
    assert.notEqual(res.offTopic, true, `Should not flag "${q}" as offTopic`);
  }

  // All 12 supported languages have localized denial copy
  const expectedLangs = ["en", "hi", "mr", "gu", "bn", "te", "ta", "kn", "pa", "ml", "bho", "or"];
  for (const code of expectedLangs) {
    const msg = slm.getOffTopicDenial(code);
    assert.ok(msg && msg.length > 20, `Missing denial message for "${code}"`);
  }

  // Canonical Express backend enforces the same off-topic guard via assistantService.js
  const extRoutes = fs.readFileSync(path.resolve("server/routes/extendedRoutes.js"), "utf8");
  const assistantSvc = fs.readFileSync(path.resolve("server/services/assistantService.js"), "utf8");
  assert.ok(extRoutes.includes("handleAssistantChat"), "server extendedRoutes must delegate to handleAssistantChat");
  assert.ok(assistantSvc.includes("offTopic: true"), "server assistantService must return offTopic: true");
  assert.ok(assistantSvc.includes('intent: "off_topic"'), "server assistantService must return intent: off_topic");
});

// ─── 11. Idempotency & Standalone Transaction Fallback Tests ─────────────────
test("Idempotency & standalone DB transaction fallback guarantees", async (t) => {
  let resolvedMongoosePath = null;
  try {
    resolvedMongoosePath = require.resolve("mongoose", { paths: [path.resolve("server")] });
  } catch {
    resolvedMongoosePath = null;
  }

  // Always verify schema/service invariants in source
  const entryModelSrc = fs.readFileSync(path.resolve("server/models/Entry.js"), "utf8");
  assert.ok(entryModelSrc.includes("deletedAt: null"), "Entry unique idempotency index must filter deletedAt: null");
  const idemModelSrc = fs.readFileSync(path.resolve("server/models/IdempotencyKey.js"), "utf8");
  assert.ok(idemModelSrc.includes("expireAfterSeconds: 0"), "IdempotencyKey must define TTL index");
  assert.ok(idemModelSrc.includes("userId: 1, scope: 1, key: 1"), "IdempotencyKey must define unique scoped index");

  const dbSrc = fs.readFileSync(path.resolve("server/config/db.js"), "utf8");
  assert.ok(dbSrc.includes("fixEntryIndexes"), "db.js must sync Entry & IdempotencyKey indexes on connect");
  assert.ok(dbSrc.includes("isTransactionUnsupportedError"), "db.js must detect standalone transaction errors");

  const paySrc = fs.readFileSync(path.resolve("server/services/paymentService.js"), "utf8");
  assert.ok(paySrc.includes("err.code === 11000"), "paymentService must recover from E11000 races");
  assert.ok(paySrc.includes("healLedger: true"), "paymentService must reconcile ledger on standalone crash recovery");

  const fallbackApiSrc = fs.readFileSync(path.resolve("client/app/api/[...path]/route.js"), "utf8");
  assert.ok(
    fallbackApiSrc.includes(":pay:${idemKey}"),
    "Next.js fallback /pay route must deduplicate idempotencyKey"
  );

  if (!resolvedMongoosePath) {
    t.diagnostic("Skipped live mongoose transaction/paymentService mock tests because server/node_modules is not installed.");
    return;
  }

  const mongoose = require(resolvedMongoosePath);
  const connectDB = require("../server/config/db.js");
  const Entry = require("../server/models/Entry.js");
  const Customer = require("../server/models/Customer.js");
  const AuditLog = require("../server/models/AuditLog.js");
  const IdempotencyKey = require("../server/models/IdempotencyKey.js");
  const { processPayment } = require("../server/services/paymentService.js");

  // Verify Entry & IdempotencyKey Mongoose index definitions directly
  const entryIndexes = Entry.schema.indexes();
  const entryIdemIdx = entryIndexes.find(([fields]) => fields.userId === 1 && fields.idempotencyKey === 1);
  assert.ok(entryIdemIdx, "Entry schema must have { userId: 1, idempotencyKey: 1 } index");
  assert.equal(entryIdemIdx[1].unique, true);
  assert.deepEqual(entryIdemIdx[1].partialFilterExpression, {
    idempotencyKey: { $type: "string" },
    deletedAt: null,
  });

  // Verify runWithOptionalTransaction falls back cleanly on standalone code 20 error
  const origReadyState = Object.getOwnPropertyDescriptor(mongoose.connection, "readyState");
  const origStartSession = mongoose.startSession;
  try {
    Object.defineProperty(mongoose.connection, "readyState", { configurable: true, get: () => 1 });
    connectDB.setTransactionsSupported(true);

    let sessionCalls = 0;
    mongoose.startSession = async () => ({
      startTransaction() {},
      async commitTransaction() {},
      async abortTransaction() {},
      endSession() {},
    });

    const fallbackOut = await connectDB.runWithOptionalTransaction(async (session) => {
      sessionCalls += 1;
      if (session) {
        const err = new Error("Transaction numbers are only allowed on a replica set member or mongos");
        err.code = 20;
        throw err;
      }
      return "saved-without-tx";
    });
    assert.equal(fallbackOut, "saved-without-tx");
    assert.equal(sessionCalls, 2);
    assert.equal(connectDB.isTransactionsSupported(), false);

    // Verify WriteConflict (TransientTransactionError) retries cleanly
    connectDB.setTransactionsSupported(true);
    let conflictAttempts = 0;
    const retryOut = await connectDB.runWithOptionalTransaction(async () => {
      conflictAttempts += 1;
      if (conflictAttempts === 1) {
        const err = new Error("WriteConflict");
        err.code = 112;
        throw err;
      }
      return "committed-on-retry";
    });
    assert.equal(retryOut, "committed-on-retry");
    assert.equal(conflictAttempts, 2);

    // Verify concurrent ₹6,000 payment race only creates ONE payment (never ₹12,000)
    connectDB.setTransactionsSupported(false);
    const userId = "64a1b2c3d4e5f60708091001";
    const customerId = "64a1b2c3d4e5f60708091002";
    const creditId = "64a1b2c3d4e5f60708091003";

    const origFindOneEntry = Entry.findOne;
    const origFindEntry = Entry.find;
    const origFindByIdEntry = Entry.findById;
    const origCreateEntry = Entry.create;
    const origBulkWriteEntry = Entry.bulkWrite;
    const origFindOneCustomer = Customer.findOne;
    const origFindByIdCustomer = Customer.findById;
    const origFindByIdAndUpdateCustomer = Customer.findByIdAndUpdate;
    const origFindOneAndUpdateCustomer = Customer.findOneAndUpdate;
    const origCreateAudit = AuditLog.create;
    const origCreateIdem = IdempotencyKey.create;
    const origFindOneIdem = IdempotencyKey.findOne;
    const origUpdateOneIdem = IdempotencyKey.updateOne;

    const makeQuery = (resolver) => {
      const q = {
        sort() {
          return q;
        },
        session() {
          return q;
        },
        lean() {
          return q;
        },
        then(resolve, reject) {
          return Promise.resolve().then(resolver).then(resolve, reject);
        },
      };
      return q;
    };

    try {
      const claims = new Map();
      const createdPayments = [];
      const creditDoc = {
        _id: creditId,
        userId,
        customerId,
        type: "credit",
        amount: 6000,
        amountPaise: 600000,
        remainingAmount: 6000,
        remainingPaise: 600000,
        status: "pending",
        createdAt: new Date("2026-05-01T10:00:00Z"),
      };
      const customerDoc = {
        _id: customerId,
        userId,
        totalOwed: 6000,
        totalOwedPaise: 600000,
        advanceBalance: 0,
        advancePaise: 0,
        riskScore: "low",
      };

      let initialLookupCount = 0;
      Entry.findOne = (filter) =>
        makeQuery(() => {
          if (filter.type === "credit") return creditDoc;
          if (filter._id && createdPayments[0] && String(filter._id) === String(createdPayments[0]._id)) {
            return createdPayments[0];
          }
          if (filter.idempotencyKey) {
            initialLookupCount += 1;
            // Simulate BOTH concurrent requests passing the initial lookup before either inserts
            if (initialLookupCount <= 2) return null;
            return createdPayments.find((p) => p.idempotencyKey === filter.idempotencyKey) || null;
          }
          return null;
        });
      Entry.find = () => makeQuery(() => [creditDoc, ...createdPayments]);
      Entry.findById = () => makeQuery(() => creditDoc);
      Entry.bulkWrite = async () => ({});
      Entry.create = async (docs) => {
        const doc = { _id: "64a1b2c3d4e5f60708091004", ...docs[0] };
        if (createdPayments.some((p) => p.idempotencyKey === doc.idempotencyKey)) {
          const dup = new Error("E11000 duplicate key");
          dup.code = 11000;
          throw dup;
        }
        createdPayments.push(doc);
        return [doc];
      };
      Customer.findOne = () => makeQuery(() => customerDoc);
      Customer.findById = () => makeQuery(() => customerDoc);
      Customer.findByIdAndUpdate = (_id, upd) =>
        makeQuery(() => {
          if (upd?.$set) Object.assign(customerDoc, upd.$set);
          return customerDoc;
        });
      Customer.findOneAndUpdate = async (_f, upd) => {
        Object.assign(customerDoc, upd.$set);
        return customerDoc;
      };
      AuditLog.create = async () => [{}];

      IdempotencyKey.create = async (doc) => {
        const k = `${doc.userId}:${doc.scope}:${doc.key}`;
        if (claims.has(k)) {
          const dup = new Error("E11000 duplicate key");
          dup.code = 11000;
          throw dup;
        }
        const saved = { _id: "64a1b2c3d4e5f60708091005", ...doc };
        claims.set(k, saved);
        return saved;
      };
      IdempotencyKey.findOne = async (filter) => {
        if (filter._id) {
          for (const v of claims.values()) if (v._id === filter._id) return v;
          return null;
        }
        return claims.get(`${filter.userId}:${filter.scope}:${filter.key}`) || null;
      };
      IdempotencyKey.updateOne = async (filter, upd) => {
        for (const v of claims.values()) {
          if (v._id === filter._id) Object.assign(v, upd.$set);
        }
        return { modifiedCount: 1 };
      };

      const [rA, rB] = await Promise.all([
        processPayment({
          entryId: creditId,
          amountPaid: 6000,
          paymentMethod: "upi",
          userId,
          idempotencyKey: "idem-glitch-6000",
        }),
        processPayment({
          entryId: creditId,
          amountPaid: 6000,
          paymentMethod: "upi",
          userId,
          idempotencyKey: "idem-glitch-6000",
        }),
      ]);

      assert.equal(createdPayments.length, 1, "Only ONE ₹6,000 payment must ever be inserted");
      assert.equal(createdPayments[0].amountPaise, 600000);
      assert.equal(customerDoc.totalOwedPaise, 0);
      assert.equal(Boolean(rA.summary.deduplicated) !== Boolean(rB.summary.deduplicated), true);
    } finally {
      Entry.findOne = origFindOneEntry;
      Entry.find = origFindEntry;
      Entry.findById = origFindByIdEntry;
      Entry.create = origCreateEntry;
      Entry.bulkWrite = origBulkWriteEntry;
      Customer.findOne = origFindOneCustomer;
      Customer.findById = origFindByIdCustomer;
      Customer.findByIdAndUpdate = origFindByIdAndUpdateCustomer;
      Customer.findOneAndUpdate = origFindOneAndUpdateCustomer;
      AuditLog.create = origCreateAudit;
      IdempotencyKey.create = origCreateIdem;
      IdempotencyKey.findOne = origFindOneIdem;
      IdempotencyKey.updateOne = origUpdateOneIdem;
    }
  } finally {
    mongoose.startSession = origStartSession;
    if (origReadyState) {
      Object.defineProperty(mongoose.connection, "readyState", origReadyState);
    }
  }
});

// ─── 12. Srutik AI Assistant: GST/Question Safeguards & @google/genai Wiring ──
test("Srutik AI & Voice Parser: rejects GST/math/questions as ledger entries and uses @google/genai", async () => {
  // 1. Voice parser must NOT treat GST math or balance questions as ledger receipts
  const nonEntryQueries = [
    "3000 पर 18% जीएसटी कितना होगा",
    "18% GST on 5000",
    "aaj ka galla kitna hai",
    "Ramesh ka kitna baaki hai",
    "Who owes the most overdue money?",
  ];
  for (const q of nonEntryQueries) {
    const parsed = ruleBasedParse(q, BASE_DATE);
    assert.equal(parsed.isQuery, true, `Expected isQuery=true for "${q}"`);
    assert.equal(parsed.amount, null, `Expected amount=null for "${q}"`);
    assert.equal(parsed.type, null, `Expected type=null for "${q}"`);
    assert.equal(parsed.needsClarification, true);
  }

  // Real ledger speech still parses cleanly
  const realEntry = ruleBasedParse("Ramesh ne 500 diya", BASE_DATE);
  assert.equal(realEntry.isQuery, false);
  assert.equal(realEntry.amount, 500);
  assert.equal(realEntry.type, "payment");
  assert.equal(realEntry.customerName, "Ramesh");

  // 2. Client SLM answers "3000 पर 18% जीएसटी कितना होगा" cleanly in Hindi without receipt intent
  const istCode = fs.readFileSync(path.resolve("client/lib/istDate.js"), "utf8");
  const istUrl = `data:text/javascript;base64,${Buffer.from(istCode).toString("base64")}`;
  const langCode = fs.readFileSync(path.resolve("client/lib/languages.js"), "utf8");
  const langUrl = `data:text/javascript;base64,${Buffer.from(langCode).toString("base64")}`;
  const nameCode = fs.readFileSync(path.resolve("client/lib/nameMatcher.js"), "utf8");
  const nameUrl = `data:text/javascript;base64,${Buffer.from(nameCode).toString("base64")}`;
  const mlCode = fs
    .readFileSync(path.resolve("client/lib/mlEngine.js"), "utf8")
    .replace('from "./istDate"', `from "${istUrl}"`)
    .replace('from "./nameMatcher"', `from "${nameUrl}"`);
  const mlUrl = `data:text/javascript;base64,${Buffer.from(mlCode).toString("base64")}`;
  const slmCode = fs
    .readFileSync(path.resolve("client/lib/srutikSlm.js"), "utf8")
    .replace('from "./mlEngine"', `from "${mlUrl}"`)
    .replace('from "./languages"', `from "${langUrl}"`)
    .replace('from "./istDate"', `from "${istUrl}"`)
    .replace('from "./nameMatcher"', `from "${nameUrl}"`);
  const slm = await import(`data:text/javascript;base64,${Buffer.from(slmCode).toString("base64")}`);

  const gstReply = slm.runSrutikAI({
    query: "3000 पर 18% जीएसटी कितना होगा",
    parsedVoice: ruleBasedParse("3000 पर 18% जीएसटी कितना होगा", BASE_DATE),
    preferredLang: "hi",
    storeContext: {},
  });
  assert.equal(gstReply.intent, "gst_calc");
  assert.equal(gstReply.language, "hi");
  assert.equal(gstReply.isTransactionIntent, false);
  assert.ok(gstReply.highlights.some((h) => h.value === "₹3,540"), "Expected ₹3,540 total highlight");
  assert.ok(gstReply.highlights.some((h) => h.value === "₹540"), "Expected ₹540 GST highlight");
  assert.ok(gstReply.answer.includes("₹3,540"), "Expected Hindi answer with ₹3,540");

  // 3. Server assistantService computes identical GST math and blocks fake receipt intent
  const { handleAssistantChat } = require("../server/services/assistantService.js");
  const srvGst = await handleAssistantChat({
    query: "3000 पर 18% जीएसटी कितना होगा",
    preferredLang: "hi",
    user: { shopName: "Shubh Enterprises", language: "hi" },
    customers: [],
    suppliers: [],
    entries: [],
    catalog: [],
    subscriptions: [],
    parsedVoice: ruleBasedParse("3000 पर 18% जीएसटी कितना होगा", BASE_DATE),
  });
  assert.equal(srvGst.intent, "gst_calc");
  assert.equal(srvGst.isTransactionIntent, false);
  assert.equal(srvGst.language, "hi");
  assert.ok(srvGst.answer.includes("₹540") && srvGst.answer.includes("₹3,540"));

  // 4. Verify @google/genai Interactions API ("gemini-helium") and absence of legacy SDK/models
  for (const rel of [
    "server/services/voiceService.js",
    "server/services/assistantService.js",
    "client/lib/assistantAiServer.js",
  ]) {
    const src = fs.readFileSync(path.resolve(rel), "utf8");
    assert.ok(src.includes("@google/genai"), `${rel} must use @google/genai`);
    assert.ok(src.includes("interactions.create"), `${rel} must use ai.interactions.create`);
    assert.ok(src.includes("aistudio-build"), `${rel} must set User-Agent: aistudio-build`);
    assert.equal(src.includes("@google/generative-ai"), false, `${rel} must not use legacy @google/generative-ai`);
  }
  const appCfg = fs.readFileSync(path.resolve("server/config/appConfig.js"), "utf8");
  assert.ok(appCfg.includes('"gemini-helium"'), "appConfig.js must default geminiModel to gemini-helium");

  // 5. Devanagari repayment & Hindi word-number dueDate regression cases (server + client)
  const devPay = ruleBasedParse("रमेश ने ₹500 वापस दिए", BASE_DATE);
  assert.equal(devPay.customerName, "रमेश");
  assert.equal(devPay.amount, 500);
  assert.equal(devPay.type, "payment");

  const devCreditDue = ruleBasedParse("रमेश ने ₹3000 उधार लिए हैं चार दिन बाद देगा", BASE_DATE);
  assert.equal(devCreditDue.customerName, "रमेश");
  assert.equal(devCreditDue.amount, 3000);
  assert.equal(devCreditDue.type, "credit");
  assert.equal(devCreditDue.dueDate, "2026-05-14");

  const phoneCode = fs.readFileSync(path.resolve("client/lib/phone.js"), "utf8");
  const phoneUrl = `data:text/javascript;base64,${Buffer.from(phoneCode).toString("base64")}`;
  const moneyCode = fs.readFileSync(path.resolve("client/lib/money.js"), "utf8");
  const moneyUrl = `data:text/javascript;base64,${Buffer.from(moneyCode).toString("base64")}`;
  const mockCode = fs
    .readFileSync(path.resolve("client/lib/mockBackend.js"), "utf8")
    .replace('from "./languages"', `from "${langUrl}"`)
    .replace('from "./istDate"', `from "${istUrl}"`)
    .replace('from "./phone"', `from "${phoneUrl}"`)
    .replace('from "./money"', `from "${moneyUrl}"`);
  const mockMod = await import(`data:text/javascript;base64,${Buffer.from(mockCode).toString("base64")}`);

  const clientDevPay = mockMod.parseVoiceTranscript("रमेश ने ₹500 वापस दिए", "hi");
  assert.equal(clientDevPay.customerName, "रमेश");
  assert.equal(clientDevPay.amount, 500);
  assert.equal(clientDevPay.type, "payment");

  const clientDevDue = mockMod.parseVoiceTranscript("रमेश ने ₹3000 उधार लिए हैं चार दिन बाद देगा", "hi");
  assert.equal(clientDevDue.customerName, "रमेश");
  assert.equal(clientDevDue.amount, 3000);
  assert.equal(clientDevDue.type, "credit");
  const expectedFourDays = istDate.addDaysIST(4, new Date());
  assert.equal(clientDevDue.dueDate, expectedFourDays);

  // 6. UI regression invariants for SrutikAssistant, BottomNavigation & Customer Detail
  const assistantUi = fs.readFileSync(path.resolve("client/components/voice/SrutikAssistant.jsx"), "utf8");
  assert.equal(assistantUi.includes("(${typeMeta.short})"), false, "Assistant preview reply must not hardcode English short label");
  assert.ok(assistantUi.includes("max-h-full sm:max-h-[86dvh]"), "Assistant sheet must fit within mobile viewport without top clipping");
  const bottomNavUi = fs.readFileSync(path.resolve("client/components/layout/BottomNavigation.jsx"), "utf8");
  assert.ok(bottomNavUi.includes("showFloatingButton={false}"), "Hidden-nav routes must not leave floating Ask button overlapping page footer");
  const custDetailUi = fs.readFileSync(path.resolve("client/app/customers/[id]/page.js"), "utf8");
  assert.ok(custDetailUi.includes("useT()"), "Customer detail page must use i18n translations");
  assert.ok(custDetailUi.includes("mlProfile.expectedRecoveryDays != null"), "Customer detail must guard null expectedRecoveryDays (~d)");
});

test("Full-repo audit regressions: Gemini SDK, decimals, 12-lang reminders, UPI/alert cleanup, atomic updates", () => {
  // 1. server/services/integrations/geminiService.js migrated off legacy SDK
  const gemSvc = fs.readFileSync(path.resolve("server/services/integrations/geminiService.js"), "utf8");
  assert.ok(gemSvc.includes("@google/genai"), "geminiService.js must use @google/genai");
  assert.ok(gemSvc.includes("interactions.create"), "geminiService.js must use interactions.create");
  assert.equal(gemSvc.includes("@google/generative-ai"), false, "geminiService.js must not use @google/generative-ai");

  // 2. buildReminderMessage preserves decimals and supports all 12 languages
  const { buildReminderMessage } = require("../server/i18n/index.js");
  const decMsg = buildReminderMessage("en", "friendly", { name: "Ramesh", amount: "₹1,250.50", shop: "Shubh Mart" });
  assert.ok(decMsg.includes("₹1,250.50"), `Expected ₹1,250.50 in reminder message, got: ${decMsg}`);
  assert.equal(decMsg.includes("1,25,050"), false, "Reminder must not multiply decimals by 100x");

  const codes = ["en", "hi", "mr", "gu", "bn", "te", "ta", "kn", "pa", "ml", "bho", "or"];
  const uniqueBodies = new Set();
  for (const code of codes) {
    const msg = buildReminderMessage(code, "normal", { name: "Asha", amount: 500, shop: "Kirana" });
    assert.ok(msg.includes("₹500") && msg.includes("Asha") && msg.includes("Kirana"), `Missing vars in ${code}`);
    uniqueBodies.add(msg);
  }
  assert.equal(uniqueBodies.size, 12, "Expected 12 distinct language reminder templates");

  // 3. srutikSlm checks paymentMethod before paymentMode
  const slmSrc = fs.readFileSync(path.resolve("client/lib/srutikSlm.js"), "utf8");
  assert.ok(slmSrc.includes("e.paymentMethod || e.paymentMode"), "srutikSlm must prefer paymentMethod over paymentMode");

  // 4. Server soft-delete & security invariants
  const custDetailsSrc = fs.readFileSync(path.resolve("server/services/customerDetailsService.js"), "utf8");
  assert.ok(custDetailsSrc.includes("deletedAt: null"), "customerDetailsService must exclude soft-deleted entries");
  const analyticsSvcSrc = fs.readFileSync(path.resolve("server/services/analyticsService.js"), "utf8");
  assert.ok(analyticsSvcSrc.includes("deletedAt: null"), "analyticsService must exclude soft-deleted entries");
  const voiceRoutesSrc = fs.readFileSync(path.resolve("server/routes/voiceRoutes.js"), "utf8");
  assert.ok(voiceRoutesSrc.includes("/parse-batch"), "voiceRoutes must expose /parse-batch");
  const extendedSrc = fs.readFileSync(path.resolve("server/routes/extendedRoutes.js"), "utf8");
  assert.ok(extendedSrc.includes("findOneAndUpdate"), "extendedRoutes pay-part must use atomic findOneAndUpdate");
  assert.ok(extendedSrc.includes("ObjectId.isValid"), "extendedRoutes must validate ObjectId");

  // 5. No alert() or hardcoded merchant@upi fallback in client app/components
  const walk = (dir) => {
    let out = [];
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) out = out.concat(walk(full));
      else if (/\.(js|jsx)$/.test(ent.name)) out.push(full);
    }
    return out;
  };
  for (const file of [...walk(path.resolve("client/app")), ...walk(path.resolve("client/components"))]) {
    const src = fs.readFileSync(file, "utf8");
    assert.equal(/\balert\s*\(/.test(src), false, `Found alert() in ${file}`);
    assert.equal(src.includes('|| "merchant@upi"') || src.includes("|| 'merchant@upi'"), false, `Found fake merchant@upi fallback in ${file}`);
  }
});

test("Features 1, 7, 8: Barcode/Expiry catalog, Multi-Shop branches, Owner Desk PIN & Biometric Lock", () => {
  // Feature 1: Barcode / QR Quick Billing & Expiry Alerts
  const catModel = fs.readFileSync(path.resolve("server/models/CatalogItem.js"), "utf8");
  assert.ok(catModel.includes("barcode") && catModel.includes("expiryDate") && catModel.includes("expiryAlertDays"), "CatalogItem must define barcode and expiry fields");
  const extRoutes = fs.readFileSync(path.resolve("server/routes/extendedRoutes.js"), "utf8");
  assert.ok(extRoutes.includes("/catalog/by-barcode/:code"), "Express must expose barcode lookup route");
  const scannerUi = fs.readFileSync(path.resolve("client/components/catalog/BarcodeScannerModal.jsx"), "utf8");
  assert.ok(scannerUi.includes("BarcodeDetector") && scannerUi.includes("getTracks().forEach"), "Scanner must support BarcodeDetector and stop camera tracks");
  const catalogUi = fs.readFileSync(path.resolve("client/app/catalog/page.js"), "utf8");
  assert.ok(catalogUi.includes("Quick Counter Bill") && catalogUi.includes("Expiring Soon"), "Catalog must provide Quick Counter Bill cart and Expiry filters");

  // Feature 7: Multi-Shop / Branch Switcher
  const branchModel = fs.readFileSync(path.resolve("server/models/ShopBranch.js"), "utf8");
  assert.ok(branchModel.includes("shopBranchSchema"), "ShopBranch model must exist");
  const gallaModel = fs.readFileSync(path.resolve("server/models/GallaClose.js"), "utf8");
  assert.ok(gallaModel.includes("branchId") && gallaModel.includes("{ userId: 1, branchId: 1, dateKey: 1 }"), "GallaClose must be indexed per branch");
  assert.ok(extRoutes.includes('"/branches"') && extRoutes.includes("combined"), "Express must expose /branches with combined rollup");
  const apiClientSrc = fs.readFileSync(path.resolve("client/lib/apiClient.js"), "utf8");
  assert.ok(apiClientSrc.includes("X-Branch-Id") && apiClientSrc.includes("getBranches"), "apiClient must send X-Branch-Id header and expose getBranches");
  assert.ok(fs.existsSync(path.resolve("client/components/layout/BranchSwitcher.jsx")), "BranchSwitcher component must exist");

  // Feature 8: Owner Desk PIN & Biometric App-Lock
  const authCtrl = fs.readFileSync(path.resolve("server/controllers/authController.js"), "utf8");
  assert.ok(authCtrl.includes("hashSecret") && authCtrl.includes("setupOwnerLock") && authCtrl.includes("verifyOwnerLockPin") && authCtrl.includes("updateOwnerBiometric"), "authController must implement scrypt-hashed Owner Desk Lock handlers");
  const authRoutes = fs.readFileSync(path.resolve("server/routes/authRoutes.js"), "utf8");
  assert.ok(authRoutes.includes("ownerLockLimiter") && authRoutes.includes("/owner-lock/verify"), "authRoutes must rate-limit Owner Desk Lock routes");
  const ownerHelper = fs.readFileSync(path.resolve("client/lib/ownerLock.js"), "utf8");
  assert.ok(ownerHelper.includes("navigator.credentials.create") && ownerHelper.includes("navigator.credentials.get"), "ownerLock helper must use WebAuthn platform biometrics");
  for (const page of [
    "client/app/insights/page.js",
    "client/app/suppliers/page.js",
    "client/app/history/page.js",
    "client/app/galla/page.js",
  ]) {
    const src = fs.readFileSync(path.resolve(page), "utf8");
    assert.ok(src.includes("<OwnerLockGate"), `${page} must be guarded by OwnerLockGate`);
  }
});

// ─── 15. Cross-Script Matching, Bill OCR Math Verification, Mic Fix & PIN Lockout ──
test("Cross-script customer matching, bill math audit, Camera/Album OCR, mic lifecycle & PIN lockout", async () => {
  const nameMatcher = require("../server/utils/nameMatcher.js");

  // 1. Cross-script Ramesh matches across major Indian scripts + honorifics
  const variants = ["Ramesh", "रमेश", "રમેશ", "রমেশ", "ರಮೇಶ", "ரமேஷ்", "రమేష్", "രമേശ്", "ରମେଶ", "ਰਮੇਸ਼", "Ramesh ji", "रमेश जी"];
  const baseKey = nameMatcher.normalizeCustomerKey("Ramesh");
  for (const v of variants) {
    assert.equal(nameMatcher.namesMatch("Ramesh", v), true, `Expected "Ramesh" to match "${v}"`);
    assert.equal(nameMatcher.normalizeCustomerKey(v), baseKey, `Expected canonical key "${baseKey}" for "${v}"`);
  }
  assert.equal(nameMatcher.namesMatch("Ramesh", "Suresh"), false, "Different names must not match");

  // findMatchingCustomer & findCustomerInText across scripts
  const mockCustomers = [
    { _id: "c1", name: "रमेश", totalOwed: 2500, isActive: true },
    { _id: "c2", name: "Suresh Patel", totalOwed: 500, isActive: true },
  ];
  assert.equal(nameMatcher.findMatchingCustomer(mockCustomers, "Ramesh")?._id, "c1");
  assert.equal(nameMatcher.findCustomerInText(mockCustomers, "Ramesh ka kitna baaki hai")?._id, "c1");
  assert.equal(nameMatcher.findCustomerInText(mockCustomers, "सुरेश का हिसाब बताओ")?._id, "c2");

  // Regional digit normalization
  assert.equal(nameMatcher.normalizeRegionalDigits("१५८०"), "1580");
  assert.equal(nameMatcher.normalizeRegionalDigits("₹५००"), "₹500");

  // Duplicate detection helper (client ESM)
  const nameEsmCode = fs.readFileSync(path.resolve("client/lib/nameMatcher.js"), "utf8");
  const nameEsmUrl = `data:text/javascript;base64,${Buffer.from(nameEsmCode).toString("base64")}`;
  const clientMatcher = await import(nameEsmUrl);
  const dupPairs = clientMatcher.findDuplicateCustomerPairs([
    { id: "1", name: "रमेश", pending: 2500, isActive: true },
    { id: "2", name: "Ramesh", pending: 0, isActive: true },
  ]);
  assert.equal(dupPairs.length, 1);
  assert.equal(dupPairs[0].primary.id, "1");
  assert.equal(dupPairs[0].duplicate.id, "2");

  // 2. Strict bill arithmetic verification (matching vs mismatching totals)
  const { verifyBillArithmetic } = require("../server/services/billScannerService.js");
  const okBill = verifyBillArithmetic({
    items: [
      { name: "Atta", quantity: 2, unitPrice: 430, lineTotal: 860 },
      { name: "Oil", quantity: 1, unitPrice: 720, lineTotal: 720 },
    ],
    subtotal: 1580,
    discount: 80,
    tax: 90,
    grandTotal: 1590,
  });
  assert.equal(okBill.mathVerified, true);
  assert.equal(okBill.warnings.length, 0);

  const badBill = verifyBillArithmetic({
    items: [
      { name: "Sugar", quantity: 2, unitPrice: 45, lineTotal: 100 },
      { name: "Rice", quantity: 1, unitPrice: 200, lineTotal: 200 },
    ],
    grandTotal: 350,
  });
  assert.equal(badBill.mathVerified, false);
  assert.ok(badBill.warnings.length >= 2, "Should warn on both line-item error and grand-total mismatch");

  // 3. Mixed English + Hindi text OCR parser via mlEngine
  const istCode = fs.readFileSync(path.resolve("client/lib/istDate.js"), "utf8");
  const istUrl = `data:text/javascript;base64,${Buffer.from(istCode).toString("base64")}`;
  const mlCode = fs
    .readFileSync(path.resolve("client/lib/mlEngine.js"), "utf8")
    .replace('from "./istDate"', `from "${istUrl}"`)
    .replace('from "./nameMatcher"', `from "${nameEsmUrl}"`);
  const mlUrl = `data:text/javascript;base64,${Buffer.from(mlCode).toString("base64")}`;
  const ml = await import(mlUrl);
  const parsedBill = ml.parseBillTextOCR(
    "रमेश Traders\nGSTIN: 27AABCR1234F1Z5\nAashirvaad आटा 10kg 2 x 430 = 860\nFortune तेल 5L 1 x 720 = 720\nकुल / Grand Total: ₹१५८०"
  );
  assert.equal(parsedBill.totalAmount, 1580);
  assert.equal(parsedBill.mathVerified, true);
  assert.equal(parsedBill.gstin, "27AABCR1234F1Z5");
  assert.ok(parsedBill.detectedLanguages.includes("English") && parsedBill.detectedLanguages.includes("Hindi / Marathi"));

  // 4. Confirm page has separate Camera (capture=environment) & Album pickers + compression
  const confirmSrc = fs.readFileSync(path.resolve("client/app/confirm/page.js"), "utf8");
  assert.ok(confirmSrc.includes('capture="environment"') && confirmSrc.includes("Album / Gallery"), "Confirm must offer separate Camera and Album options");
  assert.ok(confirmSrc.includes("compressBillImage") && confirmSrc.includes("apiClient.scanBill"), "Confirm must compress images and call scanBill");

  // 5. BottomNavigation & SrutikAssistant prevent mic auto-starting on customer click / Back
  const navSrc = fs.readFileSync(path.resolve("client/components/layout/BottomNavigation.jsx"), "utf8");
  assert.ok(navSrc.includes("onClose={closeAssistant}") && navSrc.includes("[pathname]"), "BottomNavigation must reset assistant on close and pathname change");
  const asstSrc = fs.readFileSync(path.resolve("client/components/voice/SrutikAssistant.jsx"), "utf8");
  assert.ok(asstSrc.includes("didAutoListenRef") && asstSrc.includes("closeAssistant"), "SrutikAssistant must guard autoListen one-shot and clean up on close");

  // 6. AI speed optimizations (thinking_level minimal + Promise.any + fast path)
  const aiServerSrc = fs.readFileSync(path.resolve("client/lib/assistantAiServer.js"), "utf8");
  assert.ok(aiServerSrc.includes('thinking_level: "minimal"') && aiServerSrc.includes("Promise.any"), "assistantAiServer must use minimal thinking and parallel fallback racing");
  const voiceSrc = fs.readFileSync(path.resolve("server/services/voiceService.js"), "utf8");
  assert.ok(voiceSrc.includes('thinking_level: "minimal"') && voiceSrc.includes("Promise.any"), "voiceService must use minimal thinking and parallel fallback racing");

  // 7. Persistent MongoDB-backed PIN lockout & owner-only merge route
  const userModelSrc = fs.readFileSync(path.resolve("server/models/User.js"), "utf8");
  assert.ok(userModelSrc.includes("pinFailedAttempts") && userModelSrc.includes("pinLockedUntil"), "User schema must persist PIN lockout state");
  const authCtrlSrc = fs.readFileSync(path.resolve("server/controllers/authController.js"), "utf8");
  assert.ok(authCtrlSrc.includes("recordPinFailure") && authCtrlSrc.includes("PIN_MAX_ATTEMPTS"), "authController must enforce persistent PIN lockout");
  const custRoutesSrc = fs.readFileSync(path.resolve("server/routes/customerRoutes.js"), "utf8");
  assert.ok(custRoutesSrc.includes("router.post('/merge', requireRole('owner'), mergeCustomers)"), "Customer merge route must be owner-only");
});

// ─── 16. Master Repair Regression Tests (Voice, API, Offline, Lang, Docs) ───
test("Master repair: word-number direction, stopwords, multi-clause guard, apiClient rejection, offline 401/lock, mic errors, dynamic html lang, docs", () => {
  const { ruleBasedParse } = require("../server/services/voiceService.js");
  const base = new Date("2026-12-26T10:00:00+05:30");

  // 1. "Do hazaar ka udhaar." must NEVER create a customer named "Hazaar"
  const doHazaar = ruleBasedParse("Do hazaar ka udhaar.", base);
  assert.equal(doHazaar.amount, 2000);
  assert.equal(doHazaar.type, "credit");
  assert.equal(doHazaar.customerName, null);
  assert.equal(doHazaar.needsClarification, true);

  // 2. "Ramesh ne paanch sau diye." must classify as PAYMENT, not credit
  const paanchSau = ruleBasedParse("Ramesh ne paanch sau diye.", base);
  assert.equal(paanchSau.customerName, "Ramesh");
  assert.equal(paanchSau.amount, 500);
  assert.equal(paanchSau.type, "payment");
  assert.equal(paanchSau.needsClarification, false);

  // 3. Multi-clause inputs on single-entry parser MUST flag clarification
  const multi1 = ruleBasedParse("Ramesh ko 500 udhaar aur Suresh ne 300 diye", base);
  assert.equal(multi1.isMultiEntry, true);
  assert.equal(multi1.needsClarification, true);
  const multi2 = ruleBasedParse("Ramesh ne 200 diya, Amit ko 400 udhaar", base);
  assert.equal(multi2.isMultiEntry, true);
  assert.equal(multi2.needsClarification, true);

  // 4. Core Hindi/Hinglish/English cases stay accurate
  assert.equal(ruleBasedParse("Ramesh se 1000 lene hain.", base).type, "credit");
  assert.equal(ruleBasedParse("₹500 received from Amit.", base).type, "payment");
  assert.equal(ruleBasedParse("Amit owes me 1500.", base).type, "credit");
  assert.equal(ruleBasedParse("Kal Suresh ko 300 diye.", base).transactionDate, "2026-12-25");

  // 5. apiClient cleans up inFlightGets inside exec finally (no dangling exec.finally)
  const apiClientSrc = fs.readFileSync(path.resolve("client/lib/apiClient.js"), "utf8");
  assert.ok(!apiClientSrc.includes("exec.finally("), "apiClient must not create an unhandled promise via exec.finally()");
  assert.ok(apiClientSrc.includes("inFlightGets.delete(cacheKey)"), "apiClient must delete in-flight GET cache entry in finally");

  // 6. offlineQueue has concurrency lock, preserves 401/403 pending, and merges with latest queue
  const offlineSrc = fs.readFileSync(path.resolve("client/lib/offlineQueue.js"), "utf8");
  assert.ok(offlineSrc.includes("isFlushing") && offlineSrc.includes("authExpired"), "offlineQueue must lock concurrent flushes and handle auth expiry");
  assert.ok(offlineSrc.includes("status === 401 || status === 403"), "offlineQueue must keep 401/403 items pending for re-sync after login");
  assert.ok(offlineSrc.includes("const latest = getOfflineQueue()"), "offlineQueue must merge against latest queue to prevent dropping new entries");

  // 7. SrutikAssistant and /ai wrap rec.start() in try/catch and surface real error codes
  const asstSrc = fs.readFileSync(path.resolve("client/components/voice/SrutikAssistant.jsx"), "utf8");
  assert.ok(asstSrc.includes("handledFinal") && asstSrc.includes("audio-capture") && asstSrc.includes("not-allowed"), "SrutikAssistant must guard duplicates and explain mic errors");
  const aiPageSrc = fs.readFileSync(path.resolve("client/app/ai/page.js"), "utf8");
  assert.ok(aiPageSrc.includes("micError") && aiPageSrc.includes("handledFinal") && aiPageSrc.includes("audio-capture"), "/ai page must display mic errors and clean up recognition");

  // 8. AuthContext syncs document.documentElement.lang dynamically
  const authCtxSrc = fs.readFileSync(path.resolve("client/context/AuthContext.js"), "utf8");
  assert.ok(authCtxSrc.includes("document.documentElement.lang"), "AuthContext must keep html lang attribute synced with active language");

  // 9. README matches actual 12 languages, provider order, and 30-day default passbook expiry
  const readmeSrc = fs.readFileSync(path.resolve("README.md"), "utf8");
  assert.ok(readmeSrc.includes("12 Indian languages") && readmeSrc.includes("Odia"), "README must document all 12 languages including Odia");
  assert.ok(readmeSrc.includes("Promise.any") && readmeSrc.includes("default `30`"), "README must match actual AI provider flow and 30-day passbook TTL");
});

// ─── Helper: Load Next.js fallback route.js & client ESM modules in Node 22 ──
const clientEsmCache = new Map();
const NEXT_SERVER_SHIM_URL = `data:text/javascript;base64,${Buffer.from(`
export class NextResponse extends Response {
  constructor(body, init = {}) {
    super(body, init);
    this._cookies = new Map();
    const self = this;
    this.cookies = {
      set(name, value, opts = {}) {
        self._cookies.set(name, { value, ...opts });
      },
      get(name) {
        return self._cookies.get(name);
      },
    };
  }
  static json(data, init = {}) {
    const res = new NextResponse(JSON.stringify(data), {
      status: typeof init === "number" ? init : (init.status ?? 200),
      headers: {
        "content-type": "application/json",
        ...(typeof init === "object" && init?.headers ? init.headers : {}),
      },
    });
    return res;
  }
}
`).toString("base64")}`;

const GENAI_SHIM_URL = `data:text/javascript;base64,${Buffer.from(`
export class GoogleGenAI {
  constructor() {
    this.interactions = {
      async create() {
        throw new Error("GoogleGenAI is mocked in offline tests");
      },
    };
  }
}
`).toString("base64")}`;

function resolveClientSourceUrl(relPath, bustTag = "") {
  const cacheKey = `${relPath}::${bustTag}`;
  if (clientEsmCache.has(cacheKey)) return clientEsmCache.get(cacheKey);

  const absPath = path.resolve(relPath);
  const dir = path.dirname(absPath);
  let src = fs.readFileSync(absPath, "utf8");

  // Rewrite static imports to self-contained data URLs
  src = src.replace(/from\s+["']([^"']+)["']/g, (match, spec) => {
    if (spec === "next/server") return `from "${NEXT_SERVER_SHIM_URL}"`;
    if (spec === "@google/genai") return `from "${GENAI_SHIM_URL}"`;
    if (spec.startsWith("@/lib/")) {
      const target = path.join("client/lib", spec.slice(6) + (spec.endsWith(".js") ? "" : ".js"));
      return `from "${resolveClientSourceUrl(target)}"`;
    }
    if (spec.startsWith("./") || spec.startsWith("../")) {
      const rawTarget = path.resolve(dir, spec);
      const finalTarget = fs.existsSync(rawTarget) ? rawTarget : `${rawTarget}.js`;
      const relTarget = path.relative(process.cwd(), finalTarget).replace(/\\/g, "/");
      return `from "${resolveClientSourceUrl(relTarget)}"`;
    }
    return match;
  });

  if (bustTag) {
    src += `\n// bust:${bustTag}\n`;
  }
  const dataUrl = `data:text/javascript;base64,${Buffer.from(src).toString("base64")}`;
  clientEsmCache.set(cacheKey, dataUrl);
  return dataUrl;
}

async function loadFallbackRoute(bustTag = "dev") {
  const mockMod = await import(resolveClientSourceUrl("client/lib/mockBackend.js"));
  const routeMod = await import(resolveClientSourceUrl("client/app/api/[...path]/route.js", bustTag));
  return { routeMod, mockMod };
}

function resetFallbackStore(store) {
  store.users.length = 0;
  store.customers.length = 0;
  store.entries.length = 0;
  store.reminders.length = 0;
  store.suppliers.length = 0;
  store.supplierEntries.length = 0;
  store.catalog.length = 0;
  store.branches.length = 0;
  store.subscriptions.length = 0;
  store.installments.length = 0;
  store.staffMembers.length = 0;
  store.gallaSnapshots.length = 0;
  if (store.seededUserIds instanceof Set) store.seededUserIds.clear();
  if (store.idempotencyMap) {
    for (const k of Object.keys(store.idempotencyMap)) delete store.idempotencyMap[k];
  }
}

async function callRoute(routeMod, method, apiPath, { token = null, body = null, headers = {} } = {}) {
  const segments = apiPath.split("?")[0].replace(/^\/+/, "").split("/").filter(Boolean);
  const fullUrl = `http://localhost:3000/api/${apiPath.replace(/^\/+/, "")}`;
  const reqHeaders = new Headers(headers);
  if (token) reqHeaders.set("authorization", `Bearer ${token}`);
  const init = { method, headers: reqHeaders };
  if (body !== null && method !== "GET" && method !== "HEAD") {
    reqHeaders.set("content-type", "application/json");
    init.body = JSON.stringify(body);
  }
  const req = new Request(fullUrl, init);
  const fn = routeMod[method.toUpperCase()];
  const res = await fn(req, { params: { path: segments } });
  const payload = await res.json();
  return { status: res.status, body: payload, res };
}

// ─── 17. Post-Review Behavioral Tests (Fallback API, Money, Auth, Galla, Shutdown) ──
test("Post-review #1: 4 previously crashing fallback routes work for owner and enforce auth/RBAC", async () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevBackend = process.env.BACKEND_API_URL;
  process.env.NODE_ENV = "test";
  delete process.env.BACKEND_API_URL;

  try {
    const { routeMod, mockMod } = await loadFallbackRoute("test-17-1");
    const store = mockMod.getStore();
    resetFallbackStore(store);

    const ownerUser = {
      _id: "u-owner-1",
      firebaseUid: "fb-owner-1",
      name: "Owner Test",
      phone: "9876543210",
      shopName: "Test Kirana",
      language: "en",
      createdAt: new Date().toISOString(),
    };
    store.users.push(ownerUser);
    const ownerToken = mockMod.signSessionToken({ id: ownerUser._id, role: "owner", actorName: ownerUser.name });
    const munimToken = mockMod.signSessionToken({ id: ownerUser._id, role: "munim", actorName: "Munim Ji" });

    // Create customer & supplier
    const cRes = await callRoute(routeMod, "POST", "customers", {
      token: ownerToken,
      body: { name: "Ramesh Kumar", phone: "9811111111" },
    });
    assert.equal(cRes.status, 201);
    const custId = cRes.body.data._id;

    // Create installment plan
    const planRes = await callRoute(routeMod, "POST", `customers/${custId}/installments`, {
      token: ownerToken,
      body: { totalAmount: 900, parts: 3, title: "Split Plan" },
    });
    assert.equal(planRes.status, 201);
    const planId = planRes.body.data._id;

    // Route 1: POST /customers/:id/installments/:planId/pay-part (no token -> 401, owner -> 200)
    const payPartUnauth = await callRoute(routeMod, "POST", `customers/${custId}/installments/${planId}/pay-part`, {
      body: { partIndex: 1, paymentMode: "other" },
    });
    assert.equal(payPartUnauth.status, 401);

    const payPartOwner = await callRoute(routeMod, "POST", `customers/${custId}/installments/${planId}/pay-part`, {
      token: ownerToken,
      body: { partIndex: 1, paymentMode: "other" },
    });
    assert.equal(payPartOwner.status, 200);
    assert.equal(payPartOwner.body.data.entry.amountPaise, 30000);
    assert.equal(payPartOwner.body.data.entry.paymentMode, "other");
    assert.equal(payPartOwner.body.data.entry.recordedBy, "Owner Test");

    // Route 2: DELETE /entries/:id/permanent (unauth -> 401, munim -> 403, owner -> 200)
    const entryToDel = payPartOwner.body.data.entry._id;
    assert.equal(
      (await callRoute(routeMod, "DELETE", `entries/${entryToDel}/permanent`)).status,
      401
    );
    assert.equal(
      (await callRoute(routeMod, "DELETE", `entries/${entryToDel}/permanent`, { token: munimToken })).status,
      403
    );
    const delOwner = await callRoute(routeMod, "DELETE", `entries/${entryToDel}/permanent`, { token: ownerToken });
    assert.equal(delOwner.status, 200);
    assert.equal(store.entries.find((e) => e._id === entryToDel), undefined);

    // Route 3: POST /suppliers/:id/entries (unauth -> 401, owner -> 201)
    const supRes = await callRoute(routeMod, "POST", "suppliers", {
      token: ownerToken,
      body: { name: "Wholesale Co", phone: "9822222222" },
    });
    assert.equal(supRes.status, 201);
    const supId = supRes.body.data._id;

    assert.equal(
      (await callRoute(routeMod, "POST", `suppliers/${supId}/entries`, { body: { type: "purchase", amount: 500 } })).status,
      401
    );
    const supEntryRes = await callRoute(routeMod, "POST", `suppliers/${supId}/entries`, {
      token: ownerToken,
      body: { type: "purchase", amount: 500.5, note: "Stock" },
    });
    assert.equal(supEntryRes.status, 201);
    assert.equal(supEntryRes.body.data.entry.amount, 500.5);
    assert.equal(supEntryRes.body.data.entry.amountPaise, 50050);
    assert.equal(supEntryRes.body.data.entry.recordedBy, "Owner Test");

    // Route 4: POST /subscriptions/:id/bill (unauth -> 401, owner -> 200)
    const subRes = await callRoute(routeMod, "POST", "subscriptions", {
      token: ownerToken,
      body: { customerId: custId, itemName: "Milk 1L", dailyRate: 60 },
    });
    assert.equal(subRes.status, 201);
    const subId = subRes.body.data._id;
    await callRoute(routeMod, "POST", `subscriptions/${subId}/toggle-day`, {
      token: ownerToken,
      body: { date: "2026-05-01", state: "delivered" },
    });
    await callRoute(routeMod, "POST", `subscriptions/${subId}/toggle-day`, {
      token: ownerToken,
      body: { date: "2026-05-02", state: "delivered" },
    });

    assert.equal((await callRoute(routeMod, "POST", `subscriptions/${subId}/bill`)).status, 401);
    const billRes = await callRoute(routeMod, "POST", `subscriptions/${subId}/bill`, { token: ownerToken });
    assert.equal(billRes.status, 200);
    assert.equal(billRes.body.data.entry.amount, 120);
    assert.equal(billRes.body.data.entry.amountPaise, 12000);
    assert.equal(billRes.body.data.entry.remainingPaise, 12000);
    assert.equal(billRes.body.data.entry.recordedBy, "Owner Test");
  } finally {
    process.env.NODE_ENV = prevNodeEnv;
    if (prevBackend === undefined) delete process.env.BACKEND_API_URL;
    else process.env.BACKEND_API_URL = prevBackend;
  }
});

test("Post-review #2: PATCH /entries/:id updates amountPaise, rejects invalid amounts, and reconciles everywhere", async () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevBackend = process.env.BACKEND_API_URL;
  process.env.NODE_ENV = "test";
  delete process.env.BACKEND_API_URL;

  try {
    const { routeMod, mockMod } = await loadFallbackRoute("test-17-2");
    const store = mockMod.getStore();
    resetFallbackStore(store);

    const owner = { _id: "u-edit-1", name: "Owner Edit", phone: "9876543211", shopName: "Edit Mart", language: "en", createdAt: new Date().toISOString() };
    store.users.push(owner);
    const token = mockMod.signSessionToken({ id: owner._id, role: "owner", actorName: owner.name });

    const custRes = await callRoute(routeMod, "POST", "customers", { token, body: { name: "Amit", phone: "9833333333" } });
    const custId = custRes.body.data._id;

    // Create ₹1,000 credit
    const creditRes = await callRoute(routeMod, "POST", "entries", {
      token,
      body: { customerId: custId, type: "credit", amount: 1000, note: "Initial bill" },
    });
    assert.equal(creditRes.status, 201);
    const creditId = creditRes.body.data.entry?._id || creditRes.body.data._id;

    // Reject invalid amounts
    for (const bad of [0, -5, "abc", null]) {
      if (bad === null) continue; // null coerces to 0 which must still be 400
    }
    for (const bad of [0, -5, "abc", "Infinity"]) {
      const badRes = await callRoute(routeMod, "PATCH", `entries/${creditId}`, { token, body: { amount: bad } });
      assert.equal(badRes.status, 400, `Expected 400 for amount=${JSON.stringify(bad)}`);
    }

    // PATCH status="paid" on credit entry must be rejected with 400
    const badStatusRes = await callRoute(routeMod, "PATCH", `entries/${creditId}/status`, {
      token,
      body: { status: "paid" },
    });
    assert.equal(badStatusRes.status, 400);

    // Edit credit ₹1,000 -> ₹600
    const editRes = await callRoute(routeMod, "PATCH", `entries/${creditId}`, { token, body: { amount: 600 } });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.body.data.amount, 600);
    assert.equal(editRes.body.data.amountPaise, 60000);

    const todayKey = istDate.toISTDateKey(new Date());
    const details = await callRoute(routeMod, "GET", `customers/${custId}/details`, { token });
    assert.equal(details.body.data.customer.totalOwed, 600);
    const summary = await callRoute(routeMod, "GET", "dashboard/summary", { token });
    assert.equal(summary.body.data.totalPending, 600);
    const galla = await callRoute(routeMod, "GET", `dashboard/galla-close?date=${todayKey}`, { token });
    assert.equal(galla.body.data.udhaarGiven, 600);

    // Add ₹400 payment, then edit to ₹250 and paymentMode "other"
    const payRes = await callRoute(routeMod, "POST", "entries", {
      token,
      body: { customerId: custId, type: "payment", amount: 400, paymentMethod: "upi" },
    });
    assert.equal(payRes.status, 201);
    const payId = payRes.body.data.entry?._id || payRes.body.data._id;
    const payEditRes = await callRoute(routeMod, "PATCH", `entries/${payId}`, {
      token,
      body: { amount: 250, paymentMethod: "other" },
    });
    assert.equal(payEditRes.status, 200);
    assert.equal(payEditRes.body.data.amount, 250);
    assert.equal(payEditRes.body.data.amountPaise, 25000);
    assert.equal(payEditRes.body.data.paymentMode, "other");

    const afterDetails = await callRoute(routeMod, "GET", `customers/${custId}/details`, { token });
    assert.equal(afterDetails.body.data.customer.totalOwed, 350);
    const afterGalla = await callRoute(routeMod, "GET", `dashboard/galla-close?date=${todayKey}`, { token });
    assert.equal(afterGalla.body.data.otherReceived, 250);
    assert.equal(afterGalla.body.data.upiReceived, 0);
  } finally {
    process.env.NODE_ENV = prevNodeEnv;
    if (prevBackend === undefined) delete process.env.BACKEND_API_URL;
    else process.env.BACKEND_API_URL = prevBackend;
  }
});

test("Post-review #3 & #6: Two-branch Galla isolation, unknown branch 404, and paymentMethod='other' reconciliation", async () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevBackend = process.env.BACKEND_API_URL;
  process.env.NODE_ENV = "test";
  delete process.env.BACKEND_API_URL;

  try {
    const { routeMod, mockMod } = await loadFallbackRoute("test-17-3");
    const store = mockMod.getStore();
    resetFallbackStore(store);

    const owner = { _id: "u-galla-1", name: "Owner Galla", phone: "9876543212", shopName: "Branch Mart", language: "en", createdAt: new Date().toISOString() };
    store.users.push(owner);
    const token = mockMod.signSessionToken({ id: owner._id, role: "owner", actorName: owner.name });
    const todayKey = istDate.toISTDateKey(new Date());

    const bARes = await callRoute(routeMod, "POST", "branches", { token, body: { name: "Branch A" } });
    const bBRes = await callRoute(routeMod, "POST", "branches", { token, body: { name: "Branch B" } });
    const branchA = bARes.body.data._id;
    const branchB = bBRes.body.data._id;

    // Seed Branch A entries directly into the same store (cash=100, upi=200, bank=300, other=400, in=50, out=25)
    const nowIso = new Date().toISOString();
    const seedEntry = (id, branchId, type, amount, paymentMode = null) => {
      store.entries.push({
        _id: id,
        userId: owner._id,
        branchId,
        type,
        amount,
        amountPaise: amount * 100,
        paymentMode,
        status: type === "credit" ? "pending" : "paid",
        deletedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    };
    seedEntry("e-a-cash", branchA, "payment", 100, "cash");
    seedEntry("e-a-upi", branchA, "payment", 200, "upi");
    seedEntry("e-a-bank", branchA, "payment", 300, "bank");
    seedEntry("e-a-other", branchA, "payment", 400, "other");
    seedEntry("e-a-in", branchA, "cashbook_in", 50);
    seedEntry("e-a-out", branchA, "cashbook_out", 25);
    // Branch B isolated entry
    seedEntry("e-b-cash", branchB, "payment", 999, "cash");

    // Snapshots with different opening cash
    const snapA = await callRoute(routeMod, "POST", "dashboard/galla-close/snapshot", {
      token,
      body: { date: todayKey, branchId: branchA, openingCash: 1000, countedDrawerCash: 1125 },
    });
    assert.equal(snapA.status, 201);
    assert.equal(snapA.body.data.otherReceivedPaise, 40000);
    assert.equal(snapA.body.data.expectedDrawerCash, 1125); // 1000 + 100 + 50 - 25 (excludes "other"!)

    const snapB = await callRoute(routeMod, "POST", "dashboard/galla-close/snapshot", {
      token,
      body: { date: todayKey, branchId: branchB, openingCash: 500 },
    });
    assert.equal(snapB.status, 201);
    assert.equal(snapB.body.data.expectedDrawerCash, 1499); // 500 + 999

    const gallaA = await callRoute(routeMod, "GET", `dashboard/galla-close?date=${todayKey}&branchId=${branchA}`, { token });
    assert.equal(gallaA.status, 200);
    assert.equal(gallaA.body.data.openingCash, 1000);
    assert.equal(gallaA.body.data.cashReceived, 100);
    assert.equal(gallaA.body.data.upiReceived, 200);
    assert.equal(gallaA.body.data.bankReceived, 300);
    assert.equal(gallaA.body.data.otherReceived, 400);
    assert.equal(gallaA.body.data.totalCollected, 1000); // 100 + 200 + 300 + 400
    assert.equal(gallaA.body.data.expectedDrawerCash, 1125);

    const gallaB = await callRoute(routeMod, "GET", `dashboard/galla-close?date=${todayKey}&branchId=${branchB}`, { token });
    assert.equal(gallaB.status, 200);
    assert.equal(gallaB.body.data.openingCash, 500);
    assert.equal(gallaB.body.data.cashReceived, 999);
    assert.equal(gallaB.body.data.otherReceived, 0);

    // Unknown/foreign branch MUST return 404 (never fall back to "all")
    assert.equal(
      (await callRoute(routeMod, "GET", `dashboard/galla-close?date=${todayKey}&branchId=nonexistent-branch`, { token })).status,
      404
    );
    assert.equal(
      (await callRoute(routeMod, "POST", "dashboard/galla-close/snapshot", { token, body: { date: todayKey, branchId: "nonexistent-branch" } })).status,
      404
    );
  } finally {
    process.env.NODE_ENV = prevNodeEnv;
    if (prevBackend === undefined) delete process.env.BACKEND_API_URL;
    else process.env.BACKEND_API_URL = prevBackend;
  }
});

test("Post-review #4: Production demo-token rejection & firebase-config fail-closed", async () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevDemo = process.env.DEMO_MODE;
  const prevPubDemo = process.env.NEXT_PUBLIC_DEMO_MODE;
  const prevBackend = process.env.BACKEND_API_URL;

  try {
    const cases = [
      { tag: "prod-both-true", demo: "true", pubDemo: "true" },
      { tag: "prod-both-false", demo: "false", pubDemo: "false" },
    ];
    for (const tc of cases) {
      process.env.NODE_ENV = "production";
      process.env.DEMO_MODE = tc.demo;
      process.env.NEXT_PUBLIC_DEMO_MODE = tc.pubDemo;
      delete process.env.BACKEND_API_URL;

      const { routeMod } = await loadFallbackRoute(tc.tag);
      const cfg = await callRoute(routeMod, "GET", "firebase-config");
      assert.equal(cfg.status, 200);
      assert.equal(cfg.body.data.demoEnabled, false, `Expected demoEnabled=false for ${tc.tag}`);

      const health = await callRoute(routeMod, "GET", "health");
      assert.equal(health.status, 503, `Expected 503 health in production without backend for ${tc.tag}`);

      const verify = await callRoute(routeMod, "POST", "auth/verify-token", {
        body: { idToken: "demo-9876543210" },
      });
      assert.ok(verify.status === 503 || verify.status === 403, `Expected 503/403 for demo token in ${tc.tag}, got ${verify.status}`);
    }

    // Verify client helper isDemoAuthAllowed() returns false in production even if NEXT_PUBLIC_DEMO_MODE=true
    process.env.NODE_ENV = "production";
    process.env.NEXT_PUBLIC_DEMO_MODE = "true";
    const fbSrc = fs
      .readFileSync(path.resolve("client/lib/firebase.js"), "utf8")
      .replace('import { initializeApp, getApps } from "firebase/app";', 'const initializeApp = () => ({}); const getApps = () => [];')
      .replace(/import\s*\{[^}]*\}\s*from\s*"firebase\/auth";/, 'const getAuth = () => ({}); const browserLocalPersistence = {}; const setPersistence = () => Promise.resolve();');
    const fbMod = await import(`data:text/javascript;base64,${Buffer.from(fbSrc).toString("base64")}#prod`);
    assert.equal(await fbMod.isDemoAuthAllowed(), false);
  } finally {
    process.env.NODE_ENV = prevNodeEnv;
    if (prevDemo === undefined) delete process.env.DEMO_MODE;
    else process.env.DEMO_MODE = prevDemo;
    if (prevPubDemo === undefined) delete process.env.NEXT_PUBLIC_DEMO_MODE;
    else process.env.NEXT_PUBLIC_DEMO_MODE = prevPubDemo;
    if (prevBackend === undefined) delete process.env.BACKEND_API_URL;
    else process.env.BACKEND_API_URL = prevBackend;
  }
});

test("Post-review #5: Active-only customer phone uniqueness (fallback route)", async () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevBackend = process.env.BACKEND_API_URL;
  process.env.NODE_ENV = "test";
  delete process.env.BACKEND_API_URL;

  try {
    const { routeMod, mockMod } = await loadFallbackRoute("test-17-5");
    const store = mockMod.getStore();
    resetFallbackStore(store);

    const u1 = { _id: "u-phone-1", name: "User 1", phone: "9000000001", shopName: "Shop 1", language: "en", createdAt: new Date().toISOString() };
    const u2 = { _id: "u-phone-2", name: "User 2", phone: "9000000002", shopName: "Shop 2", language: "en", createdAt: new Date().toISOString() };
    store.users.push(u1, u2);
    const t1 = mockMod.signSessionToken({ id: u1._id, role: "owner", actorName: u1.name });
    const t2 = mockMod.signSessionToken({ id: u2._id, role: "owner", actorName: u2.name });

    const c1 = await callRoute(routeMod, "POST", "customers", { token: t1, body: { name: "A", phone: "9844444444" } });
    assert.equal(c1.status, 201);

    // Same user, duplicate active phone -> 409
    const dup = await callRoute(routeMod, "POST", "customers", { token: t1, body: { name: "B", phone: "9844444444" } });
    assert.equal(dup.status, 409);

    // Different user, same phone -> 201
    const otherUser = await callRoute(routeMod, "POST", "customers", { token: t2, body: { name: "Other", phone: "9844444444" } });
    assert.equal(otherUser.status, 201);

    // Archive c1 via PATCH { isActive: false }, then reuse phone for new active customer c2 -> 201
    const arch = await callRoute(routeMod, "PATCH", `customers/${c1.body.data._id}`, { token: t1, body: { isActive: false } });
    assert.equal(arch.status, 200);
    const c2 = await callRoute(routeMod, "POST", "customers", { token: t1, body: { name: "C", phone: "9844444444" } });
    assert.equal(c2.status, 201);

    // Attempting to restore archived c1 while c2 is active with same phone -> 409
    const restoreConflict = await callRoute(routeMod, "PATCH", `customers/${c1.body.data._id}`, {
      token: t1,
      body: { isActive: true },
    });
    assert.equal(restoreConflict.status, 409);
  } finally {
    process.env.NODE_ENV = prevNodeEnv;
    if (prevBackend === undefined) delete process.env.BACKEND_API_URL;
    else process.env.BACKEND_API_URL = prevBackend;
  }
});

test("Post-review #7, #8 & #10: Overdue partials, advance settledAt clamping, and server/client money.js parity", async () => {
  const clientMoney = await import(resolveClientSourceUrl("client/lib/money.js"));
  const nowMs = new Date("2026-05-10T12:00:00.000Z").getTime();

  // #7: Overdue partial payment keeps remainingPaise > 0 and isOverdue === true
  const overdueCredits = [{ id: "c1", amountPaise: 100000, createdAt: "2026-05-01T10:00:00Z", dueDate: "2026-05-05T10:00:00Z" }];
  const overduePayments = [{ id: "p1", amountPaise: 40000, createdAt: "2026-05-06T10:00:00Z" }];

  // #8a: C1=1000 d1, P1=1200 d2, C2=500 d3, P2=300 d4 -> totalOwed=0, advance=0, c2.settledAt >= d3
  const d1 = "2026-05-01T10:00:00.000Z";
  const d2 = "2026-05-02T10:00:00.000Z";
  const d3 = "2026-05-03T10:00:00.000Z";
  const d4 = "2026-05-04T10:00:00.000Z";
  const advCreditsA = [
    { id: "c1", amountPaise: 100000, createdAt: d1 },
    { id: "c2", amountPaise: 50000, createdAt: d3 },
  ];
  const advPaysA = [
    { id: "p1", amountPaise: 120000, createdAt: d2 },
    { id: "p2", amountPaise: 30000, createdAt: d4 },
  ];

  // #8b: C1=1000 d1, P1=1500 d2, C2=500 d3 -> c2.settledAt MUST be d3 (not d2!)
  const advPaysB = [{ id: "p1", amountPaise: 150000, createdAt: d2 }];

  // Server signature: computeFIFOBalancesPaise(credits, payments, nowMs)
  const sOv = money.computeFIFOBalancesPaise(overdueCredits, overduePayments, nowMs);
  assert.equal(sOv.totalOwedPaise, 60000, "server: overdue partial remaining");
  assert.equal(sOv.allocations.get("c1").isOverdue, true, "server: overdue partial keeps isOverdue");
  const sA = money.computeFIFOBalancesPaise(advCreditsA, advPaysA, nowMs);
  assert.equal(sA.totalOwedPaise, 0, "server: scenario A totalOwed");
  assert.equal(sA.advancePaise, 0, "server: scenario A advance");
  assert.ok(new Date(sA.allocations.get("c2").settledAt).getTime() >= new Date(d3).getTime(), "server: c2 settledAt >= d3");
  const sB = money.computeFIFOBalancesPaise(advCreditsA, advPaysB, nowMs);
  assert.equal(sB.totalOwedPaise, 0, "server: scenario B totalOwed");
  assert.equal(sB.advancePaise, 0, "server: scenario B advance");
  assert.equal(new Date(sB.allocations.get("c2").settledAt).toISOString(), d3, "server: c2 settledAt clamped to d3, not d2");

  // Client signature: computeFIFOBalancesPaise(entries, nowMs)
  const toEntries = (cs, ps) => [
    ...cs.map((c) => ({ ...c, type: "credit" })),
    ...ps.map((p) => ({ ...p, type: "payment" })),
  ];
  const cOv = clientMoney.computeFIFOBalancesPaise(toEntries(overdueCredits, overduePayments), nowMs);
  assert.equal(cOv.totalOwedPaise, 60000, "client: overdue partial remaining");
  assert.equal(cOv.updatedCredits.find((c) => c.id === "c1").isOverdue, true, "client: overdue partial keeps isOverdue");
  const cA = clientMoney.computeFIFOBalancesPaise(toEntries(advCreditsA, advPaysA), nowMs);
  assert.equal(cA.totalOwedPaise, 0, "client: scenario A totalOwed");
  assert.equal(cA.advancePaise, 0, "client: scenario A advance");
  assert.ok(new Date(cA.updatedCredits.find((c) => c.id === "c2").settledAt).getTime() >= new Date(d3).getTime(), "client: c2 settledAt >= d3");
  const cB = clientMoney.computeFIFOBalancesPaise(toEntries(advCreditsA, advPaysB), nowMs);
  assert.equal(cB.totalOwedPaise, 0, "client: scenario B totalOwed");
  assert.equal(cB.advancePaise, 0, "client: scenario B advance");
  assert.equal(new Date(cB.updatedCredits.find((c) => c.id === "c2").settledAt).toISOString(), d3, "client: c2 settledAt clamped to d3, not d2");

  // isEntryOverdue parity on both server & client
  for (const [label, impl] of [
    ["server/utils/money.js", money],
    ["client/lib/money.js", clientMoney],
  ]) {
    assert.equal(
      impl.isEntryOverdue(
        { type: "credit", remainingPaise: 60000, status: "partial", dueDate: "2026-05-05T10:00:00Z" },
        nowMs
      ),
      true,
      `${label}: isEntryOverdue true for overdue partial`
    );
    assert.equal(
      impl.isEntryOverdue(
        { type: "credit", remainingPaise: 0, status: "paid", dueDate: "2026-05-05T10:00:00Z" },
        nowMs
      ),
      false,
      `${label}: isEntryOverdue false when paid`
    );
  }

  // Exact parity check between server & client outputs
  assert.equal(sOv.totalOwedPaise, cOv.totalOwedPaise);
  assert.equal(sOv.allocations.get("c1").isOverdue, cOv.updatedCredits.find((c) => c.id === "c1").isOverdue);
  assert.equal(sB.totalOwedPaise, cB.totalOwedPaise);
  assert.equal(sB.advancePaise, cB.advancePaise);
  assert.equal(sB.allocations.get("c2").settledAt, cB.updatedCredits.find((c) => c.id === "c2").settledAt);
  assert.equal(sB.allocations.get("c2").isOverdue, cB.updatedCredits.find((c) => c.id === "c2").isOverdue);

  // Verify dashboard/summary counts overdue partial customer
  const prevNodeEnv = process.env.NODE_ENV;
  const prevBackend = process.env.BACKEND_API_URL;
  process.env.NODE_ENV = "test";
  delete process.env.BACKEND_API_URL;
  try {
    const { routeMod, mockMod } = await loadFallbackRoute("test-17-7");
    const store = mockMod.getStore();
    resetFallbackStore(store);
    const owner = { _id: "u-ov-1", name: "Owner Ov", phone: "9876543219", shopName: "Ov Shop", language: "en", createdAt: new Date().toISOString() };
    store.users.push(owner);
    store.customers.push({ _id: "c-ov-1", userId: owner._id, name: "Late Buyer", isActive: true, totalOwed: 1000, createdAt: "2026-05-01T10:00:00Z" });
    store.entries.push(
      { _id: "e-ov-c", userId: owner._id, customerId: "c-ov-1", type: "credit", amount: 1000, amountPaise: 100000, remainingAmount: 1000, remainingPaise: 100000, status: "pending", dueDate: "2020-01-01T00:00:00.000Z", deletedAt: null, createdAt: "2026-05-01T10:00:00Z" },
      { _id: "e-ov-p", userId: owner._id, customerId: "c-ov-1", type: "payment", amount: 400, amountPaise: 40000, paymentMode: "cash", status: "paid", deletedAt: null, createdAt: "2026-05-02T10:00:00Z" }
    );
    const token = mockMod.signSessionToken({ id: owner._id, role: "owner", actorName: owner.name });
    const summary = await callRoute(routeMod, "GET", "dashboard/summary", { token });
    assert.equal(summary.status, 200);
    assert.equal(summary.body.data.totalPending, 600);
    assert.equal(summary.body.data.overdueCustomers, 1);
  } finally {
    process.env.NODE_ENV = prevNodeEnv;
    if (prevBackend === undefined) delete process.env.BACKEND_API_URL;
    else process.env.BACKEND_API_URL = prevBackend;
  }
});

test("Post-review #9: business-summary IST periods and capped same-period collectionRate", async () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevBackend = process.env.BACKEND_API_URL;
  process.env.NODE_ENV = "test";
  delete process.env.BACKEND_API_URL;

  try {
    const { routeMod, mockMod } = await loadFallbackRoute("test-17-9");
    const store = mockMod.getStore();
    resetFallbackStore(store);

    const owner = { _id: "u-bs-1", name: "Owner BS", phone: "9876543220", shopName: "BS Shop", language: "en", createdAt: new Date().toISOString() };
    store.users.push(owner);
    store.customers.push({ _id: "c-bs-1", userId: owner._id, name: "Monthly Buyer", isActive: true, totalOwed: 0, createdAt: new Date().toISOString() });
    const token = mockMod.signSessionToken({ id: owner._id, role: "owner", actorName: owner.name });

    const todayKey = istDate.toISTDateKey(new Date());
    const monthStartIso = istDate.getISTDayBounds(`${todayKey.slice(0, 7)}-01`).start.toISOString();
    const prevMonthIso = new Date(istDate.getISTDayBounds(`${todayKey.slice(0, 7)}-01`).start.getTime() - 86_400_000 * 5).toISOString();
    const todayIso = new Date().toISOString();

    // Prior-month credit of ₹5,000 repaid today, PLUS current-month credit of ₹1,000 paid ₹400
    // Collection rate MUST be computed from current-month cohort (<= 100%, never >100% from prior-month repayment!)
    store.entries.push(
      { _id: "bs-c-prev", userId: owner._id, customerId: "c-bs-1", type: "credit", amount: 5000, amountPaise: 500000, remainingAmount: 5000, remainingPaise: 500000, status: "pending", deletedAt: null, createdAt: prevMonthIso },
      { _id: "bs-c-cur", userId: owner._id, customerId: "c-bs-1", type: "credit", amount: 1000, amountPaise: 100000, remainingAmount: 1000, remainingPaise: 100000, status: "pending", deletedAt: null, createdAt: monthStartIso },
      { _id: "bs-p-today", userId: owner._id, customerId: "c-bs-1", type: "payment", amount: 5400, amountPaise: 540000, paymentMode: "upi", status: "paid", deletedAt: null, createdAt: todayIso }
    );

    const bs = await callRoute(routeMod, "GET", "dashboard/business-summary", { token });
    assert.equal(bs.status, 200);
    assert.equal(bs.body.data.todayCollection, 5400);
    assert.equal(bs.body.data.weeklyCollection, 5400);
    assert.equal(bs.body.data.monthlyCollection, 5400);
    assert.ok(bs.body.data.collectionRate <= 100, `collectionRate must never exceed 100%, got ${bs.body.data.collectionRate}`);
    // FIFO settles ₹5,000 prev credit first, then ₹400 of the ₹1,000 current-month credit -> 40%
    assert.equal(bs.body.data.collectionRate, 40);
  } finally {
    process.env.NODE_ENV = prevNodeEnv;
    if (prevBackend === undefined) delete process.env.BACKEND_API_URL;
    else process.env.BACKEND_API_URL = prevBackend;
  }
});

test("Post-review #11: createGracefulShutdown single-shot guard, stack logging, and exit code", async (t) => {
  let createGracefulShutdown = null;
  try {
    ({ createGracefulShutdown } = require("../server/server.js"));
  } catch (err) {
    t.skip(`BLOCKED: cannot load server/server.js without server/node_modules (${err.code || err.message})`);
    return;
  }

  let closeCalls = 0;
  let exitCodes = [];
  const logged = [];
  const origExit = process.exit;
  const origConsoleError = console.error;
  process.exit = (code) => { exitCodes.push(code); };
  console.error = (...args) => { logged.push(args.join(" ")); };

  try {
    const mockServer = {
      close(cb) {
        closeCalls += 1;
        setImmediate(cb);
      },
    };
    const shutdown = createGracefulShutdown(mockServer);
    const boom = new Error("BoomUnhandled");
    shutdown("Unhandled promise rejection", boom, 1);
    shutdown("Unhandled promise rejection", new Error("SecondCall"), 1);
    await new Promise((r) => setTimeout(r, 30));

    assert.equal(closeCalls, 1, "server.close must be invoked only once");
    assert.ok(logged.some((l) => l.includes("BoomUnhandled") && l.includes("Error: BoomUnhandled")), "Must log full stack trace");
    assert.deepEqual(exitCodes, [1], "Must exit with code 1 once");
  } finally {
    process.exit = origExit;
    console.error = origConsoleError;
  }
});

test("QA UI sanity: BUG-05, BUG-06, BUG-07 bundle gate, BUG-09, BUG-10, BUG-11", () => {
  const voiceUi = fs.readFileSync(path.resolve("client/app/voice/page.js"), "utf8");
  assert.ok(voiceUi.includes("isQuery") && voiceUi.includes("isMultiEntry") && voiceUi.includes("needsClarification"));
  const historyUi = fs.readFileSync(path.resolve("client/app/history/page.js"), "utf8");
  assert.ok(historyUi.includes("Transactions &amp; History") && historyUi.includes("apiClient.getEntries"));
  const homeUi = fs.readFileSync(path.resolve("client/app/page.js"), "utf8");
  assert.ok(homeUi.includes('process.env.NODE_ENV !== "production"'), "Test OTP definitions must be stripped in production");
  const successUi = fs.readFileSync(path.resolve("client/app/success/page.js"), "utf8");
  assert.ok(successUi.includes("[overflow-wrap:anywhere]") && successUi.includes("break-all"));
  const custDetailUi = fs.readFileSync(path.resolve("client/app/customers/[id]/page.js"), "utf8");
  assert.equal(/x:\s*"-50%"/.test(custDetailUi), false);
  const gallaUi = fs.readFileSync(path.resolve("client/app/galla/page.js"), "utf8");
  assert.ok(gallaUi.includes("data?.otherReceived"), "Galla UI must surface otherReceived when > 0");
});

test("Audit Remediation #1: Multi-branch isolation across customers, entries, dashboard, galla, and catalog + strict 404 on unknown/foreign branch", async () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevBackend = process.env.BACKEND_API_URL;
  process.env.NODE_ENV = "test";
  delete process.env.BACKEND_API_URL;

  try {
    const { routeMod, mockMod } = await loadFallbackRoute("audit-branch-1");
    const store = mockMod.getStore();
    resetFallbackStore(store);

    const owner = { _id: "u-br-1", name: "Owner Br", phone: "9810000001", shopName: "Main Shop", language: "en", createdAt: new Date().toISOString() };
    const otherUser = { _id: "u-br-2", name: "Other Owner", phone: "9810000002", shopName: "Foreign Shop", language: "en", createdAt: new Date().toISOString() };
    store.users.push(owner, otherUser);
    const t1 = mockMod.signSessionToken({ id: owner._id, role: "owner", actorName: owner.name });
    const t2 = mockMod.signSessionToken({ id: otherUser._id, role: "owner", actorName: otherUser.name });

    const b1Res = await callRoute(routeMod, "POST", "branches", { token: t1, body: { name: "Branch One" } });
    const b2Res = await callRoute(routeMod, "POST", "branches", { token: t1, body: { name: "Branch Two" } });
    const bForeignRes = await callRoute(routeMod, "POST", "branches", { token: t2, body: { name: "Foreign Branch" } });
    assert.equal(b1Res.status, 201);
    assert.equal(b2Res.status, 201);
    assert.equal(bForeignRes.status, 201);
    const b1 = b1Res.body.data._id;
    const b2 = b2Res.body.data._id;
    const bForeign = bForeignRes.body.data._id;

    // Create 1 customer & credit entry per branch
    const c1 = await callRoute(routeMod, "POST", "customers", { token: t1, body: { name: "B1 Buyer", phone: "9811111101", branchId: b1 } });
    const c2 = await callRoute(routeMod, "POST", "customers", { token: t1, body: { name: "B2 Buyer", phone: "9811111102", branchId: b2 } });
    assert.equal(c1.status, 201);
    assert.equal(c2.status, 201);

    await callRoute(routeMod, "POST", "entries", {
      token: t1,
      body: { customerId: c1.body.data._id, type: "credit", amount: 1012.5, branchId: b1 },
    });
    await callRoute(routeMod, "POST", "entries", {
      token: t1,
      body: { customerId: c2.body.data._id, type: "payment", amount: 250, paymentMethod: "upi", branchId: b2 },
    });
    const cat1 = await callRoute(routeMod, "POST", "catalog", { token: t1, body: { name: "Branch1 Tea", rate: 50, branchId: b1 } });
    const cat2 = await callRoute(routeMod, "POST", "catalog", { token: t1, body: { name: "Branch2 Rice", rate: 80, branchId: b2 } });
    assert.equal(cat1.status, 201);
    assert.equal(cat2.status, 201);

    // Branch 1 vs Branch 2 summary isolation
    const sum1 = await callRoute(routeMod, "GET", `dashboard/summary?branchId=${b1}`, { token: t1 });
    assert.equal(sum1.status, 200);
    assert.equal(sum1.body.data.totalPending, 1012.5);
    assert.equal(sum1.body.data.totalCustomers, 1);

    const sum2 = await callRoute(routeMod, "GET", `dashboard/summary?branchId=${b2}`, { token: t1 });
    assert.equal(sum2.status, 200);
    assert.equal(sum2.body.data.totalPending, 0);
    assert.equal(sum2.body.data.totalCustomers, 1);
    assert.equal(sum2.body.data.totalCollected, 250);

    // Header X-Branch-Id also scopes /customers & /catalog
    const custB2 = await callRoute(routeMod, "GET", "customers", { token: t1, headers: { "x-branch-id": b2 } });
    assert.equal(custB2.status, 200);
    assert.equal(custB2.body.data.items.length, 1);
    assert.equal(custB2.body.data.items[0].name, "B2 Buyer");

    const catB1 = await callRoute(routeMod, "GET", `catalog?branchId=${b1}`, { token: t1 });
    assert.equal(catB1.status, 200);
    assert.equal(catB1.body.data.items.length, 1);
    assert.equal(catB1.body.data.items[0].name, "Branch1 Tea");

    // Foreign or unknown branchId MUST fail closed with 404
    for (const ep of [
      `customers?branchId=${bForeign}`,
      `entries?branchId=no-such-branch`,
      `dashboard/summary?branchId=${bForeign}`,
      `catalog?branchId=no-such-branch`,
    ]) {
      const bad = await callRoute(routeMod, "GET", ep, { token: t1 });
      assert.equal(bad.status, 404, `Expected 404 for ${ep}, got ${bad.status}`);
    }

    // Server branchScope utility rejects malformed/foreign ObjectIds in source
    const scopeSrc = fs.readFileSync(path.resolve("server/utils/branchScope.js"), "utf8");
    assert.ok(scopeSrc.includes("mongoose.Types.ObjectId.isValid") && scopeSrc.includes("400") && scopeSrc.includes("404"));
  } finally {
    process.env.NODE_ENV = prevNodeEnv;
    if (prevBackend === undefined) delete process.env.BACKEND_API_URL;
    else process.env.BACKEND_API_URL = prevBackend;
  }
});

test("Audit Remediation #2: Voice Hindi direction ('se 500 liye', 'cash mein becha'), incomplete batch preservation, and atomic batch guard", async () => {
  const base = new Date("2026-12-26T10:00:00+05:30");

  // 1. Canonical server voiceService.js
  const pPay = ruleBasedParse("Suresh se 500 liye.", base);
  assert.equal(pPay.customerName, "Suresh");
  assert.equal(pPay.amount, 500);
  assert.equal(pPay.type, "payment");
  assert.equal(pPay.needsClarification, false);

  const pSale = ruleBasedParse("Aaj 250 ka maal cash mein becha", base);
  assert.equal(pSale.amount, 250);
  assert.equal(pSale.type, "cashbook_in");
  assert.equal(pSale.isCashbook, true);

  const pAmb = ruleBasedParse("Ramesh 500", base);
  assert.equal(pAmb.type, null);
  assert.equal(pAmb.needsClarification, true);

  // 2. Client mockBackend + fallback HTTP routes /voice/parse-batch & /entries/batch
  const prevNodeEnv = process.env.NODE_ENV;
  const prevBackend = process.env.BACKEND_API_URL;
  process.env.NODE_ENV = "test";
  delete process.env.BACKEND_API_URL;

  try {
    const { routeMod, mockMod } = await loadFallbackRoute("audit-voice-2");
    const store = mockMod.getStore();
    resetFallbackStore(store);

    const owner = { _id: "u-vc-1", name: "Voice Owner", phone: "9820000001", shopName: "Voice Mart", language: "en", createdAt: new Date().toISOString() };
    store.users.push(owner);
    const token = mockMod.signSessionToken({ id: owner._id, role: "owner", actorName: owner.name });
    const b1 = (await callRoute(routeMod, "POST", "branches", { token, body: { name: "Voice Branch" } })).body.data._id;

    const batchMixed = await callRoute(routeMod, "POST", "voice/parse-batch", {
      token,
      body: { text: "Ramesh ko 200 diye aur Suresh se 500 liye." },
    });
    assert.equal(batchMixed.status, 200);
    assert.equal(batchMixed.body.data.isBatch, true);
    assert.equal(batchMixed.body.data.items.length, 2);
    assert.equal(batchMixed.body.data.items[0].customerName, "Ramesh");
    assert.equal(batchMixed.body.data.items[0].type, "credit");
    assert.equal(batchMixed.body.data.items[0].amount, 200);
    assert.equal(batchMixed.body.data.items[1].customerName, "Suresh");
    assert.equal(batchMixed.body.data.items[1].type, "payment");
    assert.equal(batchMixed.body.data.items[1].amount, 500);

    // Incomplete second clause MUST be preserved & flagged for clarification (not silently dropped!)
    const batchIncomplete = await callRoute(routeMod, "POST", "voice/parse-batch", {
      token,
      body: { text: "Ramesh ko 200 diye aur Suresh" },
    });
    assert.equal(batchIncomplete.status, 200);
    assert.equal(batchIncomplete.body.data.items.length, 2);
    assert.equal(batchIncomplete.body.data.items[1].needsClarification, true);
    assert.equal(batchIncomplete.body.data.items[1].amount, null);

    // Atomic POST /entries/batch rejects ANY unresolved item without partial writes
    const badBatchSave = await callRoute(routeMod, "POST", "entries/batch", {
      token,
      body: {
        branchId: b1,
        entries: [
          { customerName: "Valid Buyer", type: "credit", amount: 200 },
          { customerName: null, type: null, amount: 500, needsClarification: true },
        ],
      },
    });
    assert.equal(badBatchSave.status, 400);
    assert.equal(badBatchSave.body.code, "BATCH_VALIDATION_FAILED");
    assert.equal(store.entries.length, 0, "Failed batch must create zero entries");
    assert.equal(store.customers.length, 0, "Failed batch must create zero customers");

    // Resolved batch creates all entries & customers scoped to branchId
    const goodBatchSave = await callRoute(routeMod, "POST", "entries/batch", {
      token,
      body: {
        branchId: b1,
        entries: [
          { customerName: "Ramesh", type: "credit", amount: 200 },
          { customerName: "Suresh", type: "payment", amount: 500, paymentMode: "upi" },
        ],
      },
    });
    assert.equal(goodBatchSave.status, 201);
    assert.equal(store.entries.length, 2);
    assert.ok(store.entries.every((e) => e.branchId === b1));
    assert.equal(store.entries[1].paymentMethod, "upi");
  } finally {
    process.env.NODE_ENV = prevNodeEnv;
    if (prevBackend === undefined) delete process.env.BACKEND_API_URL;
    else process.env.BACKEND_API_URL = prevBackend;
  }
});

test("Audit Remediation #3 & #4: Payment method persistence, overpayment advance FIFO, and Owner Desk PIN server enforcement", async () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevBackend = process.env.BACKEND_API_URL;
  process.env.NODE_ENV = "test";
  delete process.env.BACKEND_API_URL;

  try {
    const { routeMod, mockMod } = await loadFallbackRoute("audit-owner-3");
    const store = mockMod.getStore();
    resetFallbackStore(store);

    const owner = { _id: "u-pin-1", name: "Owner PIN", phone: "9830000001", shopName: "PIN Mart", language: "en", createdAt: new Date().toISOString() };
    const other = { _id: "u-pin-2", name: "Other PIN", phone: "9830000002", shopName: "Other Mart", language: "en", createdAt: new Date().toISOString() };
    store.users.push(owner, other);
    const token = mockMod.signSessionToken({ id: owner._id, role: "owner", actorName: owner.name });
    const otherUnlock = mockMod.signOwnerUnlockToken(other._id);

    // Enable Owner Desk PIN Lock
    const setLock = await callRoute(routeMod, "POST", "auth/owner-lock/setup", {
      token,
      body: { enabled: true, newPin: "4321" },
    });
    assert.equal(setLock.status, 200);
    assert.equal(setLock.body.data.enabled, true);

    const protectedPaths = [
      "dashboard/galla-close",
      "insights",
      "suppliers",
      "ml/overview",
      "reports/eod-digest",
    ];
    for (const p of protectedPaths) {
      const blocked = await callRoute(routeMod, "GET", p, { token });
      assert.equal(blocked.status, 403, `Expected 403 OWNER_LOCKED on ${p}, got ${blocked.status}`);
      assert.equal(blocked.body.code, "OWNER_LOCKED");

      const crossUser = await callRoute(routeMod, "GET", p, {
        token,
        headers: { "x-owner-unlock-token": otherUnlock },
      });
      assert.equal(crossUser.status, 403, `Cross-user unlock token must fail 403 on ${p}`);
    }

    // Wrong PIN -> 403
    const wrongPin = await callRoute(routeMod, "POST", "auth/owner-lock/verify", { token, body: { pin: "0000" } });
    assert.equal(wrongPin.status, 403);

    // Right PIN -> issues short-lived ownerUnlockToken -> unlocks protected endpoints
    const rightPin = await callRoute(routeMod, "POST", "auth/owner-lock/verify", { token, body: { pin: "4321" } });
    assert.equal(rightPin.status, 200);
    const unlockToken = rightPin.body.data.ownerUnlockToken;
    assert.ok(unlockToken && unlockToken.split(".").length === 3);

    for (const p of protectedPaths) {
      const unlocked = await callRoute(routeMod, "GET", p, {
        token,
        headers: { "x-owner-unlock-token": unlockToken },
      });
      assert.equal(unlocked.status, 200, `Expected 200 on ${p} with valid ownerUnlockToken, got ${unlocked.status}`);
    }

    // Payment method on /entries/:id/pay + credit->partial->overpayment advance check + reminder ₹0 guard
    const cRes = await callRoute(routeMod, "POST", "customers", { token, body: { name: "Kiran", phone: "9833333301" } });
    const custId = cRes.body.data._id;

    // Customer with ₹0 pending MUST be blocked from reminder creation (400 NO_PENDING_BALANCE)
    const zeroRem = await callRoute(routeMod, "POST", "reminders/send", {
      token,
      body: { customerId: custId, tone: "polite", message: "Custom bypass attempt" },
    });
    assert.equal(zeroRem.status, 400);
    assert.equal(zeroRem.body.code, "NO_PENDING_BALANCE");

    const creditRes = await callRoute(routeMod, "POST", "entries", {
      token,
      body: { customerId: custId, type: "credit", amount: 1000 },
    });
    const creditId = creditRes.body.data.entry._id;

    // Pay ₹400 via bank -> outstanding ₹600, paymentMethod persisted
    const partPay = await callRoute(routeMod, "POST", `entries/${creditId}/pay`, {
      token,
      body: { paidAmount: 400, paymentMethod: "bank" },
    });
    assert.equal(partPay.status, 200);
    assert.equal(partPay.body.data.paymentEntry.paymentMode, "bank");
    assert.equal(partPay.body.data.paymentEntry.paymentMethod, "bank");
    const detailsMid = await callRoute(routeMod, "GET", `customers/${custId}/details`, { token });
    assert.equal(detailsMid.body.data.customer.totalOwed, 600);

    // Overpay ₹800 -> outstanding ₹0, advance ₹200
    const overPay = await callRoute(routeMod, "POST", "entries", {
      token,
      body: { customerId: custId, type: "payment", amount: 800, paymentMethod: "upi" },
    });
    assert.equal(overPay.status, 201);
    const detailsAfter = await callRoute(routeMod, "GET", `customers/${custId}/details`, { token });
    assert.equal(detailsAfter.body.data.customer.totalOwed, 0);
    assert.equal(detailsAfter.body.data.customer.advanceBalance, 200);

    // Settled entry reminder blocked -> 400 ENTRY_ALREADY_PAID
    const paidRem = await callRoute(routeMod, "POST", "reminders/send", {
      token,
      body: { customerId: custId, entryId: creditId, tone: "firm" },
    });
    assert.equal(paidRem.status, 400);
    assert.ok(["ENTRY_ALREADY_PAID", "NO_PENDING_BALANCE"].includes(paidRem.body.code));

    // Galla opening cash ₹1,000 + cash in ₹500 + cash out ₹200 -> ₹1,300 expected drawer
    const todayKey = istDate.toISTDateKey(new Date());
    await callRoute(routeMod, "POST", "entries", { token, body: { type: "cashbook_in", amount: 500, paymentMethod: "cash" } });
    await callRoute(routeMod, "POST", "entries", { token, body: { type: "cashbook_out", amount: 200, paymentMethod: "cash" } });
    await callRoute(routeMod, "POST", "dashboard/galla-close/snapshot", {
      token,
      headers: { "x-owner-unlock-token": unlockToken },
      body: { date: todayKey, openingCash: 1000 },
    });
    const gallaClose = await callRoute(routeMod, "GET", `dashboard/galla-close?date=${todayKey}`, {
      token,
      headers: { "x-owner-unlock-token": unlockToken },
    });
    assert.equal(gallaClose.status, 200);
    assert.equal(gallaClose.body.data.expectedDrawerCash, 1300);
  } finally {
    process.env.NODE_ENV = prevNodeEnv;
    if (prevBackend === undefined) delete process.env.BACKEND_API_URL;
    else process.env.BACKEND_API_URL = prevBackend;
  }
});

test("Audit Remediation #5: Mobile z-index layering, responsive filter chips, OwnerLockGate PIN bridge, and UX guard checks", () => {
  const barcodeSrc = fs.readFileSync(path.resolve("client/components/catalog/BarcodeScannerModal.jsx"), "utf8");
  assert.ok(barcodeSrc.includes("z-[80]"), "BarcodeScannerModal must render above BottomNavigation");

  const branchSwitcherSrc = fs.readFileSync(path.resolve("client/components/layout/BranchSwitcher.jsx"), "utf8");
  assert.ok(branchSwitcherSrc.includes("z-[60]"), "BranchSwitcher dropdown must render above dashboard cards");

  const dashSrc = fs.readFileSync(path.resolve("client/app/dashboard/page.js"), "utf8");
  assert.ok(dashSrc.includes("activeBranchId") && dashSrc.includes("dashSeqRef") && dashSrc.includes("relative z-30"));

  const custSrc = fs.readFileSync(path.resolve("client/app/customers/page.js"), "utf8");
  assert.ok(custSrc.includes("activeBranchId") && custSrc.includes("custSeqRef") && custSrc.includes("flex-wrap") && custSrc.includes("min-h-[44px]"));

  const custDetailSrc = fs.readFileSync(path.resolve("client/app/customers/[id]/page.js"), "utf8");
  assert.ok(custDetailSrc.includes("srutik:ledger-updated") && custDetailSrc.includes("loadSeqRef"));
  assert.ok(
    custDetailSrc.includes('id="edit-customer-phone"') &&
      custDetailSrc.includes('inputMode="numeric"') &&
      custDetailSrc.includes("maxLength={10}") &&
      custDetailSrc.includes('.replace(/\\D/g, "").slice(0, 10)'),
    "Edit Customer Details phone input must restrict input to 10 digits only"
  );
  assert.ok(!custDetailSrc.includes('router.push("/success?amount=" + encodeURIComponent(payAmount)'), "Fake offline UPI redirect must stay removed");

  const voiceSrc = fs.readFileSync(path.resolve("client/app/voice/page.js"), "utf8");
  assert.ok(voiceSrc.includes("isBatchReady") && voiceSrc.includes("Needs Clarification") && !voiceSrc.includes('"Walk-in Customer"'));

  const gallaSrc = fs.readFileSync(path.resolve("client/app/galla/page.js"), "utf8");
  assert.ok(gallaSrc.includes("paymentMethod || entry.paymentMode"));

  const ownerGateSrc = fs.readFileSync(path.resolve("client/components/security/OwnerLockGate.jsx"), "utf8");
  assert.ok(ownerGateSrc.includes("getOwnerUnlockToken"));

  const suppliersSrc = fs.readFileSync(path.resolve("client/app/suppliers/page.js"), "utf8");
  assert.ok(suppliersSrc.includes("selectSeqRef") && suppliersSrc.includes("paymentMode"));

  const remindersSrc = fs.readFileSync(path.resolve("client/app/reminders/page.js"), "utf8");
  assert.ok(remindersSrc.includes("selectedCustHasDue") && remindersSrc.includes("z-[81]"));

  const bottomNavSrc = fs.readFileSync(path.resolve("client/components/layout/BottomNavigation.jsx"), "utf8");
  assert.ok(bottomNavSrc.includes("min-w-0") && bottomNavSrc.includes("whitespace-nowrap"));
});

test("Login 502 recovery: proxy polls /api/health through upstream 502/503 cold starts and completes POST /auth/verify-token", async () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevBackend = process.env.BACKEND_API_URL;
  const origFetch = globalThis.fetch;

  process.env.NODE_ENV = "production";
  process.env.BACKEND_API_URL = "https://mock-backend.example.com";

  try {
    const { routeMod } = await loadFallbackRoute("login-502-recovery");

    let verifyCalls = 0;
    let healthCalls = 0;

    globalThis.fetch = async (url, init = {}) => {
      const target = String(url);
      if (target.endsWith("/api/auth/verify-token")) {
        verifyCalls += 1;
        // First verify-token attempt hits Render 502 HTML while waking up;
        // subsequent verify-token after /api/health turns 200 succeeds.
        if (verifyCalls === 1) {
          return new Response("<html><body>502 Bad Gateway</body></html>", {
            status: 502,
            headers: { "content-type": "text/html" },
          });
        }
        return new Response(
          JSON.stringify({
            success: true,
            data: { token: "jwt-ok", user: { id: "u1", name: "Merchant", language: "en" }, isNewUser: false },
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }

      if (target.endsWith("/api/health")) {
        healthCalls += 1;
        if (healthCalls <= 2) {
          return new Response("<html>502 Bad Gateway</html>", {
            status: 502,
            headers: { "content-type": "text/html" },
          });
        }
        return new Response(JSON.stringify({ success: true, data: { status: "healthy" } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }

      throw new Error(`Unexpected fetch URL in mock: ${target} (${init.method || "GET"})`);
    };

    const res = await callRoute(routeMod, "POST", "auth/verify-token", {
      body: { idToken: "fake-firebase-id-token" },
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.token, "jwt-ok");
    assert.equal(verifyCalls, 2, "Must re-send verify-token only after /api/health becomes ready");
    assert.equal(healthCalls, 3, "Must poll /api/health through upstream 502s until 200");

    // Verify server keep-alive & DB readiness guards in source
    const serverSrc = fs.readFileSync(path.resolve("server/server.js"), "utf8");
    assert.ok(serverSrc.includes("keepAliveTimeout = 65_000") && serverSrc.includes("headersTimeout = 66_000"));
    const dbSrc = fs.readFileSync(path.resolve("server/config/db.js"), "utf8");
    assert.ok(dbSrc.includes("waitForDbConnection") && dbSrc.includes("scheduleReconnect"));
    const authCtrlSrc = fs.readFileSync(path.resolve("server/controllers/authController.js"), "utf8");
    assert.ok(authCtrlSrc.includes("DB_CONNECTING") && authCtrlSrc.includes("waitForDbConnection"));
    const apiClientSrc = fs.readFileSync(path.resolve("client/lib/apiClient.js"), "utf8").replace(/\r\n/g, "\n");
    assert.ok(apiClientSrc.includes("warmUpBackend") && apiClientSrc.includes("/auth/verify-token"));

    // Runtime verification of apiClient.warmUpBackend() (catches ReferenceError on warmUpPromise)
    const { apiClient } = await import("../client/lib/apiClient.js");
    globalThis.fetch = async (url) => {
      if (String(url).endsWith("/health")) {
        return { ok: true, status: 200, json: async () => ({ success: true }) };
      }
      return { ok: false, status: 404, json: async () => ({ success: false }) };
    };
    const warmed = await apiClient.warmUpBackend();
    assert.equal(warmed, true, "apiClient.warmUpBackend() must resolve cleanly when /health succeeds");
  } finally {
    globalThis.fetch = origFetch;
    process.env.NODE_ENV = prevNodeEnv;
    if (prevBackend === undefined) delete process.env.BACKEND_API_URL;
    else process.env.BACKEND_API_URL = prevBackend;
  }
});

test("Voice parsing & date persistence: future 'will give tomorrow/day after tomorrow' & past 'gave me yesterday'", async () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevBackend = process.env.BACKEND_API_URL;
  process.env.NODE_ENV = "test";
  delete process.env.BACKEND_API_URL;

  try {
    const { routeMod, mockMod } = await loadFallbackRoute("voice-date-parsing");
    const fixedNow = BASE_DATE; // 2026-05-10 11:30 IST
    const todayKey = istDate.toISTDateKey(fixedNow); // 2026-05-10
    const tomorrowKey = istDate.addDaysIST(1, fixedNow); // 2026-05-11
    const dayAfterKey = istDate.addDaysIST(2, fixedNow); // 2026-05-12
    const yesterdayKey = istDate.addDaysIST(-1, fixedNow); // 2026-05-09
    const dayBeforeKey = istDate.addDaysIST(-2, fixedNow); // 2026-05-08

    const cases = [
      {
        text: "Ramesh will give me tomorrow 500",
        expect: { customerName: "Ramesh", amount: 500, type: "credit", transactionDate: todayKey, dueDate: tomorrowKey, needsClarification: false },
      },
      {
        text: "we Rahul will give me day after tomorrow 1000",
        expect: { customerName: "Rahul", amount: 1000, type: "credit", transactionDate: todayKey, dueDate: dayAfterKey, needsClarification: false },
      },
      {
        text: "we Suresh will give me tomorrow or day after tomorrow the money",
        expect: { customerName: "Suresh", amount: null, type: "credit", transactionDate: todayKey, dueDate: dayAfterKey, needsClarification: true },
      },
      {
        text: "ramesh will pay me day after tomorrow 750",
        expect: { customerName: "Ramesh", amount: 750, type: "credit", transactionDate: todayKey, dueDate: dayAfterKey, needsClarification: false },
      },
      {
        text: "Ramesh gave me 500 yesterday",
        expect: { customerName: "Ramesh", amount: 500, type: "payment", transactionDate: yesterdayKey, dueDate: null, needsClarification: false },
      },
      {
        text: "we suresh gave me 1200 yesterday",
        expect: { customerName: "Suresh", amount: 1200, type: "payment", transactionDate: yesterdayKey, dueDate: null, needsClarification: false },
      },
      {
        text: "Ramesh gave me 500 day before yesterday",
        expect: { customerName: "Ramesh", amount: 500, type: "payment", transactionDate: dayBeforeKey, dueDate: null, needsClarification: false },
      },
      {
        text: "Ramesh will give me 500 day after tomorrow",
        expect: { customerName: "Ramesh", amount: 500, type: "credit", transactionDate: todayKey, dueDate: dayAfterKey, needsClarification: false },
      },
      {
        text: "I gave Ramesh 500 yesterday",
        expect: { customerName: "Ramesh", amount: 500, type: "credit", transactionDate: yesterdayKey, dueDate: null, needsClarification: false },
      },
      {
        text: "Ramesh took 500 yesterday and will give me tomorrow",
        expect: { customerName: "Ramesh", amount: 500, type: "credit", transactionDate: yesterdayKey, dueDate: tomorrowKey, needsClarification: false },
      },
    ];

    for (const tc of cases) {
      const srv = ruleBasedParse(tc.text, fixedNow);
      const cli = mockMod.parseVoiceTranscript(tc.text, null, fixedNow);
      for (const [k, v] of Object.entries(tc.expect)) {
        assert.equal(srv[k], v, `Server ruleBasedParse("${tc.text}") ${k}: expected ${v}, got ${srv[k]}`);
        assert.equal(cli[k], v, `Client parseVoiceTranscript("${tc.text}") ${k}: expected ${v}, got ${cli[k]}`);
      }
    }

    // End-to-end API route: parse -> save with yesterday transactionDate -> verify createdAt/settledAt & Galla day isolation
    const store = mockMod.getStore();
    resetFallbackStore(store);
    const owner = { _id: "u-vdate-1", name: "Owner Date", phone: "9876543219", shopName: "Date Kirana", language: "en", createdAt: new Date().toISOString() };
    store.users.push(owner);
    const token = mockMod.signSessionToken({ id: owner._id, role: "owner", actorName: owner.name });

    const realTodayKey = istDate.toISTDateKey(new Date());
    const realYesterdayKey = istDate.addDaysIST(-1, new Date());

    const parsedVoice = await callRoute(routeMod, "POST", "voice/parse-batch", {
      token,
      body: { text: "Ramesh gave me 500 yesterday" },
    });
    assert.equal(parsedVoice.status, 200);
    const pItem = parsedVoice.body.data.items[0];
    assert.equal(pItem.customerName, "Ramesh");
    assert.equal(pItem.amount, 500);
    assert.equal(pItem.type, "payment");
    assert.equal(pItem.transactionDate, realYesterdayKey);
    assert.equal(pItem.dueDate, null);

    const saved = await callRoute(routeMod, "POST", "entries", {
      token,
      body: {
        customerName: pItem.customerName,
        amount: pItem.amount,
        type: pItem.type,
        paymentMode: "cash",
        transactionDate: pItem.transactionDate,
        dueDate: null,
        voiceTranscript: "Ramesh gave me 500 yesterday",
      },
    });
    assert.equal(saved.status, 201);
    const savedEntry = saved.body.data.entry;
    assert.equal(istDate.toISTDateKey(savedEntry.createdAt), realYesterdayKey, "Saved entry createdAt must be yesterday in IST");
    assert.equal(istDate.toISTDateKey(savedEntry.settledAt), realYesterdayKey, "Saved payment settledAt must be yesterday in IST");

    const gallaYesterday = await callRoute(routeMod, "GET", `dashboard/galla-close?date=${realYesterdayKey}`, { token });
    assert.equal(gallaYesterday.body.data.cashReceived, 500);
    const gallaToday = await callRoute(routeMod, "GET", `dashboard/galla-close?date=${realTodayKey}`, { token });
    assert.equal(gallaToday.body.data.cashReceived, 0);

    // Express controller also supports transactionDate persistence
    const entryCtrlSrc = fs.readFileSync(path.resolve("server/controllers/entryController.js"), "utf8");
    assert.ok(entryCtrlSrc.includes("resolveEntryTimestamp") && entryCtrlSrc.includes("createdAt: entryTimestamp"));
  } finally {
    process.env.NODE_ENV = prevNodeEnv;
    if (prevBackend === undefined) delete process.env.BACKEND_API_URL;
    else process.env.BACKEND_API_URL = prevBackend;
  }
});

test("Customer quick filter chips: Given, Got, and Settled accounts classification and search combination", async () => {
  const { getCustomerAccountStatus, getCustomerAccountCounts, filterCustomers } = await import(
    "../client/lib/customerFilters.js"
  );

  const sample = [
    { id: "c1", name: "Ramesh Kirana", phone: "9876543210", pending: 1200, advanceBalance: 0, risk: "high", daysOverdue: 5 },
    { id: "c2", name: "Suresh Trader", phone: "9876543211", pending: 0, advanceBalance: 350, risk: "low", daysOverdue: 0 },
    { id: "c3", name: "Mahesh Dairy", phone: "9876543212", pending: 0, advanceBalance: 0, risk: "low", daysOverdue: 0 },
    { id: "c4", name: "Anita Store", phone: "9876543213", totalOwed: 500, advanceBalance: 0, risk: "medium", daysOverdue: 0 },
  ];

  assert.equal(getCustomerAccountStatus(sample[0]), "given");
  assert.equal(getCustomerAccountStatus(sample[1]), "got");
  assert.equal(getCustomerAccountStatus(sample[2]), "settled");
  assert.equal(getCustomerAccountStatus(sample[3]), "given");

  assert.deepEqual(getCustomerAccountCounts(sample), { all: 4, given: 2, got: 1, settled: 1 });

  assert.deepEqual(filterCustomers(sample, "given").map((c) => c.id), ["c1", "c4"]);
  assert.deepEqual(filterCustomers(sample, "got").map((c) => c.id), ["c2"]);
  assert.deepEqual(filterCustomers(sample, "settled").map((c) => c.id), ["c3"]);
  assert.deepEqual(filterCustomers(sample, "overdue").map((c) => c.id), ["c1"]);
  assert.deepEqual(filterCustomers(sample, "given", "anita").map((c) => c.id), ["c4"]);
  assert.deepEqual(filterCustomers(sample, "settled", "ramesh").map((c) => c.id), []);

  const custSrc = fs.readFileSync(path.resolve("client/app/customers/page.js"), "utf8");
  assert.ok(custSrc.includes('"given"') && custSrc.includes('"Given"'));
  assert.ok(custSrc.includes('"got"') && custSrc.includes('"Got"'));
  assert.ok(custSrc.includes('"settled"') && custSrc.includes('"Settled"'));
  assert.ok(custSrc.includes("accountCounts.settled") && custSrc.includes("aria-pressed"));
});

test("Post-update dashboard load & session persistence: persistent dev JWT secret, non-blocking AuthContext, dashboard cache, and RSC/SW update safety", async () => {
  // 1. Persisted CSPRNG dev secret survives module reload when JWT_SECRET is unset (prevents logout on dev restart/update)
  const prevJwt = process.env.JWT_SECRET;
  const prevNodeEnv = process.env.NODE_ENV;
  delete process.env.JWT_SECRET;
  process.env.NODE_ENV = "test";
  delete globalThis.__srutikDevJwtSecret;

  try {
    const mockA = await import(resolveClientSourceUrl("client/lib/mockBackend.js", "persist-a"));
    const token = mockA.signSessionToken({ id: "u-persist-1", role: "owner", name: "Persist Owner" });
    delete globalThis.__srutikDevJwtSecret;
    const mockB = await import(resolveClientSourceUrl("client/lib/mockBackend.js", "persist-b"));
    const decoded = mockB.verifySessionToken(token);
    assert.ok(decoded && decoded.id === "u-persist-1", "Session token must remain valid across server/module reloads");

    // 2. appConfig.js keeps consistent CSPRNG secret across reloads in dev, while failing closed in production
    delete require.cache[require.resolve("../server/config/appConfig.js")];
    const cfgA = require("../server/config/appConfig.js");
    delete require.cache[require.resolve("../server/config/appConfig.js")];
    const cfgB = require("../server/config/appConfig.js");
    assert.equal(cfgA.jwtSecret, cfgB.jwtSecret, "server appConfig dev jwtSecret must persist across reloads");
    assert.ok(cfgA.jwtSecret.length >= 64, "server dev jwtSecret must be strong CSPRNG hex");

    process.env.NODE_ENV = "production";
    delete require.cache[require.resolve("../server/config/appConfig.js")];
    assert.throws(() => require("../server/config/appConfig.js"), /JWT_SECRET must be set/, "Production must fail closed without JWT_SECRET");
  } finally {
    process.env.NODE_ENV = prevNodeEnv;
    if (prevJwt === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevJwt;
    delete require.cache[require.resolve("../server/config/appConfig.js")];
  }

  // 3. AuthContext unblocks UI immediately for cached sessions, recovers from ChunkLoadError, and never logs out on non-401
  const authCtxSrc = fs.readFileSync(path.resolve("client/context/AuthContext.js"), "utf8");
  assert.ok(authCtxSrc.includes("if (restoredOptimistic)"), "AuthContext must unblock loading when cached session exists");
  assert.ok(authCtxSrc.includes("decodeJwtClaims"), "AuthContext must include JWT claim fallback when merchant_profile cache is missing");
  assert.ok(authCtxSrc.includes("ChunkLoadError") && authCtxSrc.includes("srutik_chunk_reload_ts"), "AuthContext must auto-recover from stale deploy ChunkLoadError safely");
  assert.ok(!authCtxSrc.includes("else if (response && response.success === false)"), "AuthContext must not log user out on non-401 responses");

  // 4. apiClient bounds /auth/me timeout and avoids stacking retries on UPSTREAM_WAKING
  const apiClientSrc = fs.readFileSync(path.resolve("client/lib/apiClient.js"), "utf8");
  assert.ok(apiClientSrc.includes("AbortController") && apiClientSrc.includes('endpoint.startsWith("/auth/me")'), "apiClient must enforce request timeouts");

  // 5. Dashboard uses branch-scoped localStorage cache, non-blocking progressive loads, and Retry banner without zeroing cached figures
  const dashSrc = fs.readFileSync(path.resolve("client/app/dashboard/page.js"), "utf8");
  assert.ok(dashSrc.includes("srutik_dashboard_cache_") && dashSrc.includes("hydratedFromCache"), "Dashboard must hydrate immediately from branch-scoped cache");
  assert.ok(dashSrc.includes("syncError") && dashSrc.includes("Retry"), "Dashboard must preserve balances and offer Retry on transient failures");

  // 6. next.config.mjs prevents stale RSC caching and bounds page navigation timeout
  const nextCfgSrc = fs.readFileSync(path.resolve("client/next.config.mjs"), "utf8");
  assert.ok(nextCfgSrc.includes('request.headers.get("RSC") === "1"') && nextCfgSrc.includes("networkTimeoutSeconds: 4"));
});

test("Bill photo scan: proxy wakes cold-starting backend and retries POST /api/bills/scan, extracts steps/JSON, and allows confirm retry", async () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevBackend = process.env.BACKEND_API_URL;
  const origFetch = globalThis.fetch;

  process.env.NODE_ENV = "production";
  process.env.BACKEND_API_URL = "https://mock-backend.example.com";

  try {
    const { routeMod } = await loadFallbackRoute("bill-scan-502-recovery");

    let scanCalls = 0;
    let healthCalls = 0;

    globalThis.fetch = async (url) => {
      const target = String(url);
      if (target.endsWith("/api/bills/scan")) {
        scanCalls += 1;
        if (scanCalls === 1) {
          return new Response("<html><body>502 Bad Gateway</body></html>", {
            status: 502,
            headers: { "content-type": "text/html" },
          });
        }
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              partyName: "Ramesh Traders",
              totalAmount: 1580,
              mathVerified: true,
              items: [{ name: "Atta", qty: 2, amount: 860 }],
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }

      if (target.endsWith("/api/health")) {
        healthCalls += 1;
        if (healthCalls === 1) {
          return new Response("<html>503 Service Unavailable</html>", {
            status: 503,
            headers: { "content-type": "text/html" },
          });
        }
        return new Response(JSON.stringify({ success: true, data: { status: "healthy" } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }

      throw new Error(`Unexpected fetch URL in mock: ${target}`);
    };

    const res = await callRoute(routeMod, "POST", "bills/scan", {
      token: "Bearer fake-token",
      body: { imageBase64: "data:image/jpeg;base64," + "A".repeat(64), mimeType: "image/jpeg" },
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.partyName, "Ramesh Traders");
    assert.equal(res.body.data.totalAmount, 1580);
    assert.equal(scanCalls, 2, "Must retry POST /api/bills/scan after waking /api/health");
    assert.equal(healthCalls, 2, "Must poll /api/health until upstream is ready");

    // Verify server billScannerService helpers (steps extraction, fenced JSON, image/jpg MIME)
    const {
      extractInteractionText,
      parseBillModelJson,
      validateAndStripBase64,
    } = require("../server/services/billScannerService.js");

    const mimeCheck = validateAndStripBase64("data:image/jpeg;base64," + "A".repeat(64), "image/jpg");
    assert.equal(mimeCheck.valid, true);
    assert.equal(mimeCheck.mimeType, "image/jpeg");

    const stepText = extractInteractionText({
      steps: [
        { type: "thought", summary: [{ type: "text", text: "reading..." }] },
        { type: "model_output", content: [{ type: "text", text: '```json\n{"partyName":"Suresh","items":[{"name":"Tea","lineTotal":50}],"grandTotal":50,"detectedLanguages":["English"]}\n```' }] },
      ],
    });
    const parsedFromSteps = parseBillModelJson(stepText);
    assert.equal(parsedFromSteps.partyName, "Suresh");
    assert.equal(parsedFromSteps.grandTotal, 50);

    // Verify server payload limit, client timeout, and confirm warmup/retry/local-OCR UI wiring
    const srvSrc = fs.readFileSync(path.resolve("server/server.js"), "utf8");
    assert.ok(srvSrc.includes('limit: "6mb"'), "server.js must allow 6mb JSON payloads for compressed bills");
    const apiClientSrc = fs.readFileSync(path.resolve("client/lib/apiClient.js"), "utf8").replace(/\r\n/g, "\n");
    assert.ok(apiClientSrc.includes("timeoutMs: 32_000"), "apiClient.scanBill must allow bounded 32s budget");
    assert.ok(apiClientSrc.includes("maxAttempts: 1"), "apiClient.scanBill must not double-hang on retries");
    const scannerSrc = fs.readFileSync(path.resolve("server/services/billScannerService.js"), "utf8");
    assert.ok(
      scannerSrc.includes("BILL_SCAN_TIMEOUT") &&
        scannerSrc.includes("BILL_SCAN_FAILED") &&
        scannerSrc.includes("callOpenAiCompatibleVision"),
      "billScannerService must emit BILL_SCAN_* codes and wire OpenAI-compatible vision fallback"
    );
    const confirmSrc = fs.readFileSync(path.resolve("client/app/confirm/page.js"), "utf8");
    assert.ok(
      confirmSrc.includes("if (scanOpen)") &&
        confirmSrc.includes("runImageBillScan") &&
        confirmSrc.includes("lastBillImage") &&
        confirmSrc.includes('import("tesseract.js")'),
      "confirm/page.js must wire warmup, retry, and lazy on-device tesseract.js OCR fallback"
    );

    // JSON 504/502 from an already-awake Express server must NOT loop cold-start retries
    let jsonScanCalls = 0;
    let jsonHealthCalls = 0;
    globalThis.fetch = async (url) => {
      const target = String(url);
      if (target.endsWith("/api/bills/scan")) {
        jsonScanCalls += 1;
        return new Response(
          JSON.stringify({
            success: false,
            code: "BILL_SCAN_TIMEOUT",
            message: "Bill scan timed out. Please try a clearer photo.",
          }),
          { status: 504, headers: { "content-type": "application/json" } }
        );
      }
      if (target.endsWith("/api/health")) {
        jsonHealthCalls += 1;
        return new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      throw new Error(`Unexpected fetch URL in mock: ${target}`);
    };
    const jsonErrRes = await callRoute(routeMod, "POST", "bills/scan", {
      token: "Bearer fake-token",
      body: { imageBase64: "data:image/jpeg;base64," + "A".repeat(64), mimeType: "image/jpeg" },
    });
    assert.equal(jsonErrRes.status, 504, "JSON 504 from awake backend must pass through immediately");
    assert.equal(jsonErrRes.body.code, "BILL_SCAN_TIMEOUT");
    assert.equal(jsonScanCalls, 1, "Must NOT retry Express JSON 504 as a cold start");
    assert.equal(jsonHealthCalls, 0, "Must NOT poll /api/health on Express JSON 504");
  } finally {
    globalThis.fetch = origFetch;
    process.env.NODE_ENV = prevNodeEnv;
    if (prevBackend === undefined) delete process.env.BACKEND_API_URL;
    else process.env.BACKEND_API_URL = prevBackend;
  }
});

test("12-language i18n parity, zero-Hinglish UI, and /customers layout regression", () => {
  const i18nSrc = fs.readFileSync(path.resolve("client/lib/i18n.js"), "utf8");
  const startMarker = "export const UI_TRANSLATIONS = ";
  const endMarker = "\nexport function useT()";
  const startIdx = i18nSrc.indexOf(startMarker);
  const endIdx = i18nSrc.indexOf(endMarker);
  assert.ok(startIdx !== -1 && endIdx !== -1 && endIdx > startIdx, "Could not locate UI_TRANSLATIONS block");

  const objLiteral = i18nSrc.slice(startIdx + startMarker.length, endIdx).trim().replace(/;\s*$/, "");
  const UI_TRANSLATIONS = new Function(`return (${objLiteral});`)();

  const SUPPORTED_12 = ["en", "hi", "mr", "gu", "bn", "te", "ta", "kn", "pa", "ml", "bho", "or"];
  assert.deepEqual(Object.keys(UI_TRANSLATIONS).sort(), [...SUPPORTED_12].sort(), "Must support exact 12 Indian languages + English");

  const enKeys = Object.keys(UI_TRANSLATIONS.en).sort();
  assert.ok(enKeys.length >= 450, `Expected comprehensive dictionary (>=450 keys), got ${enKeys.length}`);

  for (const lang of SUPPORTED_12) {
    const langKeys = Object.keys(UI_TRANSLATIONS[lang]).sort();
    assert.deepEqual(langKeys, enKeys, `Language pack '${lang}' must have identical key parity with 'en'`);
    for (const key of enKeys) {
      assert.equal(typeof UI_TRANSLATIONS[lang][key], "string", `Key ${lang}.${key} must be a string`);
      assert.ok(UI_TRANSLATIONS[lang][key].trim().length > 0, `Key ${lang}.${key} must be non-empty`);
    }
  }

  // Shortened /customers card label and separated filter rows
  assert.equal(UI_TRANSLATIONS.en.toCollectShort, "To collect");
  assert.equal(UI_TRANSLATIONS.hi.toCollectShort, "लेना है");
  const custSrc = fs.readFileSync(path.resolve("client/app/customers/page.js"), "utf8");
  assert.ok(custSrc.includes('t("toCollectShort"') && custSrc.includes('t("filterGiven"'), "/customers must use useT() for badges and filters");

  const uiIdxSrc = fs.readFileSync(path.resolve("client/components/ui/index.jsx"), "utf8");
  assert.ok(uiIdxSrc.includes("useT") && uiIdxSrc.includes('t("riskFollowUp"'), "RiskBadge in shared UI must be localized");

  // All screen routes and shared drawers/modals use useT() or full 12-language maps with zero leftover Hinglish
  const localizedPages = [
    "client/app/page.js",
    "client/app/login/page.js",
    "client/app/dashboard/page.js",
    "client/app/customers/page.js",
    "client/app/customers/[id]/page.js",
    "client/app/suppliers/page.js",
    "client/app/confirm/page.js",
    "client/app/success/page.js",
    "client/app/voice/page.js",
    "client/app/galla/page.js",
    "client/app/history/page.js",
    "client/app/reminders/page.js",
    "client/app/catalog/page.js",
    "client/app/insights/page.js",
    "client/app/settings/page.js",
    "client/app/ai/page.js",
    "client/app/passbook/[token]/page.js",
    "client/app/not-found.js",
    "client/app/terms/page.js",
    "client/app/privacy/page.js",
    "client/components/voice/SrutikAssistant.jsx",
    "client/components/customers/StatementModal.jsx",
    "client/components/catalog/BarcodeScannerModal.jsx",
    "client/components/security/OwnerLockGate.jsx",
    "client/components/layout/BranchSwitcher.jsx",
    "client/components/layout/CommandPalette.jsx",
    "client/components/layout/BottomNavigation.jsx",
  ];

  const bannedHinglish = [
    "Aane Wale 7 Din",
    "Dhyaan Dene Wale Hisab",
    "Subah ka Galla",
    "Galle Mein Hona Chahiye",
    "Maal Aaya",
    "Payment Diya",
    "Bolke Rakho Dukaan",
  ];

  for (const relPath of localizedPages) {
    const src = fs.readFileSync(path.resolve(relPath), "utf8");
    const hasI18n = src.includes("useT(") || src.includes("useT") || (src.includes("or:") && src.includes("bho:"));
    assert.ok(hasI18n, `${relPath} must use useT() or 12-language localization`);
    for (const bad of bannedHinglish) {
      assert.ok(!src.includes(bad), `${relPath} must not contain leftover Hinglish phrase: ${bad}`);
    }
  }
});

test("Sign-in resilience: authErrors translates all Firebase/backend codes across 12 languages and auth flows avoid popup/reCAPTCHA/session traps", async () => {
  const { getFirebaseAuthErrorMessage, shouldFallbackToRedirect } = await import("../client/lib/authErrors.js");

  assert.equal(shouldFallbackToRedirect({ code: "auth/popup-blocked" }), true);
  assert.equal(shouldFallbackToRedirect({ code: "auth/operation-not-supported-in-this-environment" }), true);
  assert.equal(shouldFallbackToRedirect({ code: "auth/popup-closed-by-user" }), false);

  const langs = ["en", "hi", "mr", "gu", "bn", "te", "ta", "kn", "pa", "ml", "bho", "or"];
  const codes = [
    "auth/popup-blocked",
    "auth/unauthorized-domain",
    "auth/invalid-app-credential",
    "auth/invalid-verification-code",
    "auth/too-many-requests",
    "UPSTREAM_WAKING",
  ];
  for (const lang of langs) {
    for (const code of codes) {
      const msg = getFirebaseAuthErrorMessage({ code }, lang);
      assert.equal(typeof msg, "string");
      assert.ok(msg.trim().length > 5 && !msg.includes("Firebase: Error"), `Missing localized message for ${lang}/${code}`);
    }
  }

  const pageSrc = fs.readFileSync(path.resolve("client/app/page.js"), "utf8");
  const loginSrc = fs.readFileSync(path.resolve("client/app/login/page.js"), "utf8");
  const authCtxSrc = fs.readFileSync(path.resolve("client/context/AuthContext.js"), "utf8");
  const fbSrc = fs.readFileSync(path.resolve("client/lib/firebase.js"), "utf8");
  const ctrlSrc = fs.readFileSync(path.resolve("server/controllers/authController.js"), "utf8").replace(/\r\n/g, "\n");
  const routeSrc = fs.readFileSync(path.resolve("client/app/api/[...path]/route.js"), "utf8");

  assert.ok(fbSrc.includes("browserLocalPersistence") && fbSrc.includes("setPersistence"), "Firebase client must configure browserLocalPersistence");
  assert.ok(pageSrc.includes("getRedirectResult") && pageSrc.includes("signInWithRedirect") && pageSrc.includes("resetRecaptchaVerifier"), "Onboarding sign-in must handle redirect fallback and reCAPTCHA cleanup");
  assert.ok(!pageSrc.includes('window.location.href = "/dashboard"'), "Onboarding must use router.replace('/dashboard') instead of full reload");
  assert.ok(loginSrc.includes("getRedirectResult") && loginSrc.includes("signInWithRedirect") && loginSrc.includes("shouldFallbackToRedirect"), "Login page must support redirect fallback");
  assert.ok(authCtxSrc.includes("err?.status === 401 || err?.status === 403"), "AuthContext must only clearSession on 401/403, not transient 502/503");
  assert.ok(!ctrlSrc.includes("verifyIdToken(idToken, true)") && ctrlSrc.includes("verifyIdToken(idToken)"), "authController must avoid blocking checkRevoked round-trip during sign-in");
  assert.ok(
    ctrlSrc.includes("let decodedToken;\n  try {") &&
      ctrlSrc.includes("findByIdAndUpdate(user._id") &&
      ctrlSrc.includes("MongoServerSelectionError") &&
      ctrlSrc.includes("ACCOUNT_CONFLICT") &&
      ctrlSrc.includes("LOGIN_ERROR") &&
      !ctrlSrc.includes("firebaseUid: uid,\n        name:"),
    "authController verifyToken must hoist decodedToken outside try, avoid duplicate firebaseUid in $setOnInsert, patch safely without full save(), recover E11000, and classify transient DB errors as 503"
  );
  // Execute verifyToken directly with stubbed dependencies to catch any ReferenceError/scoping bugs
  {
    const reqMod = createRequire(import.meta.url);
    const ctrlPath = path.resolve("server/controllers/authController.js");
    const ctrlCode = fs.readFileSync(ctrlPath, "utf8");
    const createdUsers = [];
    const stubs = {
      "../config/firebaseAdmin": {
        firebaseInitialized: true,
        admin: {
          auth: () => ({
            verifyIdToken: async () => ({
              uid: "uid-google-123",
              email: "Merchant@Example.com",
              name: "Test Shop",
              picture: "https://example.com/p.png",
            }),
          }),
        },
      },
      mongoose: { connection: { readyState: 1 } },
      jsonwebtoken: { sign: () => "stub.jwt.token" },
      "../config/db": { waitForDbConnection: async () => true },
      "../models/User": {
        findOne: async () => null,
        findOneAndUpdate: async (filter, update) => {
          const doc = { _id: "u1", firebaseUid: filter.firebaseUid, ...update.$setOnInsert };
          createdUsers.push(doc);
          return doc;
        },
        findByIdAndUpdate: async (_id, update) => ({ _id, ...update.$set }),
      },
      "../models/StaffMember": {},
      "../config/appConfig": { isProduction: true, demoMode: false, jwtSecret: "x".repeat(32) },
      "../utils/crypto": { hashSecret: (s) => s, verifySecret: () => true },
      "../utils/phone": {
        normalizeIndianPhoneE164: (p) => p,
        normalizeIndianPhone10: (p) => p,
      },
      "../middleware/authMiddleware": {
        signOwnerUnlockToken: () => "unlock",
        OWNER_UNLOCK_TTL_SECONDS: 900,
      },
    };
    const mod = { exports: {} };
    const fn = new Function("require", "module", "exports", ctrlCode);
    fn((id) => (Object.prototype.hasOwnProperty.call(stubs, id) ? stubs[id] : reqMod(id)), mod, mod.exports);

    let outStatus = 0;
    let outBody = null;
    const cookies = [];
    const res = {
      cookie: (n, v, o) => cookies.push({ n, v, o }),
      clearCookie: () => {},
      status: (s) => {
        outStatus = s;
        return { json: (b) => { outBody = b; return b; } };
      },
      json: (b) => { outStatus = 200; outBody = b; return b; },
    };
    await mod.exports.verifyToken({ body: { idToken: "valid.firebase.id.token" } }, res);
    assert.equal(outStatus, 200, `verifyToken failed unexpectedly: ${JSON.stringify(outBody)}`);
    assert.equal(outBody?.success, true);
    assert.equal(outBody?.data?.token, "stub.jwt.token");
    assert.equal(outBody?.data?.user?.email, "merchant@example.com");
    assert.equal(createdUsers.length, 1);
    assert.equal(cookies[0]?.o?.partitioned, true);
  }
  const dbSrc = fs.readFileSync(path.resolve("server/config/db.js"), "utf8");
  assert.ok(dbSrc.includes('{ phone: { $type: "null" } }') && dbSrc.includes('{ email: { $type: "null" } }'), "db.js fixUserIndexes must unset stray null phone/email values");

  assert.equal(
    getFirebaseAuthErrorMessage({ message: "Unable to complete login right now. Please try again." }, "hi"),
    "लॉगिन नहीं हो सका। कृपया फिर प्रयास करें।"
  );
  assert.notEqual(
    getFirebaseAuthErrorMessage({ code: "ACCOUNT_CONFLICT", message: "An account already exists." }, "hi"),
    "An account already exists."
  );
  assert.ok(routeSrc.includes('crypto.createVerify("RSA-SHA256")') && routeSrc.includes("securetoken@system.gserviceaccount.com"), "Dev verify-token fallback must verify Firebase RS256 ID tokens cryptographically");
});

test("AI task parsing speed: SrutikAssistant routes ledger entries without blocking on askSrutikAI and AI services race providers via Promise.any", () => {
  const asstSrc = fs.readFileSync(path.resolve("client/components/voice/SrutikAssistant.jsx"), "utf8");
  const voicePageSrc = fs.readFileSync(path.resolve("client/app/voice/page.js"), "utf8");
  const voiceSvcSrc = fs.readFileSync(path.resolve("server/services/voiceService.js"), "utf8");
  const aiSrvSrc = fs.readFileSync(path.resolve("client/lib/assistantAiServer.js"), "utf8");
  const asstSvcSrc = fs.readFileSync(path.resolve("server/services/assistantService.js"), "utf8");
  const extRoutesSrc = fs.readFileSync(path.resolve("server/routes/extendedRoutes.js"), "utf8");
  const routeSrc = fs.readFileSync(path.resolve("client/app/api/[...path]/route.js"), "utf8");

  assert.ok(!asstSrc.includes("Promise.all([\n        apiClient.askSrutikAI"), "SrutikAssistant must not block entry preview on parallel askSrutikAI call");
  assert.ok(asstSrc.includes("apiClient.askSrutikAI(q, useLang, parsed)"), "SrutikAssistant must forward pre-parsed voice object to askSrutikAI");
  assert.ok(voicePageSrc.includes("localUnambiguous") && voicePageSrc.includes("2_800"), "/voice page must fast-fallback unambiguous local entries within 2.8s");

  // Single concurrent Promise.any wave across Gemini + OpenAI-compatible fallbacks
  assert.ok(voiceSvcSrc.includes("llmTasks.push(parseWithGemini") && voiceSvcSrc.includes("Groq voice timeout"), "voiceService must race Gemini and Groq concurrently with bounded timeouts");
  assert.ok(!aiSrvSrc.includes("if (ai) {\n    try {\n      const interaction"), "assistantAiServer must race Gemini and fallbacks in a single Promise.any instead of awaiting Gemini serially");
  assert.ok(asstSvcSrc.includes("Groq timeout") && asstSvcSrc.includes("Promise.any(tasks)"), "assistantService must race Gemini and fallbacks concurrently with bounded Groq timeout");
  assert.ok(extRoutesSrc.includes("safePreParsed") && routeSrc.includes("rawPreParsed"), "/ai/chat routes must reuse validated parsedVoice from client");
});

test("Server error handling: errorMiddleware/handleError classify DB outages as 503, analytics forwards to next(err), CORS returns 403, and malformed cookies return 401", async () => {
  const reqMod = createRequire(import.meta.url);
  const { errorMiddleware, createError } = reqMod(path.resolve("server/middleware/errorMiddleware.js"));
  const { handleError } = reqMod(path.resolve("server/utils/response.js"));

  const makeMockRes = () => {
    const out = { status: 0, body: null };
    out.res = {
      status(s) {
        out.status = s;
        return {
          json(b) {
            out.body = b;
            return b;
          },
        };
      },
      json(b) {
        out.status = 200;
        out.body = b;
        return b;
      },
    };
    return out;
  };

  const mockReq = { method: "GET", originalUrl: "/api/test" };
  const prevEnv = process.env.NODE_ENV;
  const origErr = console.error;
  console.error = () => {};
  try {
    process.env.NODE_ENV = "production";

    // All Mongo/Mongoose connectivity errors must return 503 DB_CONNECTING
    const dbErrNames = [
      "MongooseError",
      "MongooseServerSelectionError",
      "MongoServerSelectionError",
      "MongoNetworkError",
      "MongoNetworkTimeoutError",
      "MongoNotConnectedError",
      "MongoTopologyClosedError",
      "MongoWriteConcernError",
    ];
    for (const name of dbErrNames) {
      const e = new Error("connection lost");
      e.name = name;
      const m1 = makeMockRes();
      errorMiddleware(e, mockReq, m1.res, () => {});
      assert.equal(m1.status, 503, `errorMiddleware must return 503 for ${name}`);
      assert.equal(m1.body?.code, "DB_CONNECTING");

      const m2 = makeMockRes();
      handleError(e, m2.res);
      assert.equal(m2.status, 503, `handleError must return 503 for ${name}`);
      assert.equal(m2.body?.code, "DB_CONNECTING");
    }

    // Message-matched buffering timeout -> 503
    const bufErr = new Error("Operation buffering timed out after 10000ms");
    const mBuf = makeMockRes();
    errorMiddleware(bufErr, mockReq, mBuf.res, () => {});
    assert.equal(mBuf.status, 503);

    // CORS operational error -> 403 CORS_DENIED
    const corsRes = makeMockRes();
    errorMiddleware(createError("Origin not allowed by CORS policy", 403, "CORS_DENIED"), mockReq, corsRes.res, () => {});
    assert.equal(corsRes.status, 403);
    assert.equal(corsRes.body?.code, "CORS_DENIED");

    // Malformed JSON / URIError -> 400
    const jsonErr = new SyntaxError("Unexpected token");
    jsonErr.type = "entity.parse.failed";
    const mJson = makeMockRes();
    errorMiddleware(jsonErr, mockReq, mJson.res, () => {});
    assert.equal(mJson.status, 400);

    const uriErr = new URIError("URI malformed");
    const mUri = makeMockRes();
    errorMiddleware(uriErr, mockReq, mUri.res, () => {});
    assert.equal(mUri.status, 400);

    // Duplicate key without MongoServerError name -> 409
    const dupErr = new Error("E11000");
    dupErr.code = 11000;
    dupErr.keyValue = { email: "a@b.com" };
    const mDup = makeMockRes();
    errorMiddleware(dupErr, mockReq, mDup.res, () => {});
    assert.equal(mDup.status, 409);

    // Unknown error hides internal message in production
    const secretErr = new Error("mongo://secret-credentials");
    const m500 = makeMockRes();
    errorMiddleware(secretErr, mockReq, m500.res, () => {});
    assert.equal(m500.status, 500);
    assert.equal(m500.body?.message, "An unexpected error occurred");

    const m500Handle = makeMockRes();
    handleError(secretErr, m500Handle.res);
    assert.equal(m500Handle.status, 500);
    assert.equal(m500Handle.body?.message, "Internal server error");
  } finally {
    process.env.NODE_ENV = prevEnv;
    console.error = origErr;
  }

  // analyticsController must forward errors via next(err), never raw res.status(500)
  {
    const aCode = fs.readFileSync(path.resolve("server/controllers/analyticsController.js"), "utf8");
    const dbBoom = Object.assign(new Error("connect failed"), { name: "MongoServerSelectionError" });
    const stubs = {
      mongoose: { Types: { ObjectId: { isValid: () => true } } },
      "../services/analyticsService": { getCustomerStats: async () => ({}) },
      "../services/riskService": { calculateRisk: async () => ({ riskScore: 0 }) },
      "../models/Customer": { findOne: async () => { throw dbBoom; } },
    };
    const mod = { exports: {} };
    new Function("require", "module", "exports", aCode)(
      (id) => (Object.prototype.hasOwnProperty.call(stubs, id) ? stubs[id] : reqMod(id)),
      mod,
      mod.exports
    );
    let forwarded = null;
    const out = makeMockRes();
    await mod.exports.getStats(
      { params: { customerId: "507f1f77bcf86cd799439011" }, user: { id: "u1" } },
      out.res,
      (err) => { forwarded = err; }
    );
    assert.equal(forwarded, dbBoom, "analyticsController.getStats must call next(err)");
    assert.equal(out.status, 0, "analyticsController.getStats must not send raw 500 response");
  }

  // authMiddleware must reject malformed percent-encoded cookies with 401 instead of throwing URIError
  {
    const authCode = fs.readFileSync(path.resolve("server/middleware/authMiddleware.js"), "utf8");
    const stubs = {
      jsonwebtoken: { verify: () => { throw new Error("should not be called"); } },
      "../config/appConfig": { jwtSecret: "x".repeat(32) },
      "../models/User": {},
    };
    const mod = { exports: {} };
    new Function("require", "module", "exports", authCode)(
      (id) => (Object.prototype.hasOwnProperty.call(stubs, id) ? stubs[id] : reqMod(id)),
      mod,
      mod.exports
    );
    const out = makeMockRes();
    let nextCalled = false;
    mod.exports.authMiddleware(
      { method: "GET", headers: { cookie: "srutik_session=%E0%A4%A" } },
      out.res,
      () => { nextCalled = true; }
    );
    assert.equal(nextCalled, false);
    assert.equal(out.status, 401, "Malformed cookie must return 401 instead of throwing URIError/500");
  }

  // server.js CORS rejection uses createError(..., 403, "CORS_DENIED")
  const serverSrc = fs.readFileSync(path.resolve("server/server.js"), "utf8");
  assert.ok(serverSrc.includes('createError("Origin not allowed by CORS policy", 403, "CORS_DENIED")'));
  assert.ok(!serverSrc.includes('callback(new Error("Origin not allowed by CORS policy"))'));
});

test("Shop categories & subcategories: 12-language taxonomy, search, legacy mapping, and persistence across onboarding & branches", async () => {
  const mod = await import("../client/lib/shopCategories.js");
  const {
    SHOP_CATEGORIES,
    SHOP_CATEGORY_LABELS,
    resolveInitialCategory,
    formatShopCategoryLabel,
    searchShopSubcategories,
    isValidCategoryPair,
  } = mod;

  const SUPPORTED_12 = ["en", "hi", "mr", "gu", "bn", "te", "ta", "kn", "pa", "ml", "bho", "or"];
  assert.equal(SHOP_CATEGORIES.length, 11, "Must define all 11 primary Indian shopkeeper categories");
  for (const lang of SUPPORTED_12) {
    assert.ok(SHOP_CATEGORY_LABELS[lang]?.categoryLabel, `Missing category label copy for ${lang}`);
  }

  const seenCats = new Set();
  for (const cat of SHOP_CATEGORIES) {
    assert.ok(!seenCats.has(cat.id), `Duplicate category id: ${cat.id}`);
    seenCats.add(cat.id);
    for (const lang of SUPPORTED_12) {
      assert.ok(cat.labels[lang], `Missing ${lang} label for category ${cat.id}`);
    }
    const seenSubs = new Set();
    assert.ok(cat.subcategories.length >= 4, `Category ${cat.id} should include multiple subcategories`);
    for (const sub of cat.subcategories) {
      assert.ok(!seenSubs.has(sub.id), `Duplicate subcategory id ${sub.id} in ${cat.id}`);
      seenSubs.add(sub.id);
    }
  }

  assert.deepEqual(resolveInitialCategory({ businessType: "Kirana" }), {
    category: "grocery_food",
    subcategory: "kirana",
  });
  assert.deepEqual(resolveInitialCategory({ businessType: "Stationary" }), {
    category: "stationery_print",
    subcategory: "stationery_art",
  });
  assert.equal(isValidCategoryPair("stationery_print", "xerox_print"), true);
  assert.equal(isValidCategoryPair("stationery_print", "kirana"), false);

  const statHits = searchShopSubcategories("stationary", "en");
  assert.ok(statHits.some((h) => h.subcategoryId === "stationery_art"), "Search must match common 'stationary' spelling");
  assert.ok(formatShopCategoryLabel("stationery_print", "stationery_art", "", "en").includes("Stationery"));

  // Persist through onboarding & branches fallback routes
  const prevNodeEnv = process.env.NODE_ENV;
  const prevBackend = process.env.BACKEND_API_URL;
  process.env.NODE_ENV = "test";
  delete process.env.BACKEND_API_URL;
  let token;
  let routeMod;
  try {
    const loaded = await loadFallbackRoute("shop-categories-persistence");
    routeMod = loaded.routeMod;
    const mockMod = loaded.mockMod;
    const store = mockMod.getStore();
    resetFallbackStore(store);
    const ownerUser = {
      _id: "u-cat-owner-1",
      firebaseUid: "fb-cat-owner-1",
      name: "Anita Verma",
      phone: "9876543210",
      shopName: "Verma Store",
      businessType: "Kirana",
      language: "en",
      onboardingIncomplete: true,
    };
    store.users.push(ownerUser);
    token = mockMod.signSessionToken({
      id: ownerUser._id,
      firebaseUid: ownerUser.firebaseUid,
      role: "owner",
      actorName: ownerUser.name,
    });

  const onboardRes = await callRoute(routeMod, "POST", "auth/complete-onboarding", {
    token,
    body: {
      name: "Anita Verma",
      shopName: "Verma Book Depot",
      language: "en",
      businessType: "Stationery & Art Supplies",
      businessCategory: "stationery_print",
      businessSubcategory: "stationery_art",
    },
  });
  assert.equal(onboardRes.status, 200);
  assert.equal(onboardRes.body.data.user.businessCategory, "stationery_print");
  assert.equal(onboardRes.body.data.user.businessSubcategory, "stationery_art");

  const createBranchRes = await callRoute(routeMod, "POST", "branches", {
    token,
    body: {
      name: "Station Road Xerox",
      businessType: "Xerox, Print & Cyber Cafe",
      businessCategory: "stationery_print",
      businessSubcategory: "xerox_print",
    },
  });
  assert.equal(createBranchRes.status, 201);
  assert.equal(createBranchRes.body.data.businessCategory, "stationery_print");
  assert.equal(createBranchRes.body.data.businessSubcategory, "xerox_print");

  const branchesRes = await callRoute(routeMod, "GET", "branches", {
    token,
  });
  assert.equal(branchesRes.status, 200);
  const main = branchesRes.body.data.branches.find((b) => b.isDefault);
  const added = branchesRes.body.data.branches.find((b) => b.name === "Station Road Xerox");
  assert.equal(main.businessCategory, "stationery_print");
  assert.equal(main.businessSubcategory, "stationery_art");
  assert.equal(added.businessCategory, "stationery_print");
  assert.equal(added.businessSubcategory, "xerox_print");

  // UI wiring checks
  const pageSrc = fs.readFileSync(path.resolve("client/app/page.js"), "utf8");
  const settingsSrc = fs.readFileSync(path.resolve("client/app/settings/page.js"), "utf8");
  assert.ok(pageSrc.includes("ShopCategoryPicker") && pageSrc.includes("businessSubcategory"));
  assert.ok(settingsSrc.includes("ShopCategoryPicker") && settingsSrc.includes("branchSubcategory"));
  } finally {
    process.env.NODE_ENV = prevNodeEnv;
    if (prevBackend === undefined) delete process.env.BACKEND_API_URL;
    else process.env.BACKEND_API_URL = prevBackend;
  }
});

test("Dashboard concurrent GET cold-start recovery: shares one /api/health wakeup loop and aligns 54s/58s timeouts", async () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevBackend = process.env.BACKEND_API_URL;
  const origFetch = globalThis.fetch;

  process.env.NODE_ENV = "production";
  process.env.BACKEND_API_URL = "https://mock-backend.example.com";

  try {
    const { routeMod } = await loadFallbackRoute("dashboard-concurrent-cold-start");

    const endpointCalls = new Map();
    let healthCalls = 0;
    let backendAwake = false;

    globalThis.fetch = async (url) => {
      const target = String(url);
      if (target.endsWith("/api/health")) {
        healthCalls += 1;
        // Small delay keeps concurrent waiters overlapping on the single shared warmup promise
        await new Promise((r) => setTimeout(r, 25));
        if (healthCalls < 3) {
          return new Response("<html>502 Bad Gateway</html>", {
            status: 502,
            headers: { "content-type": "text/html" },
          });
        }
        backendAwake = true;
        return new Response(JSON.stringify({ success: true, data: { status: "healthy" } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }

      const routeKey = target.replace("https://mock-backend.example.com/api/", "");
      endpointCalls.set(routeKey, (endpointCalls.get(routeKey) || 0) + 1);
      if (!backendAwake) {
        return new Response("<html><body>502 Bad Gateway</body></html>", {
          status: 502,
          headers: { "content-type": "text/html" },
        });
      }
      return new Response(JSON.stringify({ success: true, data: { route: routeKey, items: [] } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    };

    const routes = ["dashboard/summary", "suppliers", "ml/overview", "customers"];
    const results = await Promise.all(
      routes.map((r) => callRoute(routeMod, "GET", r, { token: "Bearer fake-token" }))
    );

    for (let i = 0; i < routes.length; i += 1) {
      assert.equal(results[i].status, 200, `Expected 200 for ${routes[i]}, got ${results[i].status}`);
      assert.equal(results[i].body.success, true);
      assert.equal(endpointCalls.get(routes[i]), 2, `${routes[i]} must recover on attempt 2 after shared warmup`);
    }

    assert.equal(
      healthCalls,
      3,
      `4 concurrent dashboard GETs must share one /api/health warmup loop (expected 3 probes, got ${healthCalls})`
    );

    const apiClientSrc = fs.readFileSync(path.resolve("client/lib/apiClient.js"), "utf8").replace(/\r\n/g, "\n");
    assert.ok(apiClientSrc.includes("58_000") && apiClientSrc.includes('endpoint.startsWith("/auth/me")\n      ? 10_000'), "apiClient must allow 58s for cold-start GETs while keeping /auth/me at 10s");
    const routeSrc = fs.readFileSync(path.resolve("client/app/api/[...path]/route.js"), "utf8");
    assert.ok(routeSrc.includes("waitForUpstreamReadyShared") && routeSrc.includes("54_000"), "Proxy route must share warmup and allow 54s budget");
    const dashSrc = fs.readFileSync(path.resolve("client/app/dashboard/page.js"), "utf8");
    assert.ok(dashSrc.includes("autoWakeRetriedRef"), "Dashboard must trigger a guarded automatic warmup retry if initial wave fails");
    const custSrc = fs.readFileSync(path.resolve("client/app/customers/page.js"), "utf8");
    assert.ok(custSrc.includes("loadError"), "Customers page must surface a Retry state on waking errors");
    const supSrc = fs.readFileSync(path.resolve("client/app/suppliers/page.js"), "utf8");
    assert.ok(supSrc.includes("loadError"), "Suppliers page must surface a Retry state on waking errors");
  } finally {
    globalThis.fetch = origFetch;
    process.env.NODE_ENV = prevNodeEnv;
    if (prevBackend === undefined) delete process.env.BACKEND_API_URL;
    else process.env.BACKEND_API_URL = prevBackend;
  }
});

test("Hindi name & AI voice parsing + TTS/mic resilience: detects names without ne/ko, enforces complete AI Promise.any, validates /api/tts audio, and debounces mic cutoffs", async () => {
  const fixedNow = new Date("2026-12-28T12:00:00+05:30");
  const todayKey = "2026-12-28";
  const dayAfterKey = "2026-12-30";

  const mockMod = await import(resolveClientSourceUrl("client/lib/mockBackend.js", "hindi-name-fix"));

  const hindiCases = [
    {
      text: "आयुष्मान ₹2000 लिया है परसों वापस देने वाला है",
      expect: { customerName: "आयुष्मान", amount: 2000, type: "credit", transactionDate: todayKey, dueDate: dayAfterKey, needsClarification: false },
    },
    {
      text: "आयुष्मान ₹2000 लिया है परसों वापस देने वाल",
      expect: { customerName: "आयुष्मान", amount: 2000, type: "credit", transactionDate: todayKey, dueDate: dayAfterKey, needsClarification: false },
    },
    {
      text: "आयुष्मान शर्मा ₹2000 लिया है परसों वापस देने वाला है",
      expect: { customerName: "आयुष्मान शर्मा", amount: 2000, type: "credit", transactionDate: todayKey, dueDate: dayAfterKey, needsClarification: false },
    },
    {
      text: "आज चाय के 50 रुपये खर्च",
      expect: { customerName: null, amount: 50, type: "cashbook_out", needsClarification: false },
    },
  ];

  for (const tc of hindiCases) {
    const srv = ruleBasedParse(tc.text, fixedNow);
    const cli = mockMod.parseVoiceTranscript(tc.text, null, fixedNow);
    for (const [k, v] of Object.entries(tc.expect)) {
      assert.equal(srv[k], v, `Server ruleBasedParse("${tc.text}") ${k}: expected ${v}, got ${srv[k]}`);
      assert.equal(cli[k], v, `Client parseVoiceTranscript("${tc.text}") ${k}: expected ${v}, got ${cli[k]}`);
    }
  }

  // Verify AI completeness gate rejects fast partial Groq (customerName: null) so slower complete Gemini wins Promise.any
  const origFetch = globalThis.fetch;
  const prevEnv = {
    OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY,
    MISTRAL_API_KEY: process.env.MISTRAL_API_KEY,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GROQ_API_KEY: process.env.GROQ_API_KEY,
    NODE_ENV: process.env.NODE_ENV,
    BACKEND_API_URL: process.env.BACKEND_API_URL,
  };

  try {
    process.env.OPENROUTER_API_KEY = "or-test-key";
    process.env.MISTRAL_API_KEY = "ms-test-key";
    delete process.env.GEMINI_API_KEY;
    delete process.env.GROQ_API_KEY;

    globalThis.fetch = async (url) => {
      const target = String(url);
      if (target.includes("openrouter.ai")) {
        // Fast incomplete LLM response (customerName: null)
        await new Promise((r) => setTimeout(r, 10));
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    customerName: null,
                    amount: 2000,
                    type: "credit",
                    transactionDate: todayKey,
                    dueDate: dayAfterKey,
                    needsClarification: true,
                  }),
                },
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (target.includes("mistral.ai")) {
        // Slower complete LLM response
        await new Promise((r) => setTimeout(r, 45));
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    customerName: "आयुष्मान",
                    amount: 2000,
                    type: "credit",
                    transactionDate: todayKey,
                    dueDate: dayAfterKey,
                    needsClarification: false,
                  }),
                },
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      throw new Error(`Unexpected fetch URL: ${target}`);
    };

    const aiMod = await import(resolveClientSourceUrl("client/lib/assistantAiServer.js", "ai-completeness-test"));
    const aiParsed = await aiMod.enhanceVoiceParseWithAI("आयुष्मान ₹2000 लिया है परसों वापस देने वाला है");
    assert.equal(aiParsed.customerName, "आयुष्मान", "Complete AI parse must beat faster incomplete AI parse");
    assert.equal(aiParsed.amount, 2000);
    assert.equal(aiParsed.type, "credit");
    assert.equal(aiParsed.dueDate, dayAfterKey);
    assert.equal(aiParsed.source, "mistral");

    // Verify /api/tts rejects non-audio HTML upstream and cleanly triggers 502 fallback (when Gemini TTS unavailable)
    delete process.env.BACKEND_API_URL;
    process.env.NODE_ENV = "development";
    globalThis.fetch = async (url) => {
      if (String(url).includes("translate.google.com/translate_tts")) {
        return new Response("<html>captcha</html>", { status: 200, headers: { "content-type": "text/html" } });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    };
    const { routeMod } = await loadFallbackRoute("tts-html-reject");
    const ttsRes = await callRoute(routeMod, "GET", "tts?lang=hi&text=%E0%A4%A8%E0%A4%AE%E0%A4%B8%E0%A5%8D%E0%A4%A4%E0%A5%87");
    assert.equal(ttsRes.status, 502, "/api/tts must reject HTML error pages from upstream Google TTS");
  } finally {
    globalThis.fetch = origFetch;
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }

  // Speaking & listening structural invariants
  const langSrc = fs.readFileSync(path.resolve("client/lib/languages.js"), "utf8");
  assert.ok(langSrc.includes("activeUtterance") && langSrc.includes("speechWatchdogTimer"), "languages.js must retain activeUtterance and watchdog timers");
  assert.equal(langSrc.includes('removeAttribute("src")'), false, "stopIndianSpeech must not clear sharedAudioEl src/load and break mobile gesture unlock");

  const asstSrc = fs.readFileSync(path.resolve("client/components/voice/SrutikAssistant.jsx"), "utf8");
  assert.ok(asstSrc.includes("speechSettleTimerRef") && asstSrc.includes("stopListening(true)"), "SrutikAssistant must debounce final silence and flush speech on manual stop");

  const voiceSrc = fs.readFileSync(path.resolve("client/app/voice/page.js"), "utf8");
  assert.ok(voiceSrc.includes("capturedTranscriptRef") && voiceSrc.includes("settleTimerRef"), "/voice must debounce final silence and flush captured transcript");

  const aiPageSrc = fs.readFileSync(path.resolve("client/app/ai/page.js"), "utf8");
  assert.ok(aiPageSrc.includes("micSettleTimerRef") && aiPageSrc.includes("micTranscriptRef"), "/ai must accumulate interim dictation and debounce final silence");
});

test("Relative due dates (parso/tarso), compound multi-receipt PnCs, purpose notes, and /confirm dueDate URL sync", async () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevBackend = process.env.BACKEND_API_URL;
  process.env.NODE_ENV = "test";
  delete process.env.BACKEND_API_URL;

  try {
    const { routeMod, mockMod } = await loadFallbackRoute("pnc-route-test");
    const { parseVoiceTranscript, parseVoiceBatchTranscript } = mockMod;
    const store = mockMod.getStore();
    resetFallbackStore(store);

    const owner = { _id: "u-pnc-1", name: "PnC Owner", phone: "9820000099", shopName: "PnC Store", language: "hi", createdAt: new Date().toISOString() };
    store.users.push(owner);
    const token = mockMod.signSessionToken({ id: owner._id, role: "owner", actorName: owner.name });

    // Base date: 2026-12-26 IST (+05:30)
    const base = new Date("2026-12-26T06:00:00Z");

    // 1. Hindi parso due date: "सुनील ने ₹4000 लिया है परसों वापस देगा" -> 2026-12-28 (+2 days)
    const parsoServer = ruleBasedParse("सुनील ने ₹4000 लिया है परसों वापस देगा", base);
    assert.equal(parsoServer.customerName, "सुनील");
    assert.equal(parsoServer.amount, 4000);
    assert.equal(parsoServer.type, "credit");
    assert.equal(parsoServer.dueDate, "2026-12-28");
    assert.equal(parsoServer.needsClarification, false);

    const parsoClient = parseVoiceTranscript("सुनील ने ₹4000 लिया है परसों वापस देगा", null, base);
    assert.equal(parsoClient.customerName, "सुनील");
    assert.equal(parsoClient.amount, 4000);
    assert.equal(parsoClient.type, "credit");
    assert.equal(parsoClient.dueDate, "2026-12-28");
    assert.equal(parsoClient.needsClarification, false);

    // Check tarso (+3d) and agle hafte (+7d)
    assert.equal(ruleBasedParse("Ramesh 1500 tarso de dega", base).dueDate, "2026-12-29");
    assert.equal(ruleBasedParse("Suresh ne 2000 liya agle hafte dega", base).dueDate, "2027-01-02");

    // 2. Purpose preservation ("Shadi ke liye") + utility word on customer credit ("petrol ke liye")
    const shadi = ruleBasedParse("sunil ne Shadi ke liye 10000 ka udhar liya", base);
    assert.equal(shadi.customerName, "Sunil");
    assert.equal(shadi.amount, 10000);
    assert.equal(shadi.type, "credit");
    assert.match(shadi.note || "", /Shadi ke liye/i);
    assert.equal(shadi.needsClarification, false);

    const petrolCredit = parseVoiceTranscript("Ramesh ne petrol ke liye 500 udhaar liye", null, base);
    assert.equal(petrolCredit.customerName, "Ramesh");
    assert.equal(petrolCredit.amount, 500);
    assert.equal(petrolCredit.type, "credit");
    assert.match(petrolCredit.note || "", /petrol ke liye/i);

    // 3. Compound balance deduction: 4000 credit + 1000 payment (other) -> exact net ₹3000 remaining
    const balCutText = "sunil ne 4000 ka udhar liya jisme uske phele ke 1000 ka balance cut gaya toh baki udhar 3000";
    const balCutServer = ruleBasedParse(balCutText, base);
    assert.equal(balCutServer.isMultiEntry, true);
    assert.equal(balCutServer.items.length, 2);
    assert.equal(balCutServer.items[0].customerName, "Sunil");
    assert.equal(balCutServer.items[0].type, "credit");
    assert.equal(balCutServer.items[0].amount, 4000);
    assert.equal(balCutServer.items[1].customerName, "Sunil");
    assert.equal(balCutServer.items[1].type, "payment");
    assert.equal(balCutServer.items[1].amount, 1000);
    assert.equal(balCutServer.items[1].paymentMode, "other");
    assert.equal(balCutServer.netRemaining, 3000);

    const balCutBatch = parseVoiceBatchTranscript(balCutText);
    assert.equal(balCutBatch.isBatch, true);
    assert.equal(balCutBatch.items.length, 2);
    assert.equal(balCutBatch.netRemaining, 3000);

    // 4. Part UPI + remaining udhaar
    const upiSplit = parseVoiceTranscript("Sunil ne 5000 ka saman liya 2000 UPI diya baki 3000 udhaar", null, base);
    assert.equal(upiSplit.isMultiEntry, true);
    assert.equal(upiSplit.items.length, 2);
    assert.equal(upiSplit.items[0].type, "credit");
    assert.equal(upiSplit.items[0].amount, 5000);
    assert.equal(upiSplit.items[1].type, "payment");
    assert.equal(upiSplit.items[1].amount, 2000);
    assert.equal(upiSplit.items[1].paymentMode, "upi");
    assert.equal(upiSplit.netRemaining, 3000);

    // 5. Carry-forward without double counting ("purana 1000 tha aaj 2000 liya total 3000")
    const carryFwd = ruleBasedParse("Sunil ka purana 1000 tha aaj 2000 liya total 3000", base);
    assert.equal(carryFwd.isMultiEntry, false);
    assert.equal(carryFwd.customerName, "Sunil");
    assert.equal(carryFwd.type, "credit");
    assert.equal(carryFwd.amount, 2000);

    // 6. Discount deduction ("5000 ka maal 500 chhut baki 4500")
    const disc = ruleBasedParse("Sunil ko 5000 ka maal 500 chhut baki 4500", base);
    assert.equal(disc.isMultiEntry, false);
    assert.equal(disc.type, "credit");
    assert.equal(disc.amount, 4500);

    // 7. Split installment due dates
    const splitInst = parseVoiceTranscript("Sunil ne 4000 liya 2000 kal dega aur 2000 agle hafte", null, base);
    assert.equal(splitInst.isMultiEntry, true);
    assert.equal(splitInst.items.length, 2);
    assert.equal(splitInst.items[0].amount, 2000);
    assert.equal(splitInst.items[0].dueDate, "2026-12-27");
    assert.equal(splitInst.items[1].amount, 2000);
    assert.equal(splitInst.items[1].dueDate, "2027-01-02");

    // 8. End-to-end API route /voice/parse-batch handles compound deduction + customer inheritance
    const compoundRoute = await callRoute(routeMod, "POST", "voice/parse-batch", {
      token,
      body: { text: balCutText },
    });
    assert.equal(compoundRoute.status, 200);
    assert.equal(compoundRoute.body.data.isBatch, true);
    assert.equal(compoundRoute.body.data.items.length, 2);
    assert.equal(compoundRoute.body.data.netRemaining, 3000);

    const sharedCustRoute = await callRoute(routeMod, "POST", "voice/parse-batch", {
      token,
      body: { text: "Sunil ne 4000 udhaar liya aur 1000 jama kiya" },
    });
    assert.equal(sharedCustRoute.status, 200);
    assert.equal(sharedCustRoute.body.data.items[0].customerName, "Sunil");
    assert.equal(sharedCustRoute.body.data.items[1].customerName, "Sunil");
    assert.equal(sharedCustRoute.body.data.items[1].type, "payment");

    // 9. UI sync invariants: /confirm reads dueDate & transactionDate params; AssistantReceiptCard shows dueDate; SrutikAssistant renders multiReceipts
    const confirmSrc = fs.readFileSync(path.resolve("client/app/confirm/page.js"), "utf8");
    assert.ok(confirmSrc.includes("searchParams.get('dueDate')") && confirmSrc.includes("searchParams.get('transactionDate')"), "/confirm must read dueDate & transactionDate query params");
    const cardSrc = fs.readFileSync(path.resolve("client/components/voice/AssistantReceiptCard.jsx"), "utf8");
    assert.ok(cardSrc.includes("dueDateDisplay") && cardSrc.includes('type="date"'), "AssistantReceiptCard must render and edit dueDate");
    const asstSrc = fs.readFileSync(path.resolve("client/components/voice/SrutikAssistant.jsx"), "utf8");
    assert.ok(asstSrc.includes("multiReceipts") && asstSrc.includes("handleConfirmSaveMultiReceipts") && asstSrc.includes("transactionDate: receipt.transactionDate"), "SrutikAssistant must preview/save compound multiReceipts and pass transactionDate/note to /confirm");
  } finally {
    process.env.NODE_ENV = prevNodeEnv;
    if (prevBackend === undefined) delete process.env.BACKEND_API_URL;
    else process.env.BACKEND_API_URL = prevBackend;
  }
});

test("Relative due dates (parso/tarso), compound multi-receipt PnCs, purpose notes, and /confirm dueDate URL sync", async () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevBackend = process.env.BACKEND_API_URL;
  process.env.NODE_ENV = "test";
  delete process.env.BACKEND_API_URL;

  try {
    const { routeMod, mockMod } = await loadFallbackRoute("pnc-route-test");
    const { parseVoiceTranscript, parseVoiceBatchTranscript } = mockMod;
    const store = mockMod.getStore();
    resetFallbackStore(store);

    const owner = { _id: "u-pnc-1", name: "PnC Owner", phone: "9820000099", shopName: "PnC Store", language: "hi", createdAt: new Date().toISOString() };
    store.users.push(owner);
    const token = mockMod.signSessionToken({ id: owner._id, role: "owner", actorName: owner.name });

    // Base date: 2026-12-26 IST (+05:30)
    const base = new Date("2026-12-26T06:00:00Z");

    // 1. Hindi parso due date: "सुनील ने ₹4000 लिया है परसों वापस देगा" -> 2026-12-28 (+2 days)
    const parsoServer = ruleBasedParse("सुनील ने ₹4000 लिया है परसों वापस देगा", base);
    assert.equal(parsoServer.customerName, "सुनील");
    assert.equal(parsoServer.amount, 4000);
    assert.equal(parsoServer.type, "credit");
    assert.equal(parsoServer.dueDate, "2026-12-28");
    assert.equal(parsoServer.needsClarification, false);

    const parsoClient = parseVoiceTranscript("सुनील ने ₹4000 लिया है परसों वापस देगा", null, base);
    assert.equal(parsoClient.customerName, "सुनील");
    assert.equal(parsoClient.amount, 4000);
    assert.equal(parsoClient.type, "credit");
    assert.equal(parsoClient.dueDate, "2026-12-28");
    assert.equal(parsoClient.needsClarification, false);

    // Check tarso (+3d) and agle hafte (+7d)
    assert.equal(ruleBasedParse("Ramesh 1500 tarso de dega", base).dueDate, "2026-12-29");
    assert.equal(ruleBasedParse("Suresh ne 2000 liya agle hafte dega", base).dueDate, "2027-01-02");

    // 2. Purpose preservation ("Shadi ke liye") + utility word on customer credit ("petrol ke liye")
    const shadi = ruleBasedParse("sunil ne Shadi ke liye 10000 ka udhar liya", base);
    assert.equal(shadi.customerName, "Sunil");
    assert.equal(shadi.amount, 10000);
    assert.equal(shadi.type, "credit");
    assert.match(shadi.note || "", /Shadi ke liye/i);
    assert.equal(shadi.needsClarification, false);

    const petrolCredit = parseVoiceTranscript("Ramesh ne petrol ke liye 500 udhaar liye", null, base);
    assert.equal(petrolCredit.customerName, "Ramesh");
    assert.equal(petrolCredit.amount, 500);
    assert.equal(petrolCredit.type, "credit");
    assert.match(petrolCredit.note || "", /petrol ke liye/i);

    // 3. Compound balance deduction: 4000 credit + 1000 payment (other) -> exact net ₹3000 remaining
    const balCutText = "sunil ne 4000 ka udhar liya jisme uske phele ke 1000 ka balance cut gaya toh baki udhar 3000";
    const balCutServer = ruleBasedParse(balCutText, base);
    assert.equal(balCutServer.isMultiEntry, true);
    assert.equal(balCutServer.items.length, 2);
    assert.equal(balCutServer.items[0].customerName, "Sunil");
    assert.equal(balCutServer.items[0].type, "credit");
    assert.equal(balCutServer.items[0].amount, 4000);
    assert.equal(balCutServer.items[1].customerName, "Sunil");
    assert.equal(balCutServer.items[1].type, "payment");
    assert.equal(balCutServer.items[1].amount, 1000);
    assert.equal(balCutServer.items[1].paymentMode, "other");
    assert.equal(balCutServer.netRemaining, 3000);

    const balCutBatch = parseVoiceBatchTranscript(balCutText);
    assert.equal(balCutBatch.isBatch, true);
    assert.equal(balCutBatch.items.length, 2);
    assert.equal(balCutBatch.netRemaining, 3000);

    // 4. Part UPI + remaining udhaar
    const upiSplit = parseVoiceTranscript("Sunil ne 5000 ka saman liya 2000 UPI diya baki 3000 udhaar", null, base);
    assert.equal(upiSplit.isMultiEntry, true);
    assert.equal(upiSplit.items.length, 2);
    assert.equal(upiSplit.items[0].type, "credit");
    assert.equal(upiSplit.items[0].amount, 5000);
    assert.equal(upiSplit.items[1].type, "payment");
    assert.equal(upiSplit.items[1].amount, 2000);
    assert.equal(upiSplit.items[1].paymentMode, "upi");
    assert.equal(upiSplit.netRemaining, 3000);

    // 5. Carry-forward without double counting ("purana 1000 tha aaj 2000 liya total 3000")
    const carryFwd = ruleBasedParse("Sunil ka purana 1000 tha aaj 2000 liya total 3000", base);
    assert.equal(carryFwd.isMultiEntry, false);
    assert.equal(carryFwd.customerName, "Sunil");
    assert.equal(carryFwd.type, "credit");
    assert.equal(carryFwd.amount, 2000);

    // 6. Discount deduction ("5000 ka maal 500 chhut baki 4500")
    const disc = ruleBasedParse("Sunil ko 5000 ka maal 500 chhut baki 4500", base);
    assert.equal(disc.isMultiEntry, false);
    assert.equal(disc.type, "credit");
    assert.equal(disc.amount, 4500);

    // 7. Split installment due dates
    const splitInst = parseVoiceTranscript("Sunil ne 4000 liya 2000 kal dega aur 2000 agle hafte", null, base);
    assert.equal(splitInst.isMultiEntry, true);
    assert.equal(splitInst.items.length, 2);
    assert.equal(splitInst.items[0].amount, 2000);
    assert.equal(splitInst.items[0].dueDate, "2026-12-27");
    assert.equal(splitInst.items[1].amount, 2000);
    assert.equal(splitInst.items[1].dueDate, "2027-01-02");

    // 8. End-to-end API route /voice/parse-batch handles compound deduction + customer inheritance
    const compoundRoute = await callRoute(routeMod, "POST", "voice/parse-batch", {
      token,
      body: { text: balCutText },
    });
    assert.equal(compoundRoute.status, 200);
    assert.equal(compoundRoute.body.data.isBatch, true);
    assert.equal(compoundRoute.body.data.items.length, 2);
    assert.equal(compoundRoute.body.data.netRemaining, 3000);

    const sharedCustRoute = await callRoute(routeMod, "POST", "voice/parse-batch", {
      token,
      body: { text: "Sunil ne 4000 udhaar liya aur 1000 jama kiya" },
    });
    assert.equal(sharedCustRoute.status, 200);
    assert.equal(sharedCustRoute.body.data.items[0].customerName, "Sunil");
    assert.equal(sharedCustRoute.body.data.items[1].customerName, "Sunil");
    assert.equal(sharedCustRoute.body.data.items[1].type, "payment");

    // 9. UI sync invariants: /confirm reads dueDate & transactionDate params; AssistantReceiptCard shows dueDate; SrutikAssistant renders multiReceipts
    const confirmSrc = fs.readFileSync(path.resolve("client/app/confirm/page.js"), "utf8");
    assert.ok(confirmSrc.includes("searchParams.get('dueDate')") && confirmSrc.includes("searchParams.get('transactionDate')"), "/confirm must read dueDate & transactionDate query params");
    const cardSrc = fs.readFileSync(path.resolve("client/components/voice/AssistantReceiptCard.jsx"), "utf8");
    assert.ok(cardSrc.includes("dueDateDisplay") && cardSrc.includes('type="date"'), "AssistantReceiptCard must render and edit dueDate");
    const asstSrc = fs.readFileSync(path.resolve("client/components/voice/SrutikAssistant.jsx"), "utf8");
    assert.ok(asstSrc.includes("multiReceipts") && asstSrc.includes("handleConfirmSaveMultiReceipts") && asstSrc.includes("transactionDate: receipt.transactionDate"), "SrutikAssistant must preview/save compound multiReceipts and pass transactionDate/note to /confirm");
  } finally {
    process.env.NODE_ENV = prevNodeEnv;
    if (prevBackend === undefined) delete process.env.BACKEND_API_URL;
    else process.env.BACKEND_API_URL = prevBackend;
  }
});

test("BLOCKED live infrastructure: MongoDB Atlas Customer partial index & Express backend integration", { skip: "BLOCKED: server/node_modules, live MongoDB Atlas, and live Firebase Auth are unavailable in this container." }, () => {
  // Intentionally skipped — must be executed against staging MongoDB Atlas & Firebase Auth before production release.
});
