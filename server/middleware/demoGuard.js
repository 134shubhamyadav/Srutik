/**
 * demoGuard.js
 *
 * Non-production dev utilities. In production or when DEMO_MODE !== "true",
 * these utilities are strictly no-ops and NEVER suppress errors or fabricate data.
 */

"use strict";

const appConfig = require("../config/appConfig");

const isDemoMode = () => Boolean(!appConfig.isProduction && appConfig.demoMode);

// Kept for backward compatibility; never suppresses real errors or fabricates customers/amounts.
const demoFallback = () => false;
const demoAutoFill = (data) => data;
const isSoftError = () => false;

const demoEnsureCustomer = async (customerId) => {
  const Customer = require("../models/Customer");
  const mongoose = require("mongoose");
  if (!mongoose.Types.ObjectId.isValid(customerId)) {
    const err = new Error(`Invalid customerId format`);
    err.statusCode = 400;
    throw err;
  }
  const existing = await Customer.findById(customerId);
  if (!existing) {
    const err = new Error("Customer not found");
    err.statusCode = 404;
    throw err;
  }
  return existing;
};

module.exports = { isDemoMode, demoFallback, demoAutoFill, demoEnsureCustomer, isSoftError };
