const crypto = require("crypto");
const sharp = require("sharp");

const Frame = require("../models/Frame");
const BoothSettings = require("../models/BoothSettings");

const { uploadBuffer, deleteImage } = require("../services/cloudinaryService");

const BOOTH_ID = "booth_01";

const MAX_FRAME_SIZE =
  Number(process.env.MAX_FRAME_SIZE_MB || 10) * 1024 * 1024;

// ------------------------------
// UPLOAD FRAME
// POST /api/admin/frames
// ------------------------------

const uploadFrame = async (req, res) => {
  let uploadedPublicId = null;

  try {
    const { name, description } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Frame name is required",
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please select a frame image",
      });
    }

    if (req.file.size > MAX_FRAME_SIZE) {
      return res.status(400).json({
        success: false,
        message: `Frame cannot exceed ${MAX_FRAME_SIZE / (1024 * 1024)} MB`,
      });
    }

    // Inspect actual image content, not just its MIME type.
    const metadata = await sharp(req.file.buffer).metadata();

    if (!["png", "webp"].includes(metadata.format)) {
      return res.status(400).json({
        success: false,
        message: "Only PNG and WebP images are supported",
      });
    }

    if (!metadata.hasAlpha) {
      return res.status(400).json({
        success: false,
        message: "Frame must contain transparency",
      });
    }

    if (!metadata.width || !metadata.height) {
      return res.status(400).json({
        success: false,
        message: "Invalid image dimensions",
      });
    }

    if (metadata.width > 8000 || metadata.height > 8000) {
      return res.status(400).json({
        success: false,
        message: "Frame dimensions cannot exceed 8000 pixels",
      });
    }

    const publicId = `frame_${crypto.randomUUID()}`;

    const cloudinaryResult = await uploadBuffer(req.file.buffer, {
      folder: "photo-booth/frames",
      publicId,
    });

    uploadedPublicId = cloudinaryResult.public_id;

    const frame = await Frame.create({
      name: name.trim(),
      description: description?.trim() || "",
      cloudinaryPublicId: cloudinaryResult.public_id,
      imageUrl: cloudinaryResult.secure_url,
      width: metadata.width,
      height: metadata.height,
      format: metadata.format,
      hasTransparency: metadata.hasAlpha,
      status: "active",
      createdBy: req.admin._id,
    });

    return res.status(201).json({
      success: true,
      message: "Frame uploaded successfully",
      frame,
    });
  } catch (error) {
    // Remove the Cloudinary image if database creation fails.
    if (uploadedPublicId) {
      try {
        await deleteImage(uploadedPublicId);
      } catch (cleanupError) {
        console.error("Cloudinary rollback failed:", cleanupError.message);
      }
    }

    console.error("Frame upload error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to upload frame",
    });
  }
};

// ------------------------------
// GET ALL FRAMES
// GET /api/admin/frames
// ------------------------------

const getAllFrames = async (req, res) => {
  try {
    const frames = await Frame.find({
      status: "active",
    })
      .sort({ createdAt: -1 })
      .populate("createdBy", "name email");

    const settings = await BoothSettings.findOne({
      boothId: BOOTH_ID,
    });

    return res.status(200).json({
      success: true,
      activeFrameId: settings?.activeFrameId || null,
      frames,
    });
  } catch (error) {
    console.error("Get frames error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve frames",
    });
  }
};

// ------------------------------
// GET ACTIVE FRAME
// GET /api/admin/frames/active
// ------------------------------

const getActiveFrame = async (req, res) => {
  try {
    const settings = await BoothSettings.findOne({
      boothId: BOOTH_ID,
    }).populate("activeFrameId");

    if (!settings || !settings.activeFrameId) {
      return res.status(404).json({
        success: false,
        message: "No active frame configured",
      });
    }

    const frame = settings.activeFrameId;

    if (frame.status !== "active") {
      return res.status(404).json({
        success: false,
        message: "Active frame is unavailable",
      });
    }

    return res.status(200).json({
      success: true,
      frame,
    });
  } catch (error) {
    console.error("Get active frame error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve active frame",
    });
  }
};

// ------------------------------
// ACTIVATE FRAME
// PATCH /api/admin/frames/:id/activate
// ------------------------------

const activateFrame = async (req, res) => {
  try {
    const { id } = req.params;

    if (!require("mongoose").isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid frame ID",
      });
    }

    const frame = await Frame.findOne({
      _id: id,
      status: "active",
    });

    if (!frame) {
      return res.status(404).json({
        success: false,
        message: "Frame not found or archived",
      });
    }

    const settings = await BoothSettings.findOneAndUpdate(
      { boothId: BOOTH_ID },
      {
        $set: {
          activeFrameId: frame._id,
          updatedBy: req.admin._id,
        },
        $setOnInsert: {
          boothId: BOOTH_ID,
          boothName: "Main Photo Booth",
          isEnabled: true,
        },
      },
      {
        new: true,
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true,
      },
    ).populate("activeFrameId");

    return res.status(200).json({
      success: true,
      message: "Active frame updated successfully",
      settings,
    });
  } catch (error) {
    console.error("Activate frame error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to activate frame",
    });
  }
};

// ------------------------------
// ARCHIVE FRAME
// DELETE /api/admin/frames/:id
// ------------------------------

const archiveFrame = async (req, res) => {
  try {
    const { id } = req.params;

    if (!require("mongoose").isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid frame ID",
      });
    }

    const frame = await Frame.findOne({
      _id: id,
      status: "active",
    });

    if (!frame) {
      return res.status(404).json({
        success: false,
        message: "Frame not found",
      });
    }

    const settings = await BoothSettings.findOne({
      boothId: BOOTH_ID,
      activeFrameId: frame._id,
    });

    if (settings) {
      return res.status(409).json({
        success: false,
        message:
          "Cannot archive the currently active frame. Activate another frame first.",
      });
    }

    frame.status = "archived";
    await frame.save();

    return res.status(200).json({
      success: true,
      message: "Frame archived successfully",
    });
  } catch (error) {
    console.error("Archive frame error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to archive frame",
    });
  }
};

module.exports = {
  uploadFrame,
  getAllFrames,
  getActiveFrame,
  activateFrame,
  archiveFrame,
};
