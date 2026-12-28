/**
 * authMiddleware.js
 * Verifies the custom JWT session token (Bearer header or HttpOnly cookie) on every protected route.
 * Populates req.user with server-verified { id, firebaseUid, role, actorName, staffId }.
 * Never trusts client-supplied headers like x-srutik-actor or body.userId.
 */

"use strict";

const jwt = require("jsonwebtoken");
const appConfig = require("../config/appConfig");
const User = require("../models/User");

const OWNER_UNLOCK_TTL_SECONDS = 15 * 60;

const signOwnerUnlockToken = (userId) =>
  jwt.sign(
    {
      id: String(userId),
      purpose: "owner_unlock",
    },
    appConfig.jwtSecret,
    { algorithm: "HS256", expiresIn: OWNER_UNLOCK_TTL_SECONDS }
  );

const verifyOwnerUnlockToken = (token, expectedUserId) => {
  if (!token || typeof token !== "string") return false;
  try {
    const decoded = jwt.verify(token, appConfig.jwtSecret, { algorithms: ["HS256"] });
    return Boolean(
      decoded &&
        decoded.purpose === "owner_unlock" &&
        String(decoded.id) === String(expectedUserId)
    );
  } catch {
    return false;
  }
};

function parseCookieHeader(cookieHeader, targetName) {
  if (!cookieHeader || typeof cookieHeader !== "string") return null;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === targetName) {
      const rawValue = part.slice(idx + 1).trim();
      try {
        return decodeURIComponent(rawValue);
      } catch {
        return null;
      }
    }
  }
  return null;
}

const authMiddleware = (req, res, next) => {
  const authHeader = req.headers.authorization;
  let token = null;

  if (authHeader && authHeader.startsWith("Bearer ")) {
    token = authHeader.slice(7).trim();
  } else {
    // Support HttpOnly cookie sessions
    token = parseCookieHeader(req.headers.cookie, "srutik_session");
    // On state-changing cookie-authenticated requests, require matching Origin or custom header (CSRF guard)
    if (token && !["GET", "HEAD", "OPTIONS"].includes(req.method.toUpperCase())) {
      const hasCustomHeader = Boolean(req.headers["x-requested-with"]);
      const origin = req.headers.origin;
      const host = req.headers["x-forwarded-host"] || req.headers.host;
      let sameOrigin = false;
      if (origin && host) {
        try {
          sameOrigin = new URL(origin).host === host;
        } catch {
          sameOrigin = false;
        }
      }
      if (!sameOrigin && !hasCustomHeader) {
        return res.status(403).json({
          success: false,
          message: "Cross-origin cookie request rejected.",
        });
      }
    }
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Access denied: authentication required.",
    });
  }

  try {
    const decoded = jwt.verify(token, appConfig.jwtSecret, { algorithms: ["HS256"] });
    if (!decoded || !decoded.id) {
      return res.status(401).json({ success: false, message: "Invalid session token." });
    }
    req.user = {
      id: String(decoded.id),
      firebaseUid: decoded.firebaseUid || null,
      role: decoded.role === "munim" ? "munim" : "owner",
      staffId: decoded.staffId || null,
      actorName: decoded.actorName || "Owner Desk",
    };
    return next();
  } catch (err) {
    const message =
      err.name === "TokenExpiredError"
        ? "Session expired. Please log in again."
        : "Invalid session token.";
    return res.status(401).json({ success: false, message });
  }
};

/**
 * RBAC middleware — restricts a route to specified server-verified roles.
 */
const requireRole = (...allowedRoles) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ success: false, message: "Authentication required." });
  }
  if (!allowedRoles.includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: "You do not have permission to perform this action.",
    });
  }
  return next();
};

/**
 * Server-side Owner Desk PIN lock guard.
 * When the merchant has enabled Owner Desk Lock (ownerLockEnabled && ownerPinHash),
 * sensitive Owner Desk API endpoints require a valid short-lived X-Owner-Unlock-Token
 * issued by POST /api/auth/owner-lock/verify for the same merchant.
 */
const requireOwnerUnlocked = async (req, res, next) => {
  try {
    if (!req.user || !req.user.id) {
      return res.status(401).json({ success: false, message: "Authentication required." });
    }
    if (req.user.role === "munim") {
      return res.status(403).json({
        success: false,
        code: "OWNER_ONLY",
        message: "Only the shop owner can access Owner Desk.",
      });
    }
    const owner = await User.findById(req.user.id)
      .select("ownerLockEnabled ownerPinHash")
      .lean();
    if (!owner) {
      return res.status(401).json({ success: false, message: "Account not found." });
    }
    const lockActive = Boolean(owner.ownerLockEnabled && owner.ownerPinHash);
    if (!lockActive) {
      return next();
    }
    const unlockToken = req.headers["x-owner-unlock-token"];
    if (!verifyOwnerUnlockToken(unlockToken, req.user.id)) {
      return res.status(403).json({
        success: false,
        code: "OWNER_LOCKED",
        message: "Owner Desk is locked. Enter your Owner PIN to continue.",
      });
    }
    return next();
  } catch {
    return res.status(503).json({
      success: false,
      message: "Unable to verify Owner Desk lock status right now.",
    });
  }
};

module.exports = {
  authMiddleware,
  requireRole,
  signOwnerUnlockToken,
  verifyOwnerUnlockToken,
  requireOwnerUnlocked,
  OWNER_UNLOCK_TTL_SECONDS,
};
