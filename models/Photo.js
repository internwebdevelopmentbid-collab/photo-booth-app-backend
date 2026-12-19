const mongoose = require("mongoose");

const photoSchema = new mongoose.Schema(
  {
    sessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Session",
      required: true,
      index: true,
    },

    boothId: {
      type: String,
      required: true,
      default: "booth_01",
    },

    frameId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Frame",
      required: true,
    },

    frameNameSnapshot: {
      type: String,
      required: true,
    },

    cloudinaryPublicId: {
      type: String,
      required: true,
      unique: true,
    },

    imageUrl: {
      type: String,
      required: true,
    },

    width: {
      type: Number,
      required: true,
      min: 1,
    },

    height: {
      type: Number,
      required: true,
      min: 1,
    },

    format: {
      type: String,
      enum: ["png", "jpg", "jpeg"],
      default: "png",
    },

    sizeBytes: {
      type: Number,
      required: true,
      min: 1,
    },

    status: {
      type: String,
      enum: ["ready", "deleted", "failed"],
      default: "ready",
    },

    downloadTokenHash: {
      type: String,
      required: true,
      select: false,
    },

    downloadExpiresAt: {
      type: Date,
      required: true,
    },

    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },

    downloadCount: {
      type: Number,
      default: 0,
      min: 0,
    },

    lastDownloadedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

module.exports = mongoose.models.Photo || mongoose.model("Photo", photoSchema);
