import { submitOrder } from './orders.service.js';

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
