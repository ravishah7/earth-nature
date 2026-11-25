import { Router } from "express";
import { chat, context } from "../controllers/ai.controller.js";

const router = Router();

router.post("/chat", chat);
router.get("/context", context);

export default router;
