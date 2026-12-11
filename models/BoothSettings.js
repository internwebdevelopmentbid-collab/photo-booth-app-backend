const mongoose = require("mongoose");

const boothSettingsSchema = new mongoose.Schema(
  {
    boothId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      default: "booth_01",
    },

    boothName: {
      type: String,
      trim: true,
      default: "Main Photo Booth",
      maxlength: 100,
    },

    activeFrameId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Frame",
      default: null,
    },

    isEnabled: {
      type: Boolean,
      default: true,
    },

    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

module.exports =
  mongoose.models.BoothSettings ||
  mongoose.model("BoothSettings", boothSettingsSchema);
