const express = require("express");
const rateLimit = require("express-rate-limit");

const {
  loginAdmin,
  getCurrentAdmin,
} = require("../controllers/adminController");

const adminAuth = require("../middlewares/adminAuth");

const router = express.Router();

// Limit repeated login attempts.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many login attempts. Try again later.",
  },
});

// Public authentication route
router.post("/login", loginLimiter, loginAdmin);

// Protected route
router.get("/me", adminAuth, getCurrentAdmin);

module.exports = router;
