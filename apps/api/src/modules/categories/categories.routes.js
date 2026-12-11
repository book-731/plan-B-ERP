import express from "express";
import { authenticate} from "../../middlewares/authenticate.js";
import { requirePermission } from "../../middlewares/requirePermission.js";
import { validateBody } from "../../middlewares/validateBody.js";
import { validateParams } from "../../middlewares/validateParams.js";
import { createCategorySchema, updateCategorySchema, categoryIdParamSchema } from "./categories.validation.js";
import { listCategoriesController, addCategoryController, updateCategoryController } from "./categories.controller.js";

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

router.put(
    "/:id",
    authenticate,
    requirePermission("menu:write"),
    validateParams(categoryIdParamSchema),
    validateBody(updateCategorySchema),
    updateCategoryController
);

export default router;