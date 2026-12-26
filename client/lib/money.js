/**
 * client/lib/money.js
 * Integer paise helpers and safe INR formatting for the frontend.
 */

export function rupeesToPaise(rupees) {
  const n = typeof rupees === "string" ? Number(rupees.replace(/,/g, "").trim()) : Number(rupees);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

export function paiseToRupees(paise) {
  const n = Number(paise || 0);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n) / 100;
}

export function formatINR(rupees) {
  const n = Number(rupees || 0);
  if (!Number.isFinite(n)) return "₹0";
  return `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export function isValidUpiId(upiId) {
  if (!upiId || typeof upiId !== "string") return false;
  return /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/.test(upiId.trim());
}

/**
 * Deterministic FIFO payment reconciliation using integer paise.
 * Accepts normalized ledger entries for a single customer and returns:
 *   { totalOwedPaise, advancePaise, updatedCredits }
 */
export function computeFIFOBalancesPaise(entries = [], nowMs = Date.now()) {
  const active = entries.filter((e) => !e.deletedAt);
  const credits = active
    .filter((e) => e.type === "credit")
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
    .map((c) => {
      const amountPaise =
        typeof c.amountPaise === "number" ? Math.max(0, Math.round(c.amountPaise)) : rupeesToPaise(c.amount);
      const isOverdue = Boolean(c.dueDate && new Date(c.dueDate).getTime() < nowMs);
      return {
        ...c,
        amountPaise,
        remainingPaise: amountPaise,
        disputed: c.status === "disputed",
        isOverdue,
        settledAt: null,
        status: isOverdue ? "overdue" : "pending",
      };
    });

  const payments = active
    .filter((e) => e.type === "payment")
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  let advancePaise = 0;
  for (const p of payments) {
    let remainingPay =
      typeof p.amountPaise === "number" ? Math.max(0, Math.round(p.amountPaise)) : rupeesToPaise(p.amount);

    for (const c of credits) {
      if (remainingPay <= 0) break;
      if (c.remainingPaise <= 0) continue;
      if (remainingPay >= c.remainingPaise) {
        remainingPay -= c.remainingPaise;
        c.remainingPaise = 0;
        c.status = "paid";
        c.isOverdue = false;
        const payMs = new Date(p.createdAt).getTime();
        const creditMs = new Date(c.createdAt).getTime();
        const settledMs = Number.isFinite(payMs) && Number.isFinite(creditMs) ? Math.max(payMs, creditMs) : payMs || creditMs;
        c.settledAt = Number.isFinite(settledMs) ? new Date(settledMs).toISOString() : p.createdAt;
      } else {
        c.remainingPaise -= remainingPay;
        c.status = "partial";
        remainingPay = 0;
      }
    }

    if (remainingPay > 0) {
      advancePaise += remainingPay;
    }
  }

  let totalOwedPaise = 0;
  for (const c of credits) {
    totalOwedPaise += c.remainingPaise;
    c.isOverdue = Boolean(c.isOverdue && c.remainingPaise > 0);
    if (c.disputed && c.remainingPaise > 0) {
      c.status = "disputed";
    }
  }

  return {
    totalOwedPaise,
    advancePaise,
    updatedCredits: credits,
  };
}

/**
 * Determines whether a credit entry is overdue using remaining balance and due date,
 * ensuring partially paid overdue credits remain visible in overdue reporting.
 */
export function isEntryOverdue(entry, nowMs = Date.now()) {
  if (!entry || entry.deletedAt || entry.type !== "credit") return false;
  const remPaise =
    typeof entry.remainingPaise === "number"
      ? entry.remainingPaise
      : rupeesToPaise(entry.remainingAmount ?? entry.amount ?? 0);
  if (remPaise <= 0) return false;
  if (entry.status === "paid") return false;
  if (entry.status === "overdue") return true;
  if (!entry.dueDate) return false;
  const dueMs = new Date(entry.dueDate).getTime();
  return Number.isFinite(dueMs) && dueMs < nowMs;
}
