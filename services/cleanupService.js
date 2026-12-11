const Photo = require("../models/Photo");
const Session = require("../models/Session");

const { deleteImage } = require("./cloudinaryService");

let cleanupRunning = false;

const cleanupExpiredPhotos = async () => {
  const now = new Date();

  // Find photos whose download links have expired.
  const expiredPhotos = await Photo.find({
    status: "ready",
    downloadExpiresAt: { $lte: now },
  });

  let deletedPhotos = 0;
  let failedPhotos = 0;

  for (const photo of expiredPhotos) {
    try {
      // Delete Cloudinary image first.
      await deleteImage(photo.cloudinaryPublicId);

      // Delete MongoDB record only after Cloudinary deletion succeeds.
      await Photo.deleteOne({
        _id: photo._id,
        downloadExpiresAt: { $lte: new Date() },
      });

      deletedPhotos++;

      console.log(`Expired photo cleaned up: ${photo._id}`);
    } catch (error) {
      failedPhotos++;

      console.error(`Photo cleanup failed (${photo._id}):`, error.message);
    }
  }

  return {
    found: expiredPhotos.length,
    deleted: deletedPhotos,
    failed: failedPhotos,
  };
};

const cleanupExpiredSessions = async () => {
  const now = new Date();

  // Expire abandoned sessions that have passed their expiry.
  await Session.updateMany(
    {
      status: "active",
      expiresAt: { $lte: now },
    },
    {
      $set: {
        status: "expired",
      },
    },
  );

  // Find expired sessions that no longer have photo records.
  const expiredSessions = await Session.find({
    status: { $in: ["expired", "completed", "cancelled"] },
    expiresAt: { $lte: now },
  }).select("_id");

  let deletedSessions = 0;

  for (const session of expiredSessions) {
    try {
      const remainingPhoto = await Photo.exists({
        sessionId: session._id,
      });

      // Never delete a session that still has a photo record.
      if (remainingPhoto) {
        continue;
      }

      const result = await Session.deleteOne({
        _id: session._id,
        expiresAt: { $lte: new Date() },
      });

      if (result.deletedCount > 0) {
        deletedSessions++;
      }
    } catch (error) {
      console.error(`Session cleanup failed (${session._id}):`, error.message);
    }
  }

  return deletedSessions;
};

const runCleanup = async () => {
  if (cleanupRunning) {
    console.log("Cleanup already running. Skipping this cycle.");
    return;
  }

  cleanupRunning = true;

  console.log("Starting scheduled media cleanup...");

  try {
    const photoResults = await cleanupExpiredPhotos();

    const deletedSessions = await cleanupExpiredSessions();

    console.log("Cleanup completed:", {
      photosFound: photoResults.found,
      photosDeleted: photoResults.deleted,
      photoDeletionFailures: photoResults.failed,
      sessionsDeleted: deletedSessions,
    });
  } catch (error) {
    console.error("Cleanup process failed:", error);
  } finally {
    cleanupRunning = false;
  }
};

const startCleanupScheduler = () => {
  const ONE_HOUR = 60 * 60 * 1000;

  console.log("Media cleanup scheduler started.");
  console.log("Cleanup interval: every 60 minutes.");

  // Run once when the backend starts.
  runCleanup();

  // Run again every hour.
  const interval = setInterval(() => {
    runCleanup();
  }, ONE_HOUR);

  // Do not keep Node.js alive solely because of this timer.
  interval.unref();

  return interval;
};

module.exports = {
  runCleanup,
  startCleanupScheduler,
};
