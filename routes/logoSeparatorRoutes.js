const express = require("express");
const multer = require("multer");

const adminAuth = require("../middlewares/adminAuth");

const {
  getLogoSeparator,
  addLogo,
  reorderLogos,
  deleteLogo,
  uploadSeparator,
  deleteSeparator,
} = require("../controllers/logoSeparatorController");

const router = express.Router();

const MAX_FILE_SIZE_MB = Number(process.env.MAX_LOGO_SIZE_MB || 5);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_MB * 1024 * 1024,
    files: 1,
    fields: 5,
    parts: 6,
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = ["image/png", "image/webp"];

    if (!allowedTypes.includes(file.mimetype)) {
      return cb(new Error("Only PNG and WebP image files are allowed."));
    }

    cb(null, true);
  },
});

router.get("/", getLogoSeparator);

router.use(adminAuth);

router.post("/logos", upload.single("logo"), addLogo);
router.patch("/logos/order", reorderLogos);
router.delete("/logos/:logoId", deleteLogo);

router.post("/separator", upload.single("separator"), uploadSeparator);
router.delete("/separator", deleteSeparator);

// Handle upload errors locally.
router.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    const statusCode = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;

    return res.status(statusCode).json({
      success: false,
      message:
        error.code === "LIMIT_FILE_SIZE"
          ? `File exceeds the ${MAX_FILE_SIZE_MB} MB limit.`
          : error.message,
    });
  }

  if (error.message === "Only PNG and WebP image files are allowed.") {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }

  next(error);
});

module.exports = router;
