import express from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { requirePermission } from '../../middlewares/requirePermission.js';
import { validateBody } from '../../middlewares/validateBody.js';
import { validateQuery } from '../../middlewares/validateQuery.js';
import { validateParams } from '../../middlewares/validateParams.js';
import {
    createMenuItemSchema,
    listMenuItemsQuerySchema,
    menuItemIdParamSchema,
    updateMenuItemSchema,
    updateMenuItemStatusSchema,
    updateMenuItemRecipesSchema,
    updateMenuItemCustomizationGroupsSchema
} from './menu-items.validation.js';
import {
    createMenuItemController,
    getMenuItemRecipesController,
    listMenuItemsController,
    updateMenuItemController,
    updateMenuItemStatusController,
    updateMenuItemRecipesController,
    updateMenuItemCustomizationGroupsController
} from './menu-items.controller.js';

const router = express.Router();

router.post(
    '/',
    authenticate,
    requirePermission('menu:write'),
    validateBody(createMenuItemSchema),
    createMenuItemController
);

router.get(
    '/',
    authenticate,
    requirePermission('menu:read'),
    validateQuery(listMenuItemsQuerySchema),
    listMenuItemsController
);

router.put(
    '/:id',
    authenticate,
    requirePermission('menu:write'),
    validateParams(menuItemIdParamSchema),
    validateBody(updateMenuItemSchema),
    updateMenuItemController
);

router.patch(
    '/:id/status',
    authenticate,
    requirePermission('menu:write'),
    validateParams(menuItemIdParamSchema),
    validateBody(updateMenuItemStatusSchema),
    updateMenuItemStatusController
);

router.get(
    '/:id/recipes',
    authenticate,
    requirePermission('menu:read'),
    validateParams(menuItemIdParamSchema),
    getMenuItemRecipesController
);

router.put(
    '/:id/recipes',
    authenticate,
    requirePermission('menu:write'),
    validateParams(menuItemIdParamSchema),
    validateBody(updateMenuItemRecipesSchema),
    updateMenuItemRecipesController
);

router.put(
    '/:id/customization-groups',
    authenticate,
    requirePermission('menu:write'),
    validateParams(menuItemIdParamSchema),
    validateBody(updateMenuItemCustomizationGroupsSchema),
    updateMenuItemCustomizationGroupsController
);

export default router;