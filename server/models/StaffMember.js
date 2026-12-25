"use strict";

const mongoose = require("mongoose");

const staffMemberSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    role: { type: String, enum: ["owner", "munim"], default: "munim" },
    // Salted scrypt hash — never store plaintext PINs
    pinHash: { type: String, required: true },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

staffMemberSchema.set("toJSON", {
  transform: (_doc, ret) => {
    delete ret.pinHash;
    return ret;
  },
});

module.exports = mongoose.model("StaffMember", staffMemberSchema);
