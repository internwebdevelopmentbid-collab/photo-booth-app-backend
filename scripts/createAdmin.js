require("dotenv").config();

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const Admin = require("../models/Admin");

const createAdmin = async () => {
  try {
    const {
      MONGO_URI,
      INITIAL_ADMIN_NAME,
      INITIAL_ADMIN_EMAIL,
      INITIAL_ADMIN_PASSWORD,
    } = process.env;

    if (
      !MONGO_URI ||
      !INITIAL_ADMIN_NAME ||
      !INITIAL_ADMIN_EMAIL ||
      !INITIAL_ADMIN_PASSWORD
    ) {
      throw new Error("Missing initial admin configuration in .env");
    }

    if (INITIAL_ADMIN_PASSWORD.length < 12) {
      throw new Error("Admin password must contain at least 12 characters");
    }

    await mongoose.connect(MONGO_URI);

    const email = INITIAL_ADMIN_EMAIL.trim().toLowerCase();

    const existingAdmin = await Admin.findOne({ email });

    if (existingAdmin) {
      console.log("An admin with this email already exists.");
      return;
    }

    const passwordHash = await bcrypt.hash(INITIAL_ADMIN_PASSWORD, 12);

    await Admin.create({
      name: INITIAL_ADMIN_NAME.trim(),
      email,
      passwordHash,
      role: "superadmin",
      isActive: true,
    });
    console.log("INITIAL ADMIN CREATED");
  } catch (error) {
    console.error("Admin creation failed:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

createAdmin();
