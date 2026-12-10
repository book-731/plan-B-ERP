import express from "express";
import { authenticate} from "../../middlewares/authenticate.js";
import { requirePermission } from "../../middlewares/requirePermission.js";
import { listCategoriesController } from "./categories.controller.js";

const router = express.Router();

router.get(
    "/",
    authenticate,
    requirePermission("menu:read"),
    listCategoriesController
);

export default router;