const express = require('express');
const router = express.Router();
const { getInsights } = require('../controllers/insightsController');
const { authMiddleware, requireRole, requireOwnerUnlocked } = require('../middleware/authMiddleware');

// Insights require authentication and owner role
router.use(authMiddleware);

router.get('/', requireRole('owner'), requireOwnerUnlocked, getInsights);

module.exports = router;
