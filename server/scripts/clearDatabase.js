/**
 * clearDatabase.js
 *
 * Permanently deletes all records from the configured MongoDB database.
 * Safety guards:
 *   - Refuses to run without the explicit --confirm flag.
 *   - Requires MONGO_URI (or MONGODB_URI) to be explicitly configured.
 *   - Prints per-collection deleted counts and supports --keep-users.
 *
 * Usage (from server/):
 *   node scripts/clearDatabase.js --confirm
 *   node scripts/clearDatabase.js --confirm --keep-users
 */

"use strict";

const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const mongoose = require("mongoose");

const AuditLog = require("../models/AuditLog");
const CatalogItem = require("../models/CatalogItem");
const Customer = require("../models/Customer");
const Entry = require("../models/Entry");
const GallaClose = require("../models/GallaClose");
const IdempotencyKey = require("../models/IdempotencyKey");
const InstallmentPlan = require("../models/InstallmentPlan");
const Reminder = require("../models/Reminder");
const ShopBranch = require("../models/ShopBranch");
const StaffMember = require("../models/StaffMember");
const Subscription = require("../models/Subscription");
const Supplier = require("../models/Supplier");
const SupplierEntry = require("../models/SupplierEntry");
const User = require("../models/User");

const DATA_MODELS = [
  ["entries", Entry],
  ["customers", Customer],
  ["reminders", Reminder],
  ["supplierEntries", SupplierEntry],
  ["suppliers", Supplier],
  ["catalogItems", CatalogItem],
  ["subscriptions", Subscription],
  ["installmentPlans", InstallmentPlan],
  ["gallaCloses", GallaClose],
  ["shopBranches", ShopBranch],
  ["staffMembers", StaffMember],
  ["auditLogs", AuditLog],
  ["idempotencyKeys", IdempotencyKey],
];

async function main() {
  const args = new Set(process.argv.slice(2));
  const confirmed = args.has("--confirm");
  const keepUsers = args.has("--keep-users");

  if (!confirmed) {
    console.error("Aborted: this permanently deletes all MongoDB records.");
    console.error("Re-run with --confirm (or --confirm --keep-users to keep login accounts).");
    process.exit(1);
  }

  const uri = (process.env.MONGO_URI || process.env.MONGODB_URI || "").trim();
  if (!uri) {
    console.error("Aborted: MONGO_URI (or MONGODB_URI) is not set in environment or server/.env.");
    process.exit(1);
  }

  await mongoose.connect(uri);
  const dbName = mongoose.connection.name || "(default)";
  console.log(`Connected to MongoDB database: ${dbName}`);

  const targets = keepUsers ? DATA_MODELS : [...DATA_MODELS, ["users", User]];
  let totalDeleted = 0;

  for (const [label, Model] of targets) {
    const result = await Model.deleteMany({});
    const count = result?.deletedCount || 0;
    totalDeleted += count;
    console.log(`  Cleared ${label}: ${count}`);
  }

  console.log(`Done. Total documents deleted: ${totalDeleted}${keepUsers ? " (users kept)" : ""}.`);
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error("Failed to clear database:", err?.message || err);
  try {
    await mongoose.disconnect();
  } catch {}
  process.exit(1);
});
