"use strict";

const Customer = require("../models/Customer");
const Entry = require("../models/Entry");
const Reminder = require("../models/Reminder");
const Subscription = require("../models/Subscription");
const InstallmentPlan = require("../models/InstallmentPlan");
const AuditLog = require("../models/AuditLog");
const mongoose = require("mongoose");
const asyncHandler = require("../middleware/asyncHandler");
const { getCustomerDetails } = require("../services/customerDetailsService");
const { reconcileCustomerLedger } = require("../services/paymentService");
const { calculateRisk } = require("../services/riskService");
const { normalizeIndianPhone10 } = require("../utils/phone");
const { generatePassbookToken } = require("../utils/crypto");
const { rupeesToPaise, paiseToRupees } = require("../utils/money");
const { findMatchingCustomer } = require("../utils/nameMatcher");
const { resolveBranchScope, extractBranchParam, applyBranchFilter, branchIdForCreate } = require("../utils/branchScope");

const RISK_ORDER = { high: 3, medium: 2, low: 1 };

// POST /api/customers
const createCustomer = asyncHandler(async (req, res) => {
  const { name, phone, creditLimit } = req.body || {};
  const userId = req.user.id;

  if (!name || !String(name).trim()) {
    return res.status(400).json({ success: false, message: "name is required" });
  }

  let normalizedPhone = null;
  if (phone !== undefined && phone !== null && String(phone).trim() !== "") {
    normalizedPhone = normalizeIndianPhone10(phone);
    if (!normalizedPhone) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid 10-digit Indian mobile number",
      });
    }
    const dupPhone = await Customer.findOne({ userId, isActive: true, phone: normalizedPhone }).lean();
    if (dupPhone) {
      return res.status(409).json({
        success: false,
        message: `Phone number is already assigned to ${dupPhone.name}.`,
      });
    }
  }

  const limitRupees = creditLimit !== undefined && Number.isFinite(Number(creditLimit)) && Number(creditLimit) >= 0
    ? Number(creditLimit)
    : 10000;
  const limitPaise = rupeesToPaise(limitRupees);

  const branchParam = extractBranchParam(req, req.body?.branchId);
  const branchScope = await resolveBranchScope(branchParam, userId);
  const resolvedBranchId = branchIdForCreate(branchScope);

  const cleanName = String(name).trim().slice(0, 100);
  // Prevent cross-script duplicate customer cards within the target branch
  const existingActive = await Customer.find({
    userId,
    isActive: true,
    branchId: resolvedBranchId,
  }).lean();
  const matched = findMatchingCustomer(existingActive, cleanName);
  if (matched && !req.body?.forceCreate) {
    return res.status(200).json({
      success: true,
      data: matched,
      matchedExisting: true,
    });
  }

  try {
    const customer = await Customer.create({
      userId,
      branchId: resolvedBranchId,
      name: cleanName,
      phone: normalizedPhone,
      creditLimitPaise: limitPaise,
      creditLimit: paiseToRupees(limitPaise),
      passbookToken: generatePassbookToken(),
      passbookExpiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      passbookRevoked: false,
    });
    res.status(201).json({ success: true, data: customer });
  } catch (err) {
    if (err && err.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Phone number is already assigned to another active customer.",
      });
    }
    throw err;
  }
});

// GET /api/customers?sort=<sort>
// Eliminates N+1 balance recalculation on list GET (SRK-031) — balances are maintained on write.
const getCustomers = asyncHandler(async (req, res) => {
  const { sort } = req.query;
  const userId = req.user.id;

  let sortOption = { pinned: -1, name: 1 };
  if (sort === "highDue") sortOption = { totalOwedPaise: -1 };
  else if (sort === "recentActivity") sortOption = { updatedAt: -1 };
  else if (sort === "createdAt") sortOption = { createdAt: -1 };

  const branchParam = extractBranchParam(req);
  const branchScope = await resolveBranchScope(branchParam, userId);
  const filter = applyBranchFilter({ userId, isActive: true }, branchScope);

  const customers = await Customer.find(filter).sort(sortOption).lean();

  if (sort === "risk") {
    customers.sort(
      (a, b) => (RISK_ORDER[b.riskScore] || 0) - (RISK_ORDER[a.riskScore] || 0) || (b.totalOwed || 0) - (a.totalOwed || 0)
    );
  }

  return res.json({
    success: true,
    data: {
      items: customers,
      pagination: {
        total: customers.length,
        page: 1,
        limit: customers.length,
        totalPages: 1,
      },
    },
  });
});

// GET /api/customers/:id
const getCustomerById = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ success: false, message: "Invalid customer ID." });
  }
  const customer = await Customer.findOne({ _id: req.params.id, userId: req.user.id });
  if (!customer) {
    return res.status(404).json({ success: false, message: "Customer not found or access denied." });
  }
  const balances = await reconcileCustomerLedger(customer._id);
  customer.totalOwed = balances.totalOwed;
  customer.totalOwedPaise = balances.totalOwedPaise;
  customer.advanceBalance = balances.advanceBalance;
  customer.advancePaise = balances.advancePaise;

  res.json({ success: true, data: customer });
});

// PATCH /api/customers/:id
const updateCustomer = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ success: false, message: "Invalid customer ID." });
  }
  const updates = {};
  const body = req.body || {};

  if (body.name !== undefined) {
    const clean = String(body.name).trim().slice(0, 100);
    if (!clean) {
      return res.status(400).json({ success: false, message: "Customer name cannot be empty." });
    }
    updates.name = clean;
  }
  if (body.phone !== undefined) {
    if (body.phone && String(body.phone).trim()) {
      const normalized = normalizeIndianPhone10(body.phone);
      if (!normalized) {
        return res.status(400).json({ success: false, message: "Enter a valid 10-digit Indian mobile number" });
      }
      const dupPhone = await Customer.findOne({
        _id: { $ne: req.params.id },
        userId: req.user.id,
        isActive: true,
        phone: normalized,
      }).lean();
      if (dupPhone) {
        return res.status(409).json({
          success: false,
          message: `Phone number is already assigned to ${dupPhone.name}.`,
        });
      }
      updates.phone = normalized;
    } else {
      updates.phone = null;
    }
  }
  if (body.isActive !== undefined) updates.isActive = Boolean(body.isActive);
  if (body.pinned !== undefined) updates.pinned = Boolean(body.pinned);
  if (body.promiseDate !== undefined) updates.promiseDate = body.promiseDate || null;
  if (body.promiseNote !== undefined) updates.promiseNote = body.promiseNote ? String(body.promiseNote).trim().slice(0, 300) : null;
  if (body.creditLimit !== undefined) {
    const lim = Number(body.creditLimit);
    if (!Number.isFinite(lim) || lim < 0) {
      return res.status(400).json({ success: false, message: "creditLimit must be a non-negative number" });
    }
    updates.creditLimitPaise = rupeesToPaise(lim);
    updates.creditLimit = paiseToRupees(updates.creditLimitPaise);
  }
  if (body.passbookEnabled !== undefined) updates.passbookEnabled = Boolean(body.passbookEnabled);
  if (body.rotatePassbookToken === true) {
    updates.passbookToken = generatePassbookToken();
    updates.passbookExpiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    updates.passbookRevoked = false;
  }
  if (body.revokePassbook === true) {
    updates.passbookRevoked = true;
  }

  if (body.isActive === true) {
    const existing = await Customer.findOne({ _id: req.params.id, userId: req.user.id }).lean();
    if (!existing) {
      return res.status(404).json({ success: false, message: "Customer not found or access denied." });
    }
    const targetPhone = updates.phone !== undefined ? updates.phone : existing.phone;
    if (targetPhone) {
      const dupActive = await Customer.findOne({
        _id: { $ne: req.params.id },
        userId: req.user.id,
        isActive: true,
        phone: targetPhone,
      }).lean();
      if (dupActive) {
        return res.status(409).json({
          success: false,
          message: `Cannot restore: phone number is already assigned to active customer ${dupActive.name}.`,
        });
      }
    }
  }

  try {
    const customer = await Customer.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.id },
      { $set: updates },
      { new: true, runValidators: true }
    );

    if (!customer) {
      return res.status(404).json({ success: false, message: "Customer not found or access denied." });
    }

    res.json({ success: true, data: customer });
  } catch (err) {
    if (err && err.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Phone number is already assigned to another active customer.",
      });
    }
    throw err;
  }
});

// GET /api/customers/:id/details
const getCustomerDetailsController = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const userId = req.user.id;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ success: false, message: "Invalid customer ID." });
  }

  const customerExists = await Customer.findOne({ _id: id, userId });
  if (!customerExists) {
    return res.status(404).json({ success: false, message: "Customer not found or access denied." });
  }

  const balances = await reconcileCustomerLedger(id);
  const result = await getCustomerDetails(id);
  if (!result) {
    return res.status(404).json({ success: false, message: "Customer not found." });
  }
  result.customer.totalOwed = balances.totalOwed;
  result.customer.advanceBalance = balances.advanceBalance;

  res.json({ success: true, data: result });
});

// POST /api/customers/merge  (Owner-only: merges duplicate account into primary)
const mergeCustomers = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { sourceCustomerId, targetCustomerId } = req.body || {};

  if (!sourceCustomerId || !targetCustomerId || sourceCustomerId === targetCustomerId) {
    return res.status(400).json({
      success: false,
      message: "Select two different customer accounts to merge.",
    });
  }
  if (!mongoose.Types.ObjectId.isValid(sourceCustomerId) || !mongoose.Types.ObjectId.isValid(targetCustomerId)) {
    return res.status(400).json({ success: false, message: "Invalid customer IDs." });
  }

  const [source, target] = await Promise.all([
    Customer.findOne({ _id: sourceCustomerId, userId, isActive: true }),
    Customer.findOne({ _id: targetCustomerId, userId, isActive: true }),
  ]);

  if (!source || !target) {
    return res.status(404).json({ success: false, message: "Customer account not found." });
  }

  const [entryMove] = await Promise.all([
    Entry.updateMany({ userId, customerId: source._id }, { $set: { customerId: target._id } }),
    Reminder.updateMany({ userId, customerId: source._id }, { $set: { customerId: target._id } }).catch(() => null),
    Subscription.updateMany(
      { userId, customerId: source._id },
      { $set: { customerId: target._id, customerName: target.name } }
    ).catch(() => null),
    InstallmentPlan.updateMany({ userId, customerId: source._id }, { $set: { customerId: target._id } }).catch(() => null),
  ]);

  // Preserve useful metadata from duplicate if missing on primary
  if (!target.phone && source.phone) target.phone = source.phone;
  if (!target.promiseDate && source.promiseDate) {
    target.promiseDate = source.promiseDate;
    target.promiseNote = source.promiseNote || target.promiseNote;
  }
  if (source.pinned && !target.pinned) target.pinned = true;
  if ((source.creditLimitPaise || 0) > (target.creditLimitPaise || 0)) {
    target.creditLimitPaise = source.creditLimitPaise;
    target.creditLimit = source.creditLimit;
  }

  source.isActive = false;
  source.passbookRevoked = true;
  source.totalOwed = 0;
  source.totalOwedPaise = 0;
  source.advanceBalance = 0;
  source.advancePaise = 0;

  await Promise.all([target.save(), source.save()]);

  const balances = await reconcileCustomerLedger(target._id);
  await calculateRisk(target._id);
  const refreshedTarget = await Customer.findOne({ _id: target._id, userId });

  await AuditLog.create({
    userId,
    actorName: req.user.actorName || "Owner Desk",
    actorRole: req.user.role === "munim" ? "munim" : "owner",
    action: "customer.merge",
    entityType: "Customer",
    entityId: String(target._id),
    summary: `Merged "${source.name}" into "${target.name}" (${entryMove?.modifiedCount || 0} entries moved)`,
  }).catch(() => {});

  return res.json({
    success: true,
    data: {
      customer: refreshedTarget || target,
      balances,
      mergedFromId: String(source._id),
      mergedFromName: source.name,
      movedEntries: entryMove?.modifiedCount || 0,
    },
  });
});

module.exports = {
  createCustomer,
  getCustomers,
  getCustomerById,
  updateCustomer,
  getCustomerDetailsController,
  mergeCustomers,
};