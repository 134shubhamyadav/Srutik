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
