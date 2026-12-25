"use strict";

/**
 * receiptService.js
 * Generates truthful, unique digital receipts tied to real persisted entry IDs.
 * Only builds UPI deep links when the merchant has configured a valid UPI ID.
 */

const { generateReceiptNumber, isValidUpiId } = require("../utils/crypto");
const { paiseToRupees, rupeesToPaise } = require("../utils/money");
const { toISTDateKey } = require("../utils/istDate");

const generateReceipt = (entry, customer, merchant = null) => {
  const entryId = String(entry._id || entry.id || "");
  const amountPaise = entry.amountPaise ?? rupeesToPaise(entry.amount || 0);
  const remainingPaise =
    entry.type === "credit"
      ? entry.remainingPaise ?? rupeesToPaise(entry.remainingAmount ?? entry.amount ?? 0)
      : 0;
  const paidPaise = entry.type === "credit" ? Math.max(0, amountPaise - remainingPaise) : amountPaise;

  const shopName = merchant?.shopName || null;
  const upiId = merchant?.upiId && isValidUpiId(merchant.upiId) ? merchant.upiId.trim() : null;
  const remainingRupees = paiseToRupees(remainingPaise);

  const upiPayLink =
    upiId && remainingRupees > 0
      ? `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(shopName || "Merchant")}&am=${remainingRupees.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Receipt ${generateReceiptNumber(entryId)}`)}`
      : null;

  return {
    receiptNumber: generateReceiptNumber(entryId),
    entryId,
    businessDate: toISTDateKey(entry.createdAt || new Date()),
    issuedAt: new Date().toISOString(),
    shopName,
    upiId,
    upiPayLink,
    customer: customer
      ? {
          id: String(customer._id || customer.id || ""),
          name: customer.name,
          phone: customer.phone || null,
        }
      : null,
    type: entry.type,
    status: entry.status,
    paymentMethod: entry.paymentMethod || entry.paymentMode || null,
    amountPaise,
    amount: paiseToRupees(amountPaise),
    paidAmountPaise: paidPaise,
    paidAmount: paiseToRupees(paidPaise),
    remainingPaise,
    remainingAmount: remainingRupees,
    dueDate: entry.dueDate ? new Date(entry.dueDate).toISOString() : null,
    note: entry.note || null,
  };
};

module.exports = { generateReceipt };
