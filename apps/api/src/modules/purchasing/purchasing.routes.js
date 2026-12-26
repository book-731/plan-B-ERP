import express from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { requirePermission } from '../../middlewares/requirePermission.js';
import { validateBody } from '../../middlewares/validateBody.js';
import { validateIdempotencyKey } from '../../middlewares/validateIdempotencyKey.js';
import { validateParams } from '../../middlewares/validateParams.js';
import { validateQuery } from '../../middlewares/validateQuery.js';
import { idParamSchema } from '../../utils/request-schemas.js';
import * as handler from './purchasing.controller.js';
import * as schema from './purchasing.validation.js';

const router = express.Router();

router.get('/suppliers', authenticate, requirePermission('po:read'),
    validateQuery(schema.listSuppliersSchema), handler.listSuppliers);
router.post('/suppliers', authenticate, requirePermission('po:write'),
    validateIdempotencyKey, validateBody(schema.createSupplierSchema), handler.createSupplier);
router.put('/suppliers/:id', authenticate, requirePermission('po:write'),
    validateParams(idParamSchema), validateBody(schema.updateSupplierSchema), handler.editSupplier);

router.get('/purchase-orders', authenticate, requirePermission('po:read'),
    validateQuery(schema.listPurchaseOrdersSchema), handler.listPurchaseOrders);
router.post('/purchase-orders', authenticate, requirePermission('po:write'),
    validateIdempotencyKey, validateBody(schema.createPurchaseOrderSchema),
    handler.createPurchaseOrderController);
router.put('/purchase-orders/:id', authenticate, requirePermission('po:write'),
    validateParams(idParamSchema), validateBody(schema.updatePurchaseOrderSchema),
    handler.editPurchaseOrder);
router.patch('/purchase-orders/:id/submit', authenticate, requirePermission('po:write'),
    validateParams(idParamSchema), validateIdempotencyKey,
    validateBody(schema.submitPurchaseOrderSchema), handler.submitPurchaseOrderController);
router.post('/purchase-orders/:id/receive', authenticate, requirePermission('po:receive'),
    validateParams(idParamSchema), validateIdempotencyKey,
    validateBody(schema.receivePurchaseOrderSchema), handler.receivePurchaseOrderController);

router.use(handler.purchasingError);

export default router;
