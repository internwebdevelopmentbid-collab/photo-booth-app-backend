const crypto = require("crypto");
const Photo = require("../models/Photo");

const downloadPhoto = async (req, res, next) => {
  try {
    const { photoId } = req.params;
    const { token } = req.query;

    if (!/^[a-f\d]{24}$/i.test(photoId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid photo ID.",
      });
    }

    if (typeof token !== "string" || !/^[a-f\d]{64}$/i.test(token)) {
      return res.status(401).json({
        success: false,
        message: "Invalid or missing download token.",
      });
    }

    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

    const photo = await Photo.findById(photoId).select("+downloadTokenHash");

    if (!photo || photo.status !== "ready") {
      return res.status(404).json({
        success: false,
        message: "Photo not found or unavailable.",
      });
    }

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

    const now = new Date();

    if (!photo.downloadExpiresAt || photo.downloadExpiresAt <= now) {
      return res.status(410).json({
        success: false,
        message: "This photo download link has expired.",
      });
    }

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

    const imageResponse = await fetch(imageUrl.toString(), {
      signal: AbortSignal.timeout(30000),
    });

    if (!imageResponse.ok) {
      throw new Error("Unable to retrieve the photo from storage.");
    }

    const imageBuffer = Buffer.from(await imageResponse.arrayBuffer());

    const isPng = photo.format === "png";
    const mimeType = isPng ? "image/png" : "image/jpeg";
    const extension = isPng ? "png" : "jpg";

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

    res.setHeader("Content-Type", mimeType);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="photo-booth-${photo._id}.${extension}"`,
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
