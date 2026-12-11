const QRCode = require("qrcode");

const createDownloadUrl = (photoId, token) => {
  const baseUrl = process.env.PUBLIC_API_URL;

  if (!baseUrl) {
    throw new Error("PUBLIC_API_URL is missing from .env");
  }

  const url = new URL(`/api/photos/${photoId}/download`, baseUrl);

  url.searchParams.set("token", token);

  return url.toString();
};

const generateQRCode = async (downloadUrl) => {
  return QRCode.toDataURL(downloadUrl, {
    errorCorrectionLevel: "H",
    type: "image/png",
    width: 400,
    margin: 2,
  });
};

module.exports = {
  createDownloadUrl,
  generateQRCode,
};
