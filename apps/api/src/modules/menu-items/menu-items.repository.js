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

export async function updateMenuItem(menuItemId, updates) {
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        const menuItemResult = await client.query( // 使用 FOR UPDATE 鎖定該餐點項目，避免同時更新
            'SELECT id, is_combo FROM menu_items WHERE id = $1 FOR UPDATE',
            [menuItemId]
        );

        if (!menuItemResult.rows[0]) { // 如果餐點不存在，拋出錯誤
            const error = new Error('餐點不存在');
            error.code = 'RESOURCE_NOT_FOUND';
            throw error;
        }

        if (updates.category_id !== undefined) { // 如果有更新 category_id，檢查該分類是否存在
            const categoryResult = await client.query(
                'SELECT id FROM categories WHERE id = $1',
                [updates.category_id]
            );

            if (!categoryResult.rows[0]) {
                const error = new Error('指定的分類不存在');
                error.code = 'INVALID_CATEGORY_ID';
                throw error;
            }
        }

        const effectiveIsCombo = updates.is_combo ?? menuItemResult.rows[0].is_combo; // 如果沒有提供 is_combo，使用現有的值

        if (effectiveIsCombo && updates.combo_items === undefined // 如果是套餐且沒有提供 combo_items，檢查現有的餐點是否有 combo_items
            && !menuItemResult.rows[0].is_combo) {
            const error = new Error('套餐項目必須包含 combo_items');
            error.code = 'INVALID_COMBO_ITEMS';
            throw error;
        }

        if (effectiveIsCombo && updates.combo_items !== undefined) { // 如果是套餐且提供了 combo_items，檢查 combo_items 是否有效
            if (updates.combo_items.length === 0) {
                const error = new Error('套餐項目必須包含 combo_items');
                error.code = 'INVALID_COMBO_ITEMS';
                throw error;
            }

            const includedItemIds = updates.combo_items.map(item => item.included_item_id); // 取得所有 included_item_id
            const uniqueIncludedItemIds = [...new Set(includedItemIds)]; // 取得唯一的 included_item_id

            if (uniqueIncludedItemIds.includes(menuItemId)) { // 如果套餐中包含自身，拋出錯誤
                const error = new Error('套餐不能包含自身');
                error.code = 'INVALID_COMBO_ITEMS';
                throw error;
            }

            const includedItemsResult = await client.query( // 檢查所有 included_item_id 是否存在
                'SELECT id FROM menu_items WHERE id = ANY($1::BIGINT[])',
                [uniqueIncludedItemIds]
            );

            if (includedItemsResult.rows.length !== uniqueIncludedItemIds.length) { // 如果有任何 included_item_id 不存在，拋出錯誤
                const error = new Error('某些指定的 included_item_id 不存在');
                error.code = 'INVALID_COMBO_ITEMS';
                throw error;
            }
        }

        const values = [menuItemId]; 
        const assignments = [];
        const fieldMap = { // 定義輸入欄位與資料庫欄位的對應關係
            category_id: 'category_id',
            name: 'name',
            price: 'price',
            image_url: 'image_url',
            is_combo: 'is_combo',
            status: 'status'
        };

        for (const [inputField, columnName] of Object.entries(fieldMap)) { // 將輸入欄位與資料庫欄位對應起來，並生成 SQL 更新語句
            if (updates[inputField] !== undefined) {
                values.push(updates[inputField]);
                assignments.push(`${columnName} = $${values.length}`);
            }
        }

        let updatedMenuItem = null; // 用於存儲更新後的餐點項目

        if (assignments.length > 0) {
            const updateResult = await client.query(
                `
                UPDATE menu_items
                SET ${assignments.join(', ')}
                WHERE id = $1
                RETURNING id, category_id, name, price, image_url, is_combo, status
                `,
                values
            );
            updatedMenuItem = updateResult.rows[0];
        } else {
            const result = await client.query(
                `
                SELECT id, category_id, name, price, image_url, is_combo, status
                FROM menu_items
                WHERE id = $1
                `,
                [menuItemId]
            );
            updatedMenuItem = result.rows[0];
        }

        if (effectiveIsCombo) { // 如果是套餐，更新 combo_items
            if (updates.combo_items !== undefined) {
                await client.query(
                    'DELETE FROM combo_items WHERE combo_item_id = $1',
                    [menuItemId]
                );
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
                        menuItemId,
                        updates.combo_items.map(item => item.included_item_id),
                        updates.combo_items.map(item => item.quantity)
                    ]
                );
            }
        } else {
            await client.query(
                'DELETE FROM combo_items WHERE combo_item_id = $1',
                [menuItemId]
            );
        }

        await client.query('COMMIT');
        return updatedMenuItem;
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}

export async function updateMenuItemStatus(menuItemId, status) {
    const result = await pool.query(
        `
        UPDATE menu_items
        SET status = $1
        WHERE id = $2
        RETURNING id, status
        `,
        [status, menuItemId]
    );

    return result.rows[0] ?? null;
}

export async function replaceMenuItemRecipes(menuItemId, recipes) {
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        const menuItemResult = await client.query(
            'SELECT id FROM menu_items WHERE id = $1 FOR UPDATE',
            [menuItemId]
        );

        if (!menuItemResult.rows[0]) {
            const error = new Error('餐點不存在');
            error.code = 'RESOURCE_NOT_FOUND';
            throw error;
        }

        const materialIds = recipes.map(recipe => recipe.material_id);
        const uniqueMaterialIds = [...new Set(materialIds)];

        if (uniqueMaterialIds.length > 0) {
            const materialsResult = await client.query(
                'SELECT id FROM materials WHERE id = ANY($1::BIGINT[])',
                [uniqueMaterialIds]
            );

            if (materialsResult.rows.length !== uniqueMaterialIds.length) {
                const error = new Error('包含不存在的原物料 ID');
                error.code = 'INVALID_MATERIAL_IDS';
                throw error;
            }
        }

        await client.query(
            'DELETE FROM menu_item_recipes WHERE menu_item_id = $1',
            [menuItemId]
        );

        if (recipes.length > 0) {
            await client.query(
                `
                INSERT INTO menu_item_recipes (
                    menu_item_id,
                    material_id,
                    quantity
                )
                SELECT $1,
                    UNNEST($2::BIGINT[]),
                    UNNEST($3::NUMERIC[])
                `,
                [
                    menuItemId,
                    recipes.map(recipe => recipe.material_id),
                    recipes.map(recipe => recipe.quantity)
                ]
            );
        }

        const result = await client.query(
            `
            SELECT
                material_id::text AS material_id,
                quantity::text AS quantity
            FROM menu_item_recipes
            WHERE menu_item_id = $1
            ORDER BY material_id
            `,
            [menuItemId]
        );

        await client.query('COMMIT');
        return result.rows;
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}

export async function findMenuItemRecipes(menuItemId) {
    const menuItemResult = await pool.query(
        'SELECT id FROM menu_items WHERE id = $1',
        [menuItemId]
    );

    if (!menuItemResult.rows[0]) {
        const error = new Error('餐點不存在');
        error.code = 'RESOURCE_NOT_FOUND';
        throw error;
    }

    const result = await pool.query(
        `
        SELECT
            recipe.material_id::text AS material_id,
            material.name AS material_name,
            material.unit,
            recipe.quantity::text AS quantity
        FROM menu_item_recipes AS recipe
        JOIN materials AS material ON material.id = recipe.material_id
        WHERE recipe.menu_item_id = $1
        ORDER BY material.name, recipe.material_id
        `,
        [menuItemId]
    );

    return result.rows;
}

export async function replaceMenuItemCustomizationGroups(menuItemId, groupIds) {
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        const menuItemResult = await client.query(
            'SELECT id FROM menu_items WHERE id = $1 FOR UPDATE',
            [menuItemId]
        );

        if (!menuItemResult.rows[0]) {
            const error = new Error('餐點不存在');
            error.code = 'RESOURCE_NOT_FOUND';
            throw error;
        }

        if (groupIds.length > 0) {
            const groupsResult = await client.query(
                'SELECT id FROM customization_groups WHERE id = ANY($1::BIGINT[])',
                [groupIds]
            );

            if (groupsResult.rows.length !== groupIds.length) {
                const error = new Error('包含不存在的客製化群組 ID');
                error.code = 'INVALID_GROUP_IDS';
                throw error;
            }
        }

        await client.query(
            'DELETE FROM menu_item_customization_groups WHERE menu_item_id = $1',
            [menuItemId]
        );

        if (groupIds.length > 0) {
            await client.query(
                `
                INSERT INTO menu_item_customization_groups (menu_item_id, group_id)
                SELECT $1, UNNEST($2::BIGINT[])
                `,
                [menuItemId, groupIds]
            );
        }

        const result = await client.query(
            `
            SELECT group_id::text AS group_id
            FROM menu_item_customization_groups
            WHERE menu_item_id = $1
            ORDER BY group_id
            `,
            [menuItemId]
        );

        await client.query('COMMIT');
        return result.rows.map(row => row.group_id);
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}