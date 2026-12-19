import { businessTimeZone } from '../../config/business-time.js';
import { pool } from '../../config/database.js';

// 結束日期包含當天，SQL 使用隔日凌晨作為排他的上界。
const reportBounds = `
    SELECT $1::date::timestamp AT TIME ZONE $3 AS start_at,
           ($2::date + 1)::timestamp AT TIME ZONE $3 AS end_at
`;

export async function findSalesReport({ start_date, end_date, group_by, category_id }) {
    const { rows: [result] } = await pool.query(`
        WITH bounds AS (${reportBounds}), completed AS (
            SELECT o.id, o.created_at, o.total_amount
            FROM orders AS o CROSS JOIN bounds
            WHERE o.status = '已完成'
              AND o.created_at >= bounds.start_at AND o.created_at < bounds.end_at
              AND ($5::bigint IS NULL OR EXISTS (
                  SELECT 1
                  FROM order_items AS oi
                  JOIN menu_items AS mi ON mi.id = oi.menu_item_id
                  WHERE oi.order_id = o.id AND mi.category_id = $5
              ))
        ), trend AS (
            SELECT to_char(date_trunc($4, created_at AT TIME ZONE $3), 'YYYY-MM-DD') AS date,
                   round(sum(total_amount), 2)::text AS revenue,
                   count(*)::integer AS orders
            FROM completed GROUP BY 1
        ), top_items AS (
            SELECT mi.id::text AS menu_item_id, mi.name,
                   sum(oi.quantity) AS total_qty,
                   round(sum(oi.subtotal), 2)::text AS total_sales
            FROM completed AS o
            JOIN order_items AS oi ON oi.order_id = o.id
            JOIN menu_items AS mi ON mi.id = oi.menu_item_id
            WHERE ($5::bigint IS NULL OR mi.category_id = $5)
            GROUP BY mi.id
            ORDER BY sum(oi.quantity) DESC, sum(oi.subtotal) DESC, mi.id
            LIMIT 10
        ), payments_by_method AS (
            SELECT p.payment_method, sum(p.amount) AS amount
            FROM completed AS o
            JOIN payments AS p ON p.order_id = o.id
            GROUP BY p.payment_method
        ), payment_breakdown AS (
            SELECT payment_method, round(amount, 2)::text AS amount,
                   coalesce(round(amount * 100 / nullif(sum(amount) OVER (), 0), 2), 0.00)::text AS percentage
            FROM payments_by_method
        )
        SELECT jsonb_build_object(
            'summary', (
                SELECT jsonb_build_object(
                    'total_revenue', coalesce(round(sum(total_amount), 2), 0.00)::text,
                    'completed_orders', count(*),
                    'average_order_value', coalesce(round(avg(total_amount), 2), 0.00)::text
                )
                FROM completed
            ),
            'daily_trend', coalesce((SELECT jsonb_agg(t ORDER BY t.date) FROM trend AS t), '[]'::jsonb),
            'top_selling_items', coalesce((
                SELECT jsonb_agg(i ORDER BY total_qty DESC, total_sales::numeric DESC, menu_item_id::bigint)
                FROM top_items AS i
            ), '[]'::jsonb),
            'payment_breakdown', coalesce((
                SELECT jsonb_agg(p ORDER BY amount::numeric DESC, payment_method)
                FROM payment_breakdown AS p
            ), '[]'::jsonb)
        ) AS data
    `, [start_date, end_date, businessTimeZone, group_by, category_id]);
    return result.data;
}

export async function findInventoryUsageReport({ start_date, end_date, category }) {
    const { rows: [result] } = await pool.query(`
        WITH bounds AS (${reportBounds}), scoped_materials AS (
            SELECT id, name, category, unit, current_stock, safety_stock
            FROM materials
            WHERE ($4::text IS NULL OR category = $4)
        ), activity AS (
            SELECT t.material_id,
                   -sum(t.change_qty) FILTER (WHERE t.transaction_type IN ('銷售扣庫', '取消回補')) AS net_sales_usage,
                   -sum(t.change_qty) FILTER (WHERE t.transaction_type = '耗損') AS waste_qty,
                   -sum(t.change_qty) FILTER (WHERE t.transaction_type = '領料') AS issued_qty,
                   sum(t.change_qty * poi.unit_price) FILTER (WHERE t.transaction_type = '進貨') AS received_amount
            FROM inventory_transactions AS t
            JOIN scoped_materials AS m ON m.id = t.material_id
            LEFT JOIN purchase_order_items AS poi
                ON poi.purchase_order_id = t.purchase_order_id AND poi.material_id = t.material_id
            CROSS JOIN bounds
            WHERE t.created_at >= bounds.start_at AND t.created_at < bounds.end_at
            GROUP BY t.material_id
        ), usage AS (
            SELECT m.id AS material_id, m.name, m.category, m.unit, m.current_stock, m.safety_stock,
                   m.current_stock <= m.safety_stock AS low_stock,
                   coalesce(a.net_sales_usage, 0.000) AS net_sales_usage,
                   coalesce(a.waste_qty, 0.000) AS waste_qty,
                   coalesce(a.issued_qty, 0.000) AS issued_qty,
                   coalesce(a.received_amount, 0.00) AS received_amount
            FROM scoped_materials AS m LEFT JOIN activity AS a ON a.material_id = m.id
        ), usage_by_unit AS (
            SELECT unit, sum(net_sales_usage)::text AS net_sales_usage,
                   sum(waste_qty)::text AS waste_qty, sum(issued_qty)::text AS issued_qty
            FROM usage GROUP BY unit
        ), detail AS (
            SELECT material_id::text, name, category, unit, current_stock::text, safety_stock::text,
                   low_stock, net_sales_usage::text, waste_qty::text, issued_qty::text,
                   round(received_amount, 2)::text AS received_amount
            FROM usage
        )
        SELECT jsonb_build_object(
            'summary', (
                SELECT jsonb_build_object(
                    'purchase_received_amount', coalesce(round(sum(received_amount), 2), 0.00)::text,
                    'low_stock_count', count(*) FILTER (WHERE low_stock)
                ) FROM usage
            ),
            'usage_by_unit', coalesce((SELECT jsonb_agg(u ORDER BY unit) FROM usage_by_unit AS u), '[]'::jsonb),
            'materials', coalesce((SELECT jsonb_agg(d ORDER BY category, name, material_id::bigint) FROM detail AS d), '[]'::jsonb)
        ) AS data
    `, [start_date, end_date, businessTimeZone, category]);
    return result.data;
}

export async function findAttendanceReport({ start_date, end_date, employee_id }) {
    const { rows } = await pool.query(`
        WITH bounds AS (${reportBounds}), attendance_totals AS (
            SELECT a.employee_id,
                   sum(extract(epoch FROM
                       least(a.clock_out, bounds.end_at) - greatest(a.clock_in, bounds.start_at)
                   ) / 3600) FILTER (WHERE a.clock_out > bounds.start_at AND a.status <> '缺勤') AS worked_hours,
                   count(*) FILTER (WHERE a.clock_in >= bounds.start_at AND a.status = '正常') AS normal_count,
                   count(*) FILTER (WHERE a.clock_in >= bounds.start_at AND a.status = '遲到') AS late_count,
                   count(*) FILTER (WHERE a.clock_in >= bounds.start_at AND a.status = '早退') AS early_leave_count,
                   count(*) FILTER (WHERE a.clock_in >= bounds.start_at AND a.status = '加班') AS overtime_count,
                   count(*) FILTER (WHERE a.clock_in >= bounds.start_at AND a.status = '缺勤') AS absent_count
            FROM attendances AS a CROSS JOIN bounds
            WHERE a.clock_in < bounds.end_at
              AND (a.clock_in >= bounds.start_at OR a.clock_out > bounds.start_at)
              AND ($4::bigint IS NULL OR a.employee_id = $4)
            GROUP BY a.employee_id
        ), leave_totals AS (
            SELECT l.employee_id, sum(extract(epoch FROM
                least(l.end_time, bounds.end_at) - greatest(l.start_time, bounds.start_at)
            ) / 3600) AS approved_leave_hours
            FROM leave_requests AS l CROSS JOIN bounds
            WHERE l.status = '已核准'
              AND l.start_time < bounds.end_at AND l.end_time > bounds.start_at
              AND ($4::bigint IS NULL OR l.employee_id = $4)
            GROUP BY l.employee_id
        )
        SELECT e.id AS employee_id, e.emp_no, e.name,
               coalesce(round(a.worked_hours, 2), 0.00)::text AS worked_hours,
               coalesce(a.normal_count, 0)::integer AS normal_count,
               coalesce(a.late_count, 0)::integer AS late_count,
               coalesce(a.early_leave_count, 0)::integer AS early_leave_count,
               coalesce(a.overtime_count, 0)::integer AS overtime_count,
               coalesce(a.absent_count, 0)::integer AS absent_count,
               coalesce(round(l.approved_leave_hours, 2), 0.00)::text AS approved_leave_hours
        FROM employees AS e
        LEFT JOIN attendance_totals AS a ON a.employee_id = e.id
        LEFT JOIN leave_totals AS l ON l.employee_id = e.id
        WHERE ($4::bigint IS NULL OR e.id = $4)
        ORDER BY e.emp_no
    `, [start_date, end_date, businessTimeZone, employee_id]);
    return { employees: rows };
}
