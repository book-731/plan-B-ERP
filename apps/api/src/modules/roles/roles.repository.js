import { pool } from '../../config/database.js';

export async function findRoles({page, pageSize}){
    const offset = (page - 1) * pageSize; //意思是計算要跳過多少筆資料，這樣才能正確地分頁。假設每頁顯示 pageSize 筆資料，當頁數為 page 時，前面就會有 (page - 1) * pageSize 筆資料需要跳過。

    const [rolesResult, countResult] = await Promise.all([
        pool.query(
            `
            SELECT id, name, description
            FROM roles
            ORDER BY id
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