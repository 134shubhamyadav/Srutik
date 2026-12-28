"use strict";

const mongoose = require("mongoose");

const SUPPORTED_LANGUAGES = [
  "en", "hi", "mr", "gu", "bn", "te", "ta", "kn", "pa", "ml", "bho", "or",
];

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      trim: true,
      maxlength: 100,
      default: null,
    },
    phone: {
      type: String,
      trim: true,
      sparse: true,
      unique: true,
      match: [/^\+?[0-9]{10,15}$/, "Enter a valid phone number"],
    },
    email: {
      type: String,
      trim: true,
      sparse: true,
      unique: true,
      lowercase: true,
    },
    firebaseUid: {
      type: String,
      required: [true, "Firebase UID is required"],
      unique: true,
      trim: true,
    },
    profilePhoto: {
      type: String,
      default: null,
    },
    upiId: {
      type: String,
      trim: true,
      default: null,
    },
    shopName: {
      type: String,
      trim: true,
      maxlength: 120,
      default: null,
    },
    businessType: {
      type: String,
      trim: true,
      maxlength: 60,
      default: null,
    },
    businessCategory: {
      type: String,
      trim: true,
      maxlength: 60,
      default: null,
    },
    businessSubcategory: {
      type: String,
      trim: true,
      maxlength: 80,
      default: null,
    },
    language: {
      type: String,
      enum: SUPPORTED_LANGUAGES,
      default: "en",
    },
    // Optional hashed PIN for switching back to Owner Desk & Owner Desk App-Lock
    ownerPinHash: {
      type: String,
      default: null,
      select: true,
    },
    ownerLockEnabled: {
      type: Boolean,
      default: false,
    },
    ownerBiometricEnabled: {
      type: Boolean,
      default: false,
    },
    ownerBiometricCredentialId: {
      type: String,
      default: null,
      trim: true,
    },
    // Persistent PIN brute-force lockout (survives restarts & multiple instances)
    pinFailedAttempts: {
      type: Number,
      default: 0,
    },
    pinLockedUntil: {
      type: Date,
      default: null,
    },
    onboardingIncomplete: {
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

module.exports = mongoose.model("User", userSchema);
