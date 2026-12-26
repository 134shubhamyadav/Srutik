"use strict";

const mongoose = require("mongoose");

const supplierSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: "ShopBranch", default: null, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    phone: { type: String, trim: true, default: null },
    category: { type: String, trim: true, default: "Wholesale", maxlength: 60 },
    totalPayablePaise: { type: Number, default: 0, min: 0 },
    totalPayable: { type: Number, default: 0, min: 0 },
    dueDate: { type: String, default: null },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

supplierSchema.index({ userId: 1, isActive: 1 });
module.exports = mongoose.model("Supplier", supplierSchema);
