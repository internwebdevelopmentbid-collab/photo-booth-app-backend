require("dotenv").config();

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");

const connectDB = require("./configs/db");

const app = express();

const PORT = process.env.PORT || 5000;

const adminRoutes = require("./routes/adminRoutes");
const frameRoutes = require("./routes/frameRoutes");
const boothRoutes = require("./routes/boothRoutes");
const sessionRoutes = require("./routes/sessionRoutes");
const logoSeparatorRoutes = require("./routes/logoSeparatorRoutes");
const photoRoutes = require("./routes/photoRoutes");
const { startCleanupScheduler } = require("./services/cleanupService");

// ------------------------------
// CORS CONFIGURATION
// ------------------------------

const allowedOrigins = (process.env.FRONTEND_URL || "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim());

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests without an Origin header, such as
      // health checks and server-to-server requests.
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
  }),
);

// ------------------------------
// SECURITY MIDDLEWARE
// ------------------------------

app.use(helmet());

// ------------------------------
// BODY PARSING
// ------------------------------

app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true, limit: "2mb" }));

// ------------------------------
// RATE LIMITING
// ------------------------------

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 120,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many requests. Please try again later.",
  },
});

app.use("/api", apiLimiter);

// ------------------------------
// HEALTH CHECK
// ------------------------------

app.get("/api/health", (req, res) => {
  const mongoose = require("mongoose");

  res.status(200).json({
    success: true,
    message: "Photo Booth API is running",
    database:
      mongoose.connection.readyState === 1 ? "connected" : "disconnected",
    timestamp: new Date().toISOString(),
  });
});

// ------------------------------
// ROUTES
// ------------------------------

app.use("/api/admin", adminRoutes);
app.use("/api/admin/frames", frameRoutes);
app.use("/api/admin/booth", boothRoutes);
app.use("/api/sessions", sessionRoutes);
app.use("/api/admin/logo-separator", logoSeparatorRoutes);
app.use("/api/photos", photoRoutes);

// ------------------------------
// 404 HANDLER
// ------------------------------

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

// ------------------------------
// GLOBAL ERROR HANDLER
// ------------------------------

app.use((error, req, res, next) => {
  console.error("Server error:", error);

  if (res.headersSent) {
    return next(error);
  }

  res.status(error.status || 500).json({
    success: false,
    message:
      process.env.NODE_ENV === "production"
        ? "Internal server error"
        : error.message,
  });
});

// ------------------------------
// START SERVER
// ------------------------------

const startServer = async () => {
  try {
    await connectDB();

    // Start automatic Cloudinary and MongoDB cleanup.
    startCleanupScheduler();

    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
};

startServer();
