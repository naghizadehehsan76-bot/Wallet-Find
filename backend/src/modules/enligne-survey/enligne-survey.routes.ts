import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware.js";
import { getEnligneSurveyFeedHandler } from "./enligne-survey.controller.js";

const router = Router();
router.use(requireAuth);
router.get("/feed", getEnligneSurveyFeedHandler);

export default router;
