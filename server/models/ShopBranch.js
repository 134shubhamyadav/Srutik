"use strict";

const mongoose = require("mongoose");

const shopBranchSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    address: { type: String, trim: true, maxlength: 240, default: null },
    phone: { type: String, trim: true, maxlength: 20, default: null },
    upiId: { type: String, trim: true, maxlength: 120, default: null },
    businessType: { type: String, trim: true, maxlength: 60, default: null },
    businessCategory: { type: String, trim: true, maxlength: 60, default: null },
    businessSubcategory: { type: String, trim: true, maxlength: 80, default: null },
    isDefault: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

shopBranchSchema.index({ userId: 1, isActive: 1 });
module.exports = mongoose.model("ShopBranch", shopBranchSchema);
