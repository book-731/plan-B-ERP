import express from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { requirePermission } from '../../middlewares/requirePermission.js';
import { validateBody } from '../../middlewares/validateBody.js';
import { validateIdempotencyKey } from '../../middlewares/validateIdempotencyKey.js';
import { createOrderSchema } from './orders.validation.js';
import { createOrderController } from './orders.controller.js';

const router = express.Router();

router.post(
    '/',
    authenticate,
    requirePermission('order:create'),
    validateIdempotencyKey,
    validateBody(createOrderSchema),
    createOrderController
);

export default router;
