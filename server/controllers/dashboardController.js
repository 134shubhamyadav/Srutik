"use strict";

const asyncHandler = require("../middleware/asyncHandler");
const {
  getDashboardSummaryData,
  getDashboardInsightsData,
  getBusinessSummary,
  getGallaCloseData,
} = require("../services/dashboardService");
const { toISTDateKey } = require("../utils/istDate");

const getDashboardSummary = asyncHandler(async (req, res) => {
  const data = await getDashboardSummaryData(req.user.id);
  return res.status(200).json({ success: true, data });
});

const getDashboardInsights = asyncHandler(async (req, res) => {
  const data = await getDashboardInsightsData(req.user.id);
  return res.status(200).json({ success: true, data });
});

const getBusinessSummaryHandler = asyncHandler(async (req, res) => {
  const data = await getBusinessSummary(req.user.id);
  return res.status(200).json({ success: true, data });
});

const getGallaCloseHandler = asyncHandler(async (req, res) => {
  const dateKey = req.query.date || toISTDateKey();
  const branchId = req.query.branchId || req.headers["x-branch-id"] || null;
  const data = await getGallaCloseData(req.user.id, dateKey, branchId);
  return res.status(200).json({ success: true, data });
});

module.exports = {
  getDashboardSummary,
  getDashboardInsights,
  getBusinessSummaryHandler,
  getGallaCloseHandler,
};
