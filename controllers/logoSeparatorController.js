const crypto = require("crypto");
const mongoose = require("mongoose");
const sharp = require("sharp");

const LogoSeparator = require("../models/LogoSeperator");
const { uploadBuffer, deleteImage } = require("../services/cloudinaryService");

const BOOTH_ID = "booth_01";
const MAX_ASSET_SIZE_MB = Number(process.env.MAX_LOGO_SIZE_MB || 5);

const validateImage = async (buffer) => {
  const metadata = await sharp(buffer).metadata();

  if (!["png", "webp"].includes(metadata.format)) {
    const error = new Error("Only PNG and WebP images are supported.");
    error.statusCode = 400;
    throw error;
  }

  return {
    width: metadata.width,
    height: metadata.height,
    format: metadata.format,
    hasTransparency: metadata.hasAlpha === true,
  };
};

const uploadAsset = async (file, folder, prefix) => {
  if (!file || !file.buffer) {
    const error = new Error("Please select an image file.");
    error.statusCode = 400;
    throw error;
  }

  if (file.size > MAX_ASSET_SIZE_MB * 1024 * 1024) {
    const error = new Error(
      `Image size must not exceed ${MAX_ASSET_SIZE_MB} MB.`,
    );
    error.statusCode = 400;
    throw error;
  }

  const metadata = await validateImage(file.buffer);
  const publicId = `${prefix}_${crypto.randomUUID()}`;

  const uploaded = await uploadBuffer(file.buffer, {
    folder,
    publicId,
    resourceType: "image",
    format: metadata.format,
  });

  return {
    name: file.originalname
      .replace(/\.[^/.]+$/, "")
      .trim()
      .slice(0, 100),
    cloudinaryPublicId: uploaded.public_id,
    imageUrl: uploaded.secure_url,
    width: metadata.width,
    height: metadata.height,
    format: metadata.format,
    hasTransparency: metadata.hasTransparency,
  };
};

const safelyDeleteCloudinaryAsset = async (publicId) => {
  if (!publicId) return;

  try {
    await deleteImage(publicId);
  } catch (error) {
    console.error("Cloudinary cleanup failed:", publicId, error.message);
  }
};

// GET /api/admin/logo-separator
const getLogoSeparator = async (req, res, next) => {
  try {
    const config = await LogoSeparator.findOne({
      boothId: BOOTH_ID,
    }).populate("updatedBy", "name email");

    if (!config) {
      return res.status(404).json({
        success: false,
        message: "No logos have been configured for this booth.",
      });
    }

    return res.status(200).json({
      success: true,
      config,
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/admin/logo-separator/logos
const addLogo = async (req, res, next) => {
  let uploadedAsset;

  try {
    uploadedAsset = await uploadAsset(req.file, "photo-booth/logos", "logo");

    let config = await LogoSeparator.findOne({ boothId: BOOTH_ID });

    if (!config) {
      config = new LogoSeparator({
        boothId: BOOTH_ID,
        logos: [],
      });
    }

    const nextOrder =
      config.logos.length > 0
        ? Math.max(...config.logos.map((logo) => logo.displayOrder)) + 1
        : 0;

    config.logos.push({
      ...uploadedAsset,
      displayOrder: nextOrder,
    });

    config.updatedBy = req.admin._id;

    await config.save();

    return res.status(201).json({
      success: true,
      message: "Logo uploaded successfully.",
      config,
    });
  } catch (error) {
    if (uploadedAsset?.cloudinaryPublicId) {
      await safelyDeleteCloudinaryAsset(uploadedAsset.cloudinaryPublicId);
    }
    next(error);
  }
};

// PATCH /api/admin/logo-separator/logos/order
const reorderLogos = async (req, res, next) => {
  try {
    const { logoIds } = req.body;

    if (!Array.isArray(logoIds) || logoIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: "logoIds must be a non-empty array.",
      });
    }

    if (
      logoIds.some((id) => !mongoose.isValidObjectId(id)) ||
      new Set(logoIds.map(String)).size !== logoIds.length
    ) {
      return res.status(400).json({
        success: false,
        message: "logoIds contains an invalid or duplicate ID.",
      });
    }

    const config = await LogoSeparator.findOne({ boothId: BOOTH_ID });

    if (!config) {
      return res.status(404).json({
        success: false,
        message: "Logo configuration not found.",
      });
    }

    const existingIds = config.logos.map((logo) => String(logo._id));
    const requestedIds = logoIds.map(String);

    if (
      existingIds.length !== requestedIds.length ||
      !existingIds.every((id) => requestedIds.includes(id))
    ) {
      return res.status(400).json({
        success: false,
        message: "Provide every existing logo ID exactly once.",
      });
    }

    requestedIds.forEach((id, index) => {
      const logo = config.logos.id(id);
      logo.displayOrder = index;
    });

    config.updatedBy = req.admin._id;
    await config.save();

    config.logos.sort((a, b) => a.displayOrder - b.displayOrder);

    return res.status(200).json({
      success: true,
      message: "Logo order updated.",
      config,
    });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/admin/logo-separator/logos/:logoId
const deleteLogo = async (req, res, next) => {
  try {
    const { logoId } = req.params;

    if (!mongoose.isValidObjectId(logoId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid logo ID.",
      });
    }

    const config = await LogoSeparator.findOne({ boothId: BOOTH_ID });

    if (!config) {
      return res.status(404).json({
        success: false,
        message: "Logo configuration not found.",
      });
    }

    const logo = config.logos.id(logoId);

    if (!logo) {
      return res.status(404).json({
        success: false,
        message: "Logo not found.",
      });
    }

    if (config.logos.length <= 1) {
      return res.status(409).json({
        success: false,
        message: "At least one logo must remain configured.",
      });
    }

    const publicId = logo.cloudinaryPublicId;

    config.logos.pull(logoId);
    config.logos.forEach((item, index) => {
      item.displayOrder = index;
    });

    config.updatedBy = req.admin._id;
    await config.save();

    await safelyDeleteCloudinaryAsset(publicId);

    return res.status(200).json({
      success: true,
      message: "Logo deleted successfully.",
      config,
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/admin/logo-separator/separator
// Uploads a separator or replaces the existing one.
const uploadSeparator = async (req, res, next) => {
  let uploadedAsset;

  try {
    uploadedAsset = await uploadAsset(
      req.file,
      "photo-booth/separators",
      "separator",
    );

    const config = await LogoSeparator.findOne({ boothId: BOOTH_ID });

    if (!config || config.logos.length === 0) {
      await safelyDeleteCloudinaryAsset(uploadedAsset.cloudinaryPublicId);

      return res.status(409).json({
        success: false,
        message: "Upload at least one logo before adding a separator.",
      });
    }

    const previousPublicId = config.separator?.cloudinaryPublicId;

    config.separator = uploadedAsset;
    config.updatedBy = req.admin._id;

    await config.save();

    if (previousPublicId) {
      await safelyDeleteCloudinaryAsset(previousPublicId);
    }

    return res.status(200).json({
      success: true,
      message: previousPublicId
        ? "Separator replaced successfully."
        : "Separator uploaded successfully.",
      config,
    });
  } catch (error) {
    if (uploadedAsset?.cloudinaryPublicId) {
      await safelyDeleteCloudinaryAsset(uploadedAsset.cloudinaryPublicId);
    }
    next(error);
  }
};

// DELETE /api/admin/logo-separator/separator
const deleteSeparator = async (req, res, next) => {
  try {
    const config = await LogoSeparator.findOne({ boothId: BOOTH_ID });

    if (!config || !config.separator) {
      return res.status(404).json({
        success: false,
        message: "No separator is configured.",
      });
    }

    const publicId = config.separator.cloudinaryPublicId;

    config.separator = null;
    config.updatedBy = req.admin._id;

    await config.save();

    await safelyDeleteCloudinaryAsset(publicId);

    return res.status(200).json({
      success: true,
      message: "Separator removed successfully.",
      config,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getLogoSeparator,
  addLogo,
  reorderLogos,
  deleteLogo,
  uploadSeparator,
  deleteSeparator,
};
