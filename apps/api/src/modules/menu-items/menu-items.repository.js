import { pool } from '../../config/database.js';

export async function createMenuItem({
    category_id,
    name,
    price,
    image_url,
    is_combo,
    status,
    combo_items,
}) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        
        const categoryResult = await client.query(
            'SELECT id FROM categories WHERE id = $1',
            [category_id]
        );

        if (!categoryResult.rows[0]) {
            const error = new Error('指定的分類不存在');
            error.code = 'INVALID_CATEGORY_ID';
            throw error;
        }

        if (is_combo) {
            if (!combo_items || combo_items.length === 0) {
                const error = new Error('套餐項目必須包含 combo_items');
                error.code = 'INVALID_COMBO_ITEMS';
                throw error;
            }

            const includedItemIds = combo_items.map(item => item.included_item_id);
            const uniqueIncludedItemIds = [...new Set(includedItemIds)];

            const includedItemsResult = await client.query(
                'SELECT id FROM menu_items WHERE id = ANY($1::BIGINT[])',
                [uniqueIncludedItemIds]
            );

            if (includedItemsResult.rows.length !== uniqueIncludedItemIds.length) {
                const error = new Error('某些指定的 included_item_id 不存在');
                error.code = 'INVALID_COMBO_ITEMS';
                throw error;
            }
        }

        const menuItemResult = await client.query(
            `
            INSERT INTO menu_items(
                category_id,
                name,
                price,
                image_url,
                is_combo,
                status
            ) VALUES ($1, $2, $3, $4, $5, $6) 
            RETURNING id, category_id, name, price, image_url, is_combo, status
            `,
            [category_id, name, price, image_url ?? null, is_combo, status]
        );

        const menuItem = menuItemResult.rows[0]; // 取得新插入的餐點項目

        if (is_combo) { // 如果是套餐，插入 combo_items
            const Ids = combo_items.map(item => item.included_item_id);
            const quantities = combo_items.map(item => item.quantity);
            if (Ids.length !== quantities.length) {
                const error = new Error('套餐項目中的 included_item_id 與 quantity 數量不匹配');
                error.code = 'INVALID_COMBO_ITEMS';
                throw error;
            }
            await client.query(
                `
                INSERT INTO combo_items (
                combo_item_id,
                included_item_id,
                quantity
                )
                SELECT $1, UNNEST($2::BIGINT[]), UNNEST($3::INT[])
                `,
                [
                    menuItem.id,
                    combo_items.map((item) => item.included_item_id), 
                    combo_items.map((item) => item.quantity),
                ]
            );
        }

        await client.query('COMMIT');
        return menuItem;
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}

export async function findMenuItem({ page, pageSize }) {
    const offset = (page - 1) * pageSize;
    const [menuItemsResult, countResult] = await Promise.all([
        pool.query(
            `
            SELECT
                mi.id,
                mi.category_id,
                c.name AS category_name,
                mi.name,
                mi.price,
                mi.image_url,
                mi.is_combo,
                mi.status,
                COALESCE(
                    (
                        SELECT json_agg(
                            json_build_object(
                                'included_item_id', ci.included_item_id::text,
                                'quantity', ci.quantity
                            )
                            ORDER BY ci.included_item_id
                        )
                        FROM combo_items ci
                        WHERE ci.combo_item_id = mi.id
                    ),
                    '[]'::json
                ) AS combo_items,
                COALESCE(
                    (
                        SELECT json_agg(
                            json_build_object(
                                'group_id', cg.id::text,
                                'name', cg.name,
                                'is_required', cg.is_required,
                                'max_selections', cg.max_selections,
                                'options',
                                COALESCE(
                                    (
                                        SELECT json_agg(
                                            json_build_object(
                                                'id', co.id::text,
                                                'name', co.name,
                                                'extra_price', co.extra_price::text,
                                                'material_id', co.material_id::text,
                                                'consume_qty', co.consume_qty::text
                                            )
                                            ORDER BY co.id
                                        )
                                        FROM customization_options co
                                        WHERE co.group_id = cg.id
                                    ),
                                    '[]'::json
                                )
                            )
                            ORDER BY cg.id
                        )
                        FROM menu_item_customization_groups micg
                        JOIN customization_groups cg ON cg.id = micg.group_id
                        WHERE micg.menu_item_id = mi.id
                    ),
                    '[]'::json
                ) AS customization_groups
            FROM menu_items mi
            JOIN categories c ON mi.category_id = c.id
            ORDER BY mi.category_id, mi.id
            LIMIT $1 OFFSET $2
            `,
            [pageSize, offset]
        ),
        pool.query('SELECT COUNT(*) FROM menu_items')
    ]);

    return {
        menuItems: menuItemsResult.rows,
        total: Number(countResult.rows[0].count)
    };
}