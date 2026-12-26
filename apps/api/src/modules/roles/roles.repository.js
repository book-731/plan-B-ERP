import { pool } from '../../config/database.js';

export async function findRoles({page, pageSize}){
    const offset = (page - 1) * pageSize; //意思是計算要跳過多少筆資料，這樣才能正確地分頁。假設每頁顯示 pageSize 筆資料，當頁數為 page 時，前面就會有 (page - 1) * pageSize 筆資料需要跳過。

    const [rolesResult, countResult] = await Promise.all([
        pool.query(
            `
            SELECT
                r.id::text AS id,
                r.name,
                r.description,
                COALESCE((
                    SELECT json_agg(rp.permission_id::text ORDER BY rp.permission_id)
                    FROM role_permissions rp
                    WHERE rp.role_id = r.id
                ), '[]'::json) AS permission_ids
            FROM roles r
            ORDER BY r.id
            LIMIT $1 OFFSET $2
            `,
            [pageSize, offset]
        ),
        pool.query('SELECT COUNT(*) FROM roles')
    ]);
    
    return {
        roles: rolesResult.rows,
        total: Number(countResult.rows[0].count)
    };
}

export async function findPermissions() {
    const result = await pool.query(
        `
        SELECT id::text AS id, code, name, module
        FROM permissions
        ORDER BY module, code
        `
    );
    return result.rows;
}

export async function createRole({name, description}) {
    const result = await pool.query(
        `
        INSERT INTO roles (name,description)
        VALUES ($1,$2)
        RETURNING id, name, description
        `, [name,description ?? null]
    );

    return result.rows[0];
}

export async function replaceRolePermissions(roleId, permissionIds) {
    const client = await pool.connect(); 

    try {
        await client.query('BEGIN'); // 開始

        const roleResult = await client.query(
            'SELECT id FROM roles WHERE id = $1 FOR UPDATE',
            [roleId]
        );

        if (!roleResult.rows[0]){
            const error = new Error("角色不存在");
            error.code = "RESOURCE_NOT_FOUND";
            throw error;
        }

        const uniquePermissionIds = [...new Set(permissionIds)]; // 移除重複的權限 ID
        const permissionResults = await client.query(
            `
            SELECT id 
            FROM permissions
            WHERE id = ANY($1::BIGINT[])
            `,[uniquePermissionIds]
        );

        if (permissionResults.rows.length !== uniquePermissionIds.length){
            const error = new Error("包含不存在的權限 ID");
            error.code = "INVALID_PERMISSION_IDS";
            throw error;
        }

        await client.query( // 刪除現有的角色權限
            'DELETE FROM role_permissions WHERE role_id = $1',
            [roleId]
        );

        if (uniquePermissionIds.length > 0) { // 如果有新的權限 ID，則插入新的角色權限
            await client.query(
                `
                INSERT INTO role_permissions (role_id,permission_id)
                SELECT $1, UNNEST($2::BIGINT[])
                ON CONFLICT DO NOTHING
                `,[roleId, uniquePermissionIds]
            );
        }

        await client.query('COMMIT'); // 提交

        return {
            role_id: roleId,
            permission_ids: uniquePermissionIds
        };
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}