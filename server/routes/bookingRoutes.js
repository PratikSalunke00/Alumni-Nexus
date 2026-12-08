import { Router } from "express";
import { checkJWT, requireRole } from "../middleware/jwt.js";
import {
  cancelBooking,
  createBooking,
  getAlumniBookings,
  getMyBookings,
  updateBookingStatus,
} from "../controller/bookingController.js";

const router = Router();

router.post("/create", checkJWT, requireRole(["student"]), createBooking);
router.get("/my-bookings", checkJWT, requireRole(["student"]), getMyBookings);
router.get("/alumni-bookings", checkJWT, requireRole(["alumni"]), getAlumniBookings);
router.patch("/:id/status", checkJWT, requireRole(["alumni"]), updateBookingStatus);
router.patch("/:id/cancel", checkJWT, requireRole(["student"]), cancelBooking);

export default router;
