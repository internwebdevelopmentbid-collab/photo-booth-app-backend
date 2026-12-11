const express = require("express");
const multer = require("multer");

const adminAuth = require("../middlewares/adminAuth");

const {
  uploadFrame,
  getAllFrames,
  getActiveFrame,
  activateFrame,
  archiveFrame,
} = require("../controllers/frameController");

const router = express.Router();

const MAX_FRAME_SIZE =
  Number(process.env.MAX_FRAME_SIZE_MB || 10) * 1024 * 1024;

// Store uploads temporarily in memory.
// Files are sent to Cloudinary, not saved permanently on disk.
const upload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: MAX_FRAME_SIZE,
    files: 1,
  },

  fileFilter: (req, file, callback) => {
    const allowedTypes = ["image/png", "image/webp"];

    if (!allowedTypes.includes(file.mimetype)) {
      return callback(new Error("Only PNG and WebP files are allowed"));
    }

    callback(null, true);
  },
});
// GET active frame
router.get("/active", getActiveFrame);

// All frame management endpoints require admin authentication.
router.use(adminAuth);

// GET all frames
router.get("/", getAllFrames);

// Upload frame
router.post("/", upload.single("frame"), uploadFrame);

// Activate frame
router.patch("/:id/activate", activateFrame);

// Archive frame
router.delete("/:id", archiveFrame);

// Handle Multer errors locally.
router.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;

    return res.status(status).json({
      success: false,
      message:
        error.code === "LIMIT_FILE_SIZE"
          ? "Frame file exceeds the allowed size"
          : error.message,
    });
  }

  if (error.message === "Only PNG and WebP files are allowed") {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }

  next(error);
});

module.exports = router;
