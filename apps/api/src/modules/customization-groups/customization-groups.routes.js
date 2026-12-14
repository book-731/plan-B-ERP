import express from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { requirePermission } from '../../middlewares/requirePermission.js';
import { validateQuery } from '../../middlewares/validateQuery.js';
import { listCustomizationGroupsQuerySchema } from './customization-groups.validation.js';
import { listCustomizationGroupsController } from './customization-groups.controller.js';

const router = express.Router();

router.get(
    '/',
    authenticate,
    requirePermission('menu:read'),
    validateQuery(listCustomizationGroupsQuerySchema),
    listCustomizationGroupsController
);

export default router;
