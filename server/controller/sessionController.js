import mongoose from "mongoose";
import Booking from "../models/Booking.js";
import Session from "../models/Session.js";

const allowedDurations = [30, 45, 60];
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

const validateSession = (values) => {
  const { title, domain, description, duration, price, availableDate, availableTime } = values;
  if (
    !title?.trim() ||
    !domain?.trim() ||
    !description?.trim() ||
    !allowedDurations.includes(Number(duration)) ||
    price === "" ||
    !Number.isFinite(Number(price)) ||
    Number(price) < 0 ||
    !datePattern.test(availableDate || "") ||
    !timePattern.test(availableTime || "")
  ) {
    return "Complete all required fields with a valid duration, price, date, and time.";
  }
  const parsedDate = new Date(`${availableDate}T00:00:00.000Z`);
  if (
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== availableDate
  ) {
    return "Enter a valid available date.";
  }
  if (availableDate < new Date().toISOString().slice(0, 10)) {
    return "The available date cannot be in the past.";
  }
  if (
    values.meetingLink &&
    !/^https?:\/\/\S+$/i.test(values.meetingLink.trim())
  ) {
    return "Meeting link must be a valid HTTP or HTTPS URL.";
  }
  if (
    values.maxStudents !== undefined &&
    values.maxStudents !== null &&
    values.maxStudents !== "" &&
    (!Number.isInteger(Number(values.maxStudents)) || Number(values.maxStudents) < 1)
  ) {
    return "Maximum students must be a positive whole number.";
  }
  if (
    values.topics !== undefined &&
    (!Array.isArray(values.topics) ||
      values.topics.some((topic) => typeof topic !== "string" || topic.length > 100))
  ) {
    return "Topics must be a list of up to 100-character items.";
  }
  if (
    values.status !== undefined &&
    !["Published", "Unpublished"].includes(values.status)
  ) {
    return "Status must be Published or Unpublished.";
  }
  return null;
};

const sessionFields = [
  "title",
  "domain",
  "description",
  "topics",
  "duration",
  "price",
  "availableDate",
  "availableTime",
  "meetingLink",
  "maxStudents",
];

const sessionInput = (body) => {
  const input = {};
  for (const field of sessionFields) {
    if (field in body) input[field] = body[field];
  }
  if ("duration" in input) input.duration = Number(input.duration);
  if ("price" in input) input.price = Number(input.price);
  if ("maxStudents" in input) {
    input.maxStudents = input.maxStudents === "" || input.maxStudents === null
      ? null
      : Number(input.maxStudents);
  }
  return input;
};

const populateAlumni = {
  path: "alumniId",
  select: "name role profilePhoto company jobTitle headline",
};

export const createSession = async (req, res) => {
  try {
    const body = req.body || {};
    const input = sessionInput(body);
    if (body.status !== undefined) input.status = body.status;
    const validationError = validateSession(input);
    if (validationError) return res.status(400).json({ success: false, message: validationError });

    const session = await Session.create({
      ...input,
      alumniId: req.user.id,
      status: body.status === "Unpublished" ? "Unpublished" : "Published",
    });
    await session.populate(populateAlumni);
    return res.status(201).json({ success: true, data: session });
  } catch (error) {
    console.error("Create session error:", error);
    return res.status(500).json({ success: false, message: "Unable to create the session." });
  }
};

export const getAllSessions = async (req, res) => {
  try {
    const sessions = await Session.find({
      status: "Published",
      availableDate: { $gte: new Date().toISOString().slice(0, 10) },
    })
      .populate(populateAlumni)
      .sort({ availableDate: 1, availableTime: 1, createdAt: -1 })
      .lean();
    return res.json({ success: true, data: sessions });
  } catch (error) {
    console.error("Get sessions error:", error);
    return res.status(500).json({ success: false, message: "Unable to load sessions." });
  }
};

export const getMySessions = async (req, res) => {
  try {
    const sessions = await Session.find({ alumniId: req.user.id })
      .sort({ createdAt: -1 })
      .lean();
    const counts = await Booking.aggregate([
      { $match: { alumniId: new mongoose.Types.ObjectId(req.user.id) } },
      { $group: { _id: "$sessionId", total: { $sum: 1 } } },
    ]);
    const countBySession = new Map(counts.map(({ _id, total }) => [String(_id), total]));
    return res.json({
      success: true,
      data: sessions.map((session) => ({
        ...session,
        bookingCount: countBySession.get(String(session._id)) || 0,
      })),
    });
  } catch (error) {
    console.error("Get alumni sessions error:", error);
    return res.status(500).json({ success: false, message: "Unable to load your sessions." });
  }
};

export const getSessionById = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid session ID." });
    }
    const session = await Session.findById(req.params.id).populate(populateAlumni);
    if (!session) return res.status(404).json({ success: false, message: "Session not found." });
    if (session.status !== "Published" && String(session.alumniId?._id) !== req.user.id) {
      return res.status(404).json({ success: false, message: "Session not found." });
    }
    return res.json({ success: true, data: session });
  } catch (error) {
    console.error("Get session error:", error);
    return res.status(500).json({ success: false, message: "Unable to load the session." });
  }
};

export const updateSession = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid session ID." });
    }
    const session = await Session.findOne({ _id: req.params.id, alumniId: req.user.id });
    if (!session) return res.status(404).json({ success: false, message: "Session not found." });

    const input = sessionInput(req.body || {});
    if (req.body?.status !== undefined) input.status = req.body.status;
    const nextValues = { ...session.toObject(), ...input };
    const validationError = validateSession(nextValues);
    if (validationError) return res.status(400).json({ success: false, message: validationError });

    const scheduleChanged =
      input.availableDate !== undefined && input.availableDate !== session.availableDate ||
      input.availableTime !== undefined && input.availableTime !== session.availableTime;
    const activeBookings = await Booking.countDocuments({
      sessionId: session._id,
      bookingStatus: { $in: ["Pending", "Confirmed"] },
    });
    if (activeBookings && scheduleChanged) {
      return res.status(409).json({
        success: false,
        message: "The date or time cannot change while this session has active bookings.",
      });
    }
    if (activeBookings && input.maxStudents !== undefined && input.maxStudents !== null) {
      const activeCount = await Booking.countDocuments({
        sessionId: session._id,
        bookingStatus: { $in: ["Pending", "Confirmed"] },
      });
      if (input.maxStudents < activeCount) {
        return res.status(409).json({
          success: false,
          message: "Maximum students cannot be lower than the number of active bookings.",
        });
      }
    }

    Object.assign(session, input);
    await session.save();
    await session.populate(populateAlumni);
    return res.json({ success: true, data: session });
  } catch (error) {
    console.error("Update session error:", error);
    return res.status(500).json({ success: false, message: "Unable to update the session." });
  }
};

export const deleteSession = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid session ID." });
    }
    const session = await Session.findOne({ _id: req.params.id, alumniId: req.user.id });
    if (!session) return res.status(404).json({ success: false, message: "Session not found." });
    const hasBookings = await Booking.exists({ sessionId: session._id });
    if (hasBookings) {
      return res.status(409).json({
        success: false,
        message: "Sessions with booking history cannot be deleted. Unpublish this session instead.",
      });
    }
    await session.deleteOne();
    return res.json({ success: true, message: "Session deleted." });
  } catch (error) {
    console.error("Delete session error:", error);
    return res.status(500).json({ success: false, message: "Unable to delete the session." });
  }
};

export const updateSessionStatus = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid session ID." });
    }
    const { status } = req.body || {};
    if (!["Published", "Unpublished"].includes(status)) {
      return res.status(400).json({ success: false, message: "Status must be Published or Unpublished." });
    }
    const session = await Session.findOneAndUpdate(
      { _id: req.params.id, alumniId: req.user.id },
      { status },
      { new: true, runValidators: true }
    ).populate(populateAlumni);
    if (!session) return res.status(404).json({ success: false, message: "Session not found." });
    return res.json({ success: true, data: session });
  } catch (error) {
    console.error("Update session status error:", error);
    return res.status(500).json({ success: false, message: "Unable to update session status." });
  }
};
