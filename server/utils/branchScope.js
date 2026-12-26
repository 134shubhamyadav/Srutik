"use strict";

const mongoose = require("mongoose");
const ShopBranch = require("../models/ShopBranch");

function createHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  err.statusCode = status;
  return err;
}

/**
 * Resolves a requested branch scope strictly for the authenticated merchant.
 * - "all" or empty -> { mode: "all", branchId: null }
 * - "main"         -> { mode: "main", branchId: null } (matches branchId: null)
 * - valid ObjectId -> verifies ownership & active status; throws 404 if foreign/missing
 * - invalid format -> throws 400
 */
async function resolveBranchScope(rawBranchId, userId) {
  const raw =
    rawBranchId === undefined || rawBranchId === null
      ? ""
      : String(rawBranchId).trim();

  if (!raw || raw === "all") {
    return { mode: "all", branchId: null };
  }

  if (raw === "main") {
    return { mode: "main", branchId: null };
  }

  if (!mongoose.Types.ObjectId.isValid(raw)) {
    throw createHttpError(400, "Invalid branchId.");
  }

  const branch = await ShopBranch.findOne({
    _id: raw,
    userId,
    isActive: true,
  })
    .select("_id name")
    .lean();

  if (!branch) {
    throw createHttpError(404, "Branch not found or access denied.");
  }

  return { mode: "branch", branchId: branch._id, branch };
}

/**
 * Extracts branchId query/header/body consistently from Express req.
 */
function extractBranchParam(req, bodyBranchId = undefined) {
  if (bodyBranchId !== undefined && bodyBranchId !== null && String(bodyBranchId).trim() !== "") {
    return String(bodyBranchId).trim();
  }
  if (req.query && req.query.branchId !== undefined && req.query.branchId !== null && String(req.query.branchId).trim() !== "") {
    return String(req.query.branchId).trim();
  }
  const hdr = req.headers && req.headers["x-branch-id"];
  if (hdr !== undefined && hdr !== null && String(hdr).trim() !== "") {
    return String(hdr).trim();
  }
  return null;
}

/**
 * Applies a resolved branch scope to a Mongoose query filter object.
 */
function applyBranchFilter(filter, scope) {
  if (!scope || scope.mode === "all") return filter;
  if (scope.mode === "main") {
    filter.branchId = null;
  } else if (scope.mode === "branch" && scope.branchId) {
    filter.branchId = scope.branchId;
  }
  return filter;
}

/**
 * Returns the branchId to persist on newly created documents.
 */
function branchIdForCreate(scope) {
  return scope && scope.mode === "branch" ? scope.branchId : null;
}

module.exports = {
  resolveBranchScope,
  extractBranchParam,
  applyBranchFilter,
  branchIdForCreate,
};
