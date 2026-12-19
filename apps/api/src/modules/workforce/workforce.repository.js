import { pool } from '../../config/database.js';

async function findPage(select, orderBy, params, { page, page_size }) {
    const { rows: [result] } = await pool.query(`
        WITH matches AS (${select})
        SELECT COALESCE((
            SELECT json_agg(paged)
            FROM (
                SELECT * FROM matches ORDER BY ${orderBy}
                LIMIT $${params.length + 1} OFFSET $${params.length + 2}
            ) AS paged
        ), '[]'::json) AS data,
        (SELECT count(*) FROM matches)::integer AS total
    `, [...params, page_size, (page - 1) * page_size]);

    return { data: result.data, meta: { page, page_size, total: result.total } };
}

export function findEmployees(filters) {
    return findPage(`
        SELECT id::text, emp_no, name, phone, job_title, to_char(hire_date, 'YYYY-MM-DD') AS hire_date, status
        FROM employees
        WHERE ($1::text IS NULL OR status = $1)
    `, 'emp_no', [filters.status], filters);
}

export async function insertEmployee({ emp_no, name, phone, job_title, hire_date, status }) {
    const { rows } = await pool.query(`
        INSERT INTO employees (emp_no, name, phone, job_title, hire_date, status)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id, emp_no, name, phone, job_title, to_char(hire_date, 'YYYY-MM-DD') AS hire_date, status
    `, [emp_no, name, phone, job_title, hire_date, status]);
    return rows[0];
}

export async function updateEmployee(id, { phone, job_title, status }) {
    const { rows } = await pool.query(`
        UPDATE employees SET
            phone = CASE WHEN $2::boolean THEN $3::varchar ELSE phone END,
            job_title = COALESCE($4, job_title),
            status = COALESCE($5, status)
        WHERE id = $1
        RETURNING id, emp_no, name, phone, job_title, to_char(hire_date, 'YYYY-MM-DD') AS hire_date, status
    `, [id, phone !== undefined, phone, job_title, status]);
    return rows[0];
}

export function findShifts(filters) {
    return findPage(`
        SELECT id::text, name, start_time, end_time
        FROM shifts
    `, 'start_time, name, id::bigint', [], filters);
}

export async function insertShift({ name, start_time, end_time }) {
    const { rows } = await pool.query(`
        INSERT INTO shifts (name, start_time, end_time)
        VALUES ($1, $2, $3)
        RETURNING id, name, start_time, end_time
    `, [name, start_time, end_time]);
    return rows[0];
}

export function findSchedules(filters) {
    return findPage(`
        SELECT s.id::text, s.employee_id::text, e.emp_no, e.name AS employee_name,
               s.shift_id::text, sh.name AS shift_name, sh.start_time, sh.end_time,
               to_char(s.work_date, 'YYYY-MM-DD') AS work_date
        FROM schedules AS s
        JOIN employees AS e ON e.id = s.employee_id
        JOIN shifts AS sh ON sh.id = s.shift_id
        WHERE s.work_date BETWEEN $1 AND $2
          AND ($3::bigint IS NULL OR s.employee_id = $3)
    `, 'work_date, emp_no, start_time, id::bigint',
    [filters.start_date, filters.end_date, filters.employee_id], filters);
}

export async function insertSchedules(client, schedules) {
    const { rows } = await client.query(`
        INSERT INTO schedules (employee_id, shift_id, work_date)
        SELECT employee_id, shift_id, work_date
        FROM jsonb_to_recordset($1) AS entries(employee_id bigint, shift_id bigint, work_date date)
        ORDER BY employee_id, shift_id, work_date
        RETURNING id, employee_id, shift_id, to_char(work_date, 'YYYY-MM-DD') AS work_date
    `, [JSON.stringify(schedules)]);
    return rows;
}

export async function deleteSchedule(id) {
    const { rows } = await pool.query('DELETE FROM schedules WHERE id = $1 RETURNING id', [id]);
    return rows[0];
}

export function findLeaveRequests(filters) {
    return findPage(`
        SELECT l.id::text, l.employee_id::text, e.emp_no, e.name AS employee_name,
               l.approver_id::text, l.leave_type, l.start_time, l.end_time, l.reason, l.status
        FROM leave_requests AS l
        JOIN employees AS e ON e.id = l.employee_id
        WHERE ($1::bigint IS NULL OR l.employee_id = $1)
          AND ($2::text IS NULL OR l.status = $2)
    `, 'start_time DESC, id::bigint DESC', [filters.employee_id, filters.status], filters);
}

export async function insertLeaveRequest(client, employeeId, { leave_type, start_time, end_time, reason }) {
    const { rows } = await client.query(`
        INSERT INTO leave_requests (employee_id, leave_type, start_time, end_time, reason)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING *
    `, [employeeId, leave_type, start_time, end_time, reason]);
    return rows[0];
}

export async function lockLeaveRequest(client, id) {
    const { rows } = await client.query('SELECT status FROM leave_requests WHERE id = $1 FOR UPDATE', [id]);
    return rows[0];
}

export async function reviewLeaveRequest(client, id, approverId, status) {
    const { rows } = await client.query(`
        UPDATE leave_requests SET status = $3, approver_id = $2
        WHERE id = $1
        RETURNING *
    `, [id, approverId, status]);
    return rows[0];
}
