"use strict";

/**
 * validators.js
 * Shared pure validation helpers aligned with server models and frontend forms.
 * Never requires client-supplied userId (always derived from authenticated req.user.id).
 */

const { normalizeIndianPhone10 } = require("../../utils/phone");
const { validatePositiveRupees } = require("../../utils/money");

const VALID_ENTRY_TYPES = ["credit", "payment", "cashbook_in", "cashbook_out", "adjustment"];
const VALID_PAYMENT_METHODS = ["cash", "upi", "bank", "other"];
const VALID_LANGUAGES = ["en", "hi", "mr", "gu", "bn", "te", "ta", "kn", "pa", "ml", "bho", "or"];

const validateEntry = (body = {}) => {
  const { customerId, customerName, amount, type, paymentMethod, paymentMode, note } = body;

  if (!type || !VALID_ENTRY_TYPES.includes(type)) {
    return {
      valid: false,
      message: `type must be one of: ${VALID_ENTRY_TYPES.join(", ")}`,
    };
  }

  const isCashbook = type === "cashbook_in" || type === "cashbook_out";
  if (!isCashbook && !customerId && (!customerName || !String(customerName).trim())) {
    return {
      valid: false,
      message: "customerId or customerName is required for ledger entries",
    };
  }

  const amtCheck = validatePositiveRupees(amount);
  if (!amtCheck.valid) {
    return { valid: false, message: amtCheck.message };
  }

  const method = paymentMethod || paymentMode;
  if (method !== undefined && method !== null && !VALID_PAYMENT_METHODS.includes(method)) {
    return {
      valid: false,
      message: `paymentMethod must be one of: ${VALID_PAYMENT_METHODS.join(", ")}`,
    };
  }

  if (note !== undefined && note !== null && String(note).length > 500) {
    return { valid: false, message: "Note cannot exceed 500 characters" };
  }

  return { valid: true, amountPaise: amtCheck.amountPaise, amountRupees: amtCheck.amountRupees };
};

const validateCustomer = (body = {}) => {
  const { name, phone, creditLimit } = body;

  if (!name || typeof name !== "string" || !name.trim()) {
    return { valid: false, message: "name is required" };
  }
  if (name.trim().length > 100) {
    return { valid: false, message: "name cannot exceed 100 characters" };
  }

  if (phone !== undefined && phone !== null && String(phone).trim() !== "") {
    if (!normalizeIndianPhone10(phone)) {
      return { valid: false, message: "Enter a valid 10-digit Indian mobile number" };
    }
  }

  if (creditLimit !== undefined && creditLimit !== null && creditLimit !== "") {
    const lim = Number(creditLimit);
    if (!Number.isFinite(lim) || lim < 0) {
      return { valid: false, message: "creditLimit must be a non-negative number" };
    }
  }

  return { valid: true };
};

const validateReminder = (body = {}) => {
  const { customerId, entryId, message, tone, language } = body;

  if (!customerId || typeof customerId !== "string" || !customerId.trim()) {
    return { valid: false, message: "customerId is required" };
  }

  if (tone !== undefined && !["polite", "friendly", "firm", "urgent"].includes(String(tone).toLowerCase())) {
    return { valid: false, message: "Invalid reminder tone" };
  }

  if (language !== undefined && language !== null && !VALID_LANGUAGES.includes(String(language).toLowerCase())) {
    return { valid: false, message: "Unsupported language code" };
  }

  if (message && String(message).length > 2000) {
    return { valid: false, message: "Message cannot exceed 2000 characters" };
  }

  if (!message && (!entryId || typeof entryId !== "string" || !entryId.trim())) {
    return { valid: false, message: "entryId is required when no custom message is provided" };
  }

  return { valid: true };
};

const validators = {
  entry: validateEntry,
  customer: validateCustomer,
  reminder: validateReminder,
  VALID_ENTRY_TYPES,
  VALID_PAYMENT_METHODS,
  VALID_LANGUAGES,
};

module.exports = { validators };
