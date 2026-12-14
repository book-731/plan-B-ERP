import { pool } from '../../config/database.js';

export async function findCustomizationGroups({ page, pageSize }) {
    const offset = (page - 1) * pageSize;

    const [groupsResult, countResult] = await Promise.all([
        pool.query(
            `
            SELECT
                cg.id::text AS id,
                cg.name,
                cg.is_required,
                cg.max_selections,
                COALESCE(
                    (
                        SELECT json_agg(
                            json_build_object(
                                'id', co.id::text,
                                'name', co.name,
                                'material_id', co.material_id::text,
                                'extra_price', co.extra_price::text,
                                'consume_qty', co.consume_qty::text
                            )
                            ORDER BY co.id
                        )
                        FROM customization_options co
                        WHERE co.group_id = cg.id
                    ),
                    '[]'::json
                ) AS options
            FROM customization_groups cg
            ORDER BY cg.id
            LIMIT $1 OFFSET $2
            `,
            [pageSize, offset]
        ),
        pool.query('SELECT COUNT(*) FROM customization_groups')
    ]);

    return {
        groups: groupsResult.rows,
        total: Number(countResult.rows[0].count)
    };
}

export async function createCustomizationGroup({
    name,
    is_required,
    max_selections,
    options
}) {
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        const materialIds = options
            .map(option => option.material_id)
            .filter((materialId) => materialId !== undefined && materialId !== null); 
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

        const groupResult = await client.query(
            `
            INSERT INTO customization_groups (
                name,
                is_required,
                max_selections
            )
            VALUES ($1, $2, $3)
            RETURNING id, name, is_required, max_selections
            `,
            [name, is_required, max_selections]
        );

        const group = groupResult.rows[0];

        if (options.length > 0) {
            await client.query(
                `
                INSERT INTO customization_options (
                    group_id,
                    material_id,
                    name,
                    extra_price,
                    consume_qty
                )
                SELECT $1,
                       UNNEST($2::BIGINT[]),
                       UNNEST($3::TEXT[]),
                       UNNEST($4::NUMERIC[]),
                       UNNEST($5::NUMERIC[])
                `,
                [
                    group.id,
                    options.map(option => option.material_id ?? null),
                    options.map(option => option.name),
                    options.map(option => option.extra_price),
                    options.map(option => option.consume_qty)
                ]
            );
        }

        const optionsResult = await client.query(
            `
            SELECT
                id::text AS id,
                name,
                material_id::text AS material_id,
                extra_price::text AS extra_price,
                consume_qty::text AS consume_qty
            FROM customization_options
            WHERE group_id = $1
            ORDER BY id
            `,
            [group.id]
        );

        await client.query('COMMIT');

        return {
            id: group.id.toString(),
            name: group.name,
            is_required: group.is_required,
            max_selections: group.max_selections,
            options: optionsResult.rows
        };
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}
