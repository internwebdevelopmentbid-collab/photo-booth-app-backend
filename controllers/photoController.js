const crypto = require("crypto");

const Session = require("../models/Session");
const Photo = require("../models/Photo");

const { uploadBuffer, deleteImage } = require("../services/cloudinaryService");

const { createFinalPhoto } = require("../services/imageService");

const { createDownloadUrl, generateQRCode } = require("../services/qrService");

const MAX_PHOTO_SIZE_MB = Number(process.env.MAX_PHOTO_SIZE_MB || 12);

const PHOTO_DOWNLOAD_TTL_HOURS = Number(
  process.env.PHOTO_DOWNLOAD_TTL_HOURS || 24,
);

// POST /api/photos/sessions/:sessionId
const createPhoto = async (req, res, next) => {
  let uploadedPublicId = null;
  let createdPhotoId = null;

  try {
    const { sessionId } = req.params;

    // 1. Validate session ID.
    if (!/^[a-f\d]{24}$/i.test(sessionId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid session ID.",
      });
    }

    // 2. Validate uploaded image.
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({
        success: false,
        message: "Please provide a captured photo.",
      });
    }

    if (req.file.size > MAX_PHOTO_SIZE_MB * 1024 * 1024) {
      return res.status(413).json({
        success: false,
        message: `Photo must not exceed ${MAX_PHOTO_SIZE_MB} MB.`,
      });
    }

    // 3. Find and validate customer session.
    const session = await Session.findById(sessionId);

    if (!session) {
      return res.status(404).json({
        success: false,
        message: "Photo session not found.",
      });
    }

    if (session.status !== "active") {
      return res.status(410).json({
        success: false,
        message: "This photo session is no longer active.",
      });
    }

    if (session.expiresAt && session.expiresAt <= new Date()) {
      session.status = "expired";
      await session.save();

      return res.status(410).json({
        success: false,
        message: "Photo session has expired. Please start again.",
      });
    }

    // 4. Retrieve the frame snapshot saved in the session.
    const frame = session.frameSnapshot;

    if (!frame || !frame.imageUrl || !frame.width || !frame.height) {
      return res.status(409).json({
        success: false,
        message: "The session does not have a valid frame snapshot.",
      });
    }

    // 5. Composite customer photo + selected frame ONLY.
    // Logos and separators are not part of the final photo.
    const processedPhoto = await createFinalPhoto({
      customerPhotoBuffer: req.file.buffer,
      frameUrl: frame.imageUrl,
      frameWidth: frame.width,
      frameHeight: frame.height,
    });

    // 6. Upload final JPEG to Cloudinary.
    const photoPublicId = `photo_${crypto.randomUUID()}`;

    const cloudinaryResult = await uploadBuffer(processedPhoto.buffer, {
      folder: "photo-booth/final-photos",
      publicId: photoPublicId,
      format: "jpg",
    });

    uploadedPublicId = cloudinaryResult.public_id;

    // 7. Generate secure download token.
    const downloadToken = crypto.randomBytes(32).toString("hex");

    const downloadTokenHash = crypto
      .createHash("sha256")
      .update(downloadToken)
      .digest("hex");

    const now = new Date();

    const downloadExpiresAt = new Date(
      now.getTime() + PHOTO_DOWNLOAD_TTL_HOURS * 60 * 60 * 1000,
    );

    // 8. Save photo information in MongoDB.
    const createdPhoto = await Photo.create({
      sessionId: session._id,
      boothId: session.boothId,
      frameId: frame.frameId,
      frameNameSnapshot: frame.name,
      cloudinaryPublicId: cloudinaryResult.public_id,
      imageUrl: cloudinaryResult.secure_url,
      width: processedPhoto.width,
      height: processedPhoto.height,
      format: "jpg",
      sizeBytes: processedPhoto.sizeBytes,
      status: "ready",
      downloadTokenHash,
      downloadExpiresAt,
      expiresAt: downloadExpiresAt,
      downloadCount: 0,
    });

    createdPhotoId = createdPhoto._id;

    // 9. Generate QR code and download URL.
    const downloadUrl = createDownloadUrl(createdPhoto._id, downloadToken);

    const qrCode = await generateQRCode(downloadUrl);

    // 10. Complete session only if still active and unexpired.
    const updatedSession = await Session.findOneAndUpdate(
      {
        _id: session._id,
        status: "active",
        expiresAt: { $gt: now },
      },
      {
        $set: {
          status: "completed",
          completedAt: now,
          lastActivityAt: now,
        },
        $inc: {
          captureCount: 1,
        },
      },
      {
        new: true,
      },
    );

    if (!updatedSession) {
      const error = new Error(
        "This session has already been completed or expired.",
      );

      error.statusCode = 409;
      throw error;
    }

    // 11. Return final photo and QR code.
    return res.status(201).json({
      success: true,
      message: "Photo created successfully.",

      photo: {
        id: createdPhoto._id,
        imageUrl: createdPhoto.imageUrl,
        width: createdPhoto.width,
        height: createdPhoto.height,
        format: createdPhoto.format,
        downloadExpiresAt: createdPhoto.downloadExpiresAt,
      },

      qrCode,
      downloadUrl,
    });
  } catch (error) {
    // 12. Cleanup MongoDB photo record if created.
    if (createdPhotoId) {
      try {
        await Photo.deleteOne({
          _id: createdPhotoId,
        });
      } catch (cleanupError) {
        console.error("Photo database cleanup failed:", cleanupError.message);
      }
    }

    // 13. Cleanup Cloudinary image if uploaded.
    if (uploadedPublicId) {
      try {
        await deleteImage(uploadedPublicId);
      } catch (cleanupError) {
        console.error("Cloudinary cleanup failed:", cleanupError.message);
      }
    }

    next(error);
  }
};

module.exports = {
  createPhoto,
};
