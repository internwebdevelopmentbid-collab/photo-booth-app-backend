const mongoose = require("mongoose");

const frameSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Frame name is required"],
      trim: true,
      maxlength: 100,
    },

    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },

    cloudinaryPublicId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    imageUrl: {
      type: String,
      required: true,
      trim: true,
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
      enum: ["png", "webp"],
      required: true,
      lowercase: true,
    },

    hasTransparency: {
      type: Boolean,
      default: true,
    },

    status: {
      type: String,
      enum: ["active", "archived"],
      default: "active",
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      required: true,
    },
  },
  {
    timestamps: true,
  },
);

module.exports = mongoose.models.Frame || mongoose.model("Frame", frameSchema);
