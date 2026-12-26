import { pool } from '../../config/database.js';

function pageResult(rows, page, pageSize) {
    const result = rows[0];
    return {
        data: result.data,
        meta: {
            page,
            page_size: pageSize,
            total: result.total
        }
    };
}

async function findPage(query, values, { page, page_size }) {
    const result = await pool.query(query, [
        ...values,
        page_size,
        (page - 1) * page_size
    ]);
    return pageResult(result.rows, page, page_size);
}

function materialQuery({ category, lowStock }) {
    return `
        WITH matches AS (
            SELECT
                id::text AS id,
                name,
                category,
                unit,
                current_stock::text AS current_stock,
                safety_stock::text AS safety_stock,
                current_stock <= safety_stock AS low_stock
            FROM materials
            WHERE ($1::text IS NULL OR category = $1)
              AND (NOT $2::boolean OR current_stock <= safety_stock)
        )
        SELECT
            COALESCE((
                SELECT json_agg(paged)
                FROM (
                    SELECT *
                    FROM matches
                    ORDER BY category, name, id::bigint
                    LIMIT $3 OFFSET $4
                ) AS paged
            ), '[]'::json) AS data,
            (SELECT count(*)::integer FROM matches) AS total
    `;
}

export function findMaterials(filters, lowStock = false) {
    return findPage(
        materialQuery({ category: filters.category, lowStock }),
        [filters.category ?? null, lowStock],
        filters
    );
}

export async function insertMaterial(
    { name, category, unit, safety_stock },
    client = pool
) {
    const result = await client.query(
        `
        INSERT INTO materials (name, category, unit, safety_stock)
        VALUES ($1, $2, $3, $4)
        RETURNING
            id::text AS id,
            name,
            category,
            unit,
            current_stock::text AS current_stock,
            safety_stock::text AS safety_stock,
            current_stock <= safety_stock AS low_stock
        `,
        [name, category, unit, safety_stock]
    );
    return result.rows[0];
}

export async function updateMaterial(id, changes) {
    const result = await pool.query(
        `
        UPDATE materials
        SET name = COALESCE($2, name),
            unit = COALESCE($3, unit),
            safety_stock = COALESCE($4, safety_stock)
        WHERE id = $1
        RETURNING
            id::text AS id,
            name,
            category,
            unit,
            current_stock::text AS current_stock,
            safety_stock::text AS safety_stock,
            current_stock <= safety_stock AS low_stock
        `,
        [id, changes.name ?? null, changes.unit ?? null, changes.safety_stock ?? null]
    );
    return result.rows[0] ?? null;
}

export async function insertInventoryAdjustment(client, {
    material_id,
    transaction_type,
    change_qty
}) {
    const materialResult = await client.query(
        `
        SELECT current_stock
        FROM materials
        WHERE id = $1
        FOR UPDATE
        `,
        [material_id]
    );
    const material = materialResult.rows[0];
    if (!material) {
        throw Object.assign(new Error('找不到指定的原物料'), {
            httpStatus: 404,
            code: 'RESOURCE_NOT_FOUND'
        });
    }

    const updatedResult = await client.query(
        `
        UPDATE materials
        SET current_stock = current_stock + $2::numeric
        WHERE id = $1
          AND current_stock + $2::numeric >= 0
        RETURNING current_stock::text AS after_qty
        `,
        [material_id, change_qty]
    );
    if (!updatedResult.rows[0]) {
        throw Object.assign(new Error('異動後庫存不可小於 0'), {
            httpStatus: 422,
            code: 'INSUFFICIENT_STOCK'
        });
    }

    const transactionResult = await client.query(
        `
        INSERT INTO inventory_transactions (
            material_id,
            transaction_type,
            change_qty,
            after_qty
        )
        VALUES ($1, $2, $3, $4)
        RETURNING
            id::text AS id,
            material_id::text AS material_id,
            transaction_type,
            change_qty::text AS change_qty,
            after_qty::text AS after_qty,
            created_at
        `,
        [
            material_id,
            transaction_type,
            change_qty,
            updatedResult.rows[0].after_qty
        ]
    );
    return transactionResult.rows[0];
}

export async function findInventoryTransactions(filters) {
    const values = [];
    const conditions = [];
    const addFilter = (sql, value) => {
        values.push(value);
        conditions.push(sql.replace('?', `$${values.length}`));
    };

    if (filters.material_id) addFilter('t.material_id = ?::bigint', filters.material_id);
    if (filters.transaction_type) addFilter('t.transaction_type = ?', filters.transaction_type);
    if (filters.order_id) addFilter('t.order_id = ?::bigint', filters.order_id);
    if (filters.purchase_order_id) {
        addFilter('t.purchase_order_id = ?::bigint', filters.purchase_order_id);
    }
    if (filters.start_date) {
        addFilter(
            "t.created_at >= (?::date::timestamp AT TIME ZONE 'Asia/Taipei')",
            filters.start_date
        );
    }
    if (filters.end_date) {
        addFilter(
            "t.created_at < ((?::date + 1)::timestamp AT TIME ZONE 'Asia/Taipei')",
            filters.end_date
        );
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await pool.query(
        `
        WITH matches AS (
            SELECT
                t.id::text AS id,
                t.material_id::text AS material_id,
                m.name AS material_name,
                m.category AS material_category,
                m.unit AS material_unit,
                t.transaction_type,
                t.change_qty::text AS change_qty,
                t.after_qty::text AS after_qty,
                t.order_id::text AS order_id,
                t.purchase_order_id::text AS purchase_order_id,
                t.created_at
            FROM inventory_transactions AS t
            JOIN materials AS m ON m.id = t.material_id
            ${where}
        )
        SELECT
            COALESCE((
                SELECT json_agg(paged)
                FROM (
                    SELECT *
                    FROM matches
                    ORDER BY created_at DESC, id::bigint DESC
                    LIMIT $${values.length + 1} OFFSET $${values.length + 2}
                ) AS paged
            ), '[]'::json) AS data,
            (SELECT count(*)::integer FROM matches) AS total
        `,
        [...values, filters.page_size, (filters.page - 1) * filters.page_size]
    );
    return pageResult(result.rows, filters.page, filters.page_size);
}
