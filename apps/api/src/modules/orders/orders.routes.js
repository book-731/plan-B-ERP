import express from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { requirePermission } from '../../middlewares/requirePermission.js';
import { validateBody } from '../../middlewares/validateBody.js';
import { validateQuery } from '../../middlewares/validateQuery.js';
import { validateIdempotencyKey } from '../../middlewares/validateIdempotencyKey.js';
import {
    addOrderPaymentSchema,
    createOrderSchema,
    listOrdersQuerySchema,
    orderIdParamSchema,
    updateOrderStatusSchema
} from './orders.validation.js';
import {
    addOrderPaymentController,
    createOrderController,
    getOrderByIdController,
    listOrdersController,
    updateOrderStatusController
} from './orders.controller.js';
import { validateParams } from '../../middlewares/validateParams.js';

const router = express.Router();
const requireOrderCancelPermission = requirePermission('order:cancel');

function requireAdditionalCancelPermission(req, res, next) {
    if (req.body.status !== '已取消') {
        return next();
    }

    return requireOrderCancelPermission(req, res, next);
}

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

router.patch(
    '/:id/status',
    authenticate,
    validateParams(orderIdParamSchema),
    validateBody(updateOrderStatusSchema),
    requirePermission('order:status'),
    requireAdditionalCancelPermission,
    validateIdempotencyKey,
    updateOrderStatusController
);

router.post(
    '/:id/payments',
    authenticate,
    validateParams(orderIdParamSchema),
    requirePermission('order:payment'),
    validateIdempotencyKey,
    validateBody(addOrderPaymentSchema),
    addOrderPaymentController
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
