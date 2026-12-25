"use strict";

/**
 * paymentService.js
 * Authoritative FIFO payment allocation in integer paise.
 * Supports partial payments, explicit overpayment stored as customer advanceBalance,
 * soft-delete filtering, and MongoDB transactions (when replica set is available).
 */

const mongoose = require("mongoose");
const Entry = require("../models/Entry");
const Customer = require("../models/Customer");
const AuditLog = require("../models/AuditLog");
const { calculateRisk } = require("./riskService");
const {
  computeFIFOBalancesPaise,
  paiseToRupees,
  rupeesToPaise,
  validatePositiveRupees,
} = require("../utils/money");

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

/**
 * Records a payment (partial, full, or overpayment -> advance balance) against a credit entry.
 * Uses a MongoDB transaction when supported.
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

  // Idempotency check
  if (idempotencyKey) {
    const existingPay = await Entry.findOne({ userId, idempotencyKey, deletedAt: null });
    if (existingPay) {
      const linkedCredit = existingPay.linkedEntryId
        ? await Entry.findOne({ _id: existingPay.linkedEntryId, userId })
        : null;
      const customer = await Customer.findOne({ _id: existingPay.customerId, userId });
      return {
        paymentEntry: existingPay,
        updatedEntry: linkedCredit,
        summary: {
          amountPaid: existingPay.amount,
          amountPaidPaise: existingPay.amountPaise,
          remainingAmount: linkedCredit?.remainingAmount ?? 0,
          remainingPaise: linkedCredit?.remainingPaise ?? 0,
          advanceBalance: customer?.advanceBalance ?? 0,
          advancePaise: customer?.advancePaise ?? 0,
          status: linkedCredit?.status ?? "paid",
          fullySettled: linkedCredit?.status === "paid",
          deduplicated: true,
        },
      };
    }
  }

  const creditEntry = await Entry.findOne({
    _id: entryId,
    userId,
    type: "credit",
    deletedAt: null,
  });
  if (!creditEntry) {
    const err = new Error("Credit entry not found or access denied.");
    err.statusCode = 404;
    throw err;
  }

  let session = null;
  let useTx = false;
  try {
    session = await mongoose.startSession();
    session.startTransaction();
    useTx = true;
  } catch {
    // Standalone MongoDB instances don't support multi-doc transactions
    session = null;
    useTx = false;
  }

  try {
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
      ...(idempotencyKey ? { idempotencyKey } : {}),
    };

    const [paymentEntry] = await Entry.create([paymentPayload], useTx ? { session } : {});
    const balances = await reconcileCustomerLedger(creditEntry.customerId, useTx ? session : null);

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
      useTx ? { session } : {}
    );

    if (useTx) {
      await session.commitTransaction();
      session.endSession();
    }

    const [updatedEntry, riskScore] = await Promise.all([
      Entry.findById(creditEntry._id),
      calculateRisk(creditEntry.customerId),
    ]);

    return {
      paymentEntry,
      updatedEntry,
      summary: {
        amountPaid: valid.amountRupees,
        amountPaidPaise: valid.amountPaise,
        remainingAmount: updatedEntry?.remainingAmount ?? 0,
        remainingPaise: updatedEntry?.remainingPaise ?? 0,
        totalOwed: balances.totalOwed,
        totalOwedPaise: balances.totalOwedPaise,
        advanceBalance: balances.advanceBalance,
        advancePaise: balances.advancePaise,
        status: updatedEntry?.status ?? "paid",
        fullySettled: updatedEntry?.status === "paid",
        overpaymentRecordedAsAdvance: balances.advancePaise > 0,
        riskScore,
      },
    };
  } catch (err) {
    if (useTx && session) {
      try {
        await session.abortTransaction();
        session.endSession();
      } catch {}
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
};
