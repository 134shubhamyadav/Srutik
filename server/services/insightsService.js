"use strict";

/**
 * insightsService.js
 * Strictly tenant-scoped financial insights.
 * Uses numeric risk priority sorting and immutable settledAt timestamps for delay math.
 */

const mongoose = require("mongoose");
const Customer = require("../models/Customer");
const Entry = require("../models/Entry");
const { paiseToRupees } = require("../utils/money");

const RISK_ORDER = {
  high: 3,
  medium: 2,
  low: 1,
};

const getUserInsights = async (userId) => {
  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
    const err = new Error("Valid authenticated merchant ID is required.");
    err.statusCode = 401;
    throw err;
  }

  const userObjId = new mongoose.Types.ObjectId(userId);

  const [customers, totalOutstandingResult, avgDelayResult] = await Promise.all([
    Customer.find({ userId: userObjId, isActive: true })
      .select("name totalOwed totalOwedPaise riskScore")
      .lean(),

    Entry.aggregate([
      {
        $match: {
          userId: userObjId,
          deletedAt: null,
          type: "credit",
          status: { $in: ["pending", "overdue", "partial"] },
        },
      },
      {
        $group: {
          _id: null,
          totalPaise: {
            $sum: { $ifNull: ["$remainingPaise", { $multiply: ["$amount", 100] }] },
          },
        },
      },
    ]),

    Entry.aggregate([
      {
        $match: {
          userId: userObjId,
          deletedAt: null,
          type: "credit",
          status: "paid",
          dueDate: { $ne: null },
          settledAt: { $ne: null },
        },
      },
      {
        $project: {
          delayDays: {
            $max: [
              0,
              {
                $divide: [{ $subtract: ["$settledAt", "$dueDate"] }, 86_400_000],
              },
            ],
          },
        },
      },
      {
        $group: {
          _id: null,
          avgDelay: { $avg: "$delayDays" },
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  // Sort explicitly by numeric risk priority, then outstanding balance descending (SRK-027)
  const topRiskCustomers = [...customers]
    .sort((a, b) => {
      const ra = RISK_ORDER[a.riskScore] || 0;
      const rb = RISK_ORDER[b.riskScore] || 0;
      if (rb !== ra) return rb - ra;
      return (b.totalOwedPaise ?? b.totalOwed * 100) - (a.totalOwedPaise ?? a.totalOwed * 100);
    })
    .slice(0, 5)
    .map((c) => ({
      name: c.name,
      amount: c.totalOwedPaise !== undefined ? paiseToRupees(c.totalOwedPaise) : c.totalOwed || 0,
      riskScore: c.riskScore,
    }));

  const totalOutstanding = paiseToRupees(totalOutstandingResult[0]?.totalPaise ?? 0);
  const avgPaymentDelay =
    avgDelayResult[0]?.count > 0 ? parseFloat(avgDelayResult[0].avgDelay.toFixed(1)) : null;

  return {
    topRiskCustomers,
    totalOutstanding,
    avgPaymentDelay,
    delaySampleSize: avgDelayResult[0]?.count ?? 0,
  };
};

// Backwards-compatible alias requiring userId (never returns cross-tenant data)
const getInsights = async (userId) => getUserInsights(userId);

module.exports = { getInsights, getUserInsights, RISK_ORDER };
