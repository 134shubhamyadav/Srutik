const express = require('express');
const router = express.Router();
const { parseVoice, parseVoiceBatch } = require('../controllers/voiceController');
const { authMiddleware } = require('../middleware/authMiddleware');

// Voice parsing endpoints require authentication
router.post('/parse', authMiddleware, parseVoice);
router.post('/parse-batch', authMiddleware, parseVoiceBatch);

module.exports = router;
