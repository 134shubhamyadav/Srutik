"use strict";

/**
 * paymentService.js
 * Authoritative FIFO payment allocation in integer paise.
 * Supports partial payments, explicit overpayment stored as customer advanceBalance,
 * soft-delete filtering, atomic DB-level idempotency claiming, and MongoDB
 * transactions with automatic standalone fallback & WriteConflict retries.
 */

const crypto = require("crypto");
const Entry = require("../models/Entry");
const Customer = require("../models/Customer");
const AuditLog = require("../models/AuditLog");
const IdempotencyKey = require("../models/IdempotencyKey");
const connectDB = require("../config/db");
const { calculateRisk } = require("./riskService");
const {
  computeFIFOBalancesPaise,
  paiseToRupees,
  rupeesToPaise,
  validatePositiveRupees,
} = require("../utils/money");

const normalizeIdempotencyKey = (rawKey) => {
  if (typeof rawKey !== "string") return null;
  const trimmed = rawKey.trim();
  return trimmed ? trimmed.slice(0, 128) : null;
};

const computePaymentRequestHash = ({ entryId, amountPaise, paymentMethod }) =>
  crypto
    .createHash("sha256")
    .update(JSON.stringify({ entryId: String(entryId), amountPaise, paymentMethod }))
    .digest("hex");

/**
 * Reconciles a single customer's credit/payment entries in integer paise using FIFO allocation.
 * Preserves immutable settledAt timestamps when a credit becomes fully paid.
 */
const reconcileCustomerLedger = async (customerId, session = null) => {
  const query = Entry.find({ customerId, deletedAt: null }).sort({ createdAt: 1 });
  if (session) query.session(session);
  const entries = await query;

  const credits = entries.filter((e) => e.type === "credit");
  const payments = entries.filter((e) => e.type === "payment");

  const { allocations, totalOwedPaise, advancePaise } = computeFIFOBalancesPaise(
    credits.map((c) => ({
      id: String(c._id),
      amountPaise: c.amountPaise ?? rupeesToPaise(c.amount),
      status: c.status,
      dueDate: c.dueDate,
      createdAt: c.createdAt,
    })),
    payments.map((p) => ({
      id: String(p._id),
      amountPaise: p.amountPaise ?? rupeesToPaise(p.amount),
      createdAt: p.createdAt,
    }))
  );

  const bulkOps = [];
  for (const credit of credits) {
    const alloc = allocations.get(String(credit._id));
    if (!alloc) continue;
    const remRupees = paiseToRupees(alloc.remainingPaise);
    const needsUpdate =
      credit.remainingPaise !== alloc.remainingPaise ||
      credit.remainingAmount !== remRupees ||
      credit.status !== alloc.status ||
      (alloc.status === "paid" && !credit.settledAt);

    if (needsUpdate) {
      const update = {
        remainingPaise: alloc.remainingPaise,
        remainingAmount: remRupees,
        status: alloc.status,
      };
      if (alloc.status === "paid" && !credit.settledAt) {
        update.settledAt = alloc.settledAt ? new Date(alloc.settledAt) : new Date();
      } else if (alloc.status !== "paid" && credit.settledAt) {
        update.settledAt = null;
      }
      bulkOps.push({
        updateOne: { filter: { _id: credit._id }, update: { $set: update } },
      });
    }
  }

  if (bulkOps.length > 0) {
    await Entry.bulkWrite(bulkOps, session ? { session } : {});
  }

  const totalOwed = paiseToRupees(totalOwedPaise);
  const advanceBalance = paiseToRupees(advancePaise);

  await Customer.findOneAndUpdate(
    { _id: customerId },
    { $set: { totalOwedPaise, totalOwed, advancePaise, advanceBalance } },
    session ? { session } : {}
  );

  return { totalOwedPaise, totalOwed, advancePaise, advanceBalance };
};

const buildDeduplicatedPaymentResult = async (
  paymentEntry,
  { expectedEntryId = null, expectedAmountPaise = null, healLedger = false } = {}
) => {
  if (
    expectedEntryId &&
    paymentEntry.linkedEntryId &&
    String(paymentEntry.linkedEntryId) !== String(expectedEntryId)
  ) {
    const err = new Error("Idempotency key was already used for a different credit entry.");
    err.statusCode = 409;
    throw err;
  }
  if (expectedAmountPaise !== null && paymentEntry.amountPaise !== expectedAmountPaise) {
    const err = new Error("Idempotency key was already used with a different payment amount.");
    err.statusCode = 409;
    throw err;
  }

  let healedBalances = null;
  if (healLedger && paymentEntry.customerId) {
    healedBalances = await reconcileCustomerLedger(paymentEntry.customerId);
  }

  const [linkedCredit, customer, riskScore] = await Promise.all([
    paymentEntry.linkedEntryId
      ? Entry.findOne({ _id: paymentEntry.linkedEntryId, userId: paymentEntry.userId })
      : null,
    Customer.findOne({ _id: paymentEntry.customerId, userId: paymentEntry.userId }),
    paymentEntry.customerId ? calculateRisk(paymentEntry.customerId) : Promise.resolve("low"),
  ]);

  const totalOwed = healedBalances?.totalOwed ?? customer?.totalOwed ?? 0;
  const totalOwedPaise = healedBalances?.totalOwedPaise ?? customer?.totalOwedPaise ?? 0;
  const advanceBalance = healedBalances?.advanceBalance ?? customer?.advanceBalance ?? 0;
  const advancePaise = healedBalances?.advancePaise ?? customer?.advancePaise ?? 0;

  return {
    paymentEntry,
    updatedEntry: linkedCredit,
    summary: {
      amountPaid: paymentEntry.amount,
      amountPaidPaise: paymentEntry.amountPaise,
      remainingAmount: linkedCredit?.remainingAmount ?? 0,
      remainingPaise: linkedCredit?.remainingPaise ?? 0,
      totalOwed,
      totalOwedPaise,
      advanceBalance,
      advancePaise,
      status: linkedCredit?.status ?? "paid",
      fullySettled: linkedCredit?.status === "paid",
      overpaymentRecordedAsAdvance: advancePaise > 0,
      riskScore,
      deduplicated: true,
    },
  };
};

/**
 * Records a payment (partial, full, or overpayment -> advance balance) against a credit entry.
 * Guarantees idempotency under concurrent requests and cleanly falls back on standalone MongoDB.
 */
const processPayment = async ({
  entryId,
  amountPaid,
  paymentMethod = "cash",
  userId,
  actor = { name: "Owner Desk", role: "owner" },
  idempotencyKey = null,
}) => {
  const valid = validatePositiveRupees(amountPaid);
  if (!valid.valid) {
    const err = new Error(valid.message);
    err.statusCode = 400;
    throw err;
  }

  if (!userId) {
    const err = new Error("Authenticated merchant identity is required.");
    err.statusCode = 401;
    throw err;
  }

  const normalizedMethod = ["cash", "upi", "bank", "other"].includes(paymentMethod)
    ? paymentMethod
    : "cash";
  const normalizedKey = normalizeIdempotencyKey(idempotencyKey);
  const requestHash = normalizedKey
    ? computePaymentRequestHash({ entryId, amountPaise: valid.amountPaise, paymentMethod: normalizedMethod })
    : null;

  let claimDoc = null;

  if (normalizedKey) {
    // Fast pre-check for existing active payment entry (covers post-TTL replays)
    const existingPay = await Entry.findOne({ userId, idempotencyKey: normalizedKey, deletedAt: null });
    if (existingPay) {
      return buildDeduplicatedPaymentResult(existingPay, {
        expectedEntryId: entryId,
        expectedAmountPaise: valid.amountPaise,
        healLedger: false,
      });
    }

    // Atomic pre-claim using unique index on IdempotencyKey { userId, scope, key }
    for (let claimTry = 0; claimTry < 2; claimTry += 1) {
      try {
        claimDoc = await IdempotencyKey.create({
          userId,
          scope: "payment",
          key: normalizedKey,
          requestHash,
          status: "processing",
        });
        break;
      } catch (claimErr) {
        if (claimErr.code !== 11000) throw claimErr;

        const existingClaim = await IdempotencyKey.findOne({
          userId,
          scope: "payment",
          key: normalizedKey,
        });

        if (existingClaim && existingClaim.requestHash !== requestHash) {
          const err = new Error("Idempotency key was already used for a different payment request.");
          err.statusCode = 409;
          throw err;
        }

        if (existingClaim?.status === "completed" && existingClaim.entryId) {
          const completedEntry = await Entry.findOne({
            _id: existingClaim.entryId,
            userId,
            deletedAt: null,
          });
          if (completedEntry) {
            return buildDeduplicatedPaymentResult(completedEntry, {
              expectedEntryId: entryId,
              expectedAmountPaise: valid.amountPaise,
              healLedger: false,
            });
          }
          // Prior payment was soft-deleted; recycle stale claim once
          await IdempotencyKey.deleteOne({ _id: existingClaim._id });
          continue;
        }

        if (existingClaim?.status === "processing") {
          for (let poll = 0; poll < 4; poll += 1) {
            await new Promise((r) => setTimeout(r, 80));
            const polledClaim = await IdempotencyKey.findOne({ _id: existingClaim._id });
            if (!polledClaim) break;
            if (polledClaim.status === "completed" && polledClaim.entryId) {
              const completedEntry = await Entry.findOne({
                _id: polledClaim.entryId,
                userId,
                deletedAt: null,
              });
              if (completedEntry) {
                return buildDeduplicatedPaymentResult(completedEntry, {
                  expectedEntryId: entryId,
                  expectedAmountPaise: valid.amountPaise,
                  healLedger: false,
                });
              }
            }
            const polledEntry = await Entry.findOne({
              userId,
              idempotencyKey: normalizedKey,
              deletedAt: null,
            });
            if (polledEntry) {
              return buildDeduplicatedPaymentResult(polledEntry, {
                expectedEntryId: entryId,
                expectedAmountPaise: valid.amountPaise,
                healLedger: true,
              });
            }
          }

          const inProgressErr = new Error(
            "Duplicate payment request is already in progress. Please retry in a moment."
          );
          inProgressErr.statusCode = 409;
          throw inProgressErr;
        }
      }
    }
  }

  try {
    const txResult = await connectDB.runWithOptionalTransaction(async (session) => {
      const creditQuery = Entry.findOne({
        _id: entryId,
        userId,
        type: "credit",
        deletedAt: null,
      });
      if (session) creditQuery.session(session);
      const creditEntry = await creditQuery;

      if (!creditEntry) {
        const err = new Error("Credit entry not found or access denied.");
        err.statusCode = 404;
        throw err;
      }

      const paymentPayload = {
        customerId: creditEntry.customerId,
        userId,
        amountPaise: valid.amountPaise,
        amount: valid.amountRupees,
        remainingPaise: 0,
        remainingAmount: 0,
        type: "payment",
        status: "paid",
        settledAt: new Date(),
        linkedEntryId: creditEntry._id,
        paymentMethod: normalizedMethod,
        dueDate: null,
        note: `Payment via ${normalizedMethod.toUpperCase()}`,
        recordedBy: actor.name || "Owner Desk",
        recordedByRole: actor.role === "munim" ? "munim" : "owner",
        ...(normalizedKey ? { idempotencyKey: normalizedKey } : {}),
      };

      const [paymentEntry] = await Entry.create([paymentPayload], session ? { session } : {});
      const balances = await reconcileCustomerLedger(creditEntry.customerId, session);

      await AuditLog.create(
        [
          {
            userId,
            actorName: actor.name || "Owner Desk",
            actorRole: actor.role === "munim" ? "munim" : "owner",
            action: "entry.payment",
            entityType: "Entry",
            entityId: String(paymentEntry._id),
            summary: `Payment ₹${valid.amountRupees} (${normalizedMethod}) applied to credit ${String(creditEntry._id)}`,
            metadata: {
              linkedEntryId: String(creditEntry._id),
              amountPaise: valid.amountPaise,
              advancePaise: balances.advancePaise,
            },
          },
        ],
        session ? { session } : {}
      );

      return { creditEntry, paymentEntry, balances };
    });

    if (claimDoc) {
      await IdempotencyKey.updateOne(
        { _id: claimDoc._id },
        { $set: { status: "completed", entryId: txResult.paymentEntry._id } }
      );
    }

    const [updatedEntry, riskScore] = await Promise.all([
      Entry.findById(txResult.creditEntry._id),
      calculateRisk(txResult.creditEntry.customerId),
    ]);

    return {
      paymentEntry: txResult.paymentEntry,
      updatedEntry,
      summary: {
        amountPaid: valid.amountRupees,
        amountPaidPaise: valid.amountPaise,
        remainingAmount: updatedEntry?.remainingAmount ?? 0,
        remainingPaise: updatedEntry?.remainingPaise ?? 0,
        totalOwed: txResult.balances.totalOwed,
        totalOwedPaise: txResult.balances.totalOwedPaise,
        advanceBalance: txResult.balances.advanceBalance,
        advancePaise: txResult.balances.advancePaise,
        status: updatedEntry?.status ?? "paid",
        fullySettled: updatedEntry?.status === "paid",
        overpaymentRecordedAsAdvance: txResult.balances.advancePaise > 0,
        riskScore,
      },
    };
  } catch (err) {
    // Defense-in-depth: if Entry's unique index caught a concurrent insert, recover and replay cleanly
    if (err.code === 11000 && normalizedKey) {
      const winningPay = await Entry.findOne({ userId, idempotencyKey: normalizedKey, deletedAt: null });
      if (winningPay) {
        if (claimDoc) {
          await IdempotencyKey.updateOne(
            { _id: claimDoc._id },
            { $set: { status: "completed", entryId: winningPay._id } }
          ).catch(() => {});
        }
        return buildDeduplicatedPaymentResult(winningPay, {
          expectedEntryId: entryId,
          expectedAmountPaise: valid.amountPaise,
          healLedger: true,
        });
      }
    }

    if (claimDoc) {
      await IdempotencyKey.deleteOne({ _id: claimDoc._id, status: "processing" }).catch(() => {});
    }
    throw err;
  }
};

const recalculateCustomerOwed = async (customerId) => {
  const balances = await reconcileCustomerLedger(customerId);
  return balances.totalOwed;
};

module.exports = {
  processPayment,
  recalculateCustomerOwed,
  reconcileCustomerLedger,
  normalizeIdempotencyKey,
};
