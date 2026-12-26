"use strict";

const mongoose = require("mongoose");

const customerSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "userId is required"],
      index: true,
    },
    branchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ShopBranch",
      default: null,
      index: true,
    },
    name: {
      type: String,
      required: [true, "Customer name is required"],
      trim: true,
      maxlength: 100,
    },
    phone: {
      type: String,
      trim: true,
      default: null,
      match: [/^\+?[0-9]{10,15}$/, "Enter a valid phone number"],
    },
    // Authoritative integer paise fields (1 INR = 100 paise)
    totalOwedPaise: {
      type: Number,
      default: 0,
      min: 0,
    },
    advancePaise: {
      type: Number,
      default: 0,
      min: 0,
    },
    // Backwards-compatible rupee mirrors computed strictly from paise fields
    totalOwed: {
      type: Number,
      default: 0,
      min: 0,
    },
    advanceBalance: {
      type: Number,
      default: 0,
      min: 0,
    },
    creditLimitPaise: {
      type: Number,
      default: 10000 * 100,
      min: 0,
    },
    creditLimit: {
      type: Number,
      default: 10000,
      min: 0,
    },
    riskScore: {
      type: String,
      enum: ["low", "medium", "high"],
      default: "low",
    },
    pinned: {
      type: Boolean,
      default: false,
    },
    promiseDate: {
      type: String,
      default: null,
    },
    promiseNote: {
      type: String,
      trim: true,
      maxlength: 300,
      default: null,
    },
    // Cryptographically random public passbook sharing fields
    passbookToken: {
      type: String,
      sparse: true,
      unique: true,
      index: true,
    },
    passbookExpiresAt: {
      type: Date,
      default: null,
    },
    passbookRevoked: {
      type: Boolean,
      default: false,
    },
    passbookEnabled: {
      type: Boolean,
      default: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

customerSchema.index(
  { userId: 1, phone: 1 },
  {
    unique: true,
    partialFilterExpression: {
      phone: { $type: "string" },
      isActive: true,
    },
  }
);

module.exports = mongoose.model("Customer", customerSchema);
