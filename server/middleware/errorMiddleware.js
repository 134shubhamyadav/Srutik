/**
 * errorMiddleware.js
 * Global Express error handler — must be registered LAST via app.use(errorMiddleware).
 * Catches all errors forwarded by next(err) and normalises them into the
 * project's standard response envelope.
 */

// ─── Error classifiers ────────────────────────────────────────────────────────

const DB_UNAVAILABLE_ERROR_NAMES = new Set([
  "MongooseError",
  "MongooseServerSelectionError",
  "MongoServerSelectionError",
  "MongoNetworkError",
  "MongoNetworkTimeoutError",
  "MongoNotConnectedError",
  "MongoTopologyClosedError",
  "MongoWriteConcernError",
]);

const DB_UNAVAILABLE_MSG_RE =
  /must be connected|buffering timed out|server selection|topology.*closed|ECONNRESET|ETIMEDOUT|ENOTFOUND|socket hang up/i;

const isDatabaseUnavailableError = (err) => {
  if (!err) return false;
  if (DB_UNAVAILABLE_ERROR_NAMES.has(String(err.name || ""))) return true;
  return DB_UNAVAILABLE_MSG_RE.test(String(err.message || ""));
};

const isMongooseValidationError = (err) =>
  err?.name === "ValidationError" && err?.errors !== undefined;

const isMongooseCastError = (err) => err?.name === "CastError";

const isMongooseDuplicateKeyError = (err) => err?.code === 11000;

const isMongooseDocumentNotFound = (err) => err?.name === "DocumentNotFoundError";

const isMalformedJsonError = (err) =>
  err?.type === "entity.parse.failed" ||
  (err instanceof SyntaxError && err?.status === 400 && "body" in err);

// ─── Message builders ─────────────────────────────────────────────────────────

const buildValidationMessage = (err) => {
  const fields = Object.values(err.errors)
    .map((e) => e.message)
    .join("; ");
  return `Validation failed: ${fields}`;
};

const buildCastMessage = (err) =>
  `Invalid value for field "${err.path}": "${err.value}"`;

const buildDuplicateKeyMessage = (err) => {
  const field = Object.keys(err.keyValue || {})[0] || "field";
  return `Duplicate value for ${field}`;
};

// ─── Middleware ───────────────────────────────────────────────────────────────

const errorMiddleware = (err, req, res, next) => {
  // Log full error server-side for observability
  console.error(`[ERROR] ${req.method} ${req.originalUrl} →`, err);

  // 1. Operational errors thrown manually (e.g. CORS 403, business 4xx)
  if (err?.isOperational || err?.statusCode) {
    return res.status(err.statusCode || 400).json({
      success: false,
      ...(err.code ? { code: err.code } : {}),
      message: err.message,
    });
  }

  // 2. Malformed JSON request body or bad URI encoding
  if (isMalformedJsonError(err) || err?.name === "URIError") {
    return res.status(400).json({
      success: false,
      message: "Invalid request format.",
    });
  }

  // 3. Database connectivity / startup / timeout errors
  if (isDatabaseUnavailableError(err)) {
    return res.status(503).json({
      success: false,
      code: "DB_CONNECTING",
      message: "Database is temporarily unavailable. Please try again shortly.",
    });
  }

  // 4. Mongoose field-level validation error
  if (isMongooseValidationError(err)) {
    return res.status(400).json({
      success: false,
      message: buildValidationMessage(err),
    });
  }

  // 5. Bad ObjectId / type mismatch
  if (isMongooseCastError(err)) {
    return res.status(400).json({
      success: false,
      message: buildCastMessage(err),
    });
  }

  // 6. Unique index violation
  if (isMongooseDuplicateKeyError(err)) {
    return res.status(409).json({
      success: false,
      message: buildDuplicateKeyMessage(err),
    });
  }

  // 7. Document not found
  if (isMongooseDocumentNotFound(err)) {
    return res.status(404).json({
      success: false,
      message: "Resource not found",
    });
  }

  // 8. Unknown / unexpected errors — hide internal details in production
  const isProd = process.env.NODE_ENV === "production";
  return res.status(500).json({
    success: false,
    message: isProd ? "An unexpected error occurred" : err?.message || "An unexpected error occurred",
  });
};

// ─── Helper: create an operational error ─────────────────────────────────────

/**
 * createError(message, statusCode)
 * Produces a pre-tagged operational error that errorMiddleware will
 * handle cleanly without leaking stack traces.
 */
const createError = (message, statusCode = 400, code = null) => {
  const err = new Error(message);
  err.isOperational = true;
  err.statusCode = statusCode;
  if (code) err.code = code;
  return err;
};

module.exports = { errorMiddleware, createError, isDatabaseUnavailableError };
