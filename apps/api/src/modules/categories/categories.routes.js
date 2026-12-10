import express from "express";
import { authenticate} from "../../middlewares/authenticate.js";
import { requirePermission } from "../../middlewares/requirePermission.js";
import { validateBody } from "../../middlewares/validateBody.js";
import { createCategorySchema } from "./categories.validation.js";
import { listCategoriesController, addCategoryController } from "./categories.controller.js";

const router = express.Router();

router.get(
    "/",
    authenticate,
    requirePermission("menu:read"),
    listCategoriesController
);

router.post(
    "/",
    authenticate,
    requirePermission("menu:write"),
    validateBody(createCategorySchema),
    addCategoryController
);

export default router;