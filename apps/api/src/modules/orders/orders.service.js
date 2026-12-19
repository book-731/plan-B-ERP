import { createHash } from 'node:crypto';
import {
    addOrderPaymentTransaction,
    createOrderTransaction,
    findOrderById,
    findOrders,
    updateOrderStatusTransaction
} from './orders.repository.js';
import {
    claimOrderIdempotency,
    markOrderIdempotencyFailed
} from './orders-idempotency.repository.js';

function sortObjectKeys(value) {
    if (Array.isArray(value)) {
        return value.map(sortObjectKeys);
    }

    if (value !== null && typeof value === 'object') {
        return Object.keys(value).sort().reduce((sorted, key) => {
            sorted[key] = sortObjectKeys(value[key]);
            return sorted;
        }, {});
    }

    return value;
}

export async function listOrders(filters) {
    const { orders, total } = await findOrders(filters);

    return {
        orders,
        page: filters.page,
        page_size: filters.page_size,
        total
    };
}

export async function getOrderById(orderId) {
    return findOrderById(orderId);
}

export async function changeOrderStatus({
    userId,
    orderId,
    idempotencyKey,
    status
}) {
    const requestHash = createHash('sha256')
        .update(JSON.stringify({ status }))
        .digest('hex');
    const requestPath = `/api/v1/orders/${orderId}/status`;
    const claim = await claimOrderIdempotency({
        actorKey: userId,
        idempotencyKey,
        requestHash,
        requestPath,
        httpMethod: 'PATCH'
    });

    if (claim.response) {
        return claim.response;
    }

    try {
        return await updateOrderStatusTransaction({
            orderId,
            status,
            idempotencyId: claim.id
        });
    } catch (error) {
        if (!error.httpStatus) {
            console.error(error);
        }
        return markOrderIdempotencyFailed(claim.id, error);
    }
}

export async function addOrderPayment({
    userId,
    orderId,
    idempotencyKey,
    payment
}) {
    const requestHash = createHash('sha256')
        .update(JSON.stringify({
            payment_method: payment.payment_method,
            amount: payment.amount
        }))
        .digest('hex');
    const requestPath = `/api/v1/orders/${orderId}/payments`;
    const claim = await claimOrderIdempotency({
        actorKey: userId,
        idempotencyKey,
        requestHash,
        requestPath,
        httpMethod: 'POST'
    });

    if (claim.response) {
        return claim.response;
    }

    try {
        return await addOrderPaymentTransaction({
            orderId,
            paymentMethod: payment.payment_method,
            amount: payment.amount,
            idempotencyId: claim.id
        });
    } catch (error) {
        if (!error.httpStatus) {
            console.error(error);
        }
        return markOrderIdempotencyFailed(claim.id, error);
    }
}

export async function submitOrder({
    userId,
    idempotencyKey,
    order
}) {
    const requestHash = createHash('sha256')
        .update(JSON.stringify(sortObjectKeys(order)))
        .digest('hex');
    const claim = await claimOrderIdempotency({
        actorKey: userId,
        idempotencyKey,
        requestHash,
        requestPath: '/api/v1/orders'
    });

    if (claim.response) {
        return claim.response;
    }

    try {
        return await createOrderTransaction({
            userId,
            order,
            idempotencyId: claim.id
        });
    } catch (error) {
        if (!error.httpStatus) {
            console.error(error);
        }
        return markOrderIdempotencyFailed(claim.id, error);
    }
}
