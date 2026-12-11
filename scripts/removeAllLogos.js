const readline = require("readline");

const API_URL = "http://localhost:3001";

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

async function ask(question) {
  return new Promise((resolve) => rl.question(question, resolve));
}

async function main() {
  try {
    const email = await ask("Admin email: ");
    const password = await ask("Admin password: ");

    const login = await fetch(`${API_URL}/api/admin/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });

    const loginData = await login.json();

    if (!login.ok || !loginData.token) {
      throw new Error(loginData.message || "Login failed");
    }

    const confirm = await ask(
      "Permanently delete ALL uploaded logos? Type DELETE: ",
    );

    if (confirm !== "DELETE") {
      console.log("Deletion cancelled.");
      return;
    }

    const response = await fetch(
      `${API_URL}/api/admin/logo-separator/logos/all`,
      {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${loginData.token}`,
        },
      },
    );

    const result = await response.json();

    console.log(result.message);

    if (!response.ok) {
      throw new Error(result.message || "Deletion failed");
    }
  } catch (error) {
    console.error("Error:", error.message);
  } finally {
    rl.close();
  }
}

main();
