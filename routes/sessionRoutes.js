const express = require("express");
const rateLimit = require("express-rate-limit");

const {
  createSession,
  getSession,
} = require("../controllers/sessionController");

const router = express.Router();

const sessionCreationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many session requests. Please try again later.",
  },
});

router.post("/", sessionCreationLimiter, createSession);
router.get("/:sessionId", getSession);

module.exports = router;
