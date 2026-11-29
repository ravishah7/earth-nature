import { Router } from "express";
import { boundary, divisionsOverview } from "../controllers/boundary.controller.js";

const router = Router();
router.get("/:regionId/boundary", boundary);
router.get("/:countryId/administrative-divisions/boundaries", divisionsOverview);
export default router;
