const express = require("express");
const router = express.Router();

const adminAuth = require("../middlewares/adminAuth");
const {
  getBoothSettings,
  updateBoothSettings,
} = require("../controllers/boothController");

router.use(adminAuth);

router.get("/", getBoothSettings);
router.patch("/", updateBoothSettings);

module.exports = router;
