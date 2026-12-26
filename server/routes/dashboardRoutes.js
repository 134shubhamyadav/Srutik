"use strict";

const express = require("express");
const router = express.Router();
const { authMiddleware, requireRole } = require("../middleware/authMiddleware");
const {
  getDashboardSummary,
  getDashboardInsights,
  getBusinessSummaryHandler,
  getGallaCloseHandler,
} = require("../controllers/dashboardController");

router.use(authMiddleware);

router.get("/summary", getDashboardSummary);
router.get("/insights", getDashboardInsights);
router.get("/business-summary", getBusinessSummaryHandler);
router.get("/galla-close", requireRole("owner"), getGallaCloseHandler);

module.exports = router;
