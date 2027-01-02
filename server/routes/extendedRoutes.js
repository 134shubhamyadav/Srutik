"use strict";

/**
 * extendedRoutes.js
 * Persistent MongoDB routes on the canonical Express backend for all features
 * called by the frontend apiClient:
 *   - /api/passbook/:token (public, high-entropy, expiring, revocable, masked phone)
 *   - /api/suppliers (Vyapari Khata)
 *   - /api/catalog (Rate List & Stock Book)
 *   - /api/subscriptions (Daily Milk/Water/Tiffin Passbooks)
 *   - /api/customers/:id/installments
 *   - /api/staff (scrypt-hashed PINs, owner-only creation/removal)
 *   - /api/ml/overview (honest insufficient_data when sample is small)
 *   - /api/ai/chat & /api/slm/chat
 *   - /api/reports/eod-digest
 */

const express = require("express");
const mongoose = require("mongoose");
const { authMiddleware, requireRole, requireOwnerUnlocked } = require("../middleware/authMiddleware");
const { createRateLimiter } = require("../middleware/rateLimit");
const asyncHandler = require("../middleware/asyncHandler");
const { resolveBranchScope, extractBranchParam, applyBranchFilter, branchIdForCreate } = require("../utils/branchScope");

const Customer = require("../models/Customer");
const Entry = require("../models/Entry");
const User = require("../models/User");
const Supplier = require("../models/Supplier");
const SupplierEntry = require("../models/SupplierEntry");
const CatalogItem = require("../models/CatalogItem");
const Subscription = require("../models/Subscription");
const InstallmentPlan = require("../models/InstallmentPlan");
const StaffMember = require("../models/StaffMember");
const GallaClose = require("../models/GallaClose");
const ShopBranch = require("../models/ShopBranch");
const { reconcileCustomerLedger } = require("../services/paymentService");
const { calculateRisk } = require("../services/riskService");
const { generateWhatsAppLink } = require("../services/reminderService");
const { processVoiceInput } = require("../services/voiceService");
const { handleAssistantChat } = require("../services/assistantService");
const { scanBillDocument } = require("../services/billScannerService");
const { validatePositiveRupees, rupeesToPaise, paiseToRupees } = require("../utils/money");
const { normalizeIndianPhone10, maskPhone } = require("../utils/phone");
const { hashSecret, isValidUpiId } = require("../utils/crypto");
const { toISTDateKey, addDaysIST, getISTDayBounds } = require("../utils/istDate");

const passbookLimiter = createRateLimiter({ name: "passbook", windowMs: 60_000, max: 30 });
const aiLimiter = createRateLimiter({ name: "ai", windowMs: 60_000, max: 30 });

const router = express.Router();

// ─── Public Passbook (Rate-limited, High-Entropy, Expiring, Revocable, Masked PII) ───
router.get(
  "/passbook/:token",
  passbookLimiter,
  asyncHandler(async (req, res) => {
    const token = String(req.params.token || "").trim();
    if (!token || token.length < 16) {
      return res.status(404).json({ success: false, message: "Passbook link not found or expired." });
    }

    const customer = await Customer.findOne({
      passbookToken: token,
      isActive: true,
      passbookEnabled: { $ne: false },
      passbookRevoked: { $ne: true },
    });

    if (!customer) {
      return res.status(404).json({ success: false, message: "Passbook link not found or revoked." });
    }

    if (customer.passbookExpiresAt && new Date(customer.passbookExpiresAt).getTime() < Date.now()) {
      return res.status(410).json({ success: false, message: "This passbook link has expired. Ask the shopkeeper for a fresh link." });
    }

    const [balances, owner, entries] = await Promise.all([
      reconcileCustomerLedger(customer._id),
      User.findById(customer.userId).select("shopName upiId").lean(),
      Entry.find({ customerId: customer._id, userId: customer.userId, deletedAt: null })
        .select("type amount amountPaise remainingAmount status paymentMethod note dueDate createdAt")
        .sort({ createdAt: -1 })
        .limit(100)
        .lean(),
    ]);

    const shopName = owner?.shopName || "Srutik Store";
    const validUpi = owner?.upiId && isValidUpiId(owner.upiId) ? owner.upiId.trim() : null;
    const upiPayLink =
      validUpi && balances.totalOwed > 0
        ? `upi://pay?pa=${encodeURIComponent(validUpi)}&pn=${encodeURIComponent(shopName)}&am=${balances.totalOwed.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Khata payment`)}`
        : null;

    return res.json({
      success: true,
      data: {
        customer: {
          name: customer.name,
          phoneMasked: maskPhone(customer.phone),
          totalOwed: balances.totalOwed,
          advanceBalance: balances.advanceBalance,
          creditLimit: customer.creditLimit || 10000,
          promiseDate: customer.promiseDate || null,
        },
        shop: {
          shopName,
          upiId: validUpi,
        },
        entries: entries.map((e) => ({
          _id: e._id,
          type: e.type,
          amount: e.amountPaise !== undefined ? paiseToRupees(e.amountPaise) : e.amount,
          remainingAmount: e.remainingAmount ?? 0,
          status: e.status,
          paymentMethod: e.paymentMethod || null,
          dueDate: e.dueDate || null,
          createdAt: e.createdAt,
        })),
        upiPayLink,
        expiresAt: customer.passbookExpiresAt || null,
      },
    });
  })
);

// All remaining routes require authentication
router.use(authMiddleware);

// ─── Suppliers (Vyapari Khata) ────────────────────────────────────────────────
const recalcSupplier = async (supplierId, userId) => {
  const rows = await SupplierEntry.find({ supplierId, userId, deletedAt: null }).lean();
  const purchased = rows.filter((r) => r.type === "purchase").reduce((s, r) => s + r.amountPaise, 0);
  const paid = rows.filter((r) => r.type === "payment").reduce((s, r) => s + r.amountPaise, 0);
  const payablePaise = Math.max(0, purchased - paid);
  const totalPayable = paiseToRupees(payablePaise);
  await Supplier.findOneAndUpdate({ _id: supplierId, userId }, { $set: { totalPayablePaise: payablePaise, totalPayable } });
  return { payablePaise, totalPayable };
};

router.get("/suppliers", requireRole("owner"), requireOwnerUnlocked, asyncHandler(async (req, res) => {
  const items = await Supplier.find({ userId: req.user.id, isActive: true }).sort({ totalPayablePaise: -1 }).lean();
  res.json({ success: true, data: { items } });
}));

router.post("/suppliers", requireRole("owner"), requireOwnerUnlocked, asyncHandler(async (req, res) => {
  const { name, phone, category, dueDate } = req.body || {};
  if (!name || !String(name).trim()) return res.status(400).json({ success: false, message: "Supplier name is required." });
  const normalizedPhone = phone ? normalizeIndianPhone10(phone) : null;
  if (phone && !normalizedPhone) return res.status(400).json({ success: false, message: "Enter a valid 10-digit Indian mobile number." });
  const supplier = await Supplier.create({
    userId: req.user.id,
    name: String(name).trim().slice(0, 120),
    phone: normalizedPhone,
    category: category ? String(category).trim().slice(0, 60) : "Wholesale",
    dueDate: dueDate || null,
  });
  res.status(201).json({ success: true, data: supplier });
}));

router.get("/suppliers/:id", requireRole("owner"), requireOwnerUnlocked, asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ success: false, message: "Invalid supplier ID." });
  }
  const supplier = await Supplier.findOne({ _id: req.params.id, userId: req.user.id, isActive: true });
  if (!supplier) return res.status(404).json({ success: false, message: "Supplier not found." });
  const entries = await SupplierEntry.find({ supplierId: supplier._id, userId: req.user.id, deletedAt: null }).sort({ createdAt: -1 }).lean();
  res.json({ success: true, data: { supplier, entries } });
}));

router.post("/suppliers/:id/entries", requireRole("owner"), requireOwnerUnlocked, asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ success: false, message: "Invalid supplier ID." });
  }
  const supplier = await Supplier.findOne({ _id: req.params.id, userId: req.user.id, isActive: true });
  if (!supplier) return res.status(404).json({ success: false, message: "Supplier not found." });
  const { type, amount, note, paymentMode, invoiceRef } = req.body || {};
  if (!["purchase", "payment"].includes(type)) return res.status(400).json({ success: false, message: "type must be purchase or payment." });
  const amtCheck = validatePositiveRupees(amount);
  if (!amtCheck.valid) return res.status(400).json({ success: false, message: amtCheck.message });
  const entry = await SupplierEntry.create({
    userId: req.user.id,
    supplierId: supplier._id,
    type,
    amountPaise: amtCheck.amountPaise,
    amount: amtCheck.amountRupees,
    note: note ? String(note).trim().slice(0, 500) : null,
    paymentMode: type === "payment" ? (["cash", "upi", "bank", "other"].includes(paymentMode) ? paymentMode : "bank") : null,
    invoiceRef: invoiceRef ? String(invoiceRef).trim().slice(0, 100) : null,
    recordedBy: req.user.actorName || "Owner Desk",
  });
  const bal = await recalcSupplier(supplier._id, req.user.id);
  supplier.totalPayable = bal.totalPayable;
  supplier.totalPayablePaise = bal.payablePaise;
  res.status(201).json({ success: true, data: { entry, supplier } });
}));

router.patch("/suppliers/:id", requireRole("owner"), requireOwnerUnlocked, asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ success: false, message: "Invalid supplier ID." });
  }
  const supplier = await Supplier.findOne({ _id: req.params.id, userId: req.user.id, isActive: true });
  if (!supplier) return res.status(404).json({ success: false, message: "Supplier not found." });
  const { name, phone, category, dueDate } = req.body || {};
  if (name !== undefined) {
    if (!String(name).trim()) return res.status(400).json({ success: false, message: "Supplier name is required." });
    supplier.name = String(name).trim().slice(0, 120);
  }
  if (phone !== undefined) {
    if (phone && String(phone).trim()) {
      const normalized = normalizeIndianPhone10(phone);
      if (!normalized) return res.status(400).json({ success: false, message: "Enter a valid 10-digit Indian mobile number." });
      supplier.phone = normalized;
    } else {
      supplier.phone = null;
    }
  }
  if (category !== undefined) supplier.category = category ? String(category).trim().slice(0, 60) : "Wholesale";
  if (dueDate !== undefined) supplier.dueDate = dueDate || null;
  await supplier.save();
  res.json({ success: true, data: supplier });
}));

router.delete("/suppliers/:id", requireRole("owner"), requireOwnerUnlocked, asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ success: false, message: "Invalid supplier ID." });
  }
  const updated = await Supplier.findOneAndUpdate({ _id: req.params.id, userId: req.user.id }, { $set: { isActive: false } }, { new: true });
  if (!updated) return res.status(404).json({ success: false, message: "Supplier not found." });
  res.json({ success: true, message: "Supplier archived." });
}));

// ─── Catalog & Stock Rate Book (with Barcode / QR & Expiry Tracking) ────────
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

router.get("/catalog", asyncHandler(async (req, res) => {
  const scope = await resolveBranchScope(extractBranchParam(req), req.user.id);
  const filter = applyBranchFilter({ userId: req.user.id, isActive: true }, scope);
  const items = await CatalogItem.find(filter).sort({ name: 1 }).lean();
  res.json({ success: true, data: { items } });
}));

router.get("/catalog/by-barcode/:code", asyncHandler(async (req, res) => {
  const code = String(req.params.code || "").trim();
  if (!code || code.length > 80) {
    return res.status(400).json({ success: false, message: "Valid barcode is required." });
  }
  const escaped = code.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const item = await CatalogItem.findOne({
    userId: req.user.id,
    isActive: true,
    barcode: new RegExp(`^${escaped}$`, "i"),
  }).lean();
  if (!item) return res.status(404).json({ success: false, message: "No item found for this barcode." });
  res.json({ success: true, data: item });
}));

router.post("/catalog", asyncHandler(async (req, res) => {
  const {
    name, rate, unit = "pcs", stockQty = 0, lowStockThreshold = 5, category = "General",
    barcode = null, batchNo = null, expiryDate = null, expiryAlertDays = 30, branchId = null,
  } = req.body || {};
  if (!name || !String(name).trim()) return res.status(400).json({ success: false, message: "Item name is required." });
  const rateCheck = validatePositiveRupees(rate);
  if (!rateCheck.valid) return res.status(400).json({ success: false, message: rateCheck.message });
  const cleanExpiry = expiryDate && ISO_DATE_RE.test(String(expiryDate).trim()) ? String(expiryDate).trim() : null;
  const scope = await resolveBranchScope(extractBranchParam(req, branchId), req.user.id);
  const resolvedBranchId = branchIdForCreate(scope);
  const item = await CatalogItem.create({
    userId: req.user.id,
    branchId: resolvedBranchId,
    name: String(name).trim().slice(0, 120),
    ratePaise: rateCheck.amountPaise,
    rate: rateCheck.amountRupees,
    unit: String(unit).trim().slice(0, 24) || "pcs",
    stockQty: Math.max(0, Number(stockQty) || 0),
    lowStockThreshold: Math.max(0, Number(lowStockThreshold) || 5),
    category: String(category).trim().slice(0, 60) || "General",
    barcode: barcode && String(barcode).trim() ? String(barcode).trim().slice(0, 80) : null,
    batchNo: batchNo && String(batchNo).trim() ? String(batchNo).trim().slice(0, 40) : null,
    expiryDate: cleanExpiry,
    expiryAlertDays: Math.max(1, Math.min(365, parseInt(expiryAlertDays, 10) || 30)),
  });
  res.status(201).json({ success: true, data: item });
}));

router.patch("/catalog/:id", asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ success: false, message: "Invalid catalog item ID." });
  }
  const item = await CatalogItem.findOne({ _id: req.params.id, userId: req.user.id, isActive: true });
  if (!item) return res.status(404).json({ success: false, message: "Catalog item not found." });
  const body = req.body || {};
  if (body.name !== undefined) {
    const cleanName = String(body.name).trim().slice(0, 120);
    if (!cleanName) return res.status(400).json({ success: false, message: "Item name cannot be empty." });
    item.name = cleanName;
  }
  if (body.rate !== undefined) {
    const check = validatePositiveRupees(body.rate);
    if (!check.valid) return res.status(400).json({ success: false, message: check.message });
    item.ratePaise = check.amountPaise;
    item.rate = check.amountRupees;
  }
  if (body.unit !== undefined) item.unit = String(body.unit).trim().slice(0, 24) || "pcs";
  if (body.category !== undefined) item.category = String(body.category).trim().slice(0, 60) || "General";
  if (body.stockQty !== undefined) {
    const nextQty = Number(body.stockQty);
    if (!Number.isFinite(nextQty)) return res.status(400).json({ success: false, message: "Invalid stock quantity." });
    item.stockQty = Math.max(0, nextQty);
  }
  if (body.stockDelta !== undefined) {
    const delta = Number(body.stockDelta);
    if (!Number.isFinite(delta)) return res.status(400).json({ success: false, message: "Invalid stock change." });
    item.stockQty = Math.max(0, Number(item.stockQty || 0) + delta);
  }
  if (body.lowStockThreshold !== undefined) item.lowStockThreshold = Math.max(0, Number(body.lowStockThreshold) || 0);
  if (body.barcode !== undefined) item.barcode = body.barcode && String(body.barcode).trim() ? String(body.barcode).trim().slice(0, 80) : null;
  if (body.batchNo !== undefined) item.batchNo = body.batchNo && String(body.batchNo).trim() ? String(body.batchNo).trim().slice(0, 40) : null;
  if (body.expiryDate !== undefined) {
    item.expiryDate = body.expiryDate && ISO_DATE_RE.test(String(body.expiryDate).trim()) ? String(body.expiryDate).trim() : null;
  }
  if (body.expiryAlertDays !== undefined) {
    item.expiryAlertDays = Math.max(1, Math.min(365, parseInt(body.expiryAlertDays, 10) || 30));
  }
  await item.save();
  res.json({ success: true, data: item });
}));

router.delete("/catalog/:id", asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ success: false, message: "Invalid catalog item ID." });
  }
  const updated = await CatalogItem.findOneAndUpdate({ _id: req.params.id, userId: req.user.id }, { $set: { isActive: false } });
  if (!updated) return res.status(404).json({ success: false, message: "Catalog item not found." });
  res.json({ success: true, message: "Catalog item removed." });
}));

// ─── Multi-Shop / Branch Switcher & Combined Cashflow Rollup ──────────────────
router.get("/branches", asyncHandler(async (req, res) => {
  const dateKey = req.query.date || toISTDateKey();
  const { start, end } = getISTDayBounds(dateKey);
  const [owner, savedBranches, customers, dayEntries, gallaDocs] = await Promise.all([
    User.findById(req.user.id).select("shopName phone upiId businessType businessCategory businessSubcategory").lean(),
    ShopBranch.find({ userId: req.user.id, isActive: true }).sort({ isDefault: -1, createdAt: 1 }).lean(),
    Customer.find({ userId: req.user.id, isActive: true }).select("branchId totalOwed").lean(),
    Entry.find({ userId: req.user.id, deletedAt: null, createdAt: { $gte: start, $lte: end } })
      .select("branchId type paymentMethod amount amountPaise")
      .lean(),
    GallaClose.find({ userId: req.user.id, dateKey }).select("branchId variancePaise countedDrawerCashPaise closedAt").lean(),
  ]);

  const computeBranchStats = (bId) => {
    const match = (doc) => (bId === "main" ? !doc.branchId : String(doc.branchId || "") === String(bId));
    const bCusts = customers.filter(match);
    const bEntries = dayEntries.filter(match);
    const sumR = (fn) => paiseToRupees(bEntries.filter(fn).reduce((s, e) => s + (e.amountPaise ?? rupeesToPaise(e.amount)), 0));
    const cash = sumR((e) => e.type === "payment" && (e.paymentMethod || "cash") === "cash") + sumR((e) => e.type === "cashbook_in");
    const digital = sumR((e) => e.type === "payment" && ["upi", "bank"].includes(e.paymentMethod));
    const expense = sumR((e) => e.type === "cashbook_out");
    const udhaar = sumR((e) => e.type === "credit");
    const receivable = bCusts.reduce((s, c) => s + Number(c.totalOwed || 0), 0);
    const galla = gallaDocs.find((g) => (bId === "main" ? !g.branchId : String(g.branchId || "") === String(bId))) || null;
    return {
      customerCount: bCusts.length,
      receivable,
      todayCashIn: cash,
      todayDigitalIn: digital,
      todayExpense: expense,
      todayUdhaar: udhaar,
      gallaClosed: Boolean(galla),
      gallaCounted: galla ? paiseToRupees(galla.countedDrawerCashPaise || 0) : null,
      gallaVariance: galla ? paiseToRupees(galla.variancePaise || 0) : null,
    };
  };

  const mainBranch = {
    _id: "main",
    name: owner?.shopName || "Main Shop",
    address: null,
    phone: owner?.phone || null,
    upiId: owner?.upiId || null,
    businessType: owner?.businessType || null,
    businessCategory: owner?.businessCategory || null,
    businessSubcategory: owner?.businessSubcategory || null,
    isDefault: true,
    stats: computeBranchStats("main"),
  };
  const branches = [
    mainBranch,
    ...savedBranches.map((b) => ({
      ...b,
      _id: String(b._id),
      isDefault: false,
      stats: computeBranchStats(String(b._id)),
    })),
  ];

  const combined = branches.reduce(
    (acc, b) => ({
      customerCount: acc.customerCount + b.stats.customerCount,
      receivable: acc.receivable + b.stats.receivable,
      todayCashIn: acc.todayCashIn + b.stats.todayCashIn,
      todayDigitalIn: acc.todayDigitalIn + b.stats.todayDigitalIn,
      todayExpense: acc.todayExpense + b.stats.todayExpense,
      todayUdhaar: acc.todayUdhaar + b.stats.todayUdhaar,
      closedGallas: acc.closedGallas + (b.stats.gallaClosed ? 1 : 0),
    }),
    { customerCount: 0, receivable: 0, todayCashIn: 0, todayDigitalIn: 0, todayExpense: 0, todayUdhaar: 0, closedGallas: 0 }
  );

  res.json({ success: true, data: { dateKey, branches, combined } });
}));

router.post("/branches", requireRole("owner"), asyncHandler(async (req, res) => {
  const {
    name,
    address = null,
    phone = null,
    upiId = null,
    businessType = null,
    businessCategory = null,
    businessSubcategory = null,
  } = req.body || {};
  if (!name || !String(name).trim()) return res.status(400).json({ success: false, message: "Branch name is required." });
  const normalizedPhone = phone ? normalizeIndianPhone10(phone) : null;
  if (phone && !normalizedPhone) return res.status(400).json({ success: false, message: "Enter a valid 10-digit Indian mobile number." });
  const cleanUpi = upiId && String(upiId).trim() ? String(upiId).trim() : null;
  if (cleanUpi && !isValidUpiId(cleanUpi)) return res.status(400).json({ success: false, message: "Enter a valid UPI ID." });
  const branch = await ShopBranch.create({
    userId: req.user.id,
    name: String(name).trim().slice(0, 120),
    address: address ? String(address).trim().slice(0, 240) : null,
    phone: normalizedPhone,
    upiId: cleanUpi,
    businessType: businessType ? String(businessType).trim().slice(0, 60) : null,
    businessCategory: businessCategory ? String(businessCategory).trim().slice(0, 60) : null,
    businessSubcategory: businessSubcategory ? String(businessSubcategory).trim().slice(0, 80) : null,
    isDefault: false,
  });
  res.status(201).json({ success: true, data: branch });
}));

router.patch("/branches/:id", requireRole("owner"), asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ success: false, message: "Invalid branch ID." });
  }
  const branch = await ShopBranch.findOne({ _id: req.params.id, userId: req.user.id, isActive: true });
  if (!branch) return res.status(404).json({ success: false, message: "Branch not found." });
  const { name, address, phone, upiId, businessType, businessCategory, businessSubcategory } = req.body || {};
  if (name !== undefined && String(name).trim()) branch.name = String(name).trim().slice(0, 120);
  if (address !== undefined) branch.address = address ? String(address).trim().slice(0, 240) : null;
  if (phone !== undefined) branch.phone = phone ? normalizeIndianPhone10(phone) : null;
  if (upiId !== undefined) {
    const clean = upiId ? String(upiId).trim() : null;
    if (clean && !isValidUpiId(clean)) return res.status(400).json({ success: false, message: "Enter a valid UPI ID." });
    branch.upiId = clean;
  }
  if (businessType !== undefined) branch.businessType = businessType ? String(businessType).trim().slice(0, 60) : null;
  if (businessCategory !== undefined) {
    branch.businessCategory = businessCategory ? String(businessCategory).trim().slice(0, 60) : null;
  }
  if (businessSubcategory !== undefined) {
    branch.businessSubcategory = businessSubcategory ? String(businessSubcategory).trim().slice(0, 80) : null;
  }
  await branch.save();
  res.json({ success: true, data: branch });
}));

router.delete("/branches/:id", requireRole("owner"), asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ success: false, message: "Cannot remove main shop." });
  }
  const updated = await ShopBranch.findOneAndUpdate(
    { _id: req.params.id, userId: req.user.id, isDefault: false },
    { $set: { isActive: false } },
    { new: true }
  );
  if (!updated) return res.status(404).json({ success: false, message: "Branch not found." });
  res.json({ success: true, message: "Branch archived." });
}));

// ─── Subscriptions (Daily Milk / Water / Tiffin Passbooks) ────────────────────
router.get("/subscriptions", asyncHandler(async (req, res) => {
  const items = await Subscription.find({ userId: req.user.id }).sort({ createdAt: -1 }).lean();
  res.json({ success: true, data: { items } });
}));

router.post("/subscriptions", asyncHandler(async (req, res) => {
  const { customerId, customerName, itemName, dailyRate, unitLabel = "1 Unit" } = req.body || {};
  let cust = customerId && mongoose.Types.ObjectId.isValid(customerId)
    ? await Customer.findOne({ _id: customerId, userId: req.user.id, isActive: true })
    : null;
  if (!cust && customerName) {
    const clean = String(customerName).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    cust = await Customer.findOne({ userId: req.user.id, isActive: true, name: new RegExp(`^${clean}$`, "i") });
  }
  if (!cust) return res.status(400).json({ success: false, message: "Valid customer is required." });
  const rateCheck = validatePositiveRupees(dailyRate);
  if (!itemName || !rateCheck.valid) return res.status(400).json({ success: false, message: "itemName and positive dailyRate required." });
  const sub = await Subscription.create({
    userId: req.user.id,
    customerId: cust._id,
    customerName: cust.name,
    itemName: String(itemName).trim().slice(0, 120),
    dailyRatePaise: rateCheck.amountPaise,
    dailyRate: rateCheck.amountRupees,
    unitLabel: String(unitLabel).trim().slice(0, 40) || "1 Unit",
  });
  res.status(201).json({ success: true, data: sub });
}));

router.post("/subscriptions/:id/toggle-day", asyncHandler(async (req, res) => {
  const sub = await Subscription.findOne({ _id: req.params.id, userId: req.user.id });
  if (!sub) return res.status(404).json({ success: false, message: "Subscription not found." });
  const rawDate = req.body?.date;
  const dayKey = typeof rawDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(rawDate.trim())
    ? rawDate.trim()
    : toISTDateKey();
  const current = sub.deliveryLog.get(dayKey);
  const nextState = req.body?.state === "delivered" || req.body?.state === "paused"
    ? req.body.state
    : current === "delivered" ? "paused" : "delivered";
  sub.deliveryLog.set(dayKey, nextState);
  await sub.save();
  res.json({ success: true, data: sub });
}));

router.post("/subscriptions/:id/bill", asyncHandler(async (req, res) => {
  const sub = await Subscription.findOne({ _id: req.params.id, userId: req.user.id });
  if (!sub) return res.status(404).json({ success: false, message: "Subscription not found." });
  const deliveredDays = Array.from(sub.deliveryLog.values()).filter((v) => v === "delivered").length;
  if (deliveredDays === 0) return res.status(400).json({ success: false, message: "No delivered days to bill yet." });
  const billPaise = deliveredDays * sub.dailyRatePaise;
  const billRupees = paiseToRupees(billPaise);
  const entry = await Entry.create({
    userId: req.user.id,
    customerId: sub.customerId,
    amountPaise: billPaise,
    amount: billRupees,
    remainingPaise: billPaise,
    remainingAmount: billRupees,
    type: "credit",
    status: "pending",
    note: `${sub.itemName} (${deliveredDays} days passbook bill)`,
    recordedBy: req.user.actorName || "Owner Desk",
    recordedByRole: req.user.role === "munim" ? "munim" : "owner",
  });
  await reconcileCustomerLedger(sub.customerId);
  await calculateRisk(sub.customerId);
  sub.billedAmountPaise += billPaise;
  sub.billedAmount = paiseToRupees(sub.billedAmountPaise);
  sub.deliveryLog = new Map();
  await sub.save();
  res.json({ success: true, data: { subscription: sub, entry, billedAmount: billRupees } });
}));

router.delete("/subscriptions/:id", asyncHandler(async (req, res) => {
  const deleted = await Subscription.findOneAndDelete({ _id: req.params.id, userId: req.user.id });
  if (!deleted) return res.status(404).json({ success: false, message: "Subscription not found." });
  res.json({ success: true, message: "Subscription removed." });
}));

// ─── Installment Plans ────────────────────────────────────────────────────────
router.get("/customers/:id/installments", asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ success: false, message: "Invalid customerId." });
  }
  const items = await InstallmentPlan.find({ customerId: req.params.id, userId: req.user.id }).sort({ createdAt: -1 }).lean();
  res.json({ success: true, data: { items } });
}));

router.post("/customers/:id/installments", asyncHandler(async (req, res) => {
  const customer = await Customer.findOne({ _id: req.params.id, userId: req.user.id, isActive: true });
  if (!customer) return res.status(404).json({ success: false, message: "Customer not found." });
  const { totalAmount, parts = 3, frequencyDays = 7, title } = req.body || {};
  const check = validatePositiveRupees(totalAmount ?? customer.totalOwed);
  if (!check.valid) return res.status(400).json({ success: false, message: check.message });
  const numParts = Math.max(2, Math.min(12, parseInt(parts, 10) || 3));
  const freq = Math.max(1, parseInt(frequencyDays, 10) || 7);
  const perPartPaise = Math.floor(check.amountPaise / numParts);
  const remainderPaise = check.amountPaise - perPartPaise * numParts;
  const partList = Array.from({ length: numParts }, (_, i) => {
    const p = i === numParts - 1 ? perPartPaise + remainderPaise : perPartPaise;
    return {
      index: i + 1,
      dueDate: addDaysIST(i * freq),
      amountPaise: p,
      amount: paiseToRupees(p),
      status: "pending",
      paidAt: null,
    };
  });
  const plan = await InstallmentPlan.create({
    userId: req.user.id,
    customerId: customer._id,
    title: (title && String(title).trim().slice(0, 120)) || `${numParts}-Part Split Plan`,
    totalAmountPaise: check.amountPaise,
    totalAmount: check.amountRupees,
    parts: partList,
  });
  res.status(201).json({ success: true, data: plan });
}));

router.post("/customers/:id/installments/:planId/pay-part", asyncHandler(async (req, res) => {
  const partIndex = Number(req.body?.partIndex);
  if (!Number.isInteger(partIndex) || partIndex < 1) {
    return res.status(400).json({ success: false, message: "Valid partIndex is required." });
  }
  const existingPlan = await InstallmentPlan.findOne({
    _id: req.params.planId,
    customerId: req.params.id,
    userId: req.user.id,
  });
  if (!existingPlan) return res.status(404).json({ success: false, message: "Installment plan not found." });
  const existingPart = existingPlan.parts.find((pt) => pt.index === partIndex);
  if (!existingPart) return res.status(404).json({ success: false, message: "Installment part not found." });

  // Atomic conditional update prevents concurrent double-payments on the same installment part.
  const plan = await InstallmentPlan.findOneAndUpdate(
    {
      _id: req.params.planId,
      customerId: req.params.id,
      userId: req.user.id,
      parts: { $elemMatch: { index: partIndex, status: "pending" } },
    },
    { $set: { "parts.$.status": "paid", "parts.$.paidAt": new Date() } },
    { new: true }
  );
  if (!plan) return res.status(400).json({ success: false, message: "Part already settled." });
  const part = plan.parts.find((pt) => pt.index === partIndex);

  const paymentMethod = ["cash", "upi", "bank", "other"].includes(req.body?.paymentMode || req.body?.paymentMethod)
    ? (req.body.paymentMode || req.body.paymentMethod)
    : "cash";
  const payEntry = await Entry.create({
    userId: req.user.id,
    customerId: req.params.id,
    amountPaise: part.amountPaise,
    amount: part.amount,
    remainingPaise: 0,
    remainingAmount: 0,
    type: "payment",
    paymentMethod,
    status: "paid",
    settledAt: new Date(),
    note: `${plan.title} · Part ${part.index}/${plan.parts.length}`,
    recordedBy: req.user.actorName || "Owner Desk",
    recordedByRole: req.user.role === "munim" ? "munim" : "owner",
  });
  await reconcileCustomerLedger(req.params.id);
  await calculateRisk(req.params.id);
  const customer = await Customer.findOne({ _id: req.params.id, userId: req.user.id });
  res.json({ success: true, data: { plan, customer, entry: payEntry } });
}));

// ─── Staff / Munim Mode (Owner-only management, scrypt-hashed PINs) ──────────
router.get("/staff", asyncHandler(async (req, res) => {
  const items = await StaffMember.find({ userId: req.user.id, active: true }).select("-pinHash").sort({ createdAt: 1 });
  res.json({ success: true, data: { items } });
}));

router.post("/staff", requireRole("owner"), asyncHandler(async (req, res) => {
  const { name, role = "munim", pin } = req.body || {};
  if (!name || !String(name).trim()) return res.status(400).json({ success: false, message: "Staff name is required." });
  if (!pin || !/^\d{4,8}$/.test(String(pin).trim())) {
    return res.status(400).json({ success: false, message: "A 4 to 8 digit numeric PIN is required." });
  }
  const member = await StaffMember.create({
    userId: req.user.id,
    name: String(name).trim().slice(0, 80),
    role: role === "owner" ? "owner" : "munim",
    pinHash: hashSecret(String(pin).trim()),
  });
  res.status(201).json({ success: true, data: member.toJSON() });
}));

router.delete("/staff/:id", requireRole("owner"), asyncHandler(async (req, res) => {
  const member = await StaffMember.findOne({ _id: req.params.id, userId: req.user.id });
  if (!member) return res.status(404).json({ success: false, message: "Staff member not found." });
  if (member.role === "owner") return res.status(400).json({ success: false, message: "Cannot delete primary owner." });
  await StaffMember.deleteOne({ _id: member._id, userId: req.user.id });
  res.json({ success: true, message: "Staff removed." });
}));

// ─── Galla Close Snapshots (Persistent, Branch-Scoped) ───────────────────────
router.post("/dashboard/galla-close/snapshot", requireRole("owner"), requireOwnerUnlocked, asyncHandler(async (req, res) => {
  const dateKey = req.body?.date || toISTDateKey();
  const scope = await resolveBranchScope(extractBranchParam(req, req.body?.branchId), req.user.id);
  const branchId = branchIdForCreate(scope);
  const { start, end } = getISTDayBounds(dateKey);
  const entryFilter = applyBranchFilter(
    { userId: req.user.id, deletedAt: null, createdAt: { $gte: start, $lte: end } },
    scope
  );
  const dayEntries = await Entry.find(entryFilter).lean();

  const sumP = (fn) => dayEntries.filter(fn).reduce((s, e) => s + (e.amountPaise ?? rupeesToPaise(e.amount)), 0);
  const rawOpening = req.body?.openingCash ?? req.body?.openingFloat ?? 0;
  const openingRupees = Number(rawOpening);
  const openingCashPaise = Number.isFinite(openingRupees) && openingRupees > 0 ? rupeesToPaise(openingRupees) : 0;

  const cashReceivedPaise = sumP((e) => e.type === "payment" && (e.paymentMethod || "cash") === "cash");
  const upiReceivedPaise = sumP((e) => e.type === "payment" && e.paymentMethod === "upi");
  const bankReceivedPaise = sumP((e) => e.type === "payment" && e.paymentMethod === "bank");
  const otherReceivedPaise = sumP((e) => e.type === "payment" && e.paymentMethod === "other");
  const udhaarGivenPaise = sumP((e) => e.type === "credit");
  const cashbookInPaise = sumP((e) => e.type === "cashbook_in");
  const cashbookOutPaise = sumP((e) => e.type === "cashbook_out");
  const expectedDrawerCashPaise = openingCashPaise + cashReceivedPaise + cashbookInPaise - cashbookOutPaise;

  const rawCounted = req.body?.countedDrawerCash ?? req.body?.countedCash;
  const countedRupees = rawCounted !== undefined && rawCounted !== null ? Number(rawCounted) : paiseToRupees(expectedDrawerCashPaise);
  const countedDrawerCashPaise = Number.isFinite(countedRupees) ? Math.max(0, rupeesToPaise(countedRupees)) : expectedDrawerCashPaise;
  const rawNote = req.body?.note ?? req.body?.notes;

  const snapshot = await GallaClose.findOneAndUpdate(
    { userId: req.user.id, branchId, dateKey },
    {
      $set: {
        branchId,
        openingCashPaise,
        cashReceivedPaise,
        upiReceivedPaise,
        bankReceivedPaise,
        otherReceivedPaise,
        udhaarGivenPaise,
        cashbookInPaise,
        cashbookOutPaise,
        expectedDrawerCashPaise,
        countedDrawerCashPaise,
        variancePaise: countedDrawerCashPaise - expectedDrawerCashPaise,
        denominations: req.body?.denominations || {},
        note: rawNote && String(rawNote).trim() ? String(rawNote).trim().slice(0, 500) : null,
        closedBy: req.user.actorName || "Owner Desk",
        closedAt: new Date(),
      },
    },
    { upsert: true, new: true }
  );

  res.status(201).json({ success: true, data: snapshot });
}));

// ─── Honest Analytics Overview (no fabricated floors or fake probabilities) ───
router.get("/ml/overview", requireRole("owner"), requireOwnerUnlocked, asyncHandler(async (req, res) => {
  const [customers, entries] = await Promise.all([
    Customer.find({ userId: req.user.id, isActive: true }).lean(),
    Entry.find({ userId: req.user.id, deletedAt: null }).lean(),
  ]);

  const activeInflowEntries = entries.filter((e) => e.type === "payment" || e.type === "cashbook_in");
  const distinctDays = new Set(activeInflowEntries.map((e) => toISTDateKey(e.createdAt)));
  const hasEnoughHistory = distinctDays.size >= 5;

  const totalInflow = activeInflowEntries.reduce((s, e) => s + paiseToRupees(e.amountPaise ?? rupeesToPaise(e.amount)), 0);
  const avgDailyInflow = distinctDays.size > 0 ? Math.round(totalInflow / distinctDays.size) : 0;

  const customerScores = customers
    .map((c) => {
      const custEntries = entries.filter((e) => String(e.customerId) === String(c._id));
      const credits = custEntries.filter((e) => e.type === "credit");
      const payments = custEntries.filter((e) => e.type === "payment");
      const totalCredit = credits.reduce((s, e) => s + paiseToRupees(e.amountPaise ?? rupeesToPaise(e.amount)), 0);
      const totalPaid = payments.reduce((s, e) => s + paiseToRupees(e.amountPaise ?? rupeesToPaise(e.amount)), 0);
      const paymentRatio = totalCredit > 0 ? Math.round((Math.min(totalCredit, totalPaid) / totalCredit) * 100) : null;
      return {
        customerId: String(c._id),
        customerName: c.name,
        totalOwed: c.totalOwed || 0,
        creditLimit: c.creditLimit || 10000,
        paymentRatioPct: paymentRatio,
        riskTier: c.riskScore || "low",
      };
    })
    .sort((a, b) => b.totalOwed - a.totalOwed);

  const totalCreditIssuedPaise = entries
    .filter((e) => e.type === "credit")
    .reduce((s, e) => s + (e.amountPaise ?? rupeesToPaise(e.amount)), 0);
  const totalCreditRemainingPaise = entries
    .filter((e) => e.type === "credit")
    .reduce((s, e) => s + (e.remainingPaise ?? rupeesToPaise(e.remainingAmount ?? e.amount)), 0);
  const settledCreditPaise = Math.min(totalCreditIssuedPaise, Math.max(0, totalCreditIssuedPaise - totalCreditRemainingPaise));
  const collectionRate = totalCreditIssuedPaise > 0
    ? Math.min(100, Math.round((settledCreditPaise / totalCreditIssuedPaise) * 100))
    : 0;

  res.json({
    success: true,
    data: {
      status: hasEnoughHistory ? "ready" : "insufficient_data",
      observedDays: distinctDays.size,
      cashflow7d: {
        status: hasEnoughHistory ? "ready" : "insufficient_data",
        horizonDays: 7,
        predictedInflowTotal: hasEnoughHistory ? avgDailyInflow * 7 : null,
        basis: hasEnoughHistory
          ? `Average of ${distinctDays.size} active collection days`
          : "Need at least 5 active days of real collections to estimate cashflow.",
        daily: [],
      },
      customerScores,
      anomalies: [],
      portfolioHealth: {
        collectionRate,
        avgRepaymentProbability: totalCreditIssuedPaise > 0 ? collectionRate : null,
        highRiskCustomers: customers.filter((c) => c.riskScore === "high").length,
        anomalyCount: 0,
      },
    },
  });
}));

// ─── AI Chat (Truthful Business-Only Assistant Connected to AI APIs) ────────
const chatHandler = asyncHandler(async (req, res) => {
  const query = String(req.body?.query || req.body?.message || req.body?.prompt || "").trim();
  if (!query) return res.status(400).json({ success: false, message: "query is required." });

  const preferredLang = req.body?.language || "en";
  const rawPreParsed = req.body?.parsedVoice;
  const hasValidPreParsed =
    rawPreParsed &&
    typeof rawPreParsed === "object" &&
    !Array.isArray(rawPreParsed) &&
    (typeof rawPreParsed.isQuery === "boolean" ||
      typeof rawPreParsed.amount === "number" ||
      typeof rawPreParsed.type === "string");
  const safePreParsed = hasValidPreParsed
    ? {
        customerName: rawPreParsed.customerName ? String(rawPreParsed.customerName).trim().slice(0, 120) : null,
        amount: Number.isFinite(Number(rawPreParsed.amount)) && Number(rawPreParsed.amount) > 0 ? Number(rawPreParsed.amount) : null,
        type: ["credit", "payment", "cashbook_in", "cashbook_out"].includes(rawPreParsed.type) ? rawPreParsed.type : null,
        isCashbook: Boolean(rawPreParsed.isCashbook),
        isQuery: Boolean(rawPreParsed.isQuery),
        isSupplierIntent: Boolean(rawPreParsed.isSupplierIntent),
        transactionDate: rawPreParsed.transactionDate || null,
        dueDate: rawPreParsed.dueDate || null,
        note: rawPreParsed.note ? String(rawPreParsed.note).trim().slice(0, 500) : null,
        raw: query,
      }
    : null;

  const [user, customers, suppliers, entries, catalog, subscriptions, parsedVoice] = await Promise.all([
    User.findById(req.user.id).select("shopName language").lean(),
    Customer.find({ userId: req.user.id, isActive: true }).sort({ totalOwedPaise: -1 }).lean(),
    Supplier.find({ userId: req.user.id, isActive: true }).sort({ totalPayablePaise: -1 }).lean(),
    Entry.find({ userId: req.user.id, deletedAt: null }).sort({ createdAt: -1 }).limit(500).lean(),
    CatalogItem.find({ userId: req.user.id, isActive: true }).lean(),
    Subscription.find({ userId: req.user.id }).lean(),
    safePreParsed ? Promise.resolve(safePreParsed) : processVoiceInput(query),
  ]);

  const data = await handleAssistantChat({
    query,
    preferredLang,
    user,
    customers,
    suppliers,
    entries,
    catalog,
    subscriptions,
    parsedVoice,
  });

  res.json({ success: true, data });
});

router.post("/ai/chat", aiLimiter, chatHandler);
router.post("/slm/chat", aiLimiter, chatHandler);

// ─── Multimodal Multilingual Bill Photo Scanner (OCR + Math Verification) ────
router.post(
  "/bills/scan",
  aiLimiter,
  asyncHandler(async (req, res) => {
    const { imageBase64, mimeType, rawText } = req.body || {};
    try {
      const result = await scanBillDocument({
        imageBase64: imageBase64 || null,
        mimeType: mimeType || "image/jpeg",
        rawText: rawText || "",
      });
      return res.json({ success: true, data: result });
    } catch (err) {
      const status = err.status || 500;
      const code =
        err.code ||
        (status === 504
          ? "BILL_SCAN_TIMEOUT"
          : status === 503
          ? "BILL_SCAN_UNAVAILABLE"
          : status >= 500
          ? "BILL_SCAN_FAILED"
          : undefined);
      return res.status(status).json({
        success: false,
        ...(code ? { code } : {}),
        message: err.message || "Could not read the bill photo. Please try a clearer image.",
      });
    }
  })
);

// ─── Evening Shop Report Digest ───────────────────────────────────────────────
router.get("/reports/eod-digest", requireRole("owner"), requireOwnerUnlocked, asyncHandler(async (req, res) => {
  const targetDate = req.query.date || toISTDateKey();
  const { start, end } = getISTDayBounds(targetDate);
  const [owner, customers, suppliers, dayEntries] = await Promise.all([
    User.findById(req.user.id).select("shopName phone language").lean(),
    Customer.find({ userId: req.user.id, isActive: true }).lean(),
    Supplier.find({ userId: req.user.id, isActive: true }).lean(),
    Entry.find({ userId: req.user.id, deletedAt: null, createdAt: { $gte: start, $lte: end } }).lean(),
  ]);

  const sumR = (fn) => paiseToRupees(dayEntries.filter(fn).reduce((s, e) => s + (e.amountPaise ?? rupeesToPaise(e.amount)), 0));
  const cash = sumR((e) => e.type === "payment" && (e.paymentMethod || "cash") === "cash");
  const upi = sumR((e) => e.type === "payment" && e.paymentMethod === "upi");
  const bank = sumR((e) => e.type === "payment" && e.paymentMethod === "bank");
  const sales = sumR((e) => e.type === "cashbook_in");
  const expense = sumR((e) => e.type === "cashbook_out");
  const udhaar = sumR((e) => e.type === "credit");
  const totalPending = customers.reduce((s, c) => s + Number(c.totalOwed || 0), 0);
  const totalPayable = suppliers.reduce((s, sp) => s + Number(sp.totalPayable || 0), 0);
  const netBalance = totalPending - totalPayable;
  const netLabel = `${netBalance >= 0 ? "+" : "-"}₹${Math.abs(netBalance).toLocaleString("en-IN")}`;
  const isHindi = owner?.language === "hi";
  const shopTitle = owner?.shopName || "Srutik Store";

  const digestText = isHindi
    ? [
        `*${shopTitle}: दुकान बंद रिपोर्ट (${targetDate} IST)*`,
        `नकद वसूली: ₹${(cash + sales).toLocaleString("en-IN")}`,
        `UPI + बैंक: ₹${(upi + bank).toLocaleString("en-IN")}`,
        `खर्च: ₹${expense.toLocaleString("en-IN")}`,
        `उधार दिया: ₹${udhaar.toLocaleString("en-IN")}`,
        `कुल लेना है (ग्राहक): ₹${totalPending.toLocaleString("en-IN")}`,
        `कुल देना है (व्यापारी): ₹${totalPayable.toLocaleString("en-IN")}`,
        `शुद्ध दुकान बैलेंस: ${netLabel}`,
      ].join("\n")
    : [
        `*${shopTitle}: Day Close Report (${targetDate} IST)*`,
        `Cash Collected: ₹${(cash + sales).toLocaleString("en-IN")}`,
        `UPI + Bank: ₹${(upi + bank).toLocaleString("en-IN")}`,
        `Expenses: ₹${expense.toLocaleString("en-IN")}`,
        `Udhaar Given: ₹${udhaar.toLocaleString("en-IN")}`,
        `Total Receivable: ₹${totalPending.toLocaleString("en-IN")}`,
        `Total Payable: ₹${totalPayable.toLocaleString("en-IN")}`,
        `Net Shop Balance: ${netLabel}`,
      ].join("\n");

  res.json({
    success: true,
    data: {
      date: targetDate,
      digestText,
      message: digestText,
      whatsappUrl: generateWhatsAppLink(owner?.phone, digestText),
      stats: { cash, upi, bank, sales, expense, udhaar, totalPending, totalPayable, netBalance },
    },
  });
}));

module.exports = router;
