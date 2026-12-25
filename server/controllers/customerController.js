"use strict";

const Customer = require("../models/Customer");
const asyncHandler = require("../middleware/asyncHandler");
const { getCustomerDetails } = require("../services/customerDetailsService");
const { reconcileCustomerLedger } = require("../services/paymentService");
const { normalizeIndianPhone10 } = require("../utils/phone");
const { generatePassbookToken } = require("../utils/crypto");
const { rupeesToPaise, paiseToRupees } = require("../utils/money");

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
  }

  const limitRupees = creditLimit !== undefined && Number.isFinite(Number(creditLimit)) && Number(creditLimit) >= 0
    ? Number(creditLimit)
    : 10000;
  const limitPaise = rupeesToPaise(limitRupees);

  const customer = await Customer.create({
    userId,
    name: String(name).trim().slice(0, 100),
    phone: normalizedPhone,
    creditLimitPaise: limitPaise,
    creditLimit: paiseToRupees(limitPaise),
    passbookToken: generatePassbookToken(),
    passbookExpiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    passbookRevoked: false,
  });

  res.status(201).json({ success: true, data: customer });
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

  const customers = await Customer.find({ userId, isActive: true }).sort(sortOption).lean();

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
  const updates = {};
  const body = req.body || {};

  if (body.name !== undefined) updates.name = String(body.name).trim().slice(0, 100);
  if (body.phone !== undefined) {
    if (body.phone && String(body.phone).trim()) {
      const normalized = normalizeIndianPhone10(body.phone);
      if (!normalized) {
        return res.status(400).json({ success: false, message: "Enter a valid 10-digit Indian mobile number" });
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

  const customer = await Customer.findOneAndUpdate(
    { _id: req.params.id, userId: req.user.id },
    { $set: updates },
    { new: true, runValidators: true }
  );

  if (!customer) {
    return res.status(404).json({ success: false, message: "Customer not found or access denied." });
  }

  res.json({ success: true, data: customer });
});

// GET /api/customers/:id/details
const getCustomerDetailsController = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const userId = req.user.id;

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

module.exports = {
  createCustomer,
  getCustomers,
  getCustomerById,
  updateCustomer,
  getCustomerDetailsController,
};