import { listOrders, submitOrder } from './orders.service.js';

export async function listOrdersController(req, res, next) {
    try {
        const result = await listOrders(req.validatedQuery);

        return res.status(200).json({
            success: true,
            message: '訂單列表已成功取得',
            data: result.orders,
            meta: {
                page: result.page,
                page_size: result.page_size,
                total: result.total
            }
        });
    } catch (error) {
        return next(error);
    }
}

export async function createOrderController(req, res, next) {
    try {
        const result = await submitOrder({
            userId: req.auth.userId,
            idempotencyKey: req.idempotencyKey,
            order: req.body
        });

        return res.status(result.status).json(result.body);
    } catch (error) {
        return next(error);
    }
}
