import "../config/env.js";
import crypto from "node:crypto";
import mongoose from "mongoose";
import Razorpay from "razorpay";
import MentorshipRequest from "../models/MentorshipRequest.js";

const CURRENCY = "INR";
const PLACEHOLDER_KEY_ID = "rzp_test_your_key_id";
const PLACEHOLDER_KEY_SECRET = "your_secret_key";
const PLACEHOLDER_WEBHOOK_SECRET = "replace_with_razorpay_webhook_secret";

const isValidSignature = (payload, signature, secret) => {
  if (typeof signature !== "string" || !/^[a-f\d]{64}$/i.test(signature)) {
    return false;
  }

  const expectedBuffer = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest();
  const providedBuffer = Buffer.from(signature, "hex");
  return (
    expectedBuffer.length === providedBuffer.length &&
    crypto.timingSafeEqual(expectedBuffer, providedBuffer)
  );
};

const getCredentialError = (keyId, keySecret) => {
  if (!keyId || !keySecret) {
    return "Razorpay credentials are missing. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in server/.env, then restart the backend.";
  }
  if (keyId === PLACEHOLDER_KEY_ID || keySecret === PLACEHOLDER_KEY_SECRET) {
    return "Replace the sample Razorpay credentials in server/.env with your real Test Mode Key ID and Key Secret, then restart the backend.";
  }
  if (!keyId.startsWith("rzp_test_")) {
    return "RAZORPAY_KEY_ID must be a Razorpay Test Mode key beginning with rzp_test_.";
  }
  return null;
};

const getProviderErrorMessage = (error, action) => {
  const description = error?.error?.description;
  if (typeof description === "string" && description.trim()) {
    return `Razorpay ${action} failed: ${description.trim()}`;
  }
  return `Razorpay ${action} failed. Check the Test Mode credentials and try again.`;
};

const getPaymentConfig = () => {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  const error = getCredentialError(keyId, keySecret);
  if (error) return { error };

  return {
    keyId,
    keySecret,
    client: new Razorpay({ key_id: keyId, key_secret: keySecret }),
  };
};

const getMentorshipAmountPaise = () => {
  const feeInr = process.env.MENTORSHIP_FEE_INR?.trim();
  if (!feeInr || !/^\d+(\.\d{1,2})?$/.test(feeInr)) {
    return { error: "A valid MENTORSHIP_FEE_INR must be configured." };
  }

  const amount = Math.round(Number(feeInr) * 100);
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    return { error: "A valid positive MENTORSHIP_FEE_INR must be configured." };
  }

  return { amount };
};

const getOwnedAcceptedRequest = async (requestId, studentId) => {
  if (!mongoose.isValidObjectId(requestId)) return null;
  return MentorshipRequest.findOne({
    _id: requestId,
    student: studentId,
    status: "accepted",
  });
};

const makeOrderResponse = (request, keyId) => ({
  keyId,
  orderId: request.paymentOrderId,
  amount: request.paymentAmountPaise,
  currency: request.paymentCurrency,
});

export const createMentorshipPaymentOrder = async (req, res) => {
  const config = getPaymentConfig();
  if (config.error) {
    return res.status(503).json({ success: false, message: config.error });
  }
  const pricing = getMentorshipAmountPaise();
  if (pricing.error) {
    return res.status(503).json({ success: false, message: pricing.error });
  }

  try {
    const request = await getOwnedAcceptedRequest(req.params.id, req.user.id);
    if (!request) {
      return res.status(404).json({
        success: false,
        message: "Accepted mentorship request not found.",
      });
    }

    if (request.paymentStatus === "paid") {
      return res.status(409).json({
        success: false,
        message: "This mentorship request has already been paid.",
      });
    }

    if (
      request.paymentOrderId &&
      request.paymentAmountPaise === pricing.amount &&
      request.paymentCurrency === CURRENCY
    ) {
      const currentRequest =
        request.paymentStatus === "pending"
          ? request
          : await MentorshipRequest.findOneAndUpdate(
              {
                _id: request._id,
                paymentOrderId: request.paymentOrderId,
                paymentStatus: { $ne: "paid" },
              },
              { $set: { paymentStatus: "pending" } },
              { returnDocument: "after" }
            );
      return res.json({
        success: true,
        data: makeOrderResponse(currentRequest || request, config.keyId),
      });
    }

    const order = await config.client.orders.create({
      amount: pricing.amount,
      currency: CURRENCY,
      receipt: `${request.id}_${crypto.randomBytes(4).toString("hex")}`,
      notes: {
        mentorshipRequestId: request.id,
        studentId: String(request.student),
        mentorId: String(request.mentor),
      },
    });

    const updatedRequest = await MentorshipRequest.findOneAndUpdate(
      {
        _id: request._id,
        student: req.user.id,
        status: "accepted",
        $or: [
          { paymentStatus: { $in: ["unpaid", "pending", "failed"] } },
          { paymentStatus: { $exists: false } },
        ],
        paymentOrderId: request.paymentOrderId,
      },
      {
        $set: {
          paymentOrderId: order.id,
          paymentAmountPaise: pricing.amount,
          paymentCurrency: CURRENCY,
          paymentStatus: "pending",
        },
      },
      { returnDocument: "after" }
    );

    if (!updatedRequest) {
      const currentRequest = await getOwnedAcceptedRequest(
        req.params.id,
        req.user.id
      );
      if (currentRequest?.paymentOrderId && currentRequest.paymentStatus !== "paid") {
        return res.json({
          success: true,
          data: makeOrderResponse(currentRequest, config.keyId),
        });
      }
      return res.status(409).json({
        success: false,
        message: "The mentorship payment could not be started. Please retry.",
      });
    }

    return res.status(201).json({
      success: true,
      data: makeOrderResponse(updatedRequest, config.keyId),
    });
  } catch (error) {
    return res.status(502).json({
      success: false,
      message: getProviderErrorMessage(error, "order creation"),
    });
  }
};

export const verifyMentorshipPayment = async (req, res) => {
  const config = getPaymentConfig();
  if (config.error) {
    return res.status(503).json({ success: false, message: config.error });
  }

  try {
    const {
      razorpay_order_id: orderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: signature,
    } = req.body || {};
    if (
      typeof orderId !== "string" ||
      typeof paymentId !== "string" ||
      typeof signature !== "string" ||
      !/^[a-f\d]{64}$/i.test(signature)
    ) {
      return res.status(400).json({
        success: false,
        message: "A valid Razorpay payment response is required.",
      });
    }

    const request = await getOwnedAcceptedRequest(req.params.id, req.user.id);
    if (!request) {
      return res.status(404).json({
        success: false,
        message: "Accepted mentorship request not found.",
      });
    }

    if (request.paymentStatus === "paid") {
      if (request.paymentId === paymentId) {
        return res.json({ success: true, message: "Payment already verified." });
      }
      return res.status(409).json({
        success: false,
        message: "This mentorship request has already been paid.",
      });
    }

    if (
      !request.paymentOrderId ||
      orderId !== request.paymentOrderId ||
      !Number.isSafeInteger(request.paymentAmountPaise) ||
      request.paymentCurrency !== CURRENCY
    ) {
      return res.status(400).json({
        success: false,
        message: "The payment does not match this mentorship request.",
      });
    }

    if (
      !isValidSignature(
        `${request.paymentOrderId}|${paymentId}`,
        signature,
        config.keySecret
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Razorpay payment signature verification failed.",
      });
    }

    const payment = await config.client.payments.fetch(paymentId);
    if (
      payment.order_id !== request.paymentOrderId ||
      payment.id !== paymentId ||
      payment.amount !== request.paymentAmountPaise ||
      payment.currency !== CURRENCY ||
      payment.status !== "captured"
    ) {
      return res.status(400).json({
        success: false,
        message: "Razorpay has not confirmed a captured payment for this order.",
      });
    }

    const updatedRequest = await MentorshipRequest.findOneAndUpdate(
      {
        _id: request._id,
        student: req.user.id,
        status: "accepted",
        $or: [
          { paymentStatus: { $in: ["unpaid", "pending", "failed"] } },
          { paymentStatus: { $exists: false } },
        ],
        paymentOrderId: orderId,
        paymentId: null,
      },
      {
        $set: {
          paymentStatus: "paid",
          paymentId,
          paidAt: new Date(),
        },
      },
      { returnDocument: "after" }
    );

    if (!updatedRequest) {
      const currentRequest = await MentorshipRequest.findById(request._id);
      if (currentRequest?.paymentStatus === "paid" && currentRequest.paymentId === paymentId) {
        return res.json({ success: true, message: "Payment already verified." });
      }
      return res.status(409).json({
        success: false,
        message: "This mentorship payment has already been processed.",
      });
    }

    return res.json({
      success: true,
      message: "Mentorship payment verified successfully.",
    });
  } catch (error) {
    return res.status(502).json({
      success: false,
      message: getProviderErrorMessage(error, "payment verification"),
    });
  }
};

export const handleRazorpayWebhook = async (req, res) => {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  if (!webhookSecret || webhookSecret === PLACEHOLDER_WEBHOOK_SECRET) {
    return res.status(503).json({
      success: false,
      message: "Configure RAZORPAY_WEBHOOK_SECRET before enabling Razorpay webhooks.",
    });
  }

  const signature = req.get("x-razorpay-signature");
  if (
    !Buffer.isBuffer(req.body) ||
    !isValidSignature(req.body, signature, webhookSecret)
  ) {
    return res.status(401).json({
      success: false,
      message: "Invalid Razorpay webhook signature.",
    });
  }

  let event;
  try {
    event = JSON.parse(req.body.toString("utf8"));
  } catch {
    return res.status(400).json({
      success: false,
      message: "Invalid Razorpay webhook payload.",
    });
  }

  const statusByEvent = {
    "payment.authorized": "pending",
    "payment.captured": "paid",
    "payment.failed": "failed",
  };
  const paymentStatus = statusByEvent[event.event];
  if (!paymentStatus) {
    return res.json({ success: true, received: true });
  }

  const payment = event.payload?.payment?.entity;
  const expectedGatewayStatus = {
    pending: "authorized",
    paid: "captured",
    failed: "failed",
  }[paymentStatus];
  if (
    !payment ||
    typeof payment.id !== "string" ||
    typeof payment.order_id !== "string" ||
    !Number.isSafeInteger(payment.amount) ||
    payment.currency !== CURRENCY ||
    payment.status !== expectedGatewayStatus
  ) {
    return res.status(400).json({
      success: false,
      message: "Razorpay webhook payment details are invalid.",
    });
  }

  try {
    const request = await MentorshipRequest.findOneAndUpdate(
      {
        paymentOrderId: payment.order_id,
        paymentAmountPaise: payment.amount,
        paymentCurrency: payment.currency,
        paymentStatus: { $ne: "paid" },
      },
      {
        $set: {
          paymentStatus,
          ...(paymentStatus === "paid"
            ? { paymentId: payment.id, paidAt: new Date() }
            : {}),
        },
      },
      { returnDocument: "after" }
    );

    if (!request && paymentStatus === "paid") {
      const alreadyProcessed = await MentorshipRequest.exists({
        paymentOrderId: payment.order_id,
        paymentStatus: "paid",
        paymentId: payment.id,
      });
      if (alreadyProcessed) return res.json({ success: true, received: true });
    }

    return res.json({ success: true, received: true });
  } catch (error) {
    console.error("Razorpay webhook processing error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Unable to process the Razorpay webhook.",
    });
  }
};
