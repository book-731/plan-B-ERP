import { idempotentMutation } from '../../middlewares/idempotentMutation.js';
import {
    findInventoryTransactions,
    findMaterials,
    insertInventoryAdjustment,
    insertMaterial,
    updateMaterial
} from './inventory.repository.js';

function list(find) {
    return async (req, res) => {
        const result = await find(req.validatedQuery);
        return res.json({
            success: true,
            message: '查詢成功',
            ...result
        });
    };
}

export const listMaterials = list(filters => findMaterials(filters));
export const listLowStockMaterials = list(filters => findMaterials(filters, true));
export const listInventoryTransactions = list(findInventoryTransactions);

export const createMaterial = idempotentMutation(
    201,
    '新增原物料成功',
    (client, req) => insertMaterial(req.body, client)
);

export async function editMaterial(req, res) {
    const data = await updateMaterial(req.validatedParams.id, req.body);
    if (!data) {
        return res.status(404).json({
            success: false,
            error: { code: 'RESOURCE_NOT_FOUND', message: '找不到指定的原物料' }
        });
    }
    return res.json({ success: true, message: '更新原物料成功', data });
}

export const createInventoryAdjustment = idempotentMutation(
    201,
    '庫存異動成功',
    (client, req) => insertInventoryAdjustment(client, req.body)
);

export function inventoryError(error, req, res, next) {
    if (!error.httpStatus) return next(error);
    return res.status(error.httpStatus).json({
        success: false,
        error: { code: error.code, message: error.message }
    });
}
