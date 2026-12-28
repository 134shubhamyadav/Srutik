"use strict";

const mongoose = require("mongoose");

let transactionsSupported = null;

const isTransactionUnsupportedError = (err) => {
  if (!err) return false;
  if (err.code === 20 || err.codeName === "IllegalOperation") return true;
  const msg = String(err.message || "");
  return (
    /Transaction numbers are only allowed/i.test(msg) ||
    /replica set/i.test(msg) ||
    /sessions are not supported/i.test(msg)
  );
};

const isTransientTransactionError = (err) => {
  if (!err) return false;
  if (typeof err.hasErrorLabel === "function") {
    if (
      err.hasErrorLabel("TransientTransactionError") ||
      err.hasErrorLabel("UnknownTransactionCommitResult")
    ) {
      return true;
    }
  }
  return err.code === 112 || err.codeName === "WriteConflict";
};

const detectTransactionSupport = async () => {
  try {
    const topoType = mongoose.connection?.client?.topology?.description?.type;
    if (topoType === "Single") {
      transactionsSupported = false;
      return false;
    }
    if (
      topoType === "ReplicaSetWithPrimary" ||
      topoType === "ReplicaSetNoPrimary" ||
      topoType === "Sharded"
    ) {
      transactionsSupported = true;
      return true;
    }
    const adminDb = mongoose.connection?.db?.admin?.();
    if (!adminDb) return false;
    let info;
    try {
      info = await adminDb.command({ hello: 1 });
    } catch {
      info = await adminDb.command({ isMaster: 1 });
    }
    transactionsSupported = Boolean(info?.setName || info?.msg === "isdbgrid");
    return transactionsSupported;
  } catch {
    transactionsSupported = false;
    return false;
  }
};

const isTransactionsSupported = () => transactionsSupported === true;
const setTransactionsSupported = (val) => {
  transactionsSupported = Boolean(val);
};

/**
 * Executes `work(session)` inside a MongoDB transaction when supported (with bounded
 * retry on WriteConflict / TransientTransactionError), and cleanly falls back to
 * non-transactional execution `work(null)` on standalone MongoDB instances.
 */
const runWithOptionalTransaction = async (work, maxAttempts = 3) => {
  if (transactionsSupported === false || mongoose.connection?.readyState !== 1) {
    return work(null);
  }

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    let session = null;
    try {
      session = await mongoose.startSession();
      session.startTransaction();
    } catch (startErr) {
      if (session) {
        try {
          session.endSession();
        } catch {}
      }
      if (isTransactionUnsupportedError(startErr)) {
        transactionsSupported = false;
      }
      return work(null);
    }

    try {
      const result = await work(session);
      await session.commitTransaction();
      session.endSession();
      transactionsSupported = true;
      return result;
    } catch (err) {
      try {
        await session.abortTransaction();
      } catch {}
      try {
        session.endSession();
      } catch {}

      if (isTransactionUnsupportedError(err)) {
        transactionsSupported = false;
        return work(null);
      }

      if (isTransientTransactionError(err) && attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 25 * attempt));
        continue;
      }

      throw err;
    }
  }
};

/**
 * Migration: Drop non-sparse unique indexes on users.phone and users.email.
 */
const fixUserIndexes = async () => {
  try {
    const collection = mongoose.connection.db.collection("users");
    const indexes = await collection.indexes();

    for (const ix of indexes) {
      const isPhoneIndex = ix.name === "phone_1";
      const isEmailIndex = ix.name === "email_1";
      const needsFix = (isPhoneIndex || isEmailIndex) && !ix.sparse;

      if (needsFix) {
        await collection.dropIndex(ix.name);
        console.log(`[DB Migration] Dropped non-sparse ${ix.name} index — will be recreated as sparse.`);
      }
    }

    await collection.updateMany(
      { $or: [{ phone: { $type: "null" } }, { phone: "" }] },
      { $unset: { phone: "" } }
    );
    await collection.updateMany(
      { $or: [{ email: { $type: "null" } }, { email: "" }] },
      { $unset: { email: "" } }
    );

    const User = require("../models/User");
    await User.syncIndexes();
    console.log("[DB Migration] User indexes synced successfully.");
  } catch (err) {
    if (!err.message?.includes("index not found")) {
      console.warn("[DB Migration] Could not fix user indexes:", err.message);
    }
  }
};

/**
 * Migration: Drop legacy compound unique index on customers.userId and customers.phone.
 */
const fixCustomerIndexes = async () => {
  try {
    const collection = mongoose.connection.db.collection("customers");
    const indexes = await collection.indexes();

    for (const ix of indexes) {
      if (ix.name === "userId_1_phone_1") {
        const hasActivePartial =
          ix.partialFilterExpression &&
          ix.partialFilterExpression.isActive === true &&
          Boolean(ix.partialFilterExpression.phone);
        if (!hasActivePartial) {
          await collection.dropIndex("userId_1_phone_1");
          console.log("[DB Migration] Dropped legacy userId_1_phone_1 index (missing isActive: true partial filter) from customers.");
        }
      }
    }

    const Customer = require("../models/Customer");
    await Customer.syncIndexes();
    console.log("[DB Migration] Customer indexes synced successfully.");
  } catch (err) {
    if (!err.message?.includes("index not found") && !err.message?.includes("ns does not exist")) {
      console.warn("[DB Migration] Could not fix customer indexes:", err.message);
    }
  }
};

/**
 * Migration: Ensure entries.userId_1_idempotencyKey_1 unique partial index and
 * idempotency_keys indexes are always present and up to date.
 */
const fixEntryIndexes = async () => {
  try {
    const collection = mongoose.connection.db.collection("entries");
    const indexes = await collection.indexes();

    for (const ix of indexes) {
      if (ix.name === "userId_1_idempotencyKey_1") {
        const hasDeletedFilter =
          ix.partialFilterExpression &&
          Object.prototype.hasOwnProperty.call(ix.partialFilterExpression, "deletedAt");
        if (!hasDeletedFilter) {
          await collection.dropIndex("userId_1_idempotencyKey_1");
          console.log("[DB Migration] Dropped legacy userId_1_idempotencyKey_1 index from entries.");
        }
      }
    }

    const Entry = require("../models/Entry");
    await Entry.syncIndexes();
    const IdempotencyKey = require("../models/IdempotencyKey");
    await IdempotencyKey.syncIndexes();
    console.log("[DB Migration] Entry & IdempotencyKey indexes synced successfully.");
  } catch (err) {
    if (!err.message?.includes("index not found") && !err.message?.includes("ns does not exist")) {
      console.warn("[DB Migration] Could not fix entry indexes:", err.message);
    }
  }
};

/**
 * Migration: Drop legacy userId_1_dateKey_1 unique index on gallacloses so
 * each branch can store its own daily Galla Close snapshot without E11000 errors.
 */
const fixGallaCloseIndexes = async () => {
  try {
    const collection = mongoose.connection.db.collection("gallacloses");
    const indexes = await collection.indexes();
    for (const ix of indexes) {
      if (ix.name === "userId_1_dateKey_1") {
        await collection.dropIndex("userId_1_dateKey_1");
        console.log("[DB Migration] Dropped legacy userId_1_dateKey_1 index from gallacloses.");
      }
    }
    const GallaClose = require("../models/GallaClose");
    await GallaClose.syncIndexes();
    console.log("[DB Migration] GallaClose indexes synced successfully.");
  } catch (err) {
    if (!err.message?.includes("index not found") && !err.message?.includes("ns does not exist")) {
      console.warn("[DB Migration] Could not fix galla close indexes:", err.message);
    }
  }
};

let activeConnectPromise = null;
let reconnectTimer = null;
let reconnectAttempt = 0;
let listenersBound = false;

const scheduleReconnect = (uri) => {
  if (reconnectTimer || mongoose.connection?.readyState === 1 || mongoose.connection?.readyState === 2) {
    return;
  }
  reconnectAttempt += 1;
  const delayMs = Math.min(30_000, 3_000 * Math.pow(2, Math.min(reconnectAttempt - 1, 3)));
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connectDB(uri);
  }, delayMs);
  if (typeof reconnectTimer.unref === "function") {
    reconnectTimer.unref();
  }
};

const connectDB = async (explicitUri = null) => {
  mongoose.set("bufferCommands", false);
  if (mongoose.connection?.readyState === 1) return mongoose.connection;
  if (activeConnectPromise) return activeConnectPromise;

  const uri = explicitUri || process.env.MONGO_URI || process.env.MONGODB_URI || "mongodb://localhost:27017/srutik";

  if (!listenersBound && typeof mongoose.connection?.on === "function") {
    listenersBound = true;
    mongoose.connection.on("disconnected", () => {
      if (mongoose.connection?.readyState === 0) {
        scheduleReconnect(uri);
      }
    });
  }

  activeConnectPromise = (async () => {
    try {
      const conn = await mongoose.connect(uri, {
        serverSelectionTimeoutMS: 10_000,
      });
      reconnectAttempt = 0;
      console.log(`MongoDB connected: ${conn.connection.host}`);

      const txOk = await detectTransactionSupport();
      console.log(`[DB] Transaction support: ${txOk ? "enabled (replica set/mongos)" : "disabled (standalone fallback)"}`);

      await fixUserIndexes();
      await fixCustomerIndexes();
      await fixEntryIndexes();
      await fixGallaCloseIndexes();
      return conn;
    } catch (error) {
      console.warn(`MongoDB not connected — retrying automatically: ${error.message}`);
      scheduleReconnect(uri);
      return null;
    } finally {
      activeConnectPromise = null;
    }
  })();

  return activeConnectPromise;
};

const waitForDbConnection = async (timeoutMs = 5_000) => {
  if (mongoose.connection?.readyState === 1) return true;
  if (!activeConnectPromise && mongoose.connection?.readyState === 0) {
    connectDB();
  }
  const deadline = Date.now() + Math.max(0, timeoutMs);
  while (Date.now() < deadline) {
    if (mongoose.connection?.readyState === 1) return true;
    if (activeConnectPromise) {
      await Promise.race([
        activeConnectPromise.catch(() => null),
        new Promise((r) => setTimeout(r, Math.max(50, deadline - Date.now()))),
      ]);
      if (mongoose.connection?.readyState === 1) return true;
    } else {
      await new Promise((r) => setTimeout(r, Math.min(200, Math.max(20, deadline - Date.now()))));
    }
  }
  return mongoose.connection?.readyState === 1;
};

connectDB.detectTransactionSupport = detectTransactionSupport;
connectDB.isTransactionsSupported = isTransactionsSupported;
connectDB.setTransactionsSupported = setTransactionsSupported;
connectDB.isTransactionUnsupportedError = isTransactionUnsupportedError;
connectDB.isTransientTransactionError = isTransientTransactionError;
connectDB.runWithOptionalTransaction = runWithOptionalTransaction;
connectDB.waitForDbConnection = waitForDbConnection;

module.exports = connectDB;