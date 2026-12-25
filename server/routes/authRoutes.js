"use strict";

const express = require("express");
const router = express.Router();
const {
  verifyToken,
  completeOnboarding,
  getMe,
  switchActor,
  logout,
} = require("../controllers/authController");
const { authMiddleware } = require("../middleware/authMiddleware");
const { createRateLimiter } = require("../middleware/rateLimit");

const authLimiter = createRateLimiter({ name: "auth", windowMs: 60_000, max: 20 });

router.post("/verify-token", authLimiter, verifyToken);
router.post("/logout", logout);

router.post("/complete-onboarding", authMiddleware, completeOnboarding);
router.post("/switch-actor", authMiddleware, authLimiter, switchActor);
router.get("/me", authMiddleware, getMe);

module.exports = router;
