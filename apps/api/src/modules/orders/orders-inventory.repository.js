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
