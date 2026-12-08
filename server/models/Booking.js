import mongoose from "mongoose";

const bookingSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    alumniId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    sessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Session",
      required: true,
      index: true,
    },
    bookingDate: { type: String, required: true },
    bookingTime: { type: String, required: true },
    amount: { type: Number, required: true, min: 0 },
    bookingStatus: {
      type: String,
      enum: ["Pending", "Confirmed", "Rejected", "Cancelled", "Completed"],
      default: "Pending",
      index: true,
    },
    meetingLink: { type: String, trim: true, default: "", maxlength: 500 },
  },
  { timestamps: true }
);

export default mongoose.model("Booking", bookingSchema);
