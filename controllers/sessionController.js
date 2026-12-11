const mongoose = require("mongoose");

const Session = require("../models/Session");
const BoothSettings = require("../models/BoothSettings");
const Frame = require("../models/Frame");

const BOOTH_ID = "booth_01";

const getSessionDurationMinutes = () => {
  const configured = Number(process.env.SESSION_TTL_MINUTES || 30);

  if (!Number.isFinite(configured) || configured < 1) {
    return 30;
  }

  return Math.min(configured, 240);
};

const createSession = async (req, res, next) => {
  try {
    const settings = await BoothSettings.findOne({
      boothId: BOOTH_ID,
    }).populate("activeFrameId");

    if (!settings || !settings.isEnabled) {
      return res.status(503).json({
        success: false,
        message: "This photo booth is currently unavailable.",
      });
    }

    const frame = settings.activeFrameId;

    if (!frame || frame.status !== "active") {
      return res.status(503).json({
        success: false,
        message: "No active frame is configured for this booth.",
      });
    }

    const now = new Date();
    const expiresAt = new Date(
      now.getTime() + getSessionDurationMinutes() * 60 * 1000,
    );

    const session = await Session.create({
      boothId: BOOTH_ID,
      frameSnapshot: {
        frameId: frame._id,
        name: frame.name,
        cloudinaryPublicId: frame.cloudinaryPublicId,
        imageUrl: frame.imageUrl,
        width: frame.width,
        height: frame.height,
      },
      status: "active",
      captureCount: 0,
      startedAt: now,
      lastActivityAt: now,
      expiresAt,
    });

    return res.status(201).json({
      success: true,
      message: "Photo session created.",
      session: {
        id: session._id,
        boothId: session.boothId,
        status: session.status,
        frame: session.frameSnapshot,
        startedAt: session.startedAt,
        expiresAt: session.expiresAt,
      },
    });
  } catch (error) {
    next(error);
  }
};

const getSession = async (req, res, next) => {
  try {
    const { sessionId } = req.params;

    if (!mongoose.isValidObjectId(sessionId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid session ID.",
      });
    }

    const session = await Session.findById(sessionId);

    if (!session) {
      return res.status(404).json({
        success: false,
        message: "Session not found.",
      });
    }

    if (session.status !== "active") {
      return res.status(410).json({
        success: false,
        message: `This session is ${session.status}.`,
      });
    }

    if (session.expiresAt && session.expiresAt <= new Date()) {
      session.status = "expired";
      await session.save();

      return res.status(410).json({
        success: false,
        message: "This session has expired. Please start a new session.",
      });
    }

    session.lastActivityAt = new Date();
    await session.save();

    return res.status(200).json({
      success: true,
      session: {
        id: session._id,
        boothId: session.boothId,
        status: session.status,
        frame: session.frameSnapshot,
        captureCount: session.captureCount,
        startedAt: session.startedAt,
        expiresAt: session.expiresAt,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createSession,
  getSession,
};
