/**
 * @file User.js
 * @concept Schema modeling (Mongo)
 * @concept OAuth / 3rd-party login
 * @concept Role-based authorization checks
 */

const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    avatarUrl: {
      type: String,
      default: "",
    },
    provider: {
      type: String,
      enum: ["google", "github", "local"],
      default: "google",
    },
    providerId: {
      type: String,
      default: "",
      index: true,
    },
    role: {
      type: String,
      enum: ["learner", "mentor", "admin"],
      default: "learner",
      index: true,
    },
    lastLoginAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

userSchema.index({ provider: 1, providerId: 1 });

module.exports = mongoose.model("User", userSchema);
