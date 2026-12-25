"use strict";

/**
 * crypto.js
 * Secure scrypt password/PIN hashing, constant-time verification, and
 * cryptographically random high-entropy passbook tokens.
 */

const crypto = require("crypto");

const SCRYPT_KEYLEN = 64;

/**
 * Hashes a PIN or secret using scrypt with a random 16-byte salt.
 * Output format: `scrypt$<saltHex>$<hashHex>`
 */
function hashSecret(secret) {
  const plain = String(secret || "");
  if (!plain) throw new Error("Secret cannot be empty");
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(plain, salt, SCRYPT_KEYLEN).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

/**
 * Verifies a plaintext PIN/secret against a stored scrypt hash in constant time.
 */
function verifySecret(secret, storedHash) {
  if (!secret || !storedHash || typeof storedHash !== "string") return false;
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  try {
    const derived = crypto.scryptSync(String(secret), salt, SCRYPT_KEYLEN);
    const expected = Buffer.from(hashHex, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

/**
 * Generates a 256-bit URL-safe cryptographically random token for public passbooks.
 */
function generatePassbookToken() {
  return `pb_${crypto.randomBytes(24).toString("base64url")}`;
}

/**
 * Generates a unique human-readable receipt reference tied to an entry ID.
 */
function generateReceiptNumber(entryId) {
  const tail = String(entryId || "").slice(-6).toUpperCase() || crypto.randomBytes(3).toString("hex").toUpperCase();
  const hash = crypto
    .createHash("sha256")
    .update(String(entryId || "") + "-srutik-receipt")
    .digest("hex")
    .slice(0, 4)
    .toUpperCase();
  return `SRK-${tail}-${hash}`;
}

/**
 * Validates a UPI Virtual Payment Address (e.g., shopname@okaxis, 9876543210@ybl).
 */
function isValidUpiId(upiId) {
  if (!upiId || typeof upiId !== "string") return false;
  return /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/.test(upiId.trim());
}

module.exports = {
  hashSecret,
  verifySecret,
  generatePassbookToken,
  generateReceiptNumber,
  isValidUpiId,
};
