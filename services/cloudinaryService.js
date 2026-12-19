const cloudinary = require("cloudinary").v2;
const { Readable } = require("stream");

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const validateCloudinaryConfig = () => {
  const required = [
    "CLOUDINARY_CLOUD_NAME",
    "CLOUDINARY_API_KEY",
    "CLOUDINARY_API_SECRET",
  ];

  const missing = required.filter((key) => !process.env[key]);

  if (missing.length) {
    throw new Error(`Missing Cloudinary configuration: ${missing.join(", ")}`);
  }
};

const uploadBuffer = (buffer, options = {}) => {
  validateCloudinaryConfig();

  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return Promise.reject(
      new Error("A valid non-empty image buffer is required."),
    );
  }

  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: options.folder || "photo-booth/frames",
        public_id: options.publicId,
        resource_type: "image",
        overwrite: false,
        type: "upload",
        format: options.format,
        // Do not request automatic format or quality transformations.
      },
      (error, result) => {
        if (error) {
          return reject(error);
        }

        resolve(result);
      },
    );

    Readable.from([buffer]).pipe(uploadStream);
  });
};

const deleteImage = async (publicId) => {
  validateCloudinaryConfig();

  const result = await cloudinary.uploader.destroy(publicId, {
    resource_type: "image",
    type: "upload",
    invalidate: true,
  });

  if (result.result !== "ok" && result.result !== "not found") {
    throw new Error(`Cloudinary deletion failed: ${result.result}`);
  }

  return result;
};

module.exports = {
  cloudinary,
  validateCloudinaryConfig,
  uploadBuffer,
  deleteImage,
};
