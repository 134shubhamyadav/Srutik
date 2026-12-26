"use strict";

/**
 * dashboardService.js
 * Strictly tenant-scoped MongoDB aggregations using IST business dates and
 * integer paise arithmetic. Excludes soft-deleted entries.
 */

const mongoose = require("mongoose");
const Entry = require("../models/Entry");
const Customer = require("../models/Customer");
const GallaClose = require("../models/GallaClose");
const ShopBranch = require("../models/ShopBranch");
const { getISTDayBounds, toISTDateKey, addDaysIST } = require("../utils/istDate");
const { paiseToRupees, rupeesToPaise } = require("../utils/money");
const { resolveBranchScope, applyBranchFilter } = require("../utils/branchScope");

const toObjectId = (id) => {
  try {
    return new mongoose.Types.ObjectId(id);
  } catch {
    return null;
  }
};

const getRelativeTimeString = (date) => {
  if (!date) return "Just now";
  const parsedDate = new Date(date);
  const now = new Date();
  const diffMins = Math.floor((now.getTime() - parsedDate.getTime()) / 60_000);

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins} min ago`;

  const timeStr = parsedDate.toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });

  const dateKey = toISTDateKey(parsedDate);
  if (dateKey === toISTDateKey(now)) return `Today ${timeStr}`;
  if (dateKey === addDaysIST(-1, now)) return `Yesterday ${timeStr}`;
  return (
    parsedDate.toLocaleDateString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
    }) + ` ${timeStr}`
  );
};

const getDashboardSummaryData = async (userId, rawBranchId = null) => {
  const userObjId = toObjectId(userId);
  if (!userObjId) throw new Error("Valid userId is required");

  const scope = await resolveBranchScope(rawBranchId, userObjId);
  const customerMatch = applyBranchFilter({ userId: userObjId, isActive: true }, scope);
  const entryBaseMatch = applyBranchFilter({ userId: userObjId, deletedAt: null }, scope);

  const activeCustomerIds = await Customer.find(customerMatch).distinct("_id");
  const now = new Date();
  const [customerAgg, creditsAgg, paymentsAgg, overdueIds, recentEntries] = await Promise.all([
    Customer.aggregate([
      { $match: customerMatch },
      {
        $group: {
          _id: null,
          totalCustomers: { $sum: 1 },
          totalOwedPaise: { $sum: { $ifNull: ["$totalOwedPaise", { $multiply: ["$totalOwed", 100] }] } },
          totalAdvancePaise: { $sum: { $ifNull: ["$advancePaise", 0] } },
          highRiskCount: { $sum: { $cond: [{ $eq: ["$riskScore", "high"] }, 1, 0] } },
        },
      },
    ]),
    Entry.aggregate([
      { $match: { ...entryBaseMatch, type: "credit", customerId: { $in: activeCustomerIds } } },
      {
        $group: {
          _id: null,
          totalIssuedPaise: { $sum: { $ifNull: ["$amountPaise", { $multiply: ["$amount", 100] }] } },
          totalRemainingPaise: {
            $sum: {
              $ifNull: ["$remainingPaise", { $multiply: [{ $ifNull: ["$remainingAmount", "$amount"] }, 100] }],
            },
          },
        },
      },
    ]),
    Entry.aggregate([
      { $match: { ...entryBaseMatch, type: "payment", customerId: { $in: activeCustomerIds } } },
      {
        $group: {
          _id: null,
          totalPaymentsPaise: { $sum: { $ifNull: ["$amountPaise", { $multiply: ["$amount", 100] }] } },
        },
      },
    ]),
    Entry.distinct("customerId", {
      ...entryBaseMatch,
      type: "credit",
      customerId: { $in: activeCustomerIds },
      $and: [
        { $or: [{ remainingPaise: { $gt: 0 } }, { remainingPaise: { $exists: false }, remainingAmount: { $gt: 0 } }] },
        { $or: [{ status: "overdue" }, { dueDate: { $lt: now }, status: { $ne: "paid" } }] },
      ],
    }),
    Entry.find(entryBaseMatch)
      .populate("customerId", "name phone")
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
  ]);

  const totalPendingPaise = Math.round(customerAgg[0]?.totalOwedPaise ?? 0);
  const totalAdvancePaise = Math.round(customerAgg[0]?.totalAdvancePaise ?? 0);
  const totalIssuedPaise = Math.round(creditsAgg[0]?.totalIssuedPaise ?? 0);
  const totalRemainingPaise = Math.round(creditsAgg[0]?.totalRemainingPaise ?? 0);
  const totalCollectedPaise = Math.round(paymentsAgg[0]?.totalPaymentsPaise ?? 0);
  const settledCreditPaise = Math.min(totalIssuedPaise, Math.max(0, totalIssuedPaise - totalRemainingPaise));

  const collectionRate =
    totalIssuedPaise > 0 ? Math.min(100, Math.round((settledCreditPaise / totalIssuedPaise) * 100)) : 0;

  const recentActivity = recentEntries.map((e) => {
    const name = e.customerId?.name ?? (e.type.startsWith("cashbook") ? "Cashbook" : "Customer");
    const avatar = name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
    return {
      id: e._id,
      customer: name,
      avatar,
      type: e.type,
      amount: e.amountPaise !== undefined ? paiseToRupees(e.amountPaise) : e.amount,
      time: getRelativeTimeString(e.createdAt),
      note: e.note || (e.type === "credit" ? "Udhaar entry" : e.type === "payment" ? "Payment received" : "Cashbook entry"),
    };
  });

  return {
    totalPending: paiseToRupees(totalPendingPaise),
    totalPendingPaise,
    totalAdvance: paiseToRupees(totalAdvancePaise),
    totalCollected: paiseToRupees(totalCollectedPaise),
    collectionRate,
    highRiskCount: customerAgg[0]?.highRiskCount ?? 0,
    overdueCustomers: overdueIds.filter(Boolean).length,
    totalCustomers: customerAgg[0]?.totalCustomers ?? 0,
    recentActivity,
  };
};

const getDashboardInsightsData = async (userId, rawBranchId = null) => {
  const userObjId = toObjectId(userId);
  if (!userObjId) throw new Error("Valid userId is required");

  const scope = await resolveBranchScope(rawBranchId, userObjId);
  const summary = await getDashboardSummaryData(userId, rawBranchId);
  const customerMatch = applyBranchFilter({ userId: userObjId, isActive: true }, scope);
  const entryBaseMatch = applyBranchFilter({ userId: userObjId, deletedAt: null }, scope);
  const activeCustomerIds = await Customer.find(customerMatch).distinct("_id");
  const now = new Date();
  const oldestOverdue = await Entry.findOne({
    ...entryBaseMatch,
    type: "credit",
    customerId: { $in: activeCustomerIds },
    $and: [
      { $or: [{ remainingPaise: { $gt: 0 } }, { remainingPaise: { $exists: false }, remainingAmount: { $gt: 0 } }] },
      { $or: [{ status: "overdue" }, { dueDate: { $lt: now }, status: { $ne: "paid" } }] },
    ],
  })
    .populate("customerId", "name")
    .sort({ dueDate: 1, createdAt: 1 })
    .lean();

  const aiInsights = [];
  if (oldestOverdue?.customerId) {
    const refDate = oldestOverdue.dueDate || oldestOverdue.createdAt;
    const days = Math.max(1, Math.floor((Date.now() - new Date(refDate).getTime()) / 86_400_000));
    aiInsights.push(
      `${oldestOverdue.customerId.name} has been overdue for ${days} day${days !== 1 ? "s" : ""}. Follow up today.`
    );
  } else if (summary.totalCustomers > 0) {
    aiInsights.push("No overdue credits right now.");
  } else {
    aiInsights.push("Add your first customer and entry to unlock live insights.");
  }

  if (summary.collectionRate > 0 || summary.totalPending > 0) {
    aiInsights.push(`Collection rate is ${summary.collectionRate}% of recorded credit issued.`);
  }

  return {
    totalPending: summary.totalPending,
    totalCollected: summary.totalCollected,
    collectionRate: summary.collectionRate,
    overdueCustomers: summary.overdueCustomers,
    aiInsights,
  };
};

const getBusinessSummary = async (userId, rawBranchId = null) => {
  const userObjId = toObjectId(userId);
  if (!userObjId) throw new Error("userId is required");

  const scope = await resolveBranchScope(rawBranchId, userObjId);
  const customerMatch = applyBranchFilter({ userId: userObjId, isActive: true }, scope);
  const entryBaseMatch = applyBranchFilter({ userId: userObjId, deletedAt: null }, scope);
  const activeCustomerIds = await Customer.find(customerMatch).distinct("_id");

  const todayKey = toISTDateKey();
  const { start: todayStart, end: todayEnd } = getISTDayBounds(todayKey);
  const { start: weekStart } = getISTDayBounds(addDaysIST(-6, new Date()));
  const monthPrefix = todayKey.slice(0, 7);
  const { start: monthStart } = getISTDayBounds(`${monthPrefix}-01`);

  const sumPaymentsPaise = async (from, to) => {
    const r = await Entry.aggregate([
      {
        $match: {
          ...entryBaseMatch,
          type: "payment",
          customerId: { $in: activeCustomerIds },
          createdAt: { $gte: from, $lte: to },
        },
      },
      { $group: { _id: null, total: { $sum: { $ifNull: ["$amountPaise", { $multiply: ["$amount", 100] }] } } } },
    ]);
    return Math.round(r[0]?.total ?? 0);
  };

  const [todayP, weeklyP, monthlyP, monthlyCreditsRes, pendingRes] = await Promise.all([
    sumPaymentsPaise(todayStart, todayEnd),
    sumPaymentsPaise(weekStart, todayEnd),
    sumPaymentsPaise(monthStart, todayEnd),
    Entry.aggregate([
      {
        $match: {
          ...entryBaseMatch,
          type: "credit",
          customerId: { $in: activeCustomerIds },
          createdAt: { $gte: monthStart, $lte: todayEnd },
        },
      },
      {
        $group: {
          _id: null,
          issued: { $sum: { $ifNull: ["$amountPaise", { $multiply: ["$amount", 100] }] } },
          remaining: {
            $sum: {
              $ifNull: ["$remainingPaise", { $multiply: [{ $ifNull: ["$remainingAmount", "$amount"] }, 100] }],
            },
          },
        },
      },
    ]),
    Entry.aggregate([
      {
        $match: {
          ...entryBaseMatch,
          type: "credit",
          customerId: { $in: activeCustomerIds },
          status: { $in: ["pending", "partial", "overdue"] },
        },
      },
      {
        $group: {
          _id: null,
          total: {
            $sum: {
              $ifNull: ["$remainingPaise", { $multiply: [{ $ifNull: ["$remainingAmount", "$amount"] }, 100] }],
            },
          },
        },
      },
    ]),
  ]);

  const monthlyInvoicedP = Math.round(monthlyCreditsRes[0]?.issued ?? 0);
  const monthlyRemainingP = Math.round(monthlyCreditsRes[0]?.remaining ?? 0);
  const monthlySettledP = Math.min(monthlyInvoicedP, Math.max(0, monthlyInvoicedP - monthlyRemainingP));
  const pendingP = Math.round(pendingRes[0]?.total ?? 0);

  return {
    todayCollection: paiseToRupees(todayP),
    weeklyCollection: paiseToRupees(weeklyP),
    monthlyCollection: paiseToRupees(monthlyP),
    pendingAmount: paiseToRupees(pendingP),
    collectionRate: monthlyInvoicedP > 0 ? Math.min(100, Math.round((monthlySettledP / monthlyInvoicedP) * 100)) : 0,
  };
};

const safeEntryPaise = (entry) => {
  if (typeof entry?.amountPaise === "number" && Number.isFinite(entry.amountPaise)) {
    return Math.round(entry.amountPaise);
  }
  try {
    return rupeesToPaise(entry?.amount ?? 0);
  } catch {
    return 0;
  }
};

const resolveGallaBranchFilter = async (rawBranchId, userObjId) => {
  if (rawBranchId === undefined || rawBranchId === null || rawBranchId === "" || rawBranchId === "all") {
    return { mode: "all", branchId: null };
  }
  if (rawBranchId === "main") {
    return { mode: "main", branchId: null };
  }
  if (!mongoose.Types.ObjectId.isValid(rawBranchId)) {
    const err = new Error("Invalid branchId.");
    err.statusCode = 400;
    err.isOperational = true;
    throw err;
  }
  const branch = await ShopBranch.findOne({ _id: rawBranchId, userId: userObjId, isActive: true }).select("_id").lean();
  if (!branch) {
    const err = new Error("Branch not found.");
    err.statusCode = 404;
    err.isOperational = true;
    throw err;
  }
  return { mode: "branch", branchId: branch._id };
};

const getGallaCloseData = async (userId, dateKey = toISTDateKey(), rawBranchId = null) => {
  const userObjId = toObjectId(userId);
  if (!userObjId) throw new Error("userId is required");

  const scope = await resolveBranchScope(rawBranchId, userObjId);
  const { dateKey: resolvedDate, start, end } = getISTDayBounds(dateKey);
  const entryFilter = applyBranchFilter(
    {
      userId: userObjId,
      deletedAt: null,
      createdAt: { $gte: start, $lte: end },
    },
    scope
  );

  const snapFilter = { userId: userObjId, dateKey: resolvedDate };
  if (scope.mode === "main") snapFilter.branchId = null;
  else if (scope.mode === "branch") snapFilter.branchId = scope.branchId;
  else snapFilter.branchId = null;

  const [dayEntries, savedSnapshot] = await Promise.all([
    Entry.find(entryFilter)
      .populate("customerId", "name phone")
      .sort({ createdAt: -1 })
      .lean(),
    GallaClose.findOne(snapFilter).lean(),
  ]);

  const sumPaise = (fn) => dayEntries.filter(fn).reduce((s, e) => s + safeEntryPaise(e), 0);

  const cashReceivedPaise = sumPaise((e) => e.type === "payment" && (e.paymentMethod || "cash") === "cash");
  const upiReceivedPaise = sumPaise((e) => e.type === "payment" && e.paymentMethod === "upi");
  const bankReceivedPaise = sumPaise((e) => e.type === "payment" && e.paymentMethod === "bank");
  const otherReceivedPaise = sumPaise((e) => e.type === "payment" && e.paymentMethod === "other");
  const udhaarGivenPaise = sumPaise((e) => e.type === "credit");
  const cashbookInPaise = sumPaise((e) => e.type === "cashbook_in");
  const cashbookOutPaise = sumPaise((e) => e.type === "cashbook_out");
  const openingCashPaise = Math.round(savedSnapshot?.openingCashPaise ?? 0);
  // "other" payments are non-cash/non-drawer unless explicitly recorded as cash
  const expectedDrawerCashPaise = openingCashPaise + cashReceivedPaise + cashbookInPaise - cashbookOutPaise;

  return {
    date: resolvedDate,
    branchId: scope.mode === "branch" ? String(scope.branchId) : scope.mode,
    openingCash: paiseToRupees(openingCashPaise),
    cashReceived: paiseToRupees(cashReceivedPaise),
    upiReceived: paiseToRupees(upiReceivedPaise),
    bankReceived: paiseToRupees(bankReceivedPaise),
    otherReceived: paiseToRupees(otherReceivedPaise),
    udhaarGiven: paiseToRupees(udhaarGivenPaise),
    creditGiven: paiseToRupees(udhaarGivenPaise),
    cashbookIn: paiseToRupees(cashbookInPaise),
    cashbookOut: paiseToRupees(cashbookOutPaise),
    expectedDrawerCash: paiseToRupees(expectedDrawerCashPaise),
    totalCollected: paiseToRupees(cashReceivedPaise + upiReceivedPaise + bankReceivedPaise + otherReceivedPaise),
    count: dayEntries.length,
    entries: dayEntries,
    snapshot: savedSnapshot || null,
  };
};

module.exports = {
  getDashboardSummaryData,
  getDashboardInsightsData,
  getBusinessSummary,
  getGallaCloseData,
  getRelativeTimeString,
};
