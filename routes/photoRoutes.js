const express = require("express");
const multer = require("multer");
const rateLimit = require("express-rate-limit");

const { createPhoto } = require("../controllers/photoController");

const { downloadPhoto } = require("../controllers/downloadController");

const router = express.Router();

const MAX_PHOTO_SIZE_MB = Number(process.env.MAX_PHOTO_SIZE_MB || 12);

const upload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: MAX_PHOTO_SIZE_MB * 1024 * 1024,
    files: 1,
    fields: 2,
    parts: 3,
  },

  fileFilter: (req, file, cb) => {
    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

    if (!allowedTypes.includes(file.mimetype)) {
      return cb(new Error("Only JPEG, PNG, and WebP photos are allowed."));
    }

    cb(null, true);
  },
});

const photoCreationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,

  message: {
    success: false,
    message: "Too many photo upload attempts. Please try again later.",
  },
});

const photoDownloadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,

  message: {
    success: false,
    message: "Too many download attempts. Please try again later.",
  },
});

// GET /api/photos/:photoId/download?token=...
router.get("/:photoId/download", photoDownloadLimiter, downloadPhoto);

// POST /api/photos/sessions/:sessionId
router.post(
  "/sessions/:sessionId",
  photoCreationLimiter,
  upload.single("photo"),
  createPhoto,
);

// Handle Multer and upload validation errors.
router.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    const statusCode = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;

    return res.status(statusCode).json({
      success: false,
      message:
        error.code === "LIMIT_FILE_SIZE"
          ? `Photo exceeds the ${MAX_PHOTO_SIZE_MB} MB limit.`
          : error.message,
    });
  }

  if (error.message === "Only JPEG, PNG, and WebP photos are allowed.") {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }

  next(error);
});

module.exports = router;
