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
const { getISTDayBounds, toISTDateKey, addDaysIST } = require("../utils/istDate");
const { paiseToRupees } = require("../utils/money");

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

const getDashboardSummaryData = async (userId) => {
  const userObjId = toObjectId(userId);
  if (!userObjId) throw new Error("Valid userId is required");

  const [customerAgg, creditsAgg, overdueIds, recentEntries] = await Promise.all([
    Customer.aggregate([
      { $match: { userId: userObjId, isActive: true } },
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
      { $match: { userId: userObjId, deletedAt: null, type: "credit" } },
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
    Entry.distinct("customerId", { userId: userObjId, deletedAt: null, status: "overdue" }),
    Entry.find({ userId: userObjId, deletedAt: null })
      .populate("customerId", "name phone")
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
  ]);

  const totalPendingPaise = Math.round(customerAgg[0]?.totalOwedPaise ?? 0);
  const totalAdvancePaise = Math.round(customerAgg[0]?.totalAdvancePaise ?? 0);
  const totalIssuedPaise = Math.round(creditsAgg[0]?.totalIssuedPaise ?? 0);
  const totalRemainingPaise = Math.round(creditsAgg[0]?.totalRemainingPaise ?? 0);
  const totalCollectedPaise = Math.max(0, totalIssuedPaise - totalRemainingPaise);

  const collectionRate =
    totalIssuedPaise > 0 ? Math.round((totalCollectedPaise / totalIssuedPaise) * 100) : 0;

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

const getDashboardInsightsData = async (userId) => {
  const userObjId = toObjectId(userId);
  if (!userObjId) throw new Error("Valid userId is required");

  const summary = await getDashboardSummaryData(userId);
  const oldestOverdue = await Entry.findOne({
    userId: userObjId,
    deletedAt: null,
    type: "credit",
    status: "overdue",
    customerId: { $ne: null },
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

const getBusinessSummary = async (userId) => {
  const userObjId = toObjectId(userId);
  if (!userObjId) throw new Error("userId is required");

  const todayKey = toISTDateKey();
  const { start: todayStart, end: todayEnd } = getISTDayBounds(todayKey);
  const { start: weekStart } = getISTDayBounds(addDaysIST(-6, new Date()));
  const monthPrefix = todayKey.slice(0, 7);
  const { start: monthStart } = getISTDayBounds(`${monthPrefix}-01`);

  const sumPaymentsPaise = async (from, to) => {
    const r = await Entry.aggregate([
      { $match: { userId: userObjId, deletedAt: null, type: "payment", createdAt: { $gte: from, $lte: to } } },
      { $group: { _id: null, total: { $sum: { $ifNull: ["$amountPaise", { $multiply: ["$amount", 100] }] } } } },
    ]);
    return Math.round(r[0]?.total ?? 0);
  };

  const [todayP, weeklyP, monthlyP, invoicedRes, pendingRes] = await Promise.all([
    sumPaymentsPaise(todayStart, todayEnd),
    sumPaymentsPaise(weekStart, todayEnd),
    sumPaymentsPaise(monthStart, todayEnd),
    Entry.aggregate([
      { $match: { userId: userObjId, deletedAt: null, type: "credit", createdAt: { $gte: monthStart, $lte: todayEnd } } },
      { $group: { _id: null, total: { $sum: { $ifNull: ["$amountPaise", { $multiply: ["$amount", 100] }] } } } },
    ]),
    Entry.aggregate([
      { $match: { userId: userObjId, deletedAt: null, type: "credit", status: { $in: ["pending", "partial", "overdue"] } } },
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

  const monthlyInvoicedP = Math.round(invoicedRes[0]?.total ?? 0);
  const pendingP = Math.round(pendingRes[0]?.total ?? 0);

  return {
    todayCollection: paiseToRupees(todayP),
    weeklyCollection: paiseToRupees(weeklyP),
    monthlyCollection: paiseToRupees(monthlyP),
    pendingAmount: paiseToRupees(pendingP),
    collectionRate: monthlyInvoicedP > 0 ? parseFloat(((monthlyP / monthlyInvoicedP) * 100).toFixed(2)) : 0,
  };
};

const getGallaCloseData = async (userId, dateKey = toISTDateKey()) => {
  const userObjId = toObjectId(userId);
  if (!userObjId) throw new Error("userId is required");

  const { dateKey: resolvedDate, start, end } = getISTDayBounds(dateKey);
  const dayEntries = await Entry.find({
    userId: userObjId,
    deletedAt: null,
    createdAt: { $gte: start, $lte: end },
  })
    .populate("customerId", "name phone")
    .sort({ createdAt: -1 })
    .lean();

  const sumPaise = (fn) =>
    dayEntries.filter(fn).reduce((s, e) => s + Math.round(e.amountPaise ?? Number(e.amount || 0) * 100), 0);

  const cashReceivedPaise = sumPaise((e) => e.type === "payment" && (e.paymentMethod || "cash") === "cash");
  const upiReceivedPaise = sumPaise((e) => e.type === "payment" && e.paymentMethod === "upi");
  const bankReceivedPaise = sumPaise((e) => e.type === "payment" && e.paymentMethod === "bank");
  const udhaarGivenPaise = sumPaise((e) => e.type === "credit");
  const cashbookInPaise = sumPaise((e) => e.type === "cashbook_in");
  const cashbookOutPaise = sumPaise((e) => e.type === "cashbook_out");
  const expectedDrawerCashPaise = cashReceivedPaise + cashbookInPaise - cashbookOutPaise;

  const savedSnapshot = await GallaClose.findOne({ userId: userObjId, dateKey: resolvedDate }).lean();

  return {
    date: resolvedDate,
    cashReceived: paiseToRupees(cashReceivedPaise),
    upiReceived: paiseToRupees(upiReceivedPaise),
    bankReceived: paiseToRupees(bankReceivedPaise),
    udhaarGiven: paiseToRupees(udhaarGivenPaise),
    cashbookIn: paiseToRupees(cashbookInPaise),
    cashbookOut: paiseToRupees(cashbookOutPaise),
    expectedDrawerCash: paiseToRupees(expectedDrawerCashPaise),
    totalCollected: paiseToRupees(cashReceivedPaise + upiReceivedPaise + bankReceivedPaise),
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
