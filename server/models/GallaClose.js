"use strict";

const mongoose = require("mongoose");

const gallaCloseSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: "ShopBranch", default: null, index: true },
    dateKey: { type: String, required: true }, // IST YYYY-MM-DD
    openingCashPaise: { type: Number, default: 0 },
    cashReceivedPaise: { type: Number, default: 0 },
    upiReceivedPaise: { type: Number, default: 0 },
    bankReceivedPaise: { type: Number, default: 0 },
    otherReceivedPaise: { type: Number, default: 0 },
    udhaarGivenPaise: { type: Number, default: 0 },
    cashbookInPaise: { type: Number, default: 0 },
    cashbookOutPaise: { type: Number, default: 0 },
    expectedDrawerCashPaise: { type: Number, default: 0 },
    countedDrawerCashPaise: { type: Number, default: 0 },
    variancePaise: { type: Number, default: 0 },
    denominations: { type: Map, of: Number, default: () => ({}) },
    note: { type: String, trim: true, maxlength: 500, default: null },
    closedBy: { type: String, default: "Owner Desk" },
    closedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

gallaCloseSchema.index({ userId: 1, branchId: 1, dateKey: 1 }, { unique: true });
module.exports = mongoose.model("GallaClose", gallaCloseSchema);
