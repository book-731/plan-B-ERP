import express from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { requirePermission } from '../../middlewares/requirePermission.js';
import { validateBody } from '../../middlewares/validateBody.js';
import { createMenuItemSchema } from './menu-items.validation.js';
import { createMenuItemController } from './menu-items.controller.js';

const router = express.Router();

router.post(
    '/',
    authenticate,
    requirePermission('menu:write'),
    validateBody(createMenuItemSchema),
    createMenuItemController
);

export default router;