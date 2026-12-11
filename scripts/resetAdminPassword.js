require("dotenv").config();

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const readline = require("readline");

const Admin = require("../models/Admin");

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

function ask(question) {
  return new Promise((resolve) => {
    rl.question(question, resolve);
  });
}

async function main() {
  try {
    const email = (await ask("Admin email: ")).trim().toLowerCase();

    const password = await ask("Enter new admin password: ");

    if (password.length < 12) {
      throw new Error("Password must contain at least 12 characters.");
    }

    await mongoose.connect(process.env.MONGO_URI);

    const admin = await Admin.findOne({ email });

    if (!admin) {
      throw new Error("Admin account not found.");
    }

    const passwordHash = await bcrypt.hash(password, 12);

    admin.passwordHash = passwordHash;
    admin.isActive = true;

    await admin.save();

    console.log("Admin password reset successfully.");
    console.log("Bcrypt hash valid:", /^\$2[aby]\$\d{2}\$/.test(passwordHash));
  } catch (error) {
    console.error("Password reset failed:", error.message);
    process.exitCode = 1;
  } finally {
    rl.close();
    await mongoose.disconnect();
  }
}

main();
