"use strict";

const mongoose = require("mongoose");

const reminderSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      required: [true, "customerId is required"],
      index: true,
    },
    entryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Entry",
      required: false,
      index: true,
    },
    message: {
      type: String,
      required: [true, "message is required"],
      trim: true,
      maxlength: 2000,
    },
    status: {
      type: String,
      enum: ["pending", "sent", "delivered", "read", "failed"],
      default: "sent",
    },
    tone: {
      type: String,
      enum: ["polite", "friendly", "firm", "urgent"],
      default: "polite",
    },
    language: {
      type: String,
      enum: ["en", "hi", "mr", "gu", "bn", "te", "ta", "kn", "pa", "ml", "bho", "or"],
      default: "en",
    },
    channel: {
      type: String,
      default: "WhatsApp",
    },
    sentAt: {
      type: Date,
      default: () => new Date(),
    },
    whatsappLink: {
      type: String,
      default: null,
    },
    snapshot: {
      customerName: { type: String, default: null },
      customerPhone: { type: String, default: null },
      amountPaise: { type: Number, default: null },
      amount: { type: Number, default: null },
      entryType: { type: String, default: null },
      entryStatus: { type: String, default: null },
    },
  },
  { timestamps: true }
);

reminderSchema.index({ userId: 1, customerId: 1, createdAt: -1 });

module.exports = mongoose.model("Reminder", reminderSchema);
