"use strict";

/**
 * rateLimit.js
 * Lightweight in-memory sliding-window rate limiter middleware for Express.
 * Protects auth, OTP, passbooks, AI, and TTS endpoints from abuse.
 * Note: For multi-instance horizontal scaling, replace bucket store with Redis.
 */

const stores = new Map();

function createRateLimiter({ name = "default", windowMs = 60_000, max = 60, keyFn } = {}) {
  if (!stores.has(name)) {
    stores.set(name, new Map());
  }
  const bucket = stores.get(name);

  // Periodic cleanup to avoid unbounded memory growth
  const cleanupInterval = setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [k, timestamps] of bucket.entries()) {
      const fresh = timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) bucket.delete(k);
      else bucket.set(k, fresh);
    }
  }, Math.max(windowMs, 60_000));
  if (cleanupInterval.unref) cleanupInterval.unref();

  return (req, res, next) => {
    const now = Date.now();
    const cutoff = now - windowMs;
    const rawKey = keyFn
      ? keyFn(req)
      : req.user?.id ||
        req.headers["x-forwarded-for"]?.toString().split(",")[0].trim() ||
        req.ip ||
        "anonymous";
    const key = String(rawKey);
    const history = (bucket.get(key) || []).filter((t) => t > cutoff);

    res.setHeader("X-RateLimit-Limit", String(max));
    res.setHeader("X-RateLimit-Remaining", String(Math.max(0, max - history.length)));

    if (history.length >= max) {
      const retryAfterSec = Math.ceil((history[0] + windowMs - now) / 1000);
      res.setHeader("Retry-After", String(Math.max(1, retryAfterSec)));
      return res.status(429).json({
        success: false,
        message: "Too many requests. Please wait a moment and try again.",
      });
    }

    history.push(now);
    bucket.set(key, history);
    return next();
  };
}

module.exports = { createRateLimiter };
