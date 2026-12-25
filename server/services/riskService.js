"use strict";

/**
 * riskService.js
 * Calculates customer risk label consistently using integer paise thresholds.
 * Fixes SRK-011: previously compared rupees against 500000 (paise).
 */

const Customer = require("../models/Customer");
const Entry = require("../models/Entry");
const { rupeesToPaise } = require("../utils/money");

const THRESHOLDS = {
  HIGH_DELAY_DAYS: 10,
  MEDIUM_DELAY_DAYS: 3,
  HIGH_OUTSTANDING_PAISE: 5000 * 100, // ₹5,000
  MEDIUM_OUTSTANDING_PAISE: 2000 * 100, // ₹2,000
  LATE_PAYMENT_COUNT_MEDIUM: 3,
};

const deriveRiskLabel = ({ maxOverdueDays = 0, totalOwedPaise = 0, avgDelayDays = 0 }, latePaymentsCount = 0) => {
  if (
    maxOverdueDays >= THRESHOLDS.HIGH_DELAY_DAYS ||
    avgDelayDays >= THRESHOLDS.HIGH_DELAY_DAYS ||
    totalOwedPaise >= THRESHOLDS.HIGH_OUTSTANDING_PAISE
  ) {
    return "high";
  }

  if (
    maxOverdueDays >= THRESHOLDS.MEDIUM_DELAY_DAYS ||
    avgDelayDays >= THRESHOLDS.MEDIUM_DELAY_DAYS ||
    totalOwedPaise >= THRESHOLDS.MEDIUM_OUTSTANDING_PAISE ||
    latePaymentsCount >= THRESHOLDS.LATE_PAYMENT_COUNT_MEDIUM
  ) {
    return "medium";
  }

  return "low";
};

const calculateRisk = async (customerId) => {
  const customer = await Customer.findById(customerId).lean();
  if (!customer) return "low";

  const entries = await Entry.find({ customerId, deletedAt: null }).lean();
  const nowMs = Date.now();
  let maxOverdueDays = 0;
  let totalDelayDays = 0;
  let settledWithDue = 0;
  let latePaymentsCount = 0;

  for (const e of entries) {
    if (e.type !== "credit") continue;
    if (e.status !== "paid" && e.dueDate) {
      const days = Math.floor((nowMs - new Date(e.dueDate).getTime()) / 86_400_000);
      if (days > maxOverdueDays) maxOverdueDays = days;
    }
    if (e.status === "paid" && e.dueDate && e.settledAt) {
      const delay = Math.max(
        0,
        Math.floor((new Date(e.settledAt).getTime() - new Date(e.dueDate).getTime()) / 86_400_000)
      );
      totalDelayDays += delay;
      settledWithDue += 1;
      if (delay > 0) latePaymentsCount += 1;
    }
  }

  const avgDelayDays = settledWithDue > 0 ? totalDelayDays / settledWithDue : 0;
  const totalOwedPaise =
    typeof customer.totalOwedPaise === "number"
      ? customer.totalOwedPaise
      : rupeesToPaise(customer.totalOwed || 0);

  const riskScore = deriveRiskLabel(
    { maxOverdueDays, totalOwedPaise, avgDelayDays },
    latePaymentsCount
  );

  await Customer.findByIdAndUpdate(customerId, { $set: { riskScore } });
  return riskScore;
};

module.exports = { calculateRisk, deriveRiskLabel, THRESHOLDS };
