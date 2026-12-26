const express = require('express');
const router = express.Router();
const { getInsights } = require('../controllers/insightsController');
const { authMiddleware, requireRole } = require('../middleware/authMiddleware');

// Insights require authentication and owner role
router.use(authMiddleware);

router.get('/', requireRole('owner'), getInsights);

module.exports = router;
