import express from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { requirePermission } from '../../middlewares/requirePermission.js';
import { validateQuery } from '../../middlewares/validateQuery.js';
import { validateBody } from '../../middlewares/validateBody.js';
import {
    listCustomizationGroupsQuerySchema,
    createCustomizationGroupSchema
} from './customization-groups.validation.js';
import {
    listCustomizationGroupsController,
    createCustomizationGroupController
} from './customization-groups.controller.js';

const router = express.Router();

router.get(
    '/',
    authenticate,
    requirePermission('menu:read'),
    validateQuery(listCustomizationGroupsQuerySchema),
    listCustomizationGroupsController
);

router.post(
    '/',
    authenticate,
    requirePermission('menu:write'),
    validateBody(createCustomizationGroupSchema),
    createCustomizationGroupController
);

export default router;
