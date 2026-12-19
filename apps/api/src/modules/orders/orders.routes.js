import express from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { requirePermission } from '../../middlewares/requirePermission.js';
import { validateBody } from '../../middlewares/validateBody.js';
import { validateQuery } from '../../middlewares/validateQuery.js';
import { validateIdempotencyKey } from '../../middlewares/validateIdempotencyKey.js';
import {
    createOrderSchema,
    listOrdersQuerySchema,
    orderIdParamSchema
} from './orders.validation.js';
import {
    createOrderController,
    getOrderByIdController,
    listOrdersController
} from './orders.controller.js';
import { validateParams } from '../../middlewares/validateParams.js';

const router = express.Router();

router.get(
    '/',
    authenticate,
    requirePermission('order:read'),
    validateQuery(listOrdersQuerySchema),
    listOrdersController
);

router.get(
    '/:id',
    authenticate,
    requirePermission('order:read'),
    validateParams(orderIdParamSchema),
    getOrderByIdController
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
