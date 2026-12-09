import { pool } from '../../config/database.js';

export async function findUsers({page, pageSize, roleId, isActive}) {
    const offset = (page - 1) * pageSize; // 計算要跳過多少筆資料，這樣才能正確地分頁。假設每頁顯示 pageSize 筆資料，當頁數為 page 時，前面就會有 (page - 1) * pageSize 筆資料需要跳過。
    const conditions = []; // 儲存查詢條件的陣列
    const  values = []; // 儲存查詢條件的值的陣列

    if (roleId != undefined) {
        values.push(roleId);
        conditions.push(`u.role_id = $${values.length}`); // 使用 $1, $2, ... 來對應 values 陣列中的值
    }

    if (isActive != undefined) {
        values.push(isActive); // 將 isActive 的值加入 values 陣列
        conditions.push(`u.is_active = $${values.length}`);
    }

    const whereClause = 
    conditions.length > 0 
    ? `WHERE ${conditions.join(' AND ')}` 
    : ''; // 如果有條件，則組合成 WHERE 子句，否則為空字串

    values.push(pageSize);
    const limitIndex = values.length; // 取得 LIMIT 的索引位置
    values.push(offset);
    const offsetIndex = values.length; // 取得 OFFSET 的索引位置

    const [usersResult, countResult] = await Promise.all([
        pool.query(
            `
            SELECT
            u.id,
            u.username,
            u.is_active,
            u.created_at,
            r.id AS role_id,
            r.name AS role_name,
            e.id AS employee_id,
            e.emp_no,
            e.name AS employee_name,
            e.job_title
            FROM users AS u
            JOIN roles AS r ON r.id = u.role_id
            LEFT JOIN employees AS e ON e.id = u.employee_id
            ${whereClause}
            ORDER BY u.id
            LIMIT $${limitIndex} OFFSET $${offsetIndex}
            `,
            values
        ),
        pool.query(
            `
            SELECT COUNT(*)
            FROM users AS u
            ${whereClause}
            `,
            values.slice(0, values.length - 2) // 這裡要傳入不包含 LIMIT 和 OFFSET 的值
        )
    ]);

    return {
        users: usersResult.rows,
        total: Number(countResult.rows[0].count)
    };
}

export async function createUser({username, passwordHash, roleId, employeeId}) {
    const result = await pool.query(
        `
        WITH new_user AS (
            INSERT INTO users (username, password_hash, role_id, employee_id)
            VALUES ($1,$2,$3,$4)
            RETURNING id
    )
        SELECT
            u.id,
            u.username,
            u.is_active,
            u.created_at,
            r.id AS role_id,
            r.name AS role_name,
            e.id AS employee_id,
            e.emp_no,
            e.name AS employee_name,
            e.job_title
        FROM new_user AS nu
        JOIN users AS u ON u.id = nu.id
        JOIN roles AS r ON r.id = u.role_id
        LEFT JOIN employees AS e ON e.id = u.employee_id
        `,
        [username, passwordHash, roleId, employeeId ?? null]
    );

    return result.rows[0];
}

export async function updateUser(userId,{
    roleId,
    passwordHash,
    isActive
}) {
    const values = [userId];
    const assignments = [];

    if (roleId !== undefined) {
        values.push(roleId);
        assignments.push(`role_id = $${values.length}`);
    }
    if (passwordHash !== undefined) {
        values.push(passwordHash);
        assignments.push(`password_hash = $${values.length}`);
    }
    if (isActive !== undefined) {
        values.push(isActive);
        assignments.push(`is_active = $${values.length}`);
    }

    if (assignments.length === 0) {
        throw new Error('至少需要提供一個欄位進行更新');
    }

    const result = await pool.query(
        `
        WITH updated_user AS (
            UPDATE users
            SET ${assignments.join(', ')}
            WHERE id = $1
            RETURNING id, username, is_active, created_at, role_id, employee_id
        )
        SELECT
            uu.id,
            uu.username,
            uu.is_active,
            uu.created_at,
            r.id AS role_id,
            r.name AS role_name,
            e.id AS employee_id,
            e.emp_no,
            e.name AS employee_name,
            e.job_title
        FROM updated_user AS uu
        JOIN roles AS r ON r.id = uu.role_id
        LEFT JOIN employees AS e ON e.id = uu.employee_id
        `,
        values
    );

    return result.rows[0] ?? null; // 如果找不到使用者，則回傳 null
}