const mongoose = require("mongoose");

const frameSnapshotSchema = new mongoose.Schema(
  {
    frameId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Frame",
      required: true,
    },

    name: {
      type: String,
      required: true,
    },

    cloudinaryPublicId: {
      type: String,
      required: true,
    },

    imageUrl: {
      type: String,
      required: true,
    },

    width: {
      type: Number,
      required: true,
    },

    height: {
      type: Number,
      required: true,
    },
  },
  {
    _id: false,
  },
);

const sessionSchema = new mongoose.Schema(
  {
    boothId: {
      type: String,
      required: true,
      default: "booth_01",
      index: true,
    },

    status: {
      type: String,
      enum: ["active", "completed", "expired", "cancelled"],
      default: "active",
    },

    frameSnapshot: {
      type: frameSnapshotSchema,
      required: true,
    },

    captureCount: {
      type: Number,
      default: 0,
      min: 0,
    },

    startedAt: {
      type: Date,
      default: Date.now,
    },

    lastActivityAt: {
      type: Date,
      default: Date.now,
    },

    completedAt: {
      type: Date,
      default: null,
    },

    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: true,
  },
);
module.exports =
  mongoose.models.Session || mongoose.model("Session", sessionSchema);
