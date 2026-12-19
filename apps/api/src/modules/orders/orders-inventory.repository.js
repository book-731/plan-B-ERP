import { createOrderError, fromScaledInteger, toScaledInteger } from './orders.calculations.js';

export async function deductOrderInventory(client, orderId, consumptionByMaterial) {
    const materialIds = [...consumptionByMaterial.keys()]
        .sort((left, right) => {
            const leftId = BigInt(left);
            const rightId = BigInt(right);
            return leftId < rightId ? -1 : leftId > rightId ? 1 : 0;
        });

    for (const materialId of materialIds) {
        const materialResult = await client.query(
            'SELECT current_stock::text AS current_stock FROM materials WHERE id = $1 FOR UPDATE',
            [materialId]
        );
        const material = materialResult.rows[0];
        if (!material) {
            throw createOrderError('INVALID_MATERIAL', '配方包含不存在的原物料');
        }

        const requiredQuantity = consumptionByMaterial.get(materialId);
        const afterStock = toScaledInteger(material.current_stock, 3) - requiredQuantity;
        if (afterStock < 0n) {
            throw createOrderError(
                'INSUFFICIENT_STOCK',
                `原物料 ID ${materialId} 庫存不足`,
                422
            );
        }

        await client.query(
            'UPDATE materials SET current_stock = $1 WHERE id = $2',
            [fromScaledInteger(afterStock, 3), materialId]
        );
        await client.query(
            `
            INSERT INTO inventory_transactions (
                material_id,
                order_id,
                transaction_type,
                change_qty,
                after_qty
            )
            VALUES ($1, $2, '銷售扣庫', $3, $4)
            `,
            [
                materialId,
                orderId,
                fromScaledInteger(-requiredQuantity, 3),
                fromScaledInteger(afterStock, 3)
            ]
        );
    }
}

export async function restockCancelledOrderInventory(client, orderId) {
    const existingRestockResult = await client.query(
        `
        SELECT 1
        FROM inventory_transactions
        WHERE order_id = $1
          AND transaction_type = '取消回補'
        LIMIT 1
        `,
        [orderId]
    );

    if (existingRestockResult.rows.length > 0) {
        throw createOrderError(
            'INVALID_STATUS_TRANSITION',
            '此訂單已執行取消回補',
            422
        );
    }

    const salesTransactionsResult = await client.query(
        `
        SELECT
            material_id::text AS material_id,
            SUM(change_qty)::text AS change_qty
        FROM inventory_transactions
        WHERE order_id = $1
          AND transaction_type = '銷售扣庫'
        GROUP BY material_id
        ORDER BY material_id
        `,
        [orderId]
    );

    for (const transaction of salesTransactionsResult.rows) {
        const saleChange = toScaledInteger(transaction.change_qty, 3);
        if (saleChange >= 0n) {
            throw new Error('訂單銷售扣庫紀錄的數量必須為負數');
        }

        const materialResult = await client.query(
            'SELECT current_stock::text AS current_stock FROM materials WHERE id = $1 FOR UPDATE',
            [transaction.material_id]
        );
        const material = materialResult.rows[0];
        if (!material) {
            throw new Error('取消回補所需的原物料不存在');
        }

        const restockQuantity = -saleChange;
        const afterStock = toScaledInteger(material.current_stock, 3) + restockQuantity;
        await client.query(
            'UPDATE materials SET current_stock = $1 WHERE id = $2',
            [fromScaledInteger(afterStock, 3), transaction.material_id]
        );
        await client.query(
            `
            INSERT INTO inventory_transactions (
                material_id,
                order_id,
                transaction_type,
                change_qty,
                after_qty
            )
            VALUES ($1, $2, '取消回補', $3, $4)
            `,
            [
                transaction.material_id,
                orderId,
                fromScaledInteger(restockQuantity, 3),
                fromScaledInteger(afterStock, 3)
            ]
        );
    }

    return salesTransactionsResult.rows.length;
}
