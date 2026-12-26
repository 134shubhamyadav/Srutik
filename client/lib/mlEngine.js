// Honest Statistical & Analytics Engine for Srutik (Zero Fabricated Metrics)
// Fixes SRK-013:
//  - Removed artificial ₹400/₹300 daily inflow floors (no ₹2,100 forecast on 0 entries!).
//  - Removed default 85% repayment probability when there are 0 customers.
//  - Removed artificial R² clamping into [0.42, 0.94].
//  - Returns explicit status: "insufficient_data" when historical samples are inadequate.
//  - Uses Asia/Kolkata (IST) business dates exclusively.

import { toISTDateKey, addDaysIST, getISTHour } from "./istDate";
import { normalizeRegionalDigits } from "./nameMatcher";

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MIN_ACTIVE_DAYS_FOR_FORECAST = 5;

function toDayKey(dateInput) {
  return toISTDateKey(dateInput);
}

// ─── 1. Cashflow Trend Estimate (Honest Sample Gating) ───────────────────────

export function forecastCashflowML(entries = [], horizonDays = 7) {
  const windowDays = 21;
  const now = new Date();
  const dailyMap = new Map();

  for (let i = windowDays - 1; i >= 0; i--) {
    const key = addDaysIST(-i, now);
    const [y, m, d] = key.split("-").map(Number);
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    dailyMap.set(key, { inflow: 0, outflow: 0, creditIssued: 0, dow });
  }

  const activeDaysSet = new Set();

  for (const e of entries) {
    if (e.deletedAt) continue;
    const key = toDayKey(e.createdAt);
    if (!key || !dailyMap.has(key)) continue;
    const row = dailyMap.get(key);
    const amt = Number(e.amount || 0);
    if (amt <= 0) continue;
    if (e.type === "payment" || e.type === "cashbook_in") {
      row.inflow += amt;
      activeDaysSet.add(key);
    } else if (e.type === "cashbook_out") {
      row.outflow += amt;
      activeDaysSet.add(key);
    } else if (e.type === "credit") {
      row.creditIssued += amt;
    }
  }

  const observedActiveDays = activeDaysSet.size;
  if (observedActiveDays < MIN_ACTIVE_DAYS_FOR_FORECAST) {
    return {
      status: "insufficient_data",
      modelName: "Shop Cashflow Trend Estimate",
      observedDays: observedActiveDays,
      requiredDays: MIN_ACTIVE_DAYS_FOR_FORECAST,
      horizonDays,
      predictedInflowTotal: 0,
      predictedOutflowTotal: 0,
      predictedNetCashflow: 0,
      slopePerDay: 0,
      confidencePct: null,
      trendDirection: "insufficient_data",
      basis: `Need at least ${MIN_ACTIVE_DAYS_FOR_FORECAST} active days of real collections/expenses to forecast cashflow.`,
      daily: [],
    };
  }

  const series = Array.from(dailyMap.entries()).map(([date, v], idx) => ({
    date,
    idx,
    ...v,
  }));

  const totalInflow = series.reduce((s, p) => s + p.inflow, 0);
  const totalOutflow = series.reduce((s, p) => s + p.outflow, 0);
  const avgDailyInflow = totalInflow / series.length;
  const avgDailyOutflow = totalOutflow / series.length;

  // Weighted OLS on actual recorded daily inflows (no fabricated floor!)
  let sumW = 0, sumWX = 0, sumWY = 0, sumWXX = 0, sumWXY = 0;
  for (const pt of series) {
    const w = 0.5 + pt.idx / series.length;
    sumW += w;
    sumWX += w * pt.idx;
    sumWY += w * pt.inflow;
    sumWXX += w * pt.idx * pt.idx;
    sumWXY += w * pt.idx * pt.inflow;
  }

  const denom = sumW * sumWXX - sumWX * sumWX;
  const rawSlope = Math.abs(denom) > 1e-6 ? (sumW * sumWXY - sumWX * sumWY) / denom : 0;
  const intercept = (sumWY - rawSlope * sumWX) / Math.max(1e-6, sumW);

  const meanY = sumWY / Math.max(1e-6, sumW);
  let ssRes = 0, ssTot = 0;
  for (const pt of series) {
    const pred = Math.max(0, intercept + rawSlope * pt.idx);
    ssRes += (pt.inflow - pred) ** 2;
    ssTot += (pt.inflow - meanY) ** 2;
  }
  // Honest unclamped R² bounded strictly to [0, 1]
  const r2 = ssTot > 0 ? Math.max(0, Math.min(1, 1 - ssRes / ssTot)) : 0;
  const stdErr = Math.sqrt(ssRes / Math.max(1, series.length - 2));

  const daily = [];
  let predictedInflowTotal = 0;
  let predictedOutflowTotal = 0;

  for (let h = 1; h <= horizonDays; h++) {
    const key = addDaysIST(h, now);
    const [y, m, d] = key.split("-").map(Number);
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const xFuture = series.length - 1 + h;
    const predictedInflow = Math.max(0, Math.round(intercept + rawSlope * xFuture));
    const predictedOutflow = Math.max(0, Math.round(avgDailyOutflow));
    predictedInflowTotal += predictedInflow;
    predictedOutflowTotal += predictedOutflow;

    daily.push({
      date: key,
      day: DAY_LABELS[dow],
      predictedInflow,
      predictedOutflow,
      lowerBound: Math.max(0, Math.round(predictedInflow - stdErr)),
      upperBound: Math.round(predictedInflow + stdErr),
    });
  }

  return {
    status: "ready",
    modelName: "Shop Cashflow Trend Estimate",
    observedDays: observedActiveDays,
    requiredDays: MIN_ACTIVE_DAYS_FOR_FORECAST,
    horizonDays,
    predictedInflowTotal,
    predictedOutflowTotal,
    predictedNetCashflow: predictedInflowTotal - predictedOutflowTotal,
    slopePerDay: Math.round(rawSlope),
    confidencePct: Math.round(r2 * 100),
    trendDirection: rawSlope > Math.max(25, avgDailyInflow * 0.05) ? "growing" : rawSlope < -Math.max(25, avgDailyInflow * 0.05) ? "softening" : "steady",
    basis: `Calculated from ${observedActiveDays} active days within the last ${windowDays} days (IST).`,
    daily,
  };
}

// ─── 2. Customer Repayment Scoring (Evidence-based, no fabricated defaults) ───

export function scoreCustomerCreditRiskML(customer, entries = []) {
  const custEntries = entries.filter(
    (e) => !e.deletedAt && String(e.customerId?._id || e.customerId) === String(customer._id)
  );
  const credits = custEntries.filter((e) => e.type === "credit");
  const payments = custEntries.filter((e) => e.type === "payment");

  const totalCredit = credits.reduce((s, e) => s + Number(e.amount || 0), 0);
  const totalPaid = payments.reduce((s, e) => s + Number(e.amount || 0), 0);
  const paymentRatio = totalCredit > 0 ? Math.min(1, totalPaid / totalCredit) : null;

  const nowMs = Date.now();
  let maxOverdueDays = 0;
  for (const c of credits) {
    if (c.status !== "paid" && c.dueDate) {
      const days = Math.floor((nowMs - new Date(c.dueDate).getTime()) / 86_400_000);
      if (days > maxOverdueDays) maxOverdueDays = days;
    }
  }

  const totalOwed = Number(customer.totalOwed || 0);
  const creditLimit = Number(customer.creditLimit || 10000);
  const utilizationPct = creditLimit > 0 ? Math.min(150, Math.round((totalOwed / creditLimit) * 100)) : 0;

  // Determine risk tier transparently from real overdue & balance data
  let riskTier = "low";
  if (maxOverdueDays >= 10 || totalOwed >= 5000) riskTier = "high";
  else if (maxOverdueDays >= 3 || totalOwed >= 2000 || utilizationPct >= 80) riskTier = "medium";

  let expectedRecoveryDays = null;
  const settledCredits = credits.filter((c) => c.status === "paid" && c.createdAt && (c.updatedAt || payments.length > 0));
  if (settledCredits.length > 0 && payments.length > 0) {
    const sortedPays = [...payments].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    const diffs = settledCredits.map((c) => {
      const cMs = new Date(c.createdAt).getTime();
      const matchingPay = sortedPays.find((p) => new Date(p.createdAt).getTime() >= cMs) || sortedPays[sortedPays.length - 1];
      const endMs = new Date(c.updatedAt || matchingPay?.createdAt || cMs).getTime();
      return Math.max(1, Math.round((endMs - cMs) / 86_400_000));
    });
    expectedRecoveryDays = Math.round(diffs.reduce((a, b) => a + b, 0) / diffs.length);
  }

  let bestReminderWindow = null;
  if (payments.length >= 2) {
    const hours = payments.map((p) => getISTHour(p.createdAt));
    const avgHr = hours.reduce((a, b) => a + b, 0) / hours.length;
    if (avgHr >= 17) bestReminderWindow = "Evening 6:00 PM – 8:30 PM IST";
    else if (avgHr >= 12) bestReminderWindow = "Afternoon 2:00 PM – 4:30 PM IST";
    else bestReminderWindow = "Morning 10:00 AM – 12:00 PM IST";
  }

  let segment = credits.length === 0 ? "No History Yet" : "Regular Customer";
  if (credits.length > 0 && totalOwed === 0 && totalPaid > 0) segment = "Always On Time";
  else if (maxOverdueDays >= 10) segment = "Needs Follow-up";
  else if (utilizationPct >= 80 && totalOwed > 0) segment = "Near Udhaar Limit";
  else if (totalCredit >= 5000 && (paymentRatio ?? 0) >= 0.5) segment = "Big Regular Buyer";

  const hasReliableRateSample = payments.length > 0 || maxOverdueDays > 0;
  const onTimeProbability = paymentRatio !== null && hasReliableRateSample ? Math.round(paymentRatio * 100) : null;

  return {
    customerId: String(customer._id),
    customerName: customer.name,
    totalOwed,
    creditLimit,
    utilizationPct,
    onTimeProbability,
    expectedRecoveryDays,
    creditCount: credits.length,
    paymentCount: payments.length,
    riskTier,
    paymentRatioPct: onTimeProbability,
    maxOverdueDays,
    avgOrderSize: credits.length ? Math.round(totalCredit / credits.length) : 0,
    segment,
    bestReminderWindow,
    recommendedAction:
      totalOwed <= 0
        ? "Balance is settled."
        : maxOverdueDays > 0
        ? `${maxOverdueDays} day(s) overdue, send a polite WhatsApp reminder.`
        : "Track due date and follow up before expiry.",
  };
}

// ─── 3. Unusual Entry & Udhaar Limit Check ──────────────────────────────────

export function detectLedgerAnomaliesML(entries = [], customers = []) {
  const active = entries.filter((e) => !e.deletedAt && Number(e.amount || 0) > 0);
  if (active.length < 5) return [];

  const amounts = active.map((e) => Number(e.amount));
  const mean = amounts.reduce((a, b) => a + b, 0) / amounts.length;
  const variance = amounts.reduce((s, v) => s + (v - mean) ** 2, 0) / amounts.length;
  const std = Math.sqrt(variance);

  const custMap = new Map(customers.map((c) => [String(c._id), c]));
  const alerts = [];

  if (std > 0) {
    for (const e of active) {
      const z = (Number(e.amount) - mean) / std;
      const cust = e.customerId ? custMap.get(String(e.customerId?._id || e.customerId)) : null;
      if (z >= 2.2 && Number(e.amount) >= mean * 2.5) {
        alerts.push({
          id: `anom-z-${e._id}`,
          severity: z >= 3 ? "high" : "medium",
          type: "outlier_amount",
          title: `Unusually large ${e.type === "credit" ? "udhaar" : e.type.replace("_", " ")} entry`,
          detail: `${cust ? cust.name : "Cashbook"} · ₹${Number(e.amount).toLocaleString("en-IN")}`,
          customerId: cust?._id || null,
          amount: Number(e.amount),
        });
      }
    }
  }

  for (const c of customers) {
    const limit = Number(c.creditLimit || 10000);
    const owed = Number(c.totalOwed || 0);
    if (owed > limit * 0.85 && owed > 0) {
      alerts.push({
        id: `anom-cap-${c._id}`,
        severity: owed >= limit ? "high" : "medium",
        type: "credit_cap",
        title: owed >= limit ? `Udhaar limit crossed: ${c.name}` : `Udhaar limit almost full: ${c.name}`,
        detail: `Due ₹${owed.toLocaleString("en-IN")} of ₹${limit.toLocaleString("en-IN")} limit`,
        customerId: c._id,
        amount: owed,
      });
    }
  }

  return alerts.slice(0, 8);
}

// ─── 4. Bill Text Line-Item Extractor (honestly labeled as text parsing, NOT image OCR) ───

function parseSafeNumber(raw) {
  if (raw === null || raw === undefined || raw === "") return 0;
  const cleaned = normalizeRegionalDigits(String(raw)).replace(/[₹,rs.\s]/gi, "");
  const num = parseFloat(cleaned);
  return Number.isFinite(num) ? Math.round(num * 100) / 100 : 0;
}

export function verifyBillArithmetic({
  items = [],
  subtotal = null,
  discount = 0,
  tax = 0,
  grandTotal = 0,
} = {}) {
  const warnings = [];
  const cleanItems = (Array.isArray(items) ? items : []).map((it) => {
    const qty = Number(it.qty ?? it.quantity ?? 1);
    const safeQty = Number.isFinite(qty) && qty > 0 ? qty : 1;
    const rawRate = it.rate ?? it.unitPrice;
    const rate = rawRate !== null && rawRate !== undefined ? Number(rawRate) : null;
    const rawAmount = Number(it.amount ?? it.lineTotal ?? 0);
    const lineTotal = Number.isFinite(rawAmount) ? Math.round(rawAmount * 100) / 100 : 0;

    let itemMismatch = false;
    if (rate !== null && Number.isFinite(rate) && rate > 0 && lineTotal > 0) {
      const expected = Math.round(safeQty * rate * 100) / 100;
      if (Math.abs(expected - lineTotal) > 1.0) {
        itemMismatch = true;
        warnings.push(
          `${it.name || "Item"}: ${safeQty} × ₹${rate} = ₹${expected}, bill shows ₹${lineTotal}`
        );
      }
    }
    return {
      name: String(it.name || "Item").trim(),
      qty: safeQty,
      rate: rate !== null && Number.isFinite(rate) ? Math.round(rate * 100) / 100 : lineTotal,
      amount: lineTotal,
      itemMismatch,
    };
  });

  const computedItemsSum =
    Math.round(cleanItems.reduce((s, it) => s + (Number(it.amount) || 0), 0) * 100) / 100;

  const numSubtotal = subtotal !== null && subtotal !== undefined && Number(subtotal) > 0
    ? Math.round(Number(subtotal) * 100) / 100
    : null;
  const numDiscount = Number(discount) > 0 ? Math.round(Number(discount) * 100) / 100 : 0;
  const numTax = Number(tax) > 0 ? Math.round(Number(tax) * 100) / 100 : 0;
  const numGrand = Number(grandTotal) > 0 ? Math.round(Number(grandTotal) * 100) / 100 : 0;

  const effectiveSubtotal = numSubtotal ?? (computedItemsSum > 0 ? computedItemsSum : 0);
  if (numSubtotal !== null && computedItemsSum > 0 && Math.abs(computedItemsSum - numSubtotal) > 1.0) {
    warnings.push(
      `Line items add up to ₹${computedItemsSum.toLocaleString("en-IN")}, bill subtotal says ₹${numSubtotal.toLocaleString("en-IN")}.`
    );
  }

  const expectedGrand =
    effectiveSubtotal > 0
      ? Math.round((effectiveSubtotal - numDiscount + numTax) * 100) / 100
      : 0;

  const mathDiff =
    expectedGrand > 0 && numGrand > 0
      ? Math.round((numGrand - expectedGrand) * 100) / 100
      : 0;

  if (expectedGrand > 0 && numGrand > 0 && Math.abs(mathDiff) > 1.0) {
    warnings.push(
      `Total check mismatch: calculated ₹${expectedGrand.toLocaleString("en-IN")} vs bill total ₹${numGrand.toLocaleString("en-IN")} (diff ₹${Math.abs(mathDiff).toLocaleString("en-IN")}).`
    );
  }

  const resolvedTotal = numGrand > 0 ? numGrand : expectedGrand > 0 ? expectedGrand : computedItemsSum;
  const hasLineMismatch = cleanItems.some((it) => it.itemMismatch);
  const mathVerified =
    !hasLineMismatch &&
    Math.abs(mathDiff) <= 1.0 &&
    (numSubtotal === null || computedItemsSum === 0 || Math.abs(computedItemsSum - numSubtotal) <= 1.0) &&
    resolvedTotal > 0;

  return {
    items: cleanItems,
    computedItemsSum,
    subtotal: numSubtotal ?? (computedItemsSum > 0 ? computedItemsSum : null),
    discount: numDiscount,
    tax: numTax,
    totalAmount: resolvedTotal,
    expectedGrandTotal: expectedGrand || resolvedTotal,
    mathVerified,
    mathDiff,
    warnings,
  };
}

export function parseBillTextOCR(rawText = "") {
  const normalized = normalizeRegionalDigits(String(rawText || "").trim());
  const lines = normalized.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  let merchantOrCustomer = null;
  for (const line of lines.slice(0, 4)) {
    if (
      !/(gstin|invoice|bill|date|total|qty|rate|tax|amount|mobile|ph|कुल|दिनांक|बिल|रसीद|तारीख|કુલ|মোট|మొత్తం|மொத்தம்|ಒಟ್ಟು|ਕੁੱਲ|ആകെ|ମୋଟ)/iu.test(line) &&
      line.length >= 2
    ) {
      merchantOrCustomer = line.replace(/[^\p{L}\p{N}\s.&'-]/gu, "").trim();
      if (merchantOrCustomer) break;
    }
  }

  const gstMatch = normalized.match(/\b(\d{2}[A-Z]{5}\d{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1})\b/i);
  const billNoMatch = normalized.match(/(?:bill|inv(?:oice)?|रसीद|बिल)\s*(?:no\.?|#|नंबर|नं\.?)?[:\s-]*([A-Z0-9\/-]{2,24})/i);
  const dateMatch = normalized.match(/(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}|\d{4}-\d{2}-\d{2})/);

  const items = [];
  let explicitSubtotal = null;
  let explicitTax = 0;
  let explicitDiscount = 0;

  for (const line of lines) {
    if (/^(sub\s*total|उप\s*कुल)/iu.test(line)) {
      const m = line.match(/(\d[\d,]*(?:\.\d+)?)\s*$/);
      if (m) explicitSubtotal = parseSafeNumber(m[1]);
      continue;
    }
    if (/(?:^|\s)(gst|cgst|sgst|igst|tax|टैक्स|कर|जीएसटी)/iu.test(line) && !/gstin/i.test(line)) {
      const m = line.match(/(\d[\d,]*(?:\.\d+)?)\s*$/);
      if (m) explicitTax += parseSafeNumber(m[1]);
      continue;
    }
    if (/(?:^|\s)(discount|disc|छूट|कम|कमी)/iu.test(line)) {
      const m = line.match(/(\d[\d,]*(?:\.\d+)?)\s*$/);
      if (m) explicitDiscount += parseSafeNumber(m[1]);
      continue;
    }
    if (/^(total|grand\s*total|net\s*amount|net\s*payable|कुल|जोड़|टोटल|एकूण|કુલ|মোট|మొత్తం|மொத்தம்|ಒಟ್ಟು|ਕੁੱਲ|ആകെ|ମୋଟ)/iu.test(line)) {
      continue;
    }

    const itemMatch = line.match(
      /^([\p{L}\p{N}\s.\-\/()]{2,42}?)\s+(?:(\d+(?:\.\d+)?)\s*(?:kg|g|gm|l|ltr|ml|pcs|pc|pkt|box|dz|किग्रा|किलो|ग्राम|लीटर|नग|पैकेट)?\s*[x×*@]\s*(\d+(?:\.\d+)?)\s*=?\s*)?(?:₹|rs\.?\s*|रु\.?\s*|INR\s*)?(\d[\d,]*(?:\.\d+)?)\s*$/iu
    );
    if (itemMatch) {
      const name = itemMatch[1].trim();
      const qty = itemMatch[2] ? parseFloat(itemMatch[2]) : 1;
      const rate = itemMatch[3] ? parseFloat(itemMatch[3]) : null;
      const lineTotal = parseSafeNumber(itemMatch[4]);
      if (lineTotal > 0 && name.length >= 2) {
        items.push({ name, qty, rate: rate ?? lineTotal, amount: lineTotal });
      }
    }
  }

  const explicitTotalMatch =
    normalized.match(/(?:grand\s*total|net\s*payable|total\s*amount|total|bill\s*amt|कुल\s*राशि|कुल\s*योग|कुल|टोटल|एकूण|કુલ|মোট|మొత్తం|மொத்தம்|ಒಟ್ಟು|ਕੁੱਲ|ആകെ|ମୋଟ)[:\s=-]*(?:₹|rs\.?\s*|रु\.?\s*)?(\d[\d,]*(?:\.\d+)?)/iu) ||
    normalized.match(/(?:₹|rs\.?\s*|रु\.?\s*)(\d[\d,]*(?:\.\d+)?)\s*(?:only|total|रु|रुपये)?$/im);

  const detectedGrand = explicitTotalMatch ? parseSafeNumber(explicitTotalMatch[1]) : 0;
  const isSupplierBill = /(wholesale|agency|agencies|traders|distributors|gstin|tax\s*invoice|hsn|व्यापारी|ट्रेडर्स|एजेंसी|होलसेल)/iu.test(normalized);

  const verified = verifyBillArithmetic({
    items,
    subtotal: explicitSubtotal,
    discount: explicitDiscount,
    tax: explicitTax,
    grandTotal: detectedGrand,
  });

  const detectedLanguages = [];
  if (/[A-Za-z]{2,}/.test(normalized)) detectedLanguages.push("English");
  if (/[\u0900-\u097F]/.test(normalized)) detectedLanguages.push("Hindi / Marathi");
  if (/[\u0A80-\u0AFF]/.test(normalized)) detectedLanguages.push("Gujarati");
  if (/[\u0980-\u09FF]/.test(normalized)) detectedLanguages.push("Bengali");
  if (/[\u0C00-\u0C7F]/.test(normalized)) detectedLanguages.push("Telugu");
  if (/[\u0B80-\u0BFF]/.test(normalized)) detectedLanguages.push("Tamil");
  if (/[\u0C80-\u0CFF]/.test(normalized)) detectedLanguages.push("Kannada");
  if (/[\u0A00-\u0A7F]/.test(normalized)) detectedLanguages.push("Punjabi");
  if (/[\u0D00-\u0D7F]/.test(normalized)) detectedLanguages.push("Malayalam");
  if (/[\u0B00-\u0B7F]/.test(normalized)) detectedLanguages.push("Odia");

  return {
    partyName: merchantOrCustomer || null,
    gstin: gstMatch ? gstMatch[1].toUpperCase() : null,
    billNumber: billNoMatch ? billNoMatch[1] : null,
    billDate: dateMatch ? dateMatch[1] : null,
    detectedLanguages: detectedLanguages.length ? detectedLanguages : ["English"],
    ...verified,
    suggestedEntryType: isSupplierBill ? "cashbook_out" : "credit",
    source: "text-parser",
    summaryNote: verified.items.length
      ? `${verified.items.slice(0, 3).map((i) => `${i.name} ₹${i.amount}`).join(", ")}${verified.items.length > 3 ? ` +${verified.items.length - 3} more` : ""}`
      : lines.slice(0, 2).join(" · "),
  };
}

// ─── 5. Unified Analytics Overview Builder ───────────────────────────────────

export function buildMLOverview({ customers = [], entries = [] }) {
  const cashflow7d = forecastCashflowML(entries, 7);
  const cashflow30d = forecastCashflowML(entries, 30);
  const customerScores = customers
    .map((c) => scoreCustomerCreditRiskML(c, entries))
    .sort((a, b) => (a.onTimeProbability ?? 101) - (b.onTimeProbability ?? 101));

  const anomalies = detectLedgerAnomaliesML(entries, customers);
  const scoredWithHistory = customerScores.filter((s) => s.onTimeProbability !== null);
  const avgRepayProb = scoredWithHistory.length
    ? Math.round(scoredWithHistory.reduce((s, c) => s + c.onTimeProbability, 0) / scoredWithHistory.length)
    : null;

  const segmentCounts = customerScores.reduce((acc, s) => {
    acc[s.segment] = (acc[s.segment] || 0) + 1;
    return acc;
  }, {});

  const totalCreditIssued = entries
    .filter((e) => e.type === "credit")
    .reduce((s, e) => s + Number(e.amount || 0), 0);
  const totalCreditRemaining = entries
    .filter((e) => e.type === "credit")
    .reduce((s, e) => s + Number(e.remainingAmount ?? e.amount ?? 0), 0);
  const settledCredit = Math.min(totalCreditIssued, Math.max(0, totalCreditIssued - totalCreditRemaining));
  const collectionRate = totalCreditIssued > 0
    ? Math.min(100, Math.round((settledCredit / totalCreditIssued) * 100))
    : 0;

  return {
    status: cashflow7d.status,
    cashflow7d,
    cashflow30d,
    customerScores,
    anomalies,
    segmentCounts,
    portfolioHealth: {
      collectionRate,
      avgRepaymentProbability: avgRepayProb ?? (totalCreditIssued > 0 ? collectionRate : null),
      highRiskCustomers: customerScores.filter((s) => s.riskTier === "high").length,
      anomalyCount: anomalies.length,
    },
  };
}
