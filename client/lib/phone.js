/**
 * client/lib/phone.js
 * Safe Indian mobile number normalization & masking (matches server/utils/phone.js).
 */

export function normalizeIndianPhone10(input) {
  if (input === null || input === undefined) return null;
  const digits = String(input).replace(/\D/g, "");
  if (!digits) return null;
  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) return digits;
  if (digits.length === 11 && digits.startsWith("0") && /^[6-9]\d{9}$/.test(digits.slice(1))) return digits.slice(1);
  if (digits.length === 12 && digits.startsWith("91") && /^[6-9]\d{9}$/.test(digits.slice(2))) return digits.slice(2);
  if (digits.length === 14 && digits.startsWith("0091") && /^[6-9]\d{9}$/.test(digits.slice(4))) return digits.slice(4);
  return null;
}

export function toWhatsAppDigits(input) {
  const ten = normalizeIndianPhone10(input);
  return ten ? `91${ten}` : null;
}

export function maskPhone(input) {
  const ten = normalizeIndianPhone10(input);
  if (!ten) return null;
  return `${ten.slice(0, 2)}••••${ten.slice(-4)}`;
}
