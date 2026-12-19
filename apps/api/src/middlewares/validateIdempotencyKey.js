import { idempotencyKeyHeaderSchema } from '../modules/orders/orders.validation.js';

export function validateIdempotencyKey(req, res, next) {
    const result = idempotencyKeyHeaderSchema.safeParse(req.get('Idempotency-Key'));

    if (!result.success) {
        return res.status(400).json({
            success: false,
            error: {
                code: 'VALIDATION_ERROR',
                message: 'Idempotency-Key 標頭必須提供且長度不可超過 100 個字元'
            }
        });
    }

    req.idempotencyKey = result.data;
    return next();
}
