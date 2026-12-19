const sharp = require("sharp");

const MAX_OVERLAY_SIZE = 15 * 1024 * 1024;
const TARGET_RATIO = 5 / 4;
const RATIO_TOLERANCE = 0.005;

const downloadCloudinaryImage = async (imageUrl) => {
  const url = new URL(imageUrl);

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

  // This resizing applies only to the frame overlay, never the customer photo.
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

  // Validate the frame's aspect ratio.
  if (Math.abs(frameWidth / frameHeight - TARGET_RATIO) > RATIO_TOLERANCE) {
    throw new Error("The active frame must have a 5:4 landscape aspect ratio.");
  }

  // Read the captured image without resizing it.
  const photoMetadata = await sharp(customerPhotoBuffer).metadata();

  if (
    !photoMetadata.width ||
    !photoMetadata.height ||
    !["png"].includes(photoMetadata.format)
  ) {
    throw new Error("Customer photo must be a valid PNG image.");
  }

  // Reject non-5:4 input instead of cropping or stretching it again.
  if (
    Math.abs(photoMetadata.width / photoMetadata.height - TARGET_RATIO) >
    RATIO_TOLERANCE
  ) {
    throw new Error("Customer photo must have a 5:4 aspect ratio.");
  }

  // Preserve the captured photo's original pixel dimensions.
  const outputWidth = photoMetadata.width;
  const outputHeight = photoMetadata.height;

  const frameBuffer = await downloadCloudinaryImage(frameUrl);

  // Match the frame to the photo dimensions, not the other way around.
  const frameOverlay = await validateOverlayDimensions(
    frameBuffer,
    outputWidth,
    outputHeight,
  );

  // Composite the frame over the original PNG pixels.
  const finalBuffer = await sharp(customerPhotoBuffer, {
    limitInputPixels: 40000000,
  })
    .composite([
      {
        input: frameOverlay,
        blend: "over",
      },
    ])
    .png()
    .toBuffer();

  return {
    buffer: finalBuffer,
    width: outputWidth,
    height: outputHeight,
    format: "png",
    sizeBytes: finalBuffer.length,
  };
};

module.exports = {
  createFinalPhoto,
};
