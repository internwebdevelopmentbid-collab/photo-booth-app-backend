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

const TARGET_RATIO = 5 / 4;
const RATIO_TOLERANCE = 0.005;

// POST /api/photos/sessions/:sessionId
const createPhoto = async (req, res, next) => {
  let uploadedPublicId = null;
  let createdPhotoId = null;
  let sessionCompleted = false;
  let completedSessionId = null;

  try {
    const { sessionId } = req.params;

    if (!/^[a-f\d]{24}$/i.test(sessionId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid session ID.",
      });
    }

    if (!req.file || !req.file.buffer) {
      return res.status(400).json({
        success: false,
        message: "Please provide a captured PNG photo.",
      });
    }

    if (req.file.size > MAX_PHOTO_SIZE_MB * 1024 * 1024) {
      return res.status(413).json({
        success: false,
        message: `Photo must not exceed ${MAX_PHOTO_SIZE_MB} MB.`,
      });
    }

    if (req.file.mimetype !== "image/png") {
      return res.status(400).json({
        success: false,
        message: "Only PNG photos are accepted.",
      });
    }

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

    const frame = session.frameSnapshot;

    if (!frame || !frame.imageUrl || !frame.width || !frame.height) {
      return res.status(409).json({
        success: false,
        message: "The session does not have a valid frame snapshot.",
      });
    }

    if (Math.abs(frame.width / frame.height - TARGET_RATIO) > RATIO_TOLERANCE) {
      return res.status(409).json({
        success: false,
        message: "The active frame must have a 5:4 aspect ratio.",
      });
    }

    const processedPhoto = await createFinalPhoto({
      customerPhotoBuffer: req.file.buffer,
      frameUrl: frame.imageUrl,
      frameWidth: frame.width,
      frameHeight: frame.height,
    });

    const photoPublicId = `photo_${crypto.randomUUID()}`;

    // Upload the PNG buffer without requesting JPEG conversion.
    const cloudinaryResult = await uploadBuffer(processedPhoto.buffer, {
      folder: "photo-booth/final-photos",
      publicId: photoPublicId,
      format: "png",
    });

    uploadedPublicId = cloudinaryResult.public_id;

    const downloadToken = crypto.randomBytes(32).toString("hex");

    const downloadTokenHash = crypto
      .createHash("sha256")
      .update(downloadToken)
      .digest("hex");

    const now = new Date();

    const downloadExpiresAt = new Date(
      now.getTime() + PHOTO_DOWNLOAD_TTL_HOURS * 60 * 60 * 1000,
    );

    const createdPhoto = await Photo.create({
      sessionId: session._id,
      boothId: session.boothId,
      frameId: frame.frameId,
      frameNameSnapshot: frame.name,
      cloudinaryPublicId: cloudinaryResult.public_id,
      imageUrl: cloudinaryResult.secure_url,
      width: processedPhoto.width,
      height: processedPhoto.height,
      format: "png",
      sizeBytes: processedPhoto.sizeBytes,
      status: "ready",
      downloadTokenHash,
      downloadExpiresAt,
      expiresAt: downloadExpiresAt,
      downloadCount: 0,
    });

    createdPhotoId = createdPhoto._id;

    const downloadUrl = createDownloadUrl(createdPhoto._id, downloadToken);
    const qrCode = await generateQRCode(downloadUrl);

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

    sessionCompleted = true;
    completedSessionId = session._id;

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
    if (createdPhotoId) {
      try {
        await Photo.deleteOne({ _id: createdPhotoId });
      } catch (cleanupError) {
        console.error("Photo database cleanup failed:", cleanupError.message);
      }
    }

    if (uploadedPublicId) {
      try {
        await deleteImage(uploadedPublicId);
      } catch (cleanupError) {
        console.error("Cloudinary cleanup failed:", cleanupError.message);
      }
    }

    // Restore the session if photo creation failed after session completion.
    if (sessionCompleted && completedSessionId) {
      try {
        await Session.updateOne(
          { _id: completedSessionId, status: "completed" },
          {
            $set: {
              status: "active",
              completedAt: null,
            },
            $inc: {
              captureCount: -1,
            },
          },
        );
      } catch (cleanupError) {
        console.error("Session rollback failed:", cleanupError.message);
      }
    }

    next(error);
  }
};

module.exports = {
  createPhoto,
};
