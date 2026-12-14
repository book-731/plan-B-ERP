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
    updateMenuItemSchema
} from './menu-items.validation.js';
import {
    createMenuItemController,
    listMenuItemsController,
    updateMenuItemController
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

export default router;