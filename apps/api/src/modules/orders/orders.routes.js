import express from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { requirePermission } from '../../middlewares/requirePermission.js';
import { validateBody } from '../../middlewares/validateBody.js';
import { validateQuery } from '../../middlewares/validateQuery.js';
import { validateIdempotencyKey } from '../../middlewares/validateIdempotencyKey.js';
import { createOrderSchema, listOrdersQuerySchema } from './orders.validation.js';
import { createOrderController, listOrdersController } from './orders.controller.js';

const router = express.Router();

router.get(
    '/',
    authenticate,
    requirePermission('order:read'),
    validateQuery(listOrdersQuerySchema),
    listOrdersController
);

router.post(
    '/',
    authenticate,
    requirePermission('order:create'),
    validateIdempotencyKey,
    validateBody(createOrderSchema),
    createOrderController
);

export default router;
