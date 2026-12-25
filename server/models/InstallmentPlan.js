"use strict";

const mongoose = require("mongoose");

const installmentPartSchema = new mongoose.Schema(
  {
    index: { type: Number, required: true },
    dueDate: { type: String, required: true },
    amountPaise: { type: Number, required: true, min: 1 },
    amount: { type: Number, required: true, min: 0.01 },
    status: { type: String, enum: ["pending", "paid"], default: "pending" },
    paidAt: { type: Date, default: null },
  },
  { _id: false }
);

const installmentPlanSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: "Customer", required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    totalAmountPaise: { type: Number, required: true, min: 1 },
    totalAmount: { type: Number, required: true, min: 0.01 },
    parts: [installmentPartSchema],
  },
  { timestamps: true }
);

module.exports = mongoose.model("InstallmentPlan", installmentPlanSchema);
