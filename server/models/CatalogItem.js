"use strict";

const mongoose = require("mongoose");

const catalogItemSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    ratePaise: { type: Number, required: true, min: 1 },
    rate: { type: Number, required: true, min: 0.01 },
    unit: { type: String, trim: true, default: "pcs", maxlength: 24 },
    stockQty: { type: Number, default: 0, min: 0 },
    lowStockThreshold: { type: Number, default: 5, min: 0 },
    category: { type: String, trim: true, default: "General", maxlength: 60 },
    barcode: { type: String, trim: true, default: null, maxlength: 80 },
    batchNo: { type: String, trim: true, default: null, maxlength: 40 },
    expiryDate: { type: String, trim: true, default: null, maxlength: 10 }, // YYYY-MM-DD
    expiryAlertDays: { type: Number, default: 30, min: 1, max: 365 },
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: "ShopBranch", default: null, index: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

catalogItemSchema.index({ userId: 1, name: 1 });
catalogItemSchema.index({ userId: 1, barcode: 1 });
module.exports = mongoose.model("CatalogItem", catalogItemSchema);
