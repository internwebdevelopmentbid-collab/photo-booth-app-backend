const crypto = require("crypto");
const Photo = require("../models/Photo");

const downloadPhoto = async (req, res, next) => {
  try {
    const { photoId } = req.params;
    const { token } = req.query;

    // 1. Validate photo ID.
    if (!/^[a-f\d]{24}$/i.test(photoId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid photo ID.",
      });
    }

    // 2. Validate download token.
    if (typeof token !== "string" || !/^[a-f\d]{64}$/i.test(token)) {
      return res.status(401).json({
        success: false,
        message: "Invalid or missing download token.",
      });
    }

    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

    // 3. Find photo.
    const photo = await Photo.findById(photoId).select("+downloadTokenHash");

    if (!photo || photo.status !== "ready") {
      return res.status(404).json({
        success: false,
        message: "Photo not found or unavailable.",
      });
    }

    // 4. Verify token.
    if (
      !photo.downloadTokenHash ||
      !crypto.timingSafeEqual(
        Buffer.from(tokenHash, "hex"),
        Buffer.from(photo.downloadTokenHash, "hex"),
      )
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid download token.",
      });
    }

    // 5. Verify expiry.
    const now = new Date();

    if (!photo.downloadExpiresAt || photo.downloadExpiresAt <= now) {
      return res.status(410).json({
        success: false,
        message: "This photo download link has expired.",
      });
    }

    // 6. Validate Cloudinary URL.
    let imageUrl;

    try {
      imageUrl = new URL(photo.imageUrl);
    } catch {
      return res.status(500).json({
        success: false,
        message: "Photo storage URL is invalid.",
      });
    }

    if (
      imageUrl.protocol !== "https:" ||
      imageUrl.hostname !== "res.cloudinary.com"
    ) {
      return res.status(500).json({
        success: false,
        message: "Photo storage URL is invalid.",
      });
    }

    // 7. Fetch image from Cloudinary.
    const imageResponse = await fetch(imageUrl.toString());

    if (!imageResponse.ok) {
      throw new Error("Unable to retrieve the photo from storage.");
    }

    const imageBuffer = Buffer.from(await imageResponse.arrayBuffer());

    // 8. Recheck validity and atomically record download.
    const updatedPhoto = await Photo.findOneAndUpdate(
      {
        _id: photo._id,
        status: "ready",
        downloadTokenHash: tokenHash,
        downloadExpiresAt: { $gt: new Date() },
      },
      {
        $inc: {
          downloadCount: 1,
        },
        $set: {
          lastDownloadedAt: new Date(),
        },
      },
      {
        new: true,
      },
    );

    if (!updatedPhoto) {
      return res.status(410).json({
        success: false,
        message: "This photo download link is no longer available.",
      });
    }

    // 9. Force browser download.
    res.setHeader("Content-Type", "image/jpeg");

    res.setHeader(
      "Content-Disposition",
      `attachment; filename="photo-booth-${photo._id}.jpg"`,
    );

    res.setHeader("Content-Length", imageBuffer.length);

    res.setHeader("Cache-Control", "private, no-store");

    return res.status(200).send(imageBuffer);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  downloadPhoto,
};
