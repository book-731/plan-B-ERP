import { businessTimeZone } from '../../config/business-time.js';

export async function lockEmployeeForUser(client, userId) {
    const { rows } = await client.query(`
        SELECT e.id
        FROM users AS u
        JOIN employees AS e ON e.id = u.employee_id
        WHERE u.id = $1 AND u.is_active
        FOR UPDATE OF e
    `, [userId]);
    return rows[0]?.id;
}

export async function hasOpenAttendance(client, employeeId) {
    const { rows: [result] } = await client.query(`
        SELECT EXISTS (
            SELECT 1 FROM attendances WHERE employee_id = $1 AND clock_out IS NULL
        ) AS open
    `, [employeeId]);
    return result.open;
}

export async function insertClockIn(client, employeeId) {
    const { rows } = await client.query(`
        WITH punch AS (
            SELECT clock_timestamp() AS punched_at
        ), selected_schedule AS (
            SELECT s.id, planned.starts_at
            FROM punch
            JOIN schedules AS s ON s.employee_id = $1
            JOIN shifts AS sh ON sh.id = s.shift_id
            CROSS JOIN LATERAL (
                SELECT
                    (s.work_date + sh.start_time) AT TIME ZONE $2 AS starts_at,
                    (s.work_date + sh.end_time +
                        CASE WHEN sh.end_time < sh.start_time THEN interval '1 day'
                             ELSE interval '0' END) AT TIME ZONE $2 AS ends_at,
                    (punch.punched_at AT TIME ZONE $2)::date AS today
            ) AS planned
            WHERE s.work_date = planned.today
               OR (s.work_date = planned.today - 1
                   AND punch.punched_at BETWEEN planned.starts_at AND planned.ends_at)
            ORDER BY (punch.punched_at BETWEEN planned.starts_at AND planned.ends_at) DESC,
                     abs(extract(epoch FROM punch.punched_at - planned.starts_at)), s.id
            LIMIT 1 FOR KEY SHARE OF s
        )
        INSERT INTO attendances (employee_id, schedule_id, clock_in, status)
        SELECT $1, scheduled.id, punch.punched_at,
               CASE WHEN punch.punched_at > scheduled.starts_at THEN '遲到' ELSE '正常' END
        FROM punch
        LEFT JOIN selected_schedule AS scheduled ON TRUE
        WHERE NOT EXISTS (
            SELECT 1 FROM attendances WHERE employee_id = $1 AND schedule_id = scheduled.id
        )
        RETURNING *
    `, [employeeId, businessTimeZone]);
    return rows[0];
}

export async function updateClockOut(client, employeeId) {
    const { rows } = await client.query(`
        WITH latest_open AS (
            SELECT a.id, clock_timestamp() AS punched_at,
                   (s.work_date + sh.end_time +
                       CASE WHEN sh.end_time < sh.start_time THEN interval '1 day'
                            ELSE interval '0' END) AT TIME ZONE $2 AS shift_end
            FROM attendances AS a
            LEFT JOIN schedules AS s ON s.id = a.schedule_id
            LEFT JOIN shifts AS sh ON sh.id = s.shift_id
            WHERE a.employee_id = $1 AND a.clock_out IS NULL
            ORDER BY a.clock_in DESC, a.id DESC
            LIMIT 1
        )
        UPDATE attendances AS a
        SET clock_out = latest_open.punched_at,
            status = CASE
                WHEN latest_open.punched_at < latest_open.shift_end THEN '早退'
                WHEN latest_open.punched_at > latest_open.shift_end THEN '加班'
                ELSE a.status
            END
        FROM latest_open
        WHERE a.id = latest_open.id AND a.clock_out IS NULL AND latest_open.punched_at > a.clock_in
        RETURNING a.*
    `, [employeeId, businessTimeZone]);
    return rows[0];
}
