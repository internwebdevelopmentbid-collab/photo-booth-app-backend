const sharp = require("sharp");

const MAX_OVERLAY_SIZE = 15 * 1024 * 1024;

const downloadCloudinaryImage = async (imageUrl) => {
  const url = new URL(imageUrl);

  // Only retrieve assets from Cloudinary's delivery domain.
  if (
    url.protocol !== "https:" ||
    !(
      url.hostname === "res.cloudinary.com" ||
      url.hostname.endsWith(".res.cloudinary.com")
    )
  ) {
    throw new Error("Invalid Cloudinary image URL.");
  }

  const response = await fetch(url, {
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    throw new Error("Unable to retrieve an overlay image.");
  }

  const contentLength = Number(response.headers.get("content-length"));

  if (contentLength && contentLength > MAX_OVERLAY_SIZE) {
    throw new Error("Overlay image exceeds the allowed size.");
  }

  const arrayBuffer = await response.arrayBuffer();

  if (arrayBuffer.byteLength > MAX_OVERLAY_SIZE) {
    throw new Error("Overlay image exceeds the allowed size.");
  }

  return Buffer.from(arrayBuffer);
};

const validateOverlayDimensions = async (buffer, width, height) => {
  const metadata = await sharp(buffer).metadata();

  if (
    !metadata.width ||
    !metadata.height ||
    metadata.width > 8000 ||
    metadata.height > 8000
  ) {
    throw new Error("Invalid overlay image dimensions.");
  }

  return sharp(buffer)
    .rotate()
    .resize(width, height, {
      fit: "fill",
    })
    .png()
    .toBuffer();
};

const createFinalPhoto = async ({
  customerPhotoBuffer,
  frameUrl,
  frameWidth,
  frameHeight,
  separatorUrl,
}) => {
  if (!Buffer.isBuffer(customerPhotoBuffer) || !customerPhotoBuffer.length) {
    throw new Error("Customer photo is missing.");
  }

  if (
    !Number.isInteger(frameWidth) ||
    !Number.isInteger(frameHeight) ||
    frameWidth < 1 ||
    frameHeight < 1 ||
    frameWidth > 8000 ||
    frameHeight > 8000
  ) {
    throw new Error("Invalid frame dimensions.");
  }

  const photoMetadata = await sharp(customerPhotoBuffer).metadata();

  if (!["jpeg", "jpg", "png", "webp"].includes(photoMetadata.format)) {
    throw new Error("Unsupported customer photo format.");
  }

  const frameBuffer = await downloadCloudinaryImage(frameUrl);

  const frameOverlay = await validateOverlayDimensions(
    frameBuffer,
    frameWidth,
    frameHeight,
  );

  const compositeLayers = [];

  // Separator is placed above the customer photo.
  if (separatorUrl) {
    const separatorBuffer = await downloadCloudinaryImage(separatorUrl);

    const separatorOverlay = await validateOverlayDimensions(
      separatorBuffer,
      frameWidth,
      frameHeight,
    );

    compositeLayers.push({
      input: separatorOverlay,
      blend: "over",
    });
  }

  // Frame is placed last, so its borders remain visible.
  compositeLayers.push({
    input: frameOverlay,
    blend: "over",
  });

  const finalBuffer = await sharp(customerPhotoBuffer, {
    limitInputPixels: 40000000,
  })
    .rotate()
    .resize(frameWidth, frameHeight, {
      fit: "cover",
      position: "centre",
    })
    .composite(compositeLayers)
    .jpeg({
      quality: 90,
      mozjpeg: true,
    })
    .toBuffer();

  const finalMetadata = await sharp(finalBuffer).metadata();

  return {
    buffer: finalBuffer,
    width: finalMetadata.width,
    height: finalMetadata.height,
    format: "jpg",
    sizeBytes: finalBuffer.length,
  };
};

module.exports = {
  createFinalPhoto,
};
