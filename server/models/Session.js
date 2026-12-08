import mongoose from "mongoose";

const sessionSchema = new mongoose.Schema(
  {
    alumniId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    domain: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, required: true, trim: true, maxlength: 3000 },
    topics: {
      type: [{ type: String, trim: true, maxlength: 100 }],
      default: [],
    },
    duration: { type: Number, required: true, enum: [30, 45, 60] },
    price: { type: Number, required: true, min: 0 },
    availableDate: { type: String, required: true },
    availableTime: { type: String, required: true },
    meetingLink: { type: String, trim: true, default: "", maxlength: 500 },
    maxStudents: { type: Number, min: 1, default: null },
    status: {
      type: String,
      enum: ["Published", "Unpublished"],
      default: "Published",
      index: true,
    },
  },
  { timestamps: true }
);

sessionSchema.index({ status: 1, availableDate: 1, domain: 1 });

export default mongoose.model("Session", sessionSchema);
