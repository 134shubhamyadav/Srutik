"use strict";

/**
 * phone.js
 * Safe Indian mobile number normalization & validation.
 * Never strips leading "91" from a valid 10-digit Indian mobile number (e.g. 9123456789).
 */

/**
 * Extracts a normalized 10-digit Indian mobile number when valid, or null.
 * Handles:
 *   - "9876543210"      -> "9876543210"
 *   - "9123456789"      -> "9123456789" (preserved!)
 *   - "+91 98765 43210" -> "9876543210"
 *   - "919123456789"    -> "9123456789"
 *   - "09876543210"     -> "9876543210"
 *   - "+91-91234-56789" -> "9123456789"
 *   - "00919876543210"  -> "9876543210"
 */
function normalizeIndianPhone10(input) {
  if (input === null || input === undefined) return null;
  const digits = String(input).replace(/\D/g, "");
  if (!digits) return null;

  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) {
    return digits;
  }
  if (digits.length === 11 && digits.startsWith("0") && /^[6-9]\d{9}$/.test(digits.slice(1))) {
    return digits.slice(1);
  }
  if (digits.length === 12 && digits.startsWith("91") && /^[6-9]\d{9}$/.test(digits.slice(2))) {
    return digits.slice(2);
  }
  if (digits.length === 14 && digits.startsWith("0091") && /^[6-9]\d{9}$/.test(digits.slice(4))) {
    return digits.slice(4);
  }
  return null;
}

/**
 * Formats a phone number to E.164 (+91XXXXXXXXXX) if valid Indian mobile, else null.
 */
function normalizeIndianPhoneE164(input) {
  const ten = normalizeIndianPhone10(input);
  return ten ? `+91${ten}` : null;
}

/**
 * Returns WhatsApp wa.me digits (91XXXXXXXXXX) or null when phone is invalid/missing.
 */
function toWhatsAppDigits(input) {
  const ten = normalizeIndianPhone10(input);
  return ten ? `91${ten}` : null;
}

/**
 * Masks a phone number for public passbooks (e.g., "98••••3210").
 */
function maskPhone(input) {
  const ten = normalizeIndianPhone10(input);
  if (!ten) return null;
  return `${ten.slice(0, 2)}••••${ten.slice(-4)}`;
}

module.exports = {
  normalizeIndianPhone10,
  normalizeIndianPhoneE164,
  toWhatsAppDigits,
  maskPhone,
};
