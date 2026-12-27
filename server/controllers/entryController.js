"use strict";

/**
 * entryController.js
 * Authoritative ledger entry controller on the canonical Express backend.
 * - Derives merchant userId strictly from verified req.user.id (never req.body.userId).
 * - Accepts cashbook_in/cashbook_out entries without requiring a customer.
 * - Enforces server-side idempotency keys and soft deletes with audit history.
 * - Blocks direct status='paid' mutation on credits without a payment record.
 */

const mongoose = require("mongoose");
const crypto = require("crypto");
const Entry = require("../models/Entry");
const Customer = require("../models/Customer");
const AuditLog = require("../models/AuditLog");
const User = require("../models/User");
const IdempotencyKey = require("../models/IdempotencyKey");
const connectDB = require("../config/db");
const asyncHandler = require("../middleware/asyncHandler");
const { calculateRisk } = require("../services/riskService");
const {
  processPayment,
  reconcileCustomerLedger,
  normalizeIdempotencyKey,
} = require("../services/paymentService");
const { generateReceipt } = require("../services/receiptService");
const { validatePositiveRupees, rupeesToPaise, paiseToRupees } = require("../utils/money");
const { normalizeIndianPhone10 } = require("../utils/phone");
const { parseISTDate, resolveEntryTimestamp } = require("../utils/istDate");
const { generatePassbookToken } = require("../utils/crypto");
const { findMatchingCustomer } = require("../utils/nameMatcher");
const { resolveBranchScope, extractBranchParam, applyBranchFilter, branchIdForCreate } = require("../utils/branchScope");

const DUPLICATE_WINDOW_MS = 10 * 1000;
const ALLOWED_TYPES = ["credit", "payment", "cashbook_in", "cashbook_out", "adjustment"];

const isDuplicateEntry = async (userId, customerId, amountPaise) => {
  if (!customerId) return false;
  const since = new Date(Date.now() - DUPLICATE_WINDOW_MS);
  const existing = await Entry.findOne({
    userId,
    customerId,
    amountPaise,
    deletedAt: null,
    createdAt: { $gte: since },
  });
  return Boolean(existing);
};

const resolveCustomer = async ({ customerId, customerName, userId, phone, branchId = null }, session, res) => {
  if (customerId) {
    if (!mongoose.Types.ObjectId.isValid(customerId)) {
      res.status(400).json({ success: false, message: "Invalid customerId." });
      return null;
    }
    const query = Customer.findOne({ _id: customerId, userId, isActive: true });
    if (session) query.session(session);
    const customer = await query;
    if (!customer) {
      res.status(404).json({ success: false, message: "Customer not found or access denied." });
      return null;
    }
    return { customer, isNew: false };
  }

  if (customerName && String(customerName).trim()) {
    const cleanName = String(customerName).trim().slice(0, 100);
    const nameRegex = new RegExp(`^${cleanName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
    const query = Customer.findOne({ userId, name: nameRegex, isActive: true });
    if (session) query.session(session);
    let customer = await query;
    if (customer) return { customer, isNew: false };

    // Cross-script phonetic match (e.g. "रमेश" <-> "Ramesh", "રમેશ", "রমেশ", etc.)
    const listQuery = Customer.find({ userId, isActive: true });
    if (session) listQuery.session(session);
    const activeCustomers = await listQuery;
    const phoneticHit = findMatchingCustomer(activeCustomers, cleanName);
    if (phoneticHit) return { customer: phoneticHit, isNew: false };

    let normalizedPhone = null;
    if (phone !== undefined && phone !== null && String(phone).trim() !== "") {
      normalizedPhone = normalizeIndianPhone10(phone);
      if (!normalizedPhone) {
        res.status(400).json({ success: false, message: "Enter a valid 10-digit Indian mobile number." });
        return null;
      }
      const dupPhone = activeCustomers.find(
        (c) => c.phone && normalizeIndianPhone10(c.phone) === normalizedPhone
      );
      if (dupPhone) {
        res.status(409).json({
          success: false,
          message: `A customer with this phone number already exists (${dupPhone.name}).`,
        });
        return null;
      }
    }
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const payload = {
      userId,
      branchId: branchId || null,
      name: cleanName,
      phone: normalizedPhone,
      riskScore: "low",
      passbookToken: generatePassbookToken(),
      passbookExpiresAt: expiresAt,
      passbookRevoked: false,
    };
    const [created] = await Customer.create([payload], session ? { session } : {});
    return { customer: created, isNew: true };
  }

  res.status(400).json({ success: false, message: "customerId or customerName is required." });
  return null;
};

const selfHealCustomerBalances = async (customerId, session = null) => {
  const result = await reconcileCustomerLedger(customerId, session);
  return result.totalOwed;
};

const normalizePaymentMethod = (body) => {
  const raw = body.paymentMethod || body.paymentMode || "cash";
  return ["cash", "upi", "bank", "other"].includes(raw) ? raw : "cash";
};

// POST /api/entries
const createEntry = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const {
    customerId,
    customerName,
    amount,
    type,
    dueDate,
    transactionDate,
    note,
    voiceTranscript,
    proofUrl,
    phone,
    customerPhone,
    idempotencyKey: bodyIdempKey,
  } = req.body || {};
  const resolvedPhone = phone ?? customerPhone;

  const idempotencyKey =
    normalizeIdempotencyKey(req.headers["idempotency-key"]) ||
    normalizeIdempotencyKey(bodyIdempKey);

  if (!type || !ALLOWED_TYPES.includes(type)) {
    return res.status(400).json({
      success: false,
      message: `type must be one of: ${ALLOWED_TYPES.join(", ")}.`,
    });
  }

  const amtCheck = validatePositiveRupees(amount);
  if (!amtCheck.valid) {
    return res.status(400).json({ success: false, message: amtCheck.message });
  }

  // Idempotency deduplication check before any write
  if (idempotencyKey) {
    const existing = await Entry.findOne({ userId, idempotencyKey, deletedAt: null }).populate(
      "customerId",
      "name phone totalOwed totalOwedPaise advanceBalance riskScore"
    );
    if (existing) {
      return res.status(200).json({
        success: true,
        data: { entry: existing, customer: existing.customerId || null, deduplicated: true },
      });
    }
  }

  const branchScope = await resolveBranchScope(extractBranchParam(req, req.body?.branchId), userId);
  const resolvedBranchId = branchIdForCreate(branchScope);
  const isCashbook = type === "cashbook_in" || type === "cashbook_out";
  const paymentMethod = type === "credit" ? "cash" : normalizePaymentMethod(req.body || {});
  const parsedDueDate = type === "payment" ? null : dueDate ? parseISTDate(dueDate) : null;
  const entryTimestamp = resolveEntryTimestamp(transactionDate);

  // Cashbook entries require NO customer (fixes SRK-012)
  if (isCashbook) {
    try {
      const entry = await Entry.create({
        customerId: null,
        userId,
        branchId: resolvedBranchId,
        amountPaise: amtCheck.amountPaise,
        amount: amtCheck.amountRupees,
        remainingPaise: 0,
        remainingAmount: 0,
        type,
        status: "paid",
        settledAt: entryTimestamp,
        paymentMethod,
        dueDate: parsedDueDate,
        note: note ? String(note).trim().slice(0, 500) : null,
        voiceTranscript: voiceTranscript ? String(voiceTranscript).trim().slice(0, 1000) : null,
        proofUrl: proofUrl || null,
        recordedBy: req.user.actorName || "Owner Desk",
        recordedByRole: req.user.role === "munim" ? "munim" : "owner",
        createdAt: entryTimestamp,
        ...(idempotencyKey ? { idempotencyKey } : {}),
      });

      await AuditLog.create({
        userId,
        actorName: req.user.actorName || "Owner Desk",
        actorRole: req.user.role === "munim" ? "munim" : "owner",
        action: "entry.create",
        entityType: "Entry",
        entityId: String(entry._id),
        summary: `${type} ₹${amtCheck.amountRupees}${entry.note ? ` — ${entry.note}` : ""}`,
      });

      return res.status(201).json({ success: true, data: { entry } });
    } catch (err) {
      if (err.code === 11000 && idempotencyKey) {
        const winning = await Entry.findOne({ userId, idempotencyKey, deletedAt: null });
        if (winning) {
          return res.status(200).json({
            success: true,
            data: { entry: winning, customer: null, deduplicated: true },
          });
        }
      }
      throw err;
    }
  }

  // Ledger entry (credit / payment / adjustment) requires customer
  if (!customerId && (!customerName || !String(customerName).trim())) {
    return res.status(400).json({
      success: false,
      message: "customerId or customerName is required for customer ledger entries.",
    });
  }

  if (!idempotencyKey && customerId && mongoose.Types.ObjectId.isValid(customerId)) {
    if (await isDuplicateEntry(userId, customerId, amtCheck.amountPaise)) {
      return res.status(409).json({
        success: false,
        message: "Duplicate entry detected. Please wait a moment.",
      });
    }
  }

  let claimDoc = null;
  if (idempotencyKey) {
    const entryHash = crypto
      .createHash("sha256")
      .update(
        JSON.stringify({
          customerId: customerId || null,
          customerName: customerName ? String(customerName).trim().toLowerCase() : null,
          type,
          amountPaise: amtCheck.amountPaise,
        })
      )
      .digest("hex");

    for (let claimTry = 0; claimTry < 2; claimTry += 1) {
      try {
        claimDoc = await IdempotencyKey.create({
          userId,
          scope: "entry",
          key: idempotencyKey,
          requestHash: entryHash,
          status: "processing",
        });
        break;
      } catch (claimErr) {
        if (claimErr.code !== 11000) throw claimErr;
        const existingClaim = await IdempotencyKey.findOne({
          userId,
          scope: "entry",
          key: idempotencyKey,
        });
        if (existingClaim && existingClaim.requestHash !== entryHash) {
          return res.status(409).json({
            success: false,
            message: "Idempotency key was already used for a different entry.",
          });
        }
        if (existingClaim?.status === "completed" && existingClaim.entryId) {
          const winning = await Entry.findOne({
            _id: existingClaim.entryId,
            userId,
            deletedAt: null,
          }).populate("customerId", "name phone totalOwed totalOwedPaise advanceBalance riskScore");
          if (winning) {
            return res.status(200).json({
              success: true,
              data: { entry: winning, customer: winning.customerId || null, deduplicated: true },
            });
          }
          await IdempotencyKey.deleteOne({ _id: existingClaim._id });
          continue;
        }
        if (existingClaim?.status === "processing") {
          for (let poll = 0; poll < 4; poll += 1) {
            await new Promise((r) => setTimeout(r, 80));
            const polledEntry = await Entry.findOne({
              userId,
              idempotencyKey,
              deletedAt: null,
            }).populate("customerId", "name phone totalOwed totalOwedPaise advanceBalance riskScore");
            if (polledEntry) {
              if (polledEntry.customerId?._id) {
                await reconcileCustomerLedger(polledEntry.customerId._id);
              }
              return res.status(200).json({
                success: true,
                data: {
                  entry: polledEntry,
                  customer: polledEntry.customerId || null,
                  deduplicated: true,
                },
              });
            }
          }
          return res.status(409).json({
            success: false,
            message: "Duplicate entry request is already in progress. Please retry shortly.",
          });
        }
      }
    }
  }

  try {
    const txOut = await connectDB.runWithOptionalTransaction(async (session) => {
      const resolved = await resolveCustomer(
        { customerId, customerName, userId, phone: resolvedPhone, branchId: resolvedBranchId },
        session,
        res
      );
      if (!resolved) {
        return { abortedResponseSent: true };
      }

      const { customer, isNew } = resolved;
      // Server always derives authoritative initial status (SRK-021)
      const serverStatus =
        type === "credit"
          ? parsedDueDate && parsedDueDate.getTime() < Date.now()
            ? "overdue"
            : "pending"
          : "paid";

      const entryBranch = resolvedBranchId || customer.branchId || null;

      const [entry] = await Entry.create(
        [
          {
            customerId: customer._id,
            userId,
            branchId: entryBranch,
            amountPaise: amtCheck.amountPaise,
            amount: amtCheck.amountRupees,
            remainingPaise: type === "credit" ? amtCheck.amountPaise : 0,
            remainingAmount: type === "credit" ? amtCheck.amountRupees : 0,
            type,
            status: serverStatus,
            settledAt: type === "payment" ? entryTimestamp : null,
            paymentMethod,
            dueDate: parsedDueDate,
            note: note ? String(note).trim().slice(0, 500) : null,
            voiceTranscript: voiceTranscript ? String(voiceTranscript).trim().slice(0, 1000) : null,
            proofUrl: proofUrl || null,
            recordedBy: req.user.actorName || "Owner Desk",
            recordedByRole: req.user.role === "munim" ? "munim" : "owner",
            createdAt: entryTimestamp,
            ...(idempotencyKey ? { idempotencyKey } : {}),
          },
        ],
        session ? { session } : {}
      );

      const balances = await reconcileCustomerLedger(customer._id, session);

      await AuditLog.create(
        [
          {
            userId,
            actorName: req.user.actorName || "Owner Desk",
            actorRole: req.user.role === "munim" ? "munim" : "owner",
            action: "entry.create",
            entityType: "Entry",
            entityId: String(entry._id),
            summary: `${type} ₹${amtCheck.amountRupees} for ${customer.name}`,
            metadata: { amountPaise: amtCheck.amountPaise, type, customerId: String(customer._id) },
          },
        ],
        session ? { session } : {}
      );

      return { abortedResponseSent: false, entry, customer, isNew, balances };
    });

    if (txOut.abortedResponseSent) {
      if (claimDoc) {
        await IdempotencyKey.deleteOne({ _id: claimDoc._id, status: "processing" }).catch(() => {});
      }
      return;
    }

    if (claimDoc) {
      await IdempotencyKey.updateOne(
        { _id: claimDoc._id },
        { $set: { status: "completed", entryId: txOut.entry._id } }
      );
    }

    const { entry, customer, isNew, balances } = txOut;
    const riskScore = await calculateRisk(customer._id);
    const populated = await Entry.findById(entry._id).populate(
      "customerId",
      "name phone totalOwed totalOwedPaise advanceBalance riskScore"
    );

    return res.status(201).json({
      success: true,
      data: {
        entry: populated,
        customer: {
          _id: customer._id,
          name: customer.name,
          phone: customer.phone || null,
          totalOwed: balances.totalOwed,
          totalOwedPaise: balances.totalOwedPaise,
          advanceBalance: balances.advanceBalance,
          advancePaise: balances.advancePaise,
          riskScore,
          isNew,
        },
      },
    });
  } catch (err) {
    if (err.code === 11000 && idempotencyKey) {
      const winning = await Entry.findOne({ userId, idempotencyKey, deletedAt: null }).populate(
        "customerId",
        "name phone totalOwed totalOwedPaise advanceBalance riskScore"
      );
      if (winning) {
        if (winning.customerId?._id) {
          await reconcileCustomerLedger(winning.customerId._id);
        }
        if (claimDoc) {
          await IdempotencyKey.updateOne(
            { _id: claimDoc._id },
            { $set: { status: "completed", entryId: winning._id } }
          ).catch(() => {});
        }
        return res.status(200).json({
          success: true,
          data: { entry: winning, customer: winning.customerId || null, deduplicated: true },
        });
      }
    }
    if (claimDoc) {
      await IdempotencyKey.deleteOne({ _id: claimDoc._id, status: "processing" }).catch(() => {});
    }
    throw err;
  }
});

// POST /api/entries/batch — strictly pre-validated & atomic (rejects unresolved items with zero partial writes)
const createEntriesBatch = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { entries: batch } = req.body || {};
  if (!Array.isArray(batch) || batch.length === 0) {
    return res.status(400).json({ success: false, message: "entries array is required." });
  }
  if (batch.length > 50) {
    return res.status(400).json({ success: false, message: "A batch cannot exceed 50 entries." });
  }

  const branchScope = await resolveBranchScope(extractBranchParam(req, req.body?.branchId), userId);
  const resolvedBranchId = branchIdForCreate(branchScope);

  const errors = [];
  const validated = [];

  for (let i = 0; i < batch.length; i += 1) {
    const item = batch[i] || {};
    if (item.needsClarification === true) {
      errors.push({ index: i, message: "Entry needs clarification before saving." });
      continue;
    }
    const rawType = typeof item.type === "string" ? item.type.trim() : "";
    if (!rawType || !ALLOWED_TYPES.includes(rawType)) {
      errors.push({ index: i, message: "Valid entry type is required (credit, payment, cashbook_in, cashbook_out)." });
      continue;
    }
    const amtCheck = validatePositiveRupees(item.amount);
    if (!amtCheck.valid) {
      errors.push({ index: i, message: amtCheck.message });
      continue;
    }
    const isCashbook = rawType === "cashbook_in" || rawType === "cashbook_out";
    if (!isCashbook) {
      const hasCustId = item.customerId && mongoose.Types.ObjectId.isValid(item.customerId);
      const hasCustName = typeof item.customerName === "string" && item.customerName.trim().length > 0;
      if (!hasCustId && !hasCustName) {
        errors.push({ index: i, message: "Customer name or ID is required." });
        continue;
      }
      if (item.customerId && !hasCustId) {
        errors.push({ index: i, message: "Invalid customerId." });
        continue;
      }
    }
    if (item.phone !== undefined && item.phone !== null && String(item.phone).trim() !== "") {
      if (!normalizeIndianPhone10(item.phone)) {
        errors.push({ index: i, message: "Enter a valid 10-digit Indian mobile number." });
        continue;
      }
    }
    const itemBranchScope =
      item.branchId !== undefined && item.branchId !== null && String(item.branchId).trim() !== ""
        ? await resolveBranchScope(item.branchId, userId)
        : branchScope;

    validated.push({
      index: i,
      type: rawType,
      isCashbook,
      amtCheck,
      paymentMethod: rawType === "credit" ? "cash" : normalizePaymentMethod(item),
      parsedDueDate: rawType === "payment" ? null : item.dueDate ? parseISTDate(item.dueDate) : null,
      entryTimestamp: resolveEntryTimestamp(item.transactionDate ?? req.body?.transactionDate),
      customerId: item.customerId || null,
      customerName: item.customerName ? String(item.customerName).trim().slice(0, 100) : null,
      phone: item.phone ? normalizeIndianPhone10(item.phone) : null,
      note: item.note ? String(item.note).trim().slice(0, 500) : null,
      voiceTranscript: item.voiceTranscript ? String(item.voiceTranscript).trim().slice(0, 1000) : null,
      branchId: branchIdForCreate(itemBranchScope) ?? resolvedBranchId,
    });
  }

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      code: "BATCH_VALIDATION_FAILED",
      message: "Batch rejected: resolve flagged entries before saving.",
      errors,
    });
  }

  const txOut = await connectDB.runWithOptionalTransaction(async (session) => {
    const created = [];
    const touchedCustomerIds = new Set();

    for (const v of validated) {
      let customerId = null;
      let entryBranch = v.branchId || null;
      if (!v.isCashbook) {
        let cust = null;
        if (v.customerId) {
          const q = Customer.findOne({ _id: v.customerId, userId, isActive: true });
          if (session) q.session(session);
          cust = await q;
          if (!cust) {
            const err = new Error(`Customer not found for entry #${v.index + 1}.`);
            err.statusCode = 404;
            err.isOperational = true;
            throw err;
          }
        } else {
          const nameRegex = new RegExp(`^${v.customerName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
          const q = Customer.findOne({ userId, name: nameRegex, isActive: true });
          if (session) q.session(session);
          cust = await q;
          if (!cust) {
            const listQ = Customer.find({ userId, isActive: true });
            if (session) listQ.session(session);
            const activeCustomers = await listQ;
            cust = findMatchingCustomer(activeCustomers, v.customerName);
          }
          if (!cust) {
            const [createdCust] = await Customer.create(
              [
                {
                  userId,
                  branchId: entryBranch,
                  name: v.customerName,
                  phone: v.phone,
                  passbookToken: generatePassbookToken(),
                  passbookExpiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
                },
              ],
              session ? { session } : {}
            );
            cust = createdCust;
          }
        }
        customerId = cust._id;
        entryBranch = entryBranch || cust.branchId || null;
        touchedCustomerIds.add(String(customerId));
      }

      const [entry] = await Entry.create(
        [
          {
            userId,
            branchId: entryBranch,
            customerId,
            amountPaise: v.amtCheck.amountPaise,
            amount: v.amtCheck.amountRupees,
            remainingPaise: v.type === "credit" ? v.amtCheck.amountPaise : 0,
            remainingAmount: v.type === "credit" ? v.amtCheck.amountRupees : 0,
            type: v.type,
            status: v.type === "credit" ? "pending" : "paid",
            settledAt: v.type === "credit" ? null : v.entryTimestamp,
            paymentMethod: v.paymentMethod,
            dueDate: v.parsedDueDate,
            note: v.note,
            voiceTranscript: v.voiceTranscript,
            recordedBy: req.user.actorName || "Owner Desk",
            recordedByRole: req.user.role === "munim" ? "munim" : "owner",
            createdAt: v.entryTimestamp,
          },
        ],
        session ? { session } : {}
      );
      created.push(entry);
    }

    for (const cid of touchedCustomerIds) {
      await reconcileCustomerLedger(cid, session);
    }
    return { created, touchedCustomerIds: Array.from(touchedCustomerIds) };
  });

  for (const cid of txOut.touchedCustomerIds) {
    await calculateRisk(cid);
  }

  return res.status(201).json({
    success: true,
    data: { items: txOut.created, count: txOut.created.length, errors: [] },
  });
});

// GET /api/entries
const getEntries = asyncHandler(async (req, res) => {
  const {
    customerId,
    type,
    status,
    hasHistory,
    page = 1,
    limit = 20,
    sort = "-createdAt",
  } = req.query;

  const ALLOWED_SORT = new Set(["createdAt", "-createdAt", "amount", "-amount", "dueDate", "-dueDate"]);
  if (!ALLOWED_SORT.has(sort)) {
    return res.status(400).json({ success: false, message: "Invalid sort field." });
  }

  const branchScope = await resolveBranchScope(extractBranchParam(req), req.user.id);
  const filter = applyBranchFilter({ userId: req.user.id, deletedAt: null }, branchScope);
  if (customerId) {
    if (!mongoose.Types.ObjectId.isValid(customerId)) {
      return res.status(400).json({ success: false, message: "Invalid customerId." });
    }
    filter.customerId = customerId;
  }
  const ALLOWED_STATUS = new Set(["pending", "partial", "overdue", "paid", "disputed"]);
  if (type !== undefined && type !== "") {
    if (typeof type !== "string" || !ALLOWED_TYPES.includes(type)) {
      return res.status(400).json({ success: false, message: "Invalid entry type filter." });
    }
    filter.type = type;
  }
  if (status !== undefined && status !== "") {
    if (typeof status !== "string" || !ALLOWED_STATUS.has(status)) {
      return res.status(400).json({ success: false, message: "Invalid entry status filter." });
    }
    filter.status = status;
  }
  if (hasHistory === "true") filter["history.0"] = { $exists: true };

  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.max(1, Math.min(200, Number(limit) || 20));
  const skip = (safePage - 1) * safeLimit;
  const sortObj = sort.startsWith("-") ? { [sort.slice(1)]: -1 } : { [sort]: 1 };

  const [entries, total] = await Promise.all([
    Entry.find(filter)
      .sort(sortObj)
      .skip(skip)
      .limit(safeLimit)
      .populate("customerId", "name phone totalOwed advanceBalance riskScore"),
    Entry.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: {
      items: entries,
      pagination: {
        total,
        page: safePage,
        limit: safeLimit,
        totalPages: Math.ceil(total / safeLimit),
      },
    },
  });
});

// GET /api/entries/trash
const getTrashEntries = asyncHandler(async (req, res) => {
  const items = await Entry.find({ userId: req.user.id, deletedAt: { $ne: null } })
    .sort({ deletedAt: -1 })
    .populate("customerId", "name phone totalOwed riskScore");
  res.json({ success: true, data: { items, total: items.length } });
});

// GET /api/entries/:id
const getEntryById = asyncHandler(async (req, res) => {
  const entry = await Entry.findOne({ _id: req.params.id, userId: req.user.id, deletedAt: null }).populate(
    "customerId",
    "name phone totalOwed advanceBalance riskScore"
  );
  if (!entry) {
    return res.status(404).json({ success: false, message: "Entry not found or access denied." });
  }
  res.json({ success: true, data: entry });
});

// PATCH /api/entries/:id (edit with audit history)
const updateEntry = asyncHandler(async (req, res) => {
  const entry = await Entry.findOne({ _id: req.params.id, userId: req.user.id, deletedAt: null });
  if (!entry) {
    return res.status(404).json({ success: false, message: "Entry not found or access denied." });
  }

  const body = req.body || {};
  const before = {
    amount: entry.amount,
    type: entry.type,
    note: entry.note,
    dueDate: entry.dueDate,
    paymentMethod: entry.paymentMethod,
  };
  const changes = [];

  if (body.amount !== undefined) {
    const check = validatePositiveRupees(body.amount);
    if (!check.valid) return res.status(400).json({ success: false, message: check.message });
    if (check.amountPaise !== entry.amountPaise) {
      changes.push({ field: "amount", from: entry.amount, to: check.amountRupees });
      entry.amountPaise = check.amountPaise;
      entry.amount = check.amountRupees;
    }
  }
  if (body.note !== undefined && body.note !== entry.note) {
    const cleanNote = body.note ? String(body.note).trim().slice(0, 500) : null;
    changes.push({ field: "note", from: entry.note || "", to: cleanNote || "" });
    entry.note = cleanNote;
  }
  if (body.dueDate !== undefined) {
    const nextDue = body.dueDate ? parseISTDate(body.dueDate) : null;
    if (String(nextDue) !== String(entry.dueDate)) {
      changes.push({ field: "dueDate", from: entry.dueDate || "", to: nextDue || "" });
      entry.dueDate = nextDue;
    }
  }
  if (entry.type !== "credit" && (body.paymentMethod !== undefined || body.paymentMode !== undefined)) {
    const nextMode = normalizePaymentMethod(body);
    if (nextMode !== entry.paymentMethod) {
      changes.push({ field: "paymentMethod", from: entry.paymentMethod, to: nextMode });
      entry.paymentMethod = nextMode;
    }
  }

  if (changes.length > 0) {
    entry.history.push({
      editedAt: new Date(),
      editedBy: req.user.actorName || "Owner Desk",
      changes,
      before,
    });
    await entry.save();
    if (entry.customerId) {
      await reconcileCustomerLedger(entry.customerId);
      await calculateRisk(entry.customerId);
    }
    await AuditLog.create({
      userId: req.user.id,
      actorName: req.user.actorName || "Owner Desk",
      actorRole: req.user.role === "munim" ? "munim" : "owner",
      action: "entry.update",
      entityType: "Entry",
      entityId: String(entry._id),
      summary: `Edited fields: ${changes.map((c) => c.field).join(", ")}`,
    });
  }

  const populated = await Entry.findById(entry._id).populate(
    "customerId",
    "name phone totalOwed advanceBalance riskScore"
  );
  res.json({ success: true, data: populated });
});

// PATCH /api/entries/:id/status
// Never allow marking a credit entry "paid" directly without a payment record (SRK-018).
const updateEntryStatus = asyncHandler(async (req, res) => {
  const { status } = req.body || {};
  const ALLOWED = ["pending", "overdue", "disputed"];

  const entry = await Entry.findOne({ _id: req.params.id, userId: req.user.id, deletedAt: null });
  if (!entry) {
    return res.status(404).json({ success: false, message: "Entry not found or access denied." });
  }

  if (status === "paid" && entry.type === "credit") {
    return res.status(400).json({
      success: false,
      message: "Record a payment via POST /api/entries/:id/pay to mark a credit entry as paid.",
    });
  }

  if (!status || !ALLOWED.includes(status)) {
    return res.status(400).json({
      success: false,
      message: `status must be one of: ${ALLOWED.join(", ")}.`,
    });
  }

  entry.status = status;
  await entry.save();
  if (entry.customerId) {
    await calculateRisk(entry.customerId);
  }
  const populated = await Entry.findById(entry._id).populate(
    "customerId",
    "name phone totalOwed advanceBalance riskScore"
  );
  res.json({ success: true, data: populated });
});

// POST /api/entries/:id/pay
const makePayment = asyncHandler(async (req, res) => {
  const { paidAmount, paymentMethod, paymentMode, idempotencyKey } = req.body || {};
  const resolvedKey =
    normalizeIdempotencyKey(req.headers["idempotency-key"]) ||
    normalizeIdempotencyKey(idempotencyKey);

  const result = await processPayment({
    entryId: req.params.id,
    amountPaid: paidAmount,
    paymentMethod: paymentMethod || paymentMode || "cash",
    userId: req.user.id,
    actor: { name: req.user.actorName || "Owner Desk", role: req.user.role || "owner" },
    idempotencyKey: resolvedKey,
  });

  const customerId = result.updatedEntry?.customerId || result.paymentEntry?.customerId;
  const [customer, merchant] = await Promise.all([
    customerId ? Customer.findOne({ _id: customerId, userId: req.user.id }) : null,
    User.findById(req.user.id).select("shopName upiId"),
  ]);
  const receipt = generateReceipt(result.updatedEntry || result.paymentEntry, customer, merchant);

  return res.status(200).json({
    success: true,
    data: {
      entry: result.updatedEntry,
      paymentEntry: result.paymentEntry,
      summary: result.summary,
      receipt,
    },
  });
});

// GET /api/entries/:id/receipt
const getReceipt = asyncHandler(async (req, res) => {
  const entry = await Entry.findOne({ _id: req.params.id, userId: req.user.id, deletedAt: null });
  if (!entry) {
    return res.status(404).json({ success: false, message: "Entry not found or access denied." });
  }
  const [customer, merchant] = await Promise.all([
    entry.customerId ? Customer.findOne({ _id: entry.customerId, userId: req.user.id }) : null,
    User.findById(req.user.id).select("shopName upiId"),
  ]);
  const receipt = generateReceipt(entry, customer, merchant);
  return res.status(200).json({ success: true, data: receipt });
});

// GET /api/entries/:id/payments
const fetchPaymentHistory = asyncHandler(async (req, res) => {
  const payments = await Entry.find({
    linkedEntryId: req.params.id,
    type: "payment",
    userId: req.user.id,
    deletedAt: null,
  }).sort({ createdAt: -1 });
  return res.status(200).json({ success: true, data: payments });
});

// GET /api/entries/customer/:customerId
const getCustomerEntries = asyncHandler(async (req, res) => {
  const customer = await Customer.findOne({ _id: req.params.customerId, userId: req.user.id });
  if (!customer) {
    return res.status(404).json({ success: false, message: "Customer not found or access denied." });
  }
  const entries = await Entry.find({
    customerId: req.params.customerId,
    userId: req.user.id,
    deletedAt: null,
  }).sort({ createdAt: -1 });
  return res.status(200).json({ success: true, data: entries });
});

// DELETE /api/entries/:id (soft delete -> Trash)
const deleteEntry = asyncHandler(async (req, res) => {
  const entry = await Entry.findOne({ _id: req.params.id, userId: req.user.id, deletedAt: null });
  if (!entry) {
    return res.status(404).json({ success: false, message: "Entry not found or access denied." });
  }
  entry.deletedAt = new Date();
  entry.deletedBy = req.user.actorName || "Owner Desk";
  await entry.save();

  if (entry.customerId) {
    await reconcileCustomerLedger(entry.customerId);
    await calculateRisk(entry.customerId);
  }

  await AuditLog.create({
    userId: req.user.id,
    actorName: req.user.actorName || "Owner Desk",
    actorRole: req.user.role === "munim" ? "munim" : "owner",
    action: "entry.soft_delete",
    entityType: "Entry",
    entityId: String(entry._id),
    summary: `Moved ${entry.type} ₹${paiseToRupees(entry.amountPaise)} to trash`,
  });

  res.json({ success: true, message: "Moved to Trash.", data: { id: entry._id, deletedAt: entry.deletedAt } });
});

// POST /api/entries/:id/restore
const restoreEntry = asyncHandler(async (req, res) => {
  const entry = await Entry.findOne({ _id: req.params.id, userId: req.user.id, deletedAt: { $ne: null } });
  if (!entry) {
    return res.status(404).json({ success: false, message: "Trash entry not found." });
  }
  entry.deletedAt = null;
  entry.deletedBy = null;
  await entry.save();

  if (entry.customerId) {
    await reconcileCustomerLedger(entry.customerId);
    await calculateRisk(entry.customerId);
  }

  await AuditLog.create({
    userId: req.user.id,
    actorName: req.user.actorName || "Owner Desk",
    actorRole: req.user.role === "munim" ? "munim" : "owner",
    action: "entry.restore",
    entityType: "Entry",
    entityId: String(entry._id),
    summary: `Restored ${entry.type} ₹${paiseToRupees(entry.amountPaise)} from trash`,
  });

  const populated = await Entry.findById(entry._id).populate(
    "customerId",
    "name phone totalOwed advanceBalance riskScore"
  );
  res.json({ success: true, data: populated });
});

// DELETE /api/entries/:id/permanent (Owner only)
const deleteEntryPermanent = asyncHandler(async (req, res) => {
  if (req.user.role !== "owner") {
    return res.status(403).json({
      success: false,
      message: "Only Owner Desk can permanently delete ledger entries.",
    });
  }
  const entry = await Entry.findOne({ _id: req.params.id, userId: req.user.id });
  if (!entry) {
    return res.status(404).json({ success: false, message: "Entry not found." });
  }
  const custId = entry.customerId;
  await Entry.deleteOne({ _id: entry._id, userId: req.user.id });
  if (custId) {
    await reconcileCustomerLedger(custId);
    await calculateRisk(custId);
  }
  await AuditLog.create({
    userId: req.user.id,
    actorName: req.user.actorName || "Owner Desk",
    actorRole: "owner",
    action: "entry.permanent_delete",
    entityType: "Entry",
    entityId: String(entry._id),
    summary: `Permanently deleted ${entry.type} ₹${entry.amount}`,
  });
  res.json({ success: true, message: "Entry permanently deleted." });
});

module.exports = {
  createEntry,
  createEntriesBatch,
  getEntries,
  getTrashEntries,
  getEntryById,
  updateEntry,
  updateEntryStatus,
  makePayment,
  getReceipt,
  fetchPaymentHistory,
  getCustomerEntries,
  deleteEntry,
  restoreEntry,
  deleteEntryPermanent,
  selfHealCustomerBalances,
};
