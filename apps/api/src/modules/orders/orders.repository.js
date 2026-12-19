import { pool } from '../../config/database.js';
import {
    createOrderError,
    fromScaledInteger,
    makeOrderNumber,
    prepareOrder,
    toScaledInteger
} from './orders.calculations.js';
import {
    deductOrderInventory,
    restockCancelledOrderInventory
} from './orders-inventory.repository.js';
import { completeOrderIdempotency } from './orders-idempotency.repository.js';

export async function findOrders({
    page,
    page_size,
    start_date,
    end_date,
    status,
    order_type,
    table_no
}) {
    const conditions = [];
    const values = [];

    if (start_date !== undefined) {
        values.push(start_date);
        conditions.push(
            `o.created_at >= ($${values.length}::date::timestamp AT TIME ZONE 'Asia/Taipei')`
        );
    }

    if (end_date !== undefined) {
        values.push(end_date);
        conditions.push(
            `o.created_at < (($${values.length}::date + 1)::timestamp AT TIME ZONE 'Asia/Taipei')`
        );
    }

    if (status !== undefined) {
        values.push(status);
        conditions.push(`o.status = $${values.length}`);
    }

    if (order_type !== undefined) {
        values.push(order_type);
        conditions.push(`o.order_type = $${values.length}`);
    }

    if (table_no !== undefined) {
        values.push(table_no);
        conditions.push(`o.table_no = $${values.length}`);
    }

    const whereClause = conditions.length > 0
        ? `WHERE ${conditions.join(' AND ')}`
        : '';
    const filterValues = [...values];
    values.push(page_size);
    const limitIndex = values.length;
    values.push((page - 1) * page_size);
    const offsetIndex = values.length;

    const [ordersResult, countResult] = await Promise.all([
        pool.query(
            `
            SELECT
                o.id::text AS id,
                o.order_no,
                o.user_id::text AS user_id,
                o.order_type,
                o.table_no,
                o.status,
                o.subtotal::text AS subtotal,
                o.discount_amount::text AS discount_amount,
                o.service_fee::text AS service_fee,
                o.total_amount::text AS total_amount,
                o.created_at
            FROM orders o
            ${whereClause}
            ORDER BY o.created_at DESC, o.id DESC
            LIMIT $${limitIndex} OFFSET $${offsetIndex}
            `,
            values
        ),
        pool.query(
            `
            SELECT COUNT(*)::text AS total
            FROM orders o
            ${whereClause}
            `,
            filterValues
        )
    ]);

    return {
        orders: ordersResult.rows,
        total: Number(countResult.rows[0].total)
    };
}

export async function findOrderById(orderId) {
    const result = await pool.query(
        `
        SELECT
            o.id::text AS id,
            o.order_no,
            o.user_id::text AS user_id,
            o.order_type,
            o.table_no,
            o.status,
            o.subtotal::text AS subtotal,
            o.discount_amount::text AS discount_amount,
            o.service_fee::text AS service_fee,
            o.total_amount::text AS total_amount,
            o.created_at,
            COALESCE(
                (
                    SELECT json_agg(
                        json_build_object(
                            'id', oi.id::text,
                            'menu_item_id', oi.menu_item_id::text,
                            'menu_item_name', mi.name,
                            'quantity', oi.quantity,
                            'unit_price', oi.unit_price::text,
                            'subtotal', oi.subtotal::text,
                            'customizations',
                            COALESCE(
                                (
                                    SELECT json_agg(
                                        json_build_object(
                                            'option_id', cio.option_id::text,
                                            'option_name', co.name,
                                            'group_id', co.group_id::text,
                                            'group_name', cg.name,
                                            'extra_price', cio.extra_price::text
                                        )
                                        ORDER BY cio.id
                                    )
                                    FROM order_item_customizations cio
                                    JOIN customization_options co ON co.id = cio.option_id
                                    JOIN customization_groups cg ON cg.id = co.group_id
                                    WHERE cio.order_item_id = oi.id
                                ),
                                '[]'::json
                            )
                        )
                        ORDER BY oi.id
                    )
                    FROM order_items oi
                    JOIN menu_items mi ON mi.id = oi.menu_item_id
                    WHERE oi.order_id = o.id
                ),
                '[]'::json
            ) AS items,
            COALESCE(
                (
                    SELECT json_agg(
                        json_build_object(
                            'id', p.id::text,
                            'payment_method', p.payment_method,
                            'amount', p.amount::text,
                            'paid_at', p.paid_at
                        )
                        ORDER BY p.paid_at, p.id
                    )
                    FROM payments p
                    WHERE p.order_id = o.id
                ),
                '[]'::json
            ) AS payments
        FROM orders o
        WHERE o.id = $1
        `,
        [orderId]
    );

    return result.rows[0] ?? null;
}

export async function updateOrderStatusTransaction({
    orderId,
    status,
    idempotencyId
}) {
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        const orderResult = await client.query(
            `
            SELECT id::text AS id, order_no, status
            FROM orders
            WHERE id = $1
            FOR UPDATE
            `,
            [orderId]
        );
        const order = orderResult.rows[0];

        if (!order) {
            throw createOrderError('RESOURCE_NOT_FOUND', '找不到指定的訂單', 404);
        }

        const allowedTransitions = {
            '待處理': ['製作中', '已取消'],
            '製作中': ['已完成', '已取消'],
            '已完成': [],
            '已取消': []
        };

        if (!allowedTransitions[order.status].includes(status)) {
            throw createOrderError(
                'INVALID_STATUS_TRANSITION',
                `無法將訂單狀態從「${order.status}」變更為「${status}」`,
                422
            );
        }

        let restockedItemsCount = 0;
        if (status === '已取消') {
            restockedItemsCount = await restockCancelledOrderInventory(
                client,
                orderId
            );
        }

        const updatedOrderResult = await client.query(
            `
            UPDATE orders
            SET status = $1
            WHERE id = $2
            RETURNING id::text AS id, order_no, status
            `,
            [status, orderId]
        );
        const updatedOrder = updatedOrderResult.rows[0];
        const responseBody = {
            success: true,
            message: status === '已取消'
                ? '訂單已取消，相關原物料庫存已完成取消回補'
                : '訂單狀態已成功更新',
            data: status === '已取消'
                ? { ...updatedOrder, restocked_items_count: restockedItemsCount }
                : updatedOrder
        };

        await completeOrderIdempotency(
            client,
            idempotencyId,
            responseBody,
            200
        );
        await client.query('COMMIT');

        return {
            status: 200,
            body: responseBody
        };
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}

export async function addOrderPaymentTransaction({
    orderId,
    paymentMethod,
    amount,
    idempotencyId
}) {
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        const orderResult = await client.query(
            `
            SELECT status, total_amount::text AS total_amount
            FROM orders
            WHERE id = $1
            FOR UPDATE
            `,
            [orderId]
        );
        const order = orderResult.rows[0];

        if (!order) {
            throw createOrderError('RESOURCE_NOT_FOUND', '找不到指定的訂單', 404);
        }
        if (order.status === '已取消') {
            throw createOrderError(
                'ORDER_CANCELLED',
                '已取消的訂單不可新增付款',
                422
            );
        }

        const paymentTotalResult = await client.query(
            `
            SELECT COALESCE(SUM(amount), 0)::text AS paid_amount
            FROM payments
            WHERE order_id = $1
            `,
            [orderId]
        );
        const paidAmount = toScaledInteger(
            paymentTotalResult.rows[0].paid_amount,
            2
        );
        const paymentAmount = toScaledInteger(amount, 2);
        const totalAmount = toScaledInteger(order.total_amount, 2);

        if (paidAmount + paymentAmount > totalAmount) {
            throw createOrderError(
                'PAYMENT_EXCEEDS_TOTAL',
                '累計付款金額不可超過訂單應付金額'
            );
        }

        const paymentResult = await client.query(
            `
            INSERT INTO payments (order_id, payment_method, amount)
            VALUES ($1, $2, $3)
            RETURNING
                id::text AS id,
                order_id::text AS order_id,
                payment_method,
                amount::text AS amount,
                paid_at
            `,
            [orderId, paymentMethod, amount]
        );
        const responseBody = {
            success: true,
            message: '付款紀錄已成功新增',
            data: paymentResult.rows[0]
        };

        await completeOrderIdempotency(
            client,
            idempotencyId,
            responseBody,
            201
        );
        await client.query('COMMIT');

        return {
            status: 201,
            body: responseBody
        };
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}

export async function createOrderTransaction({ userId, order, idempotencyId }) {
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        const requestedMenuItemIds = [...new Set(
            order.items.map(item => item.menu_item_id)
        )];
        const menuItemsResult = await client.query(
            `
            SELECT
                id::text AS id,
                name,
                price::text AS price,
                is_combo,
                status
            FROM menu_items
            WHERE id = ANY($1::BIGINT[])
            FOR SHARE
            `,
            [requestedMenuItemIds]
        );
        const menuItemsById = new Map(
            menuItemsResult.rows.map(item => [item.id, item])
        );

        if (menuItemsById.size !== requestedMenuItemIds.length) {
            throw createOrderError('INVALID_MENU_ITEMS', '包含不存在的餐點');
        }

        const comboMenuItemIds = [...menuItemsById.values()]
            .filter(menuItem => menuItem.is_combo)
            .map(menuItem => menuItem.id);
        const comboItemsResult = comboMenuItemIds.length > 0
            ? await client.query(
                `
                SELECT
                    combo_item_id::text AS combo_item_id,
                    included_item_id::text AS included_item_id,
                    quantity
                FROM combo_items
                WHERE combo_item_id = ANY($1::BIGINT[])
                ORDER BY combo_item_id, included_item_id
                `,
                [comboMenuItemIds]
            )
            : { rows: [] };
        const includedMenuItemIds = [...new Set(
            comboItemsResult.rows.map(item => item.included_item_id)
        )];
        const includedItemsResult = includedMenuItemIds.length > 0
            ? await client.query(
                `
                SELECT
                    id::text AS id,
                    is_combo,
                    status
                FROM menu_items
                WHERE id = ANY($1::BIGINT[])
                FOR SHARE
                `,
                [includedMenuItemIds]
            )
            : { rows: [] };

        const boundGroupsResult = await client.query(
            `
            SELECT
                micg.menu_item_id::text AS menu_item_id,
                cg.id::text AS group_id,
                cg.is_required,
                cg.max_selections
            FROM menu_item_customization_groups micg
            JOIN customization_groups cg ON cg.id = micg.group_id
            WHERE micg.menu_item_id = ANY($1::BIGINT[])
            ORDER BY micg.menu_item_id, cg.id
            `,
            [requestedMenuItemIds]
        );

        const selectedOptionIds = [...new Set(
            order.items.flatMap(item => item.customization_option_ids)
        )];
        const selectedOptionsResult = selectedOptionIds.length > 0
            ? await client.query(
                `
                SELECT
                    id::text AS id,
                    group_id::text AS group_id,
                    material_id::text AS material_id,
                    extra_price::text AS extra_price,
                    consume_qty::text AS consume_qty
                FROM customization_options
                WHERE id = ANY($1::BIGINT[])
                `,
                [selectedOptionIds]
            )
            : { rows: [] };

        const recipeMenuItemIds = [...new Set([
            ...requestedMenuItemIds.filter(id => !menuItemsById.get(id).is_combo),
            ...includedMenuItemIds
        ])];
        const recipesResult = recipeMenuItemIds.length > 0
            ? await client.query(
                `
                SELECT
                    menu_item_id::text AS menu_item_id,
                    material_id::text AS material_id,
                    quantity::text AS quantity
                FROM menu_item_recipes
                WHERE menu_item_id = ANY($1::BIGINT[])
                ORDER BY menu_item_id, material_id
                `,
                [recipeMenuItemIds]
            )
            : { rows: [] };

        const {
            preparedItems,
            subtotalCents,
            discountCents,
            serviceFeeCents,
            totalCents,
            consumptionByMaterial
        } = prepareOrder(order, {
            menuItems: menuItemsResult.rows,
            comboItems: comboItemsResult.rows,
            includedMenuItems: includedItemsResult.rows,
            boundGroups: boundGroupsResult.rows,
            selectedOptions: selectedOptionsResult.rows,
            recipes: recipesResult.rows
        });

        const orderResult = await client.query(
            `
            INSERT INTO orders (
                order_no,
                user_id,
                order_type,
                table_no,
                subtotal,
                discount_amount,
                service_fee,
                total_amount
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            RETURNING
                id::text AS id,
                order_no,
                status,
                order_type,
                subtotal::text AS subtotal,
                discount_amount::text AS discount_amount,
                service_fee::text AS service_fee,
                total_amount::text AS total_amount,
                created_at
            `,
            [
                makeOrderNumber(),
                userId,
                order.order_type,
                order.table_no ?? null,
                fromScaledInteger(subtotalCents, 2),
                fromScaledInteger(discountCents, 2),
                fromScaledInteger(serviceFeeCents, 2),
                fromScaledInteger(totalCents, 2)
            ]
        );
        const createdOrder = orderResult.rows[0];

        for (const item of preparedItems) {
            const orderItemResult = await client.query(
                `
                INSERT INTO order_items (
                    order_id,
                    menu_item_id,
                    quantity,
                    unit_price,
                    subtotal
                )
                VALUES ($1, $2, $3, $4, $5)
                RETURNING id::text AS id
                `,
                [
                    createdOrder.id,
                    item.menu_item_id,
                    item.quantity,
                    fromScaledInteger(item.unitPriceCents, 2),
                    fromScaledInteger(item.itemSubtotalCents, 2)
                ]
            );

            for (const option of item.selectedOptions) {
                await client.query(
                    `
                    INSERT INTO order_item_customizations (
                        order_item_id,
                        option_id,
                        extra_price
                    )
                    VALUES ($1, $2, $3)
                    `,
                    [
                        orderItemResult.rows[0].id,
                        option.id,
                        option.extra_price
                    ]
                );
            }
        }

        for (const payment of order.payments) {
            await client.query(
                `
                INSERT INTO payments (order_id, payment_method, amount)
                VALUES ($1, $2, $3)
                `,
                [createdOrder.id, payment.payment_method, payment.amount]
            );
        }

        await deductOrderInventory(
            client,
            createdOrder.id,
            consumptionByMaterial
        );

        const responseBody = {
            success: true,
            message: '訂單已成功建立',
            data: createdOrder
        };
        await completeOrderIdempotency(client, idempotencyId, responseBody);

        await client.query('COMMIT');
        return {
            status: 201,
            body: responseBody
        };
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}
