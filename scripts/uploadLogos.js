const fs = require("fs");
const path = require("path");
const readline = require("readline");
const dotenv = require("dotenv");

dotenv.config({ path: path.join(__dirname, "../.env") });

const API_URL = process.env.PUBLIC_API_URL || "http://localhost:3001";
const LOGO_FOLDER = path.join(__dirname, "../assets/logos");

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
    const email = await ask("Admin email: ");
    const password = await ask("Admin password: ");

    const loginResponse = await fetch(`${API_URL}/api/admin/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });

    const loginData = await loginResponse.json();

    if (!loginResponse.ok || !loginData.token) {
      throw new Error(loginData.message || "Admin login failed");
    }

    const token = loginData.token;

    if (!fs.existsSync(LOGO_FOLDER)) {
      throw new Error(`Logo folder not found: ${LOGO_FOLDER}`);
    }

    const files = fs
      .readdirSync(LOGO_FOLDER)
      .filter((file) => /\.(png|webp)$/i.test(file))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

    if (files.length === 0) {
      throw new Error("No PNG or WebP logos found in the folder.");
    }

    console.log(`\nFound ${files.length} logo(s).\n`);

    for (const file of files) {
      const filePath = path.join(LOGO_FOLDER, file);
      const form = new FormData();

      const buffer = fs.readFileSync(filePath);
      const mimeType = file.toLowerCase().endsWith(".webp")
        ? "image/webp"
        : "image/png";

      form.append("logo", new Blob([buffer], { type: mimeType }), file);

      const response = await fetch(
        `${API_URL}/api/admin/logo-separator/logos`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
          },
          body: form,
        },
      );

      const result = await response.json();

      if (!response.ok) {
        console.error(`FAILED: ${file} — ${result.message}`);
        continue;
      }

      console.log(`UPLOADED: ${file}`);
    }

    console.log("\nLogo upload process completed.");
  } catch (error) {
    console.error("\nError:", error.message);
  } finally {
    rl.close();
  }
}

main();
