"use strict";

/**
 * money.js
 * Integer paise arithmetic helpers to eliminate floating-point drift.
 * 1 INR = 100 paise.
 */

const MAX_TX_PAISE = 100_000_000 * 100; // ₹10 crore safety ceiling per single entry

/**
 * Converts a rupee value (number or string) to safe integer paise.
 * Throws if invalid, NaN, infinite, or out of range.
 */
function rupeesToPaise(rupees) {
  const n = typeof rupees === "string" ? Number(rupees.replace(/,/g, "").trim()) : Number(rupees);
  if (!Number.isFinite(n)) {
    throw new Error("Invalid monetary amount");
  }
  const paise = Math.round(n * 100);
  if (!Number.isSafeInteger(paise) || Math.abs(paise) > MAX_TX_PAISE) {
    throw new Error("Monetary amount out of safe bounds");
  }
  return paise;
}

/**
 * Converts integer paise back to rupee number rounded to 2 decimals.
 */
function paiseToRupees(paise) {
  const n = Number(paise || 0);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n) / 100;
}

/**
 * Validates that a positive amount (in rupees) is finite, positive, and within bounds.
 * Returns { valid, amountPaise, amountRupees, message }.
 */
function validatePositiveRupees(rawAmount) {
  if (rawAmount === undefined || rawAmount === null || rawAmount === "") {
    return { valid: false, message: "Amount is required" };
  }
  let paise;
  try {
    paise = rupeesToPaise(rawAmount);
  } catch {
    return { valid: false, message: "Amount must be a valid finite number" };
  }
  if (paise <= 0) {
    return { valid: false, message: "Amount must be greater than 0" };
  }
  return {
    valid: true,
    amountPaise: paise,
    amountRupees: paiseToRupees(paise),
  };
}

/**
 * Deterministic FIFO payment allocation using integer paise.
 * Supports partial payments AND tracks explicit overpayment as advancePaise.
 *
 * @param {Array<{ id: string, amountPaise: number, status?: string, dueDate?: Date|string|null, createdAt: Date|string }>} credits
 * @param {Array<{ id: string, amountPaise: number, createdAt: Date|string }>} payments
 * @returns {{ allocations: Map<string, { remainingPaise: number, status: string }>, totalOwedPaise: number, advancePaise: number, totalCreditPaise: number, totalPaymentPaise: number }}
 */
function computeFIFOBalancesPaise(credits, payments, nowMs = Date.now()) {
  const sortedCredits = [...credits].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );
  const sortedPayments = [...payments].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  const allocations = new Map();
  let totalCreditPaise = 0;

  for (const c of sortedCredits) {
    const amt = Math.max(0, Math.round(Number(c.amountPaise || 0)));
    totalCreditPaise += amt;
    const isOverdue = Boolean(c.dueDate && new Date(c.dueDate).getTime() < nowMs);
    allocations.set(String(c.id), {
      remainingPaise: amt,
      status: isOverdue ? "overdue" : "pending",
      isOverdue,
      settledAt: null,
      disputed: c.status === "disputed",
    });
  }

  let totalPaymentPaise = 0;
  let unallocatedPaise = 0;

  for (const p of sortedPayments) {
    let remainingPay = Math.max(0, Math.round(Number(p.amountPaise || 0)));
    totalPaymentPaise += remainingPay;

    for (const c of sortedCredits) {
      if (remainingPay <= 0) break;
      const alloc = allocations.get(String(c.id));
      if (!alloc || alloc.remainingPaise <= 0) continue;

      if (remainingPay >= alloc.remainingPaise) {
        remainingPay -= alloc.remainingPaise;
        alloc.remainingPaise = 0;
        alloc.status = "paid";
        alloc.isOverdue = false;
        const payMs = new Date(p.createdAt).getTime();
        const creditMs = new Date(c.createdAt).getTime();
        const settledMs = Number.isFinite(payMs) && Number.isFinite(creditMs) ? Math.max(payMs, creditMs) : payMs || creditMs;
        alloc.settledAt = Number.isFinite(settledMs) ? new Date(settledMs).toISOString() : p.createdAt;
      } else {
        alloc.remainingPaise -= remainingPay;
        alloc.status = "partial";
        remainingPay = 0;
      }
    }

    if (remainingPay > 0) {
      unallocatedPaise += remainingPay;
    }
  }

  let totalOwedPaise = 0;
  for (const alloc of allocations.values()) {
    totalOwedPaise += alloc.remainingPaise;
    alloc.isOverdue = Boolean(alloc.isOverdue && alloc.remainingPaise > 0);
    if (alloc.disputed && alloc.remainingPaise > 0) {
      alloc.status = "disputed";
    }
  }

  return {
    allocations,
    totalOwedPaise,
    advancePaise: unallocatedPaise,
    totalCreditPaise,
    totalPaymentPaise,
  };
}

/**
 * Determines whether a credit entry is overdue using remaining balance and due date,
 * ensuring partially paid overdue credits remain visible in overdue reporting.
 */
function isEntryOverdue(entry, nowMs = Date.now()) {
  if (!entry || entry.deletedAt || entry.type !== "credit") return false;
  const remPaise =
    typeof entry.remainingPaise === "number"
      ? entry.remainingPaise
      : (() => {
          try {
            return rupeesToPaise(entry.remainingAmount ?? entry.amount ?? 0);
          } catch {
            return 0;
          }
        })();
  if (remPaise <= 0) return false;
  if (entry.status === "paid") return false;
  if (entry.status === "overdue") return true;
  if (!entry.dueDate) return false;
  const dueMs = new Date(entry.dueDate).getTime();
  return Number.isFinite(dueMs) && dueMs < nowMs;
}

/**
 * Neutralizes CSV/Excel formula injection (=, +, -, @, tab, CR).
 */
function sanitizeCsvCell(val) {
  const str = String(val ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

module.exports = {
  MAX_TX_PAISE,
  rupeesToPaise,
  paiseToRupees,
  validatePositiveRupees,
  computeFIFOBalancesPaise,
  isEntryOverdue,
  sanitizeCsvCell,
};
