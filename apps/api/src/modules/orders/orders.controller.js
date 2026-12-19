import {
    addOrderPayment,
    changeOrderStatus,
    getOrderById,
    listOrders,
    submitOrder
} from './orders.service.js';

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

export async function getOrderByIdController(req, res, next) {
    try {
        const order = await getOrderById(req.validatedParams.id);

        if (!order) {
            return res.status(404).json({
                success: false,
                error: {
                    code: 'RESOURCE_NOT_FOUND',
                    message: '找不到指定的訂單'
                }
            });
        }

        return res.status(200).json({
            success: true,
            message: '訂單明細已成功取得',
            data: order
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

export async function updateOrderStatusController(req, res, next) {
    try {
        const result = await changeOrderStatus({
            userId: req.auth.userId,
            orderId: req.validatedParams.id,
            idempotencyKey: req.idempotencyKey,
            status: req.body.status
        });

        return res.status(result.status).json(result.body);
    } catch (error) {
        return next(error);
    }
}

export async function addOrderPaymentController(req, res, next) {
    try {
        const result = await addOrderPayment({
            userId: req.auth.userId,
            orderId: req.validatedParams.id,
            idempotencyKey: req.idempotencyKey,
            payment: req.body
        });

        return res.status(result.status).json(result.body);
    } catch (error) {
        return next(error);
    }
}
