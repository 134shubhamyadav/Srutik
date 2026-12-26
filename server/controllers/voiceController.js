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
    return res.status(200).json({ success: true, data: { isBatch: false, items: [single] } });
  }

  const parsedAll = await Promise.all(segments.slice(0, 10).map((seg) => processVoiceInput(seg)));
  const items = parsedAll.filter((item) => Number(item?.amount || 0) > 0);
  if (items.length <= 1) {
    const single = items[0] || (await processVoiceInput(raw));
    return res.status(200).json({ success: true, data: { isBatch: false, items: [single] } });
  }

  return res.status(200).json({ success: true, data: { isBatch: true, items } });
});

module.exports = { parseVoice, parseVoiceBatch };
