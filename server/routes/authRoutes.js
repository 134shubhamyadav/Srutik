"use strict";

const express = require("express");
const router = express.Router();
const {
  verifyToken,
  completeOnboarding,
  getMe,
  switchActor,
  logout,
  getOwnerLockStatus,
  setupOwnerLock,
  verifyOwnerLockPin,
  updateOwnerBiometric,
} = require("../controllers/authController");
const { authMiddleware } = require("../middleware/authMiddleware");
const { createRateLimiter } = require("../middleware/rateLimit");

const authLimiter = createRateLimiter({ name: "auth", windowMs: 60_000, max: 20 });
const ownerLockLimiter = createRateLimiter({ name: "owner-lock", windowMs: 60_000, max: 8 });

router.post("/verify-token", authLimiter, verifyToken);
router.post("/logout", logout);

router.post("/complete-onboarding", authMiddleware, completeOnboarding);
router.post("/switch-actor", authMiddleware, authLimiter, switchActor);
router.get("/me", authMiddleware, getMe);

router.get("/owner-lock", authMiddleware, getOwnerLockStatus);
router.post("/owner-lock/setup", authMiddleware, ownerLockLimiter, setupOwnerLock);
router.post("/owner-lock/verify", authMiddleware, ownerLockLimiter, verifyOwnerLockPin);
router.post("/owner-lock/biometric", authMiddleware, ownerLockLimiter, updateOwnerBiometric);

module.exports = router;
