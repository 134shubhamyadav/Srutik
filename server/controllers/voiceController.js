"use strict";

const asyncHandler = require('../middleware/asyncHandler');
const { processVoiceInput } = require('../services/voiceService');

const MAX_TEXT_LENGTH = 500;
const MAX_BATCH_TEXT_LENGTH = 1500;

// POST /api/voice/parse
const parseVoice = asyncHandler(async (req, res) => {
  const { text } = req.body || {};

  if (!text || typeof text !== 'string' || text.trim().length === 0) {
    return res.status(400).json({ success: false, message: 'text is required.' });
  }

  if (text.length > MAX_TEXT_LENGTH) {
    return res.status(400).json({
      success: false,
      message: `text cannot exceed ${MAX_TEXT_LENGTH} characters.`,
    });
  }

  const result = await processVoiceInput(text.trim());

  res.status(200).json({ success: true, data: result });
});

// POST /api/voice/parse-batch
const parseVoiceBatch = asyncHandler(async (req, res) => {
  const { text } = req.body || {};

  if (!text || typeof text !== 'string' || text.trim().length === 0) {
    return res.status(400).json({ success: false, message: 'text is required.' });
  }

  if (text.length > MAX_BATCH_TEXT_LENGTH) {
    return res.status(400).json({
      success: false,
      message: `text cannot exceed ${MAX_BATCH_TEXT_LENGTH} characters.`,
    });
  }

  const raw = text.trim();
  const segments = raw
    .split(/(?:,|\n|;|\band\b|\baur\b|\bani\b|और|तथा|आणि)/i)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);

  if (segments.length <= 1) {
    const single = await processVoiceInput(raw);
    if (single?.isMultiEntry && Array.isArray(single.items) && single.items.length > 1) {
      return res.status(200).json({
        success: true,
        data: {
          isBatch: true,
          items: single.items,
          netRemaining: single.netRemaining ?? null,
          netSummary: single.netSummary ?? null,
        },
      });
    }
    return res.status(200).json({ success: true, data: { isBatch: false, items: [single] } });
  }

  // First check whether the whole sentence represents a unified compound deduction/installment PnC
  const wholeParsed = await processVoiceInput(raw);
  if (
    wholeParsed?.isMultiEntry &&
    Array.isArray(wholeParsed.items) &&
    wholeParsed.items.length >= 2 &&
    (wholeParsed.netRemaining !== null || wholeParsed.netSummary)
  ) {
    return res.status(200).json({
      success: true,
      data: {
        isBatch: true,
        items: wholeParsed.items,
        netRemaining: wholeParsed.netRemaining ?? null,
        netSummary: wholeParsed.netSummary ?? null,
      },
    });
  }

  const parsedRaw = await Promise.all(
    segments.slice(0, 10).map(async (seg) => {
      const item = await processVoiceInput(seg);
      return { seg, item };
    })
  );

  let lastCustomer = null;
  const parsedAll = parsedRaw.map(({ seg, item }) => {
    const validType = ["credit", "payment", "cashbook_in", "cashbook_out"].includes(item?.type);
    const isCashbook = validType && (item.type === "cashbook_in" || item.type === "cashbook_out");
    const resolvedName = isCashbook
      ? null
      : String(item?.customerName || "").trim() || lastCustomer || null;
    if (String(item?.customerName || "").trim() && !isCashbook) {
      lastCustomer = String(item.customerName).trim();
    }
    const missingAmount = !(Number(item?.amount || 0) > 0);
    const missingType = !validType;
    const missingCustomer =
      !missingType &&
      (item.type === "credit" || item.type === "payment") &&
      !resolvedName;
    return {
      ...item,
      customerName: resolvedName,
      raw: item?.raw || seg,
      needsClarification: Boolean(missingAmount || missingType || missingCustomer),
    };
  });

  return res.status(200).json({
    success: true,
    data: { isBatch: parsedAll.length > 1, items: parsedAll },
  });
});

module.exports = { parseVoice, parseVoiceBatch };
