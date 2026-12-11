const BoothSettings = require("../models/BoothSettings");

const BOOTH_ID = "booth_01";

const getBoothSettings = async (req, res, next) => {
  try {
    const settings = await BoothSettings.findOne({
      boothId: BOOTH_ID,
    }).populate("activeFrameId", "name imageUrl width height format status");

    if (!settings) {
      return res.status(404).json({
        success: false,
        message: "Booth settings have not been configured yet.",
      });
    }

    return res.status(200).json({
      success: true,
      settings,
    });
  } catch (error) {
    next(error);
  }
};

const updateBoothSettings = async (req, res, next) => {
  try {
    const { boothName, isEnabled } = req.body;

    if (boothName === undefined && isEnabled === undefined) {
      return res.status(400).json({
        success: false,
        message: "Provide boothName or isEnabled to update.",
      });
    }

    if (
      boothName !== undefined &&
      (typeof boothName !== "string" || !boothName.trim())
    ) {
      return res.status(400).json({
        success: false,
        message: "boothName must be a non-empty string.",
      });
    }

    if (isEnabled !== undefined && typeof isEnabled !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "isEnabled must be a boolean.",
      });
    }

    const update = {
      updatedBy: req.admin._id,
    };

    if (boothName !== undefined) update.boothName = boothName.trim();
    if (isEnabled !== undefined) update.isEnabled = isEnabled;

    const settings = await BoothSettings.findOneAndUpdate(
      { boothId: BOOTH_ID },
      {
        $set: update,
        $setOnInsert: { boothId: BOOTH_ID },
      },
      {
        new: true,
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true,
      },
    ).populate("activeFrameId", "name imageUrl width height format status");

    return res.status(200).json({
      success: true,
      message: "Booth settings updated.",
      settings,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getBoothSettings,
  updateBoothSettings,
};
