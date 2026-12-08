import mongoose from "mongoose";
import Booking from "../models/Booking.js";
import Session from "../models/Session.js";

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
const activeStatuses = ["Pending", "Confirmed"];

const populateBooking = [
  { path: "studentId", select: "name email role profilePhoto company jobTitle" },
  { path: "alumniId", select: "name role profilePhoto company jobTitle" },
  {
    path: "sessionId",
    select: "title domain description topics duration price availableDate availableTime meetingLink status",
  },
];

const isValidMeetingLink = (value) =>
  !value || /^https?:\/\/\S+$/i.test(value.trim());

export const createBooking = async (req, res) => {
  try {
    const { sessionId, bookingDate, bookingTime } = req.body || {};
    if (
      !mongoose.isValidObjectId(sessionId) ||
      !datePattern.test(bookingDate || "") ||
      !timePattern.test(bookingTime || "")
    ) {
      return res.status(400).json({ success: false, message: "Choose a valid session date and time." });
    }
    const session = await Session.findOne({ _id: sessionId, status: "Published" });
    if (!session) return res.status(404).json({ success: false, message: "This session is no longer available." });
    if (String(session.alumniId) === req.user.id) {
      return res.status(400).json({ success: false, message: "You cannot book your own session." });
    }
    if (session.availableDate !== bookingDate || session.availableTime !== bookingTime) {
      return res.status(400).json({ success: false, message: "Choose the date and time offered for this session." });
    }
    const slotDateTime = new Date(`${bookingDate}T${bookingTime}:00`);
    if (Number.isNaN(slotDateTime.getTime()) || slotDateTime <= new Date()) {
      return res.status(400).json({ success: false, message: "This session time has already passed." });
    }
    const duplicate = await Booking.exists({
      studentId: req.user.id,
      sessionId: session._id,
      bookingDate,
      bookingTime,
      bookingStatus: { $in: activeStatuses },
    });
    if (duplicate) return res.status(409).json({ success: false, message: "You already have an active booking for this session." });

    const activeCount = await Booking.countDocuments({
      sessionId: session._id,
      bookingDate,
      bookingTime,
      bookingStatus: { $in: activeStatuses },
    });
    if (session.maxStudents && activeCount >= session.maxStudents) {
      return res.status(409).json({ success: false, message: "This session has reached its booking limit." });
    }

    const booking = await Booking.create({
      studentId: req.user.id,
      alumniId: session.alumniId,
      sessionId: session._id,
      bookingDate,
      bookingTime,
      amount: session.price,
      bookingStatus: "Pending",
    });
    await booking.populate(populateBooking);
    return res.status(201).json({
      success: true,
      message: "Booking request sent. The alumni will confirm your session.",
      data: booking,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: "You already booked this session time." });
    }
    console.error("Create booking error:", error);
    return res.status(500).json({ success: false, message: "Unable to create the booking." });
  }
};

export const getMyBookings = async (req, res) => {
  try {
    const bookings = await Booking.find({ studentId: req.user.id })
      .populate(populateBooking)
      .sort({ bookingDate: -1, bookingTime: -1, createdAt: -1 })
      .lean();
    return res.json({ success: true, data: bookings });
  } catch (error) {
    console.error("Get student bookings error:", error);
    return res.status(500).json({ success: false, message: "Unable to load your bookings." });
  }
};

export const getAlumniBookings = async (req, res) => {
  try {
    const bookings = await Booking.find({ alumniId: req.user.id })
      .populate(populateBooking)
      .sort({ bookingDate: 1, bookingTime: 1, createdAt: -1 })
      .lean();
    return res.json({ success: true, data: bookings });
  } catch (error) {
    console.error("Get alumni bookings error:", error);
    return res.status(500).json({ success: false, message: "Unable to load booking requests." });
  }
};

export const updateBookingStatus = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid booking ID." });
    }
    const { bookingStatus, meetingLink } = req.body || {};
    const allowedStatuses = ["Confirmed", "Rejected", "Completed"];
    if (!allowedStatuses.includes(bookingStatus)) {
      return res.status(400).json({ success: false, message: "Choose a valid booking status." });
    }
    if (meetingLink !== undefined && !isValidMeetingLink(meetingLink)) {
      return res.status(400).json({ success: false, message: "Meeting link must be a valid HTTP or HTTPS URL." });
    }
    const booking = await Booking.findOne({ _id: req.params.id, alumniId: req.user.id });
    if (!booking) return res.status(404).json({ success: false, message: "Booking not found." });
    if (!activeStatuses.includes(booking.bookingStatus)) {
      return res.status(409).json({ success: false, message: "This booking can no longer be updated." });
    }
    if (bookingStatus === "Completed" && new Date(`${booking.bookingDate}T${booking.bookingTime}:00`) > new Date()) {
      return res.status(400).json({ success: false, message: "A booking can only be completed after its scheduled time." });
    }
    booking.bookingStatus = bookingStatus;
    if (meetingLink !== undefined) booking.meetingLink = meetingLink.trim();
    await booking.save();
    await booking.populate(populateBooking);
    return res.json({ success: true, data: booking });
  } catch (error) {
    console.error("Update booking status error:", error);
    return res.status(500).json({ success: false, message: "Unable to update the booking." });
  }
};

export const cancelBooking = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid booking ID." });
    }
    const booking = await Booking.findOne({ _id: req.params.id, studentId: req.user.id });
    if (!booking) return res.status(404).json({ success: false, message: "Booking not found." });
    if (!activeStatuses.includes(booking.bookingStatus)) {
      return res.status(409).json({ success: false, message: "This booking can no longer be cancelled." });
    }
    if (new Date(`${booking.bookingDate}T${booking.bookingTime}:00`) <= new Date()) {
      return res.status(400).json({ success: false, message: "Past or in-progress sessions cannot be cancelled." });
    }
    booking.bookingStatus = "Cancelled";
    await booking.save();
    await booking.populate(populateBooking);
    return res.json({ success: true, data: booking });
  } catch (error) {
    console.error("Cancel booking error:", error);
    return res.status(500).json({ success: false, message: "Unable to cancel the booking." });
  }
};
