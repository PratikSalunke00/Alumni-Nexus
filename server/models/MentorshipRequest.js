import { Schema, model } from "mongoose";

const mentorshipRequestSchema = new Schema(
  {
    student: { type: Schema.Types.ObjectId, ref: "User", required: true },
    mentor: { type: Schema.Types.ObjectId, ref: "User", required: true },
    topic: { type: String, required: true, trim: true },
    availableTime: { type: String, default: "" },
    message: { type: String, default: "" },
    status: {
      type: String,
      enum: ["pending", "accepted", "declined"],
      default: "pending",
    },
    meetingDate: { type: String, default: null },
    meetingTime: { type: String, default: null },
    meetingDuration: { type: Number, enum: [30, 45, 60, null], default: null },
    acceptedAt: { type: Date, default: null },
    paymentStatus: {
      type: String,
      enum: ["unpaid", "pending", "failed", "paid"],
      default: "unpaid",
    },
    paymentOrderId: { type: String, default: null },
    paymentId: { type: String, default: null },
    paymentAmountPaise: { type: Number, default: null },
    paymentCurrency: { type: String, default: null },
    paidAt: { type: Date, default: null },
  },
  { timestamps: true }
);

mentorshipRequestSchema.index(
  { paymentId: 1 },
  { unique: true, partialFilterExpression: { paymentId: { $type: "string" } } }
);

const MentorshipRequest = model("MentorshipRequest", mentorshipRequestSchema);

export default MentorshipRequest;
