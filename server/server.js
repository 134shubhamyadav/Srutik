"use strict";

require("dotenv").config();
const express = require("express");
const cors = require("cors");
const morgan = require("morgan");
const mongoose = require("mongoose");

const connectDB = require("./config/db");
const appConfig = require("./config/appConfig");
const { errorMiddleware } = require("./middleware/errorMiddleware");

const app = express();
app.set("trust proxy", 1);
const PORT = appConfig.port;

// Connect to MongoDB (fail closed — never serve empty mock arrays when DB is down)
connectDB();

// Security headers
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-XSS-Protection", "0");
  next();
});

// Strict CORS allowlist (never wildcard '*' with credentials)
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (appConfig.corsOrigins.includes(origin)) return callback(null, true);
      if (!appConfig.isProduction && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
        return callback(null, true);
      }
      return callback(new Error("Origin not allowed by CORS policy"));
    },
    credentials: true,
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "Idempotency-Key", "X-Requested-With", "X-Branch-Id", "X-Owner-Unlock-Token"],
  })
);

app.use(express.json({ limit: "6mb" }));
app.use(morgan(appConfig.isProduction ? "combined" : "dev"));

app.get("/api/health", (req, res) => {
  const dbReady = mongoose.connection.readyState === 1;
  res.status(dbReady ? 200 : 503).json({
    success: dbReady,
    data: {
      status: dbReady ? "healthy" : "database_disconnected",
      database: dbReady ? "connected" : "disconnected",
      mode: appConfig.isProduction ? "production" : appConfig.demoMode ? "dev-demo" : "development",
    },
  });
});

// Core API routes
app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/customers", require("./routes/customerRoutes"));
app.use("/api/entries", require("./routes/entryRoutes"));
app.use("/api/voice", require("./routes/voiceRoutes"));
app.use("/api/dashboard", require("./routes/dashboardRoutes"));
app.use("/api/reminders", require("./routes/reminderRoutes"));
app.use("/api/insights", require("./routes/insightsRoutes"));
app.use("/api/payments", require("./routes/paymentRoutes"));
app.use("/api/analytics", require("./routes/analyticsRoutes"));

// Extended unified API routes (passbooks, suppliers, catalog, subscriptions, installments, staff, galla snapshots, ml, ai, reports)
app.use("/api", require("./routes/extendedRoutes"));

app.get("/", (req, res) => {
  res.json({
    success: true,
    data: {
      message: "Srutik API",
      status: "online",
      version: "2.0.0",
      docs: "/api/health",
    },
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ success: false, message: "Route not found" });
});

// Honest database-unavailable error response (never returns fake empty success!)
app.use((err, req, res, next) => {
  if (
    err &&
    (err.name === "MongooseError" ||
      err.name === "MongoNetworkError" ||
      (err.message && err.message.includes("buffering timed out")))
  ) {
    return res.status(503).json({
      success: false,
      message: "Database is temporarily unavailable. Please try again shortly.",
    });
  }
  return next(err);
});

app.use(errorMiddleware);

const createGracefulShutdown = (server) => {
  let shuttingDown = false;
  return (label, err, exitCode = 1) => {
    const details = err instanceof Error ? err.stack || err.message : String(err);
    console.error(`[Srutik API] ${label}:`, details);
    if (shuttingDown) return;
    shuttingDown = true;

    const forceTimer = setTimeout(() => {
      console.error("[Srutik API] Forced shutdown after timeout.");
      process.exit(exitCode);
    }, 5000);
    forceTimer.unref();

    const closeDbAndExit = async () => {
      try {
        if (mongoose.connection && mongoose.connection.readyState !== 0) {
          await mongoose.connection.close(false);
        }
      } catch (dbErr) {
        console.error("[Srutik API] Error closing MongoDB connection:", dbErr?.stack || dbErr?.message || dbErr);
      } finally {
        clearTimeout(forceTimer);
        process.exit(exitCode);
      }
    };

    if (server && typeof server.close === "function") {
      server.close(() => {
        closeDbAndExit();
      });
    } else {
      closeDbAndExit();
    }
  };
};

if (require.main === module) {
  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`Srutik canonical API running on port ${PORT}`);
  });
  // Keep sockets open longer than upstream reverse proxies (Render/ALB = 60s) to prevent 502 race resets
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
  const shutdown = createGracefulShutdown(server);

  process.on("unhandledRejection", (reason) => {
    shutdown("Unhandled promise rejection", reason, 1);
  });

  process.on("uncaughtException", (err) => {
    shutdown("Uncaught exception", err, 1);
  });

  process.on("SIGTERM", () => {
    shutdown("SIGTERM received", "Graceful stop", 0);
  });

  process.on("SIGINT", () => {
    shutdown("SIGINT received", "Graceful stop", 0);
  });
}

module.exports = app;
module.exports.createGracefulShutdown = createGracefulShutdown;
