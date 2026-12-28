/**
 * authController.js
 *
 * Handles Firebase ID-token verification, merchant session cookies/JWTs,
 * onboarding, server-verified staff desk switching (PIN-checked via scrypt),
 * and logout.
 *
 * Demo tokens are strictly rejected unless NODE_ENV !== "production" AND DEMO_MODE === "true".
 */

"use strict";

const { admin, firebaseInitialized } = require("../config/firebaseAdmin");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const connectDB = require("../config/db");
const User = require("../models/User");
const StaffMember = require("../models/StaffMember");
const appConfig = require("../config/appConfig");
const { hashSecret, verifySecret } = require("../utils/crypto");
const { normalizeIndianPhoneE164, normalizeIndianPhone10 } = require("../utils/phone");
const { signOwnerUnlockToken, OWNER_UNLOCK_TTL_SECONDS } = require("../middleware/authMiddleware");

const SUPPORTED_LANG_CODES = new Set([
  "en", "hi", "mr", "gu", "bn", "te", "ta", "kn", "pa", "ml", "bho", "or",
]);

const PIN_MAX_ATTEMPTS = 5;
const PIN_LOCK_MS = 15 * 60 * 1000;

function isPinLocked(user) {
  return Boolean(user?.pinLockedUntil && new Date(user.pinLockedUntil).getTime() > Date.now());
}

function pinLockMinutesRemaining(user) {
  const diff = new Date(user.pinLockedUntil).getTime() - Date.now();
  return Math.max(1, Math.ceil(diff / 60000));
}

async function recordPinFailure(user) {
  const attempts = (Number(user.pinFailedAttempts) || 0) + 1;
  user.pinFailedAttempts = attempts;
  if (attempts >= PIN_MAX_ATTEMPTS) {
    user.pinLockedUntil = new Date(Date.now() + PIN_LOCK_MS);
  }
  await user.save();
  return attempts;
}

async function clearPinFailure(user) {
  if ((user.pinFailedAttempts || 0) > 0 || user.pinLockedUntil) {
    user.pinFailedAttempts = 0;
    user.pinLockedUntil = null;
    await user.save();
  }
}

const signJwt = (user, actor = {}) =>
  jwt.sign(
    {
      id: String(user._id),
      firebaseUid: user.firebaseUid,
      role: actor.role === "munim" ? "munim" : "owner",
      staffId: actor.staffId || null,
      actorName: actor.actorName || user.name || "Owner Desk",
    },
    appConfig.jwtSecret,
    { algorithm: "HS256", expiresIn: "30d" }
  );

function buildSessionCookieOptions(includeMaxAge = false) {
  const options = {
    httpOnly: true,
    secure: appConfig.isProduction,
    sameSite: appConfig.isProduction ? "none" : "lax",
    path: "/",
  };
  if (appConfig.isProduction) {
    options.partitioned = true;
  }
  if (includeMaxAge) {
    options.maxAge = 30 * 24 * 60 * 60 * 1000;
  }
  return options;
}

function setSessionCookie(res, token) {
  res.cookie("srutik_session", token, buildSessionCookieOptions(true));
}

function clearSessionCookie(res) {
  res.clearCookie("srutik_session", buildSessionCookieOptions(false));
}

const userPayload = (user, reqUser = null) => ({
  id: String(user._id),
  name: user.name,
  phone: user.phone || null,
  email: user.email || null,
  shopName: user.shopName || null,
  businessType: user.businessType || null,
  businessCategory: user.businessCategory || null,
  businessSubcategory: user.businessSubcategory || null,
  language: user.language || "en",
  profilePhoto: user.profilePhoto || null,
  upiId: user.upiId || null,
  onboardingIncomplete: Boolean(user.onboardingIncomplete),
  role: reqUser?.role || "owner",
  activeActor: reqUser?.actorName || user.name || "Owner Desk",
  hasOwnerPin: Boolean(user.ownerPinHash),
  ownerLockEnabled: Boolean(user.ownerLockEnabled && user.ownerPinHash),
  ownerBiometricEnabled: Boolean(user.ownerBiometricEnabled && user.ownerBiometricCredentialId),
});

/**
 * POST /api/auth/verify-token
 * Verifies a genuine Firebase ID token and returns a signed HS256 JWT + HttpOnly cookie.
 */
const verifyToken = async (req, res) => {
  const { idToken } = req.body || {};

  if (!idToken || typeof idToken !== "string" || !idToken.trim()) {
    return res.status(400).json({ success: false, message: "idToken is required." });
  }

  let decodedToken;
  try {
    if (idToken.startsWith("demo-")) {
      // Strictly gate demo tokens behind explicit server-side non-production config.
      if (!appConfig.demoMode || appConfig.isProduction) {
        return res.status(403).json({
          success: false,
          message: "Demo authentication is disabled.",
        });
      }
      const rawIdentifier = idToken.slice("demo-".length).trim();
      if (!rawIdentifier) {
        return res.status(400).json({ success: false, message: "Invalid demo token." });
      }
      if (rawIdentifier.includes("@")) {
        const email = rawIdentifier.toLowerCase();
        decodedToken = { uid: `demo-uid-${email}`, email, name: "Demo Merchant" };
      } else {
        const phone = normalizeIndianPhoneE164(rawIdentifier);
        if (!phone) {
          return res.status(400).json({ success: false, message: "Invalid demo phone number." });
        }
        decodedToken = { uid: `demo-uid-${phone}`, phone_number: phone, name: "Demo Merchant" };
      }
    } else {
      if (!firebaseInitialized) {
        return res.status(503).json({
          success: false,
          code: "UPSTREAM_WAKING",
          message: "Authentication service is not configured on the server.",
        });
      }
      decodedToken = await admin.auth().verifyIdToken(idToken);
    }
  } catch (err) {
    const errCode = String(err?.code || "");
    const errMsg = String(err?.message || "");
    console.error("[Auth] Token verification failed:", errCode || errMsg);
    if (
      errCode === "auth/internal-error" ||
      /ECONNRESET|ETIMEDOUT|ENOTFOUND|network|socket hang up|fetch failed/i.test(errMsg)
    ) {
      return res.status(503).json({
        success: false,
        code: "UPSTREAM_WAKING",
        message: "Authentication service is temporarily unreachable. Please try again in a few seconds.",
      });
    }
    return res.status(401).json({
      success: false,
      code: errCode === "auth/id-token-expired" ? "TOKEN_EXPIRED" : "INVALID_TOKEN",
      message:
        errCode === "auth/id-token-expired"
          ? "Sign-in session expired. Please sign in again."
          : "Authentication failed. Please sign in again.",
    });
  }

  const dbReady = await connectDB.waitForDbConnection(5_000);
  if (!dbReady || mongoose.connection?.readyState !== 1) {
    return res.status(503).json({
      success: false,
      code: "DB_CONNECTING",
      message: "Backend database is still starting up. Please try again in a few seconds.",
    });
  }

  try {
    const { uid, email, name, picture, phone_number } = decodedToken;
    const cleanUid = String(uid || "").trim();
    if (!cleanUid) {
      return res.status(401).json({
        success: false,
        code: "INVALID_TOKEN",
        message: "Authentication failed. Please sign in again.",
      });
    }

    const rawEmail = email ? String(email).trim() : "";
    const cleanEmail = rawEmail ? rawEmail.toLowerCase() : null;
    const emailCandidates = Array.from(new Set([cleanEmail, rawEmail || null].filter(Boolean)));

    const rawPhone = phone_number ? String(phone_number).trim() : "";
    const compactPhone = rawPhone ? rawPhone.replace(/[\s\-()]/g, "") : "";
    const e164Phone = rawPhone ? normalizeIndianPhoneE164(rawPhone) : null;
    const tenDigitPhone = rawPhone ? normalizeIndianPhone10(rawPhone) : null;
    const phoneCandidates = Array.from(new Set([e164Phone, tenDigitPhone, compactPhone || null].filter(Boolean)));
    const validInsertPhone = e164Phone || (/^\+?[0-9]{10,15}$/.test(compactPhone) ? compactPhone : null);

    const safeName = (name ? String(name).trim().slice(0, 100) : "") || "Merchant";
    const safePhoto = picture && typeof picture === "string" && picture.trim() ? picture.trim() : null;

    const findExistingUser = async () => {
      let existing = await User.findOne({ firebaseUid: cleanUid });
      if (!existing && emailCandidates.length > 0) {
        existing = await User.findOne({ email: { $in: emailCandidates } });
      }
      if (!existing && phoneCandidates.length > 0) {
        existing = await User.findOne({ phone: { $in: phoneCandidates } });
      }
      return existing;
    };

    let user = await findExistingUser();
    let isNewUser = false;

    if (user) {
      // Patch only the linked identity fields without re-validating unrelated legacy fields
      const patch = {};
      if (user.firebaseUid !== cleanUid) patch.firebaseUid = cleanUid;
      if (safePhoto && !user.profilePhoto) patch.profilePhoto = safePhoto;
      if (cleanEmail && !user.email) patch.email = cleanEmail;
      if (validInsertPhone && !user.phone) patch.phone = validInsertPhone;
      if (Object.keys(patch).length > 0) {
        try {
          const updated = await User.findByIdAndUpdate(user._id, { $set: patch }, { new: true });
          if (updated) user = updated;
        } catch (linkErr) {
          if (linkErr?.code === 11000) {
            const byUid = await User.findOne({ firebaseUid: cleanUid });
            if (byUid) {
              user = byUid;
            } else {
              // Retry updating only safe non-conflicting fields (leave existing unique keys intact)
              const safePatch = {};
              if (safePhoto && !user.profilePhoto) safePatch.profilePhoto = safePhoto;
              if (Object.keys(safePatch).length > 0) {
                const updated = await User.findByIdAndUpdate(user._id, { $set: safePatch }, { new: true }).catch(() => null);
                if (updated) user = updated;
              }
            }
          } else if (linkErr?.name === "ValidationError" || linkErr?.name === "CastError") {
            console.warn("[Auth] Skipping optional identity patch:", linkErr?.name);
          } else {
            throw linkErr;
          }
        }
      }
    } else {
      isNewUser = true;
      const onInsertData = {
        name: safeName,
        onboardingIncomplete: true,
      };
      if (cleanEmail) onInsertData.email = cleanEmail;
      if (validInsertPhone) onInsertData.phone = validInsertPhone;
      if (safePhoto) onInsertData.profilePhoto = safePhoto;

      try {
        // Keep firebaseUid only in the filter (not $setOnInsert) to prevent MongoDB path-conflict errors
        user = await User.findOneAndUpdate(
          { firebaseUid: cleanUid },
          { $setOnInsert: onInsertData },
          { upsert: true, new: true, setDefaultsOnInsert: true }
        );
      } catch (upsertErr) {
        if (upsertErr?.code === 11000 || upsertErr?.code === 40) {
          // Concurrent login, pre-existing index collision, or conflicting update operator — recover cleanly
          const recovered = await findExistingUser();
          if (recovered) {
            user = recovered;
            isNewUser = false;
            if (user.firebaseUid !== cleanUid) {
              await User.findByIdAndUpdate(user._id, { $set: { firebaseUid: cleanUid } }, { new: true })
                .then((u) => {
                  if (u) user = u;
                })
                .catch(() => null);
            }
          } else if (upsertErr?.code === 40) {
            user = await User.create({ firebaseUid: cleanUid, ...onInsertData });
          } else {
            throw upsertErr;
          }
        } else {
          throw upsertErr;
        }
      }
    }

    if (!user || !user._id) {
      user = await findExistingUser();
    }
    if (!user || !user._id) {
      throw new Error("User record could not be loaded after sign-in.");
    }

    const token = signJwt(user, { role: "owner", actorName: user.name || "Owner Desk" });
    try {
      setSessionCookie(res, token);
    } catch (cookieErr) {
      console.warn("[Auth] Session cookie could not be set:", cookieErr?.message || cookieErr);
    }

    return res.status(200).json({
      success: true,
      data: {
        token,
        user: userPayload(user, { role: "owner", actorName: user.name || "Owner Desk" }),
        isNewUser,
      },
    });
  } catch (err) {
    const errName = String(err?.name || "");
    const errCode = err?.code;
    const errMsg = String(err?.message || "");
    console.error("[Auth] Verify-token DB step failed:", {
      name: errName,
      code: errCode,
      codeName: err?.codeName || null,
      keyPattern: err?.keyPattern || null,
      message: errMsg,
    });
    if (
      errName === "MongooseError" ||
      errName === "MongooseServerSelectionError" ||
      errName === "MongoServerSelectionError" ||
      errName === "MongoNetworkError" ||
      errName === "MongoNetworkTimeoutError" ||
      errName === "MongoNotConnectedError" ||
      errName === "MongoTopologyClosedError" ||
      errName === "MongoWriteConcernError" ||
      /must be connected|buffering timed out|server selection|topology.*closed|ECONNRESET|ETIMEDOUT|ENOTFOUND|socket hang up/i.test(
        errMsg
      )
    ) {
      return res.status(503).json({
        success: false,
        code: "DB_CONNECTING",
        message: "Backend database is temporarily unavailable. Please try again in a few seconds.",
      });
    }
    if (errCode === 11000) {
      return res.status(409).json({
        success: false,
        code: "ACCOUNT_CONFLICT",
        message: "An account already exists with this email or mobile number.",
      });
    }
    let loginErrCode = "LOGIN_ERROR";
    if (typeof errCode === "number" && Number.isFinite(errCode)) {
      loginErrCode = `LOGIN_ERROR_DB_${errCode}`;
    } else if (errName === "ValidationError") {
      loginErrCode = "LOGIN_ERROR_VALIDATION";
    } else if (errName === "CastError") {
      loginErrCode = "LOGIN_ERROR_CAST";
    } else if (errName === "JsonWebTokenError") {
      loginErrCode = "LOGIN_ERROR_JWT";
    } else if (errName === "TypeError") {
      loginErrCode = "LOGIN_ERROR_TYPE";
    }
    return res.status(500).json({
      success: false,
      code: loginErrCode,
      message: "Unable to complete login right now. Please try again.",
    });
  }
};

/**
 * POST /api/auth/switch-actor
 * Server-verified switch between Owner Desk and a Munim staff profile using scrypt PIN verification.
 * Issues a freshly signed JWT carrying the verified role claim.
 */
const switchActor = async (req, res) => {
  const { staffId, pin } = req.body || {};
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found." });

    // Switch back to owner
    if (!staffId || staffId === "owner") {
      if (user.ownerPinHash) {
        if (isPinLocked(user)) {
          return res.status(429).json({
            success: false,
            message: `Too many incorrect PIN tries. Try again in ${pinLockMinutesRemaining(user)} minute(s).`,
          });
        }
        if (!pin || !verifySecret(pin, user.ownerPinHash)) {
          const attempts = await recordPinFailure(user);
          const left = Math.max(0, PIN_MAX_ATTEMPTS - attempts);
          return res.status(403).json({
            success: false,
            message: left > 0 ? `Invalid owner PIN. ${left} attempt(s) left.` : "Too many incorrect tries. Locked for 15 minutes.",
          });
        }
        await clearPinFailure(user);
      }
      const actor = { role: "owner", staffId: null, actorName: user.name || "Owner Desk" };
      const token = signJwt(user, actor);
      setSessionCookie(res, token);
      return res.json({
        success: true,
        data: { token, activeStaff: { id: "owner", name: actor.actorName, role: "owner" } },
      });
    }

    const member = await StaffMember.findOne({
      _id: staffId,
      userId: req.user.id,
      active: true,
    });
    if (!member) {
      return res.status(404).json({ success: false, message: "Staff member not found." });
    }
    if (isPinLocked(user)) {
      return res.status(429).json({
        success: false,
        message: `Too many incorrect PIN tries. Try again in ${pinLockMinutesRemaining(user)} minute(s).`,
      });
    }
    if (!pin || !verifySecret(pin, member.pinHash)) {
      await recordPinFailure(user);
      return res.status(403).json({ success: false, message: "Incorrect staff PIN." });
    }
    await clearPinFailure(user);

    const actor = { role: member.role, staffId: String(member._id), actorName: member.name };
    const token = signJwt(user, actor);
    setSessionCookie(res, token);
    return res.json({
      success: true,
      data: { token, activeStaff: { id: String(member._id), name: member.name, role: member.role } },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Unable to switch staff role." });
  }
};

/**
 * POST /api/auth/logout
 */
const logout = async (req, res) => {
  clearSessionCookie(res);
  return res.json({ success: true, message: "Signed out successfully." });
};

/**
 * POST /api/auth/complete-onboarding
 */
const completeOnboarding = async (req, res) => {
  const {
    name,
    shopName,
    language,
    businessType,
    businessCategory,
    businessSubcategory,
    phone,
    email,
    profilePhoto,
    upiId,
  } = req.body || {};

  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found." });

    const isOwner = req.user.role !== "munim";
    const touchingIdentity =
      shopName !== undefined ||
      businessType !== undefined ||
      businessCategory !== undefined ||
      businessSubcategory !== undefined ||
      phone !== undefined ||
      email !== undefined ||
      upiId !== undefined ||
      profilePhoto !== undefined;
    if (!isOwner && touchingIdentity) {
      return res.status(403).json({
        success: false,
        message: "Only the shop owner can update business identity or UPI payment settings.",
      });
    }

    if (name !== undefined && isOwner) user.name = name ? String(name).trim().slice(0, 100) : null;
    if (shopName !== undefined) user.shopName = shopName ? String(shopName).trim().slice(0, 120) : null;
    if (language !== undefined) {
      const normalized = String(language).toLowerCase().trim();
      if (!SUPPORTED_LANG_CODES.has(normalized)) {
        return res.status(400).json({ success: false, message: "Unsupported language code." });
      }
      user.language = normalized;
    }
    if (businessType !== undefined) user.businessType = businessType ? String(businessType).trim().slice(0, 60) : null;
    if (businessCategory !== undefined) {
      user.businessCategory = businessCategory ? String(businessCategory).trim().slice(0, 60) : null;
    }
    if (businessSubcategory !== undefined) {
      user.businessSubcategory = businessSubcategory ? String(businessSubcategory).trim().slice(0, 80) : null;
    }
    if (phone !== undefined) {
      if (phone) {
        const normalizedPhone = normalizeIndianPhoneE164(phone);
        if (!normalizedPhone) {
          return res.status(400).json({ success: false, message: "Enter a valid 10-digit Indian mobile number." });
        }
        user.phone = normalizedPhone;
      } else {
        user.phone = undefined;
      }
    }
    if (email !== undefined && !user.email && email) {
      const cleanEmail = String(email).toLowerCase().trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return res.status(400).json({ success: false, message: "Enter a valid email address." });
      }
      user.email = cleanEmail;
    }
    if (profilePhoto !== undefined) {
      if (profilePhoto && typeof profilePhoto === "string" && /^https?:\/\//i.test(profilePhoto)) {
        user.profilePhoto = profilePhoto;
      } else if (!profilePhoto) {
        user.profilePhoto = null;
      }
    }
    if (upiId !== undefined) {
      if (upiId) {
        const trimmed = String(upiId).trim();
        if (!/^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/.test(trimmed)) {
          return res.status(400).json({ success: false, message: "Enter a valid UPI ID (e.g. name@okaxis)." });
        }
        user.upiId = trimmed;
      } else {
        user.upiId = null;
      }
    }

    if (user.shopName) {
      user.onboardingIncomplete = false;
    }

    await user.save();
    const token = signJwt(user, req.user);
    setSessionCookie(res, token);

    return res.status(200).json({
      success: true,
      data: { token, user: userPayload(user, req.user) },
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ success: false, message: "That phone or email is already linked to another account." });
    }
    return res.status(500).json({ success: false, message: "Failed to save profile." });
  }
};

/**
 * GET /api/auth/me
 */
const getMe = async (req, res) => {
  try {
    const dbReady = await connectDB.waitForDbConnection(4_000);
    if (!dbReady || mongoose.connection?.readyState !== 1) {
      return res.status(503).json({ success: false, code: "DB_CONNECTING", message: "Database is starting up." });
    }
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found." });

    return res.status(200).json({ success: true, data: { user: userPayload(user, req.user) } });
  } catch {
    return res.status(500).json({ success: false, message: "Failed to load user profile." });
  }
};

/**
 * GET /api/auth/owner-lock
 */
const getOwnerLockStatus = async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select("ownerPinHash ownerLockEnabled ownerBiometricEnabled ownerBiometricCredentialId");
    if (!user) return res.status(404).json({ success: false, message: "User not found." });
    return res.json({
      success: true,
      data: {
        hasPin: Boolean(user.ownerPinHash),
        enabled: Boolean(user.ownerLockEnabled && user.ownerPinHash),
        biometricEnabled: Boolean(user.ownerBiometricEnabled && user.ownerBiometricCredentialId),
        credentialId: user.ownerBiometricEnabled ? user.ownerBiometricCredentialId : null,
      },
    });
  } catch {
    return res.status(500).json({ success: false, message: "Failed to load lock settings." });
  }
};

/**
 * POST /api/auth/owner-lock/setup
 * Sets, updates, or disables the Owner Desk PIN (4-6 digits, scrypt-hashed).
 */
const setupOwnerLock = async (req, res) => {
  try {
    if (req.user.role === "munim") {
      return res.status(403).json({ success: false, message: "Only the shop owner can change Owner Desk Lock settings." });
    }
    const { enabled, newPin, currentPin } = req.body || {};
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found." });

    // Require existing PIN when modifying or turning off an active lock
    if (user.ownerPinHash && (newPin !== undefined || enabled === false)) {
      if (!currentPin || !verifySecret(String(currentPin).trim(), user.ownerPinHash)) {
        return res.status(403).json({ success: false, message: "Current Owner PIN is incorrect." });
      }
    }

    if (newPin !== undefined && newPin !== null && String(newPin).trim() !== "") {
      const cleanPin = String(newPin).trim();
      if (!/^\d{4,6}$/.test(cleanPin)) {
        return res.status(400).json({ success: false, message: "Owner PIN must be 4 to 6 numeric digits." });
      }
      user.ownerPinHash = hashSecret(cleanPin);
    }

    if (enabled === true) {
      if (!user.ownerPinHash) {
        return res.status(400).json({ success: false, message: "Set a 4 to 6 digit PIN before enabling Owner Desk Lock." });
      }
      user.ownerLockEnabled = true;
    } else if (enabled === false) {
      user.ownerLockEnabled = false;
      user.ownerBiometricEnabled = false;
      user.ownerBiometricCredentialId = null;
    }

    await user.save();
    return res.json({
      success: true,
      data: {
        hasPin: Boolean(user.ownerPinHash),
        enabled: Boolean(user.ownerLockEnabled && user.ownerPinHash),
        biometricEnabled: Boolean(user.ownerBiometricEnabled && user.ownerBiometricCredentialId),
      },
    });
  } catch {
    return res.status(500).json({ success: false, message: "Failed to save Owner Desk Lock settings." });
  }
};

/**
 * POST /api/auth/owner-lock/verify
 */
const verifyOwnerLockPin = async (req, res) => {
  try {
    const { pin } = req.body || {};
    const user = await User.findById(req.user.id).select("ownerPinHash ownerLockEnabled pinFailedAttempts pinLockedUntil");
    if (!user) return res.status(404).json({ success: false, message: "User not found." });
    if (!user.ownerPinHash || !user.ownerLockEnabled) {
      return res.json({ success: true, data: { verified: true, lockEnabled: false } });
    }
    if (isPinLocked(user)) {
      return res.status(429).json({
        success: false,
        message: `Too many incorrect PIN tries. Try again in ${pinLockMinutesRemaining(user)} minute(s).`,
      });
    }
    const cleanPin = String(pin || "").trim();
    if (!/^\d{4,6}$/.test(cleanPin) || !verifySecret(cleanPin, user.ownerPinHash)) {
      const attempts = await recordPinFailure(user);
      const left = Math.max(0, PIN_MAX_ATTEMPTS - attempts);
      return res.status(403).json({
        success: false,
        message: left > 0 ? `Incorrect Owner PIN. ${left} attempt(s) left.` : "Too many incorrect tries. Locked for 15 minutes.",
      });
    }
    await clearPinFailure(user);
    const ownerUnlockToken = signOwnerUnlockToken(req.user.id);
    return res.json({
      success: true,
      data: {
        verified: true,
        lockEnabled: true,
        ownerUnlockToken,
        expiresInSeconds: OWNER_UNLOCK_TTL_SECONDS,
      },
    });
  } catch {
    return res.status(500).json({ success: false, message: "Unable to verify PIN." });
  }
};

/**
 * POST /api/auth/owner-lock/biometric
 */
const updateOwnerBiometric = async (req, res) => {
  try {
    if (req.user.role === "munim") {
      return res.status(403).json({ success: false, message: "Only the shop owner can update biometric unlock." });
    }
    const { enabled, credentialId } = req.body || {};
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found." });

    if (enabled) {
      if (!user.ownerLockEnabled || !user.ownerPinHash) {
        return res.status(400).json({ success: false, message: "Enable an Owner PIN first before adding biometric unlock." });
      }
      const cleanCred = typeof credentialId === "string" ? credentialId.trim().slice(0, 256) : "";
      if (!cleanCred) {
        return res.status(400).json({ success: false, message: "Valid device biometric credential is required." });
      }
      user.ownerBiometricEnabled = true;
      user.ownerBiometricCredentialId = cleanCred;
    } else {
      user.ownerBiometricEnabled = false;
      user.ownerBiometricCredentialId = null;
    }

    await user.save();
    return res.json({
      success: true,
      data: {
        biometricEnabled: Boolean(user.ownerBiometricEnabled && user.ownerBiometricCredentialId),
        credentialId: user.ownerBiometricEnabled ? user.ownerBiometricCredentialId : null,
      },
    });
  } catch {
    return res.status(500).json({ success: false, message: "Failed to update biometric settings." });
  }
};

module.exports = {
  verifyToken,
  completeOnboarding,
  getMe,
  switchActor,
  logout,
  getOwnerLockStatus,
  setupOwnerLock,
  verifyOwnerLockPin,
  updateOwnerBiometric,
};
