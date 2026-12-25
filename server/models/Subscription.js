"use strict";

const mongoose = require("mongoose");

const subscriptionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: "Customer", required: true, index: true },
    customerName: { type: String, required: true, trim: true },
    itemName: { type: String, required: true, trim: true, maxlength: 120 },
    dailyRatePaise: { type: Number, required: true, min: 1 },
    dailyRate: { type: Number, required: true, min: 0.01 },
    unitLabel: { type: String, trim: true, default: "1 Unit", maxlength: 40 },
    status: { type: String, enum: ["active", "paused"], default: "active" },
    deliveryLog: { type: Map, of: String, default: () => ({}) },
    billedAmountPaise: { type: Number, default: 0, min: 0 },
    billedAmount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Subscription", subscriptionSchema);
