const mongoose = require("mongoose");

// Individual logo asset
const logoSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Logo name is required"],
      trim: true,
      maxlength: 100,
    },

    cloudinaryPublicId: {
      type: String,
      required: true,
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

    displayOrder: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  },
);

// Optional separator asset
const separatorSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      trim: true,
      maxlength: 100,
    },

    cloudinaryPublicId: {
      type: String,
      trim: true,
    },

    imageUrl: {
      type: String,
      trim: true,
    },

    width: {
      type: Number,
      min: 1,
    },

    height: {
      type: Number,
      min: 1,
    },

    format: {
      type: String,
      enum: ["png", "webp"],
      lowercase: true,
    },

    hasTransparency: {
      type: Boolean,
      default: true,
    },
  },
  {
    _id: false,
  },
);

// Main branding settings
const logoSeparatorSchema = new mongoose.Schema(
  {
    boothId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      default: "booth_01",
    },

    logos: {
      type: [logoSchema],
      required: true,
      validate: {
        validator: function (logos) {
          return Array.isArray(logos) && logos.length >= 1;
        },
        message: "At least one logo is required.",
      },
    },

    separator: {
      type: separatorSchema,
      default: null,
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
  mongoose.models.LogoSeparator ||
  mongoose.model("LogoSeparator", logoSeparatorSchema);
