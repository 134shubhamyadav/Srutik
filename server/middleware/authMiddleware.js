/**
 * authMiddleware.js
 * Verifies the custom JWT session token (Bearer header or HttpOnly cookie) on every protected route.
 * Populates req.user with server-verified { id, firebaseUid, role, actorName, staffId }.
 * Never trusts client-supplied headers like x-srutik-actor or body.userId.
 */

"use strict";

const jwt = require("jsonwebtoken");
const appConfig = require("../config/appConfig");

function parseCookieHeader(cookieHeader, targetName) {
  if (!cookieHeader || typeof cookieHeader !== "string") return null;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === targetName) {
      return decodeURIComponent(part.slice(idx + 1).trim());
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

module.exports = { authMiddleware, requireRole };
