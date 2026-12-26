import { pool } from '../../config/database.js';
import { idempotentMutation } from '../../middlewares/idempotentMutation.js';
import {
    createPurchaseOrder,
    findPurchaseOrders,
    findSuppliers,
    insertSupplier,
    receivePurchaseOrder,
    submitPurchaseOrder,
    updatePurchaseOrder,
    updateSupplier
} from './purchasing.repository.js';

function list(find) {
    return async (req, res) => {
        const result = await find(req.validatedQuery);
        return res.json({ success: true, message: '查詢成功', ...result });
    };
}

export const listSuppliers = list(findSuppliers);
export const listPurchaseOrders = list(findPurchaseOrders);

export const createSupplier = idempotentMutation(
    201,
    '新增供應商成功',
    (client, req) => insertSupplier(client, req.body)
);

export async function editSupplier(req, res) {
    const data = await updateSupplier(req.validatedParams.id, req.body);
    if (!data) {
        return res.status(404).json({
            success: false,
            error: { code: 'RESOURCE_NOT_FOUND', message: '找不到指定的供應商' }
        });
    }
    return res.json({ success: true, message: '更新供應商成功', data });
}

export const createPurchaseOrderController = idempotentMutation(
    201,
    '建立採購申請單成功',
    (client, req) => createPurchaseOrder(client, req.auth.userId, req.body)
);

export async function editPurchaseOrder(req, res, next) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const data = await updatePurchaseOrder(
            client,
            req.validatedParams.id,
            req.body
        );
        await client.query('COMMIT');
        return res.json({ success: true, message: '更新採購單成功', data });
    } catch (error) {
        await client.query('ROLLBACK');
        return next(error);
    } finally {
        client.release();
    }
}

export const submitPurchaseOrderController = idempotentMutation(
    200,
    '採購單已下單',
    (client, req) => submitPurchaseOrder(client, req.validatedParams.id)
);

export const receivePurchaseOrderController = idempotentMutation(
    201,
    '採購驗收完成',
    (client, req) => receivePurchaseOrder(
        client,
        req.validatedParams.id,
        req.body.items
    )
);

export function purchasingError(error, req, res, next) {
    if (!error.httpStatus) return next(error);
    return res.status(error.httpStatus).json({
        success: false,
        error: { code: error.code, message: error.message }
    });
}
