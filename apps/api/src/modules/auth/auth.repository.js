import {pool} from "../../config/database.js";

export async function findUserByUsername(username) {
    const query = `
    SELECT
    u.id,
    u.username,
    u.password_hash,
    u.is_active,
    r.id AS role_id,
    r.name AS role_name,
    e.id AS employee_id,
    e.emp_no,
    e.name AS employee_name,
    e.job_title
    FROM users AS u
    JOIN roles AS r ON r.id = u.role_id
    LEFT JOIN employees AS e ON e.id = u.employee_id
    WHERE u.username = $1
    `;
    
    const result = await pool.query(query, [username]);

    return result.rows[0] ?? null;
}

export async function findPermissionsByRoleId(roleId) {
    const query =`
    SELECT p.code 
    FROM role_permissions AS rp
    JOIN permissions AS p ON p.id = rp.permission_id
    WHERE rp.role_id = $1
    ORDER BY p.code
    `;

    const result = await pool.query(query, [roleId]);

    return result.rows.map((row) => row.code);
}

export async function findActiveUserById(userId) { // 查找指定 ID 的使用者，並檢查是否啟用
  const result = await pool.query(
    'SELECT id FROM users WHERE id = $1 AND is_active = TRUE',
    [userId]
  );

  return result.rows[0] ?? null;
}

export async function findUserById(userId) { // 查找指定 ID 的使用者
  const query = `
  SELECT
    u.id,
    u.username,
    r.id AS role_id,
    r.name AS role_name,
    e.id AS employee_id,
    e.emp_no,
    e.name AS employee_name,
    e.job_title
  FROM users AS u
  JOIN roles AS r ON r.id = u.role_id
  LEFT JOIN employees AS e ON e.id = u.employee_id
  WHERE u.id = $1 AND u.is_active = TRUE
  `;

  const result = await pool.query(query, [userId]);

  return result.rows[0] ?? null;
}

export async function userHasPermission(userId, permissionCode) { // 檢查使用者是否具有指定的權限
  const query = `
  SELECT EXISTS (
  SELECT 1
  FROM users AS u
  JOIN role_permissions AS rp ON rp.role_id = u.role_id
  JOIN permissions AS p ON p.id = rp.permission_id
  WHERE u.id = $1 AND u.is_active = TRUE AND p.code = $2
) AS allowed
  `; 

  const result = await pool.query(query, [userId, permissionCode]);

  return result.rows[0].allowed;
}
