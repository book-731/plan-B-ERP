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
