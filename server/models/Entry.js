"use strict";

const mongoose = require("mongoose");

const entrySchema = new mongoose.Schema(
  {
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      index: true,
      default: null, // null for cashbook entries
    },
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
    // Authoritative integer paise fields (1 INR = 100 paise)
    amountPaise: {
      type: Number,
      required: [true, "amountPaise is required"],
      min: [1, "Amount must be at least 1 paise"],
      validate: {
        validator: Number.isInteger,
        message: "amountPaise must be an integer",
      },
    },
    remainingPaise: {
      type: Number,
      default: 0,
      min: 0,
    },
    // Rupee mirrors kept strictly in sync with paise fields for UI compatibility
    amount: {
      type: Number,
      required: [true, "Amount is required"],
      min: [0.01, "Amount must be greater than 0"],
    },
    remainingAmount: {
      type: Number,
      min: 0,
      default: 0,
    },
    type: {
      type: String,
      enum: ["credit", "payment", "cashbook_in", "cashbook_out", "adjustment"],
      required: [true, "Entry type is required"],
    },
    status: {
      type: String,
      enum: ["pending", "paid", "overdue", "disputed", "partial"],
      default: "pending",
    },
    dueDate: {
      type: Date,
      default: null,
    },
    settledAt: {
      type: Date,
      default: null,
    },
    note: {
      type: String,
      trim: true,
      maxlength: [500, "Note cannot exceed 500 characters"],
      default: null,
    },
    voiceTranscript: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: null,
    },
    proofUrl: {
      type: String,
      default: null,
    },
    linkedEntryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Entry",
      default: null,
    },
    paymentMethod: {
      type: String,
      enum: ["cash", "upi", "bank", "other"],
      default: "cash",
    },
    // Actor attribution & offline sync idempotency
    recordedBy: {
      type: String,
      default: "Owner Desk",
    },
    recordedByRole: {
      type: String,
      enum: ["owner", "munim"],
      default: "owner",
    },
    idempotencyKey: {
      type: String,
      trim: true,
      sparse: true,
    },
    // Soft delete & immutable edit trail
    deletedAt: {
      type: Date,
      default: null,
      index: true,
    },
    deletedBy: {
      type: String,
      default: null,
    },
    history: [
      {
        editedAt: { type: Date, default: Date.now },
        editedBy: { type: String, default: "Owner Desk" },
        changes: [
          {
            field: String,
            from: mongoose.Schema.Types.Mixed,
            to: mongoose.Schema.Types.Mixed,
          },
        ],
        before: mongoose.Schema.Types.Mixed,
      },
    ],
  },
  { timestamps: true }
);

entrySchema.pre("validate", function (next) {
  if (typeof this.idempotencyKey === "string") {
    const trimmed = this.idempotencyKey.trim();
    this.idempotencyKey = trimmed || undefined;
  }
  if (this.amountPaise === undefined && this.amount !== undefined) {
    this.amountPaise = Math.round(Number(this.amount) * 100);
  }
  if (this.amount === undefined && this.amountPaise !== undefined) {
    this.amount = Math.round(Number(this.amountPaise)) / 100;
  }
  if (this.isNew && this.type === "credit") {
    if (this.remainingPaise === undefined || this.remainingPaise === 0) {
      this.remainingPaise = this.amountPaise;
    }
    this.remainingAmount = Math.round(this.remainingPaise) / 100;
  }
  next();
});

// Unique idempotency key per merchant prevents duplicate offline/concurrent retries
entrySchema.index(
  { userId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: {
      idempotencyKey: { $type: "string" },
      deletedAt: null,
    },
  }
);
entrySchema.index({ customerId: 1, createdAt: -1 });
entrySchema.index({ userId: 1, deletedAt: 1, createdAt: -1 });
entrySchema.index({ dueDate: 1, status: 1 });

module.exports = mongoose.model("Entry", entrySchema);
