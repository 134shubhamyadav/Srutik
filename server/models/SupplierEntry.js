"use strict";

const mongoose = require("mongoose");

const supplierEntrySchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    supplierId: { type: mongoose.Schema.Types.ObjectId, ref: "Supplier", required: true, index: true },
    type: { type: String, enum: ["purchase", "payment"], required: true },
    amountPaise: { type: Number, required: true, min: 1 },
    amount: { type: Number, required: true, min: 0.01 },
    note: { type: String, trim: true, maxlength: 500, default: null },
    paymentMode: { type: String, enum: ["cash", "upi", "bank", "other", null], default: null },
    invoiceRef: { type: String, trim: true, maxlength: 100, default: null },
    recordedBy: { type: String, default: "Owner Desk" },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

supplierEntrySchema.index({ supplierId: 1, createdAt: -1 });
module.exports = mongoose.model("SupplierEntry", supplierEntrySchema);
