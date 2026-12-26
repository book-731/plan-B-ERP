import express from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { requirePermission } from '../../middlewares/requirePermission.js';
import { validateBody } from '../../middlewares/validateBody.js';
import { validateIdempotencyKey } from '../../middlewares/validateIdempotencyKey.js';
import { validateParams } from '../../middlewares/validateParams.js';
import { validateQuery } from '../../middlewares/validateQuery.js';
import { idParamSchema } from '../../utils/request-schemas.js';
import * as handler from './inventory.controller.js';
import * as schema from './inventory.validation.js';

const router = express.Router();

router.get('/materials/low-stock', authenticate, requirePermission('inventory:read'),
    validateQuery(schema.listMaterialsSchema), handler.listLowStockMaterials);
router.get('/materials', authenticate, requirePermission('inventory:read'),
    validateQuery(schema.listMaterialsSchema), handler.listMaterials);
router.post('/materials', authenticate, requirePermission('inventory:write'),
    validateIdempotencyKey, validateBody(schema.createMaterialSchema), handler.createMaterial);
router.put('/materials/:id', authenticate, requirePermission('inventory:write'),
    validateParams(idParamSchema), validateBody(schema.updateMaterialSchema), handler.editMaterial);

router.post('/inventory/adjustments', authenticate, requirePermission('inventory:write'),
    validateIdempotencyKey, validateBody(schema.createInventoryAdjustmentSchema),
    handler.createInventoryAdjustment);
router.get('/inventory/transactions', authenticate, requirePermission('inventory:read'),
    validateQuery(schema.listInventoryTransactionsSchema), handler.listInventoryTransactions);

router.use(handler.inventoryError);

export default router;
