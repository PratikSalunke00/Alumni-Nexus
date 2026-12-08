import { Router } from "express";
import { checkJWT, requireRole } from "../middleware/jwt.js";
import {
  createSession,
  deleteSession,
  getAllSessions,
  getMySessions,
  getSessionById,
  updateSession,
  updateSessionStatus,
} from "../controller/sessionController.js";

const router = Router();

router.post("/create", checkJWT, requireRole(["alumni"]), createSession);
router.get("/all", checkJWT, requireRole(["student"]), getAllSessions);
router.get("/my-sessions", checkJWT, requireRole(["alumni"]), getMySessions);
router.get("/:id", checkJWT, requireRole(["student", "alumni"]), getSessionById);
router.put("/:id", checkJWT, requireRole(["alumni"]), updateSession);
router.delete("/:id", checkJWT, requireRole(["alumni"]), deleteSession);
router.patch("/:id/status", checkJWT, requireRole(["alumni"]), updateSessionStatus);

export default router;
