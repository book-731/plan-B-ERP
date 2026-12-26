import { randomBytes } from 'node:crypto';
import { pool } from '../../config/database.js';

function failure(httpStatus, code, message) {
    return Object.assign(new Error(message), { httpStatus, code });
}

function toScaledInteger(value, scale) {
    const [whole, fraction = ''] = String(value).split('.');
    return BigInt(whole) * (10n ** BigInt(scale))
        + BigInt((fraction + '0'.repeat(scale)).slice(0, scale));
}

function fromScaledInteger(value, scale) {
    const factor = 10n ** BigInt(scale);
    return `${value / factor}.${String(value % factor).padStart(scale, '0')}`;
}

function makePurchaseOrderNumber(orderDate) {
    const datePart = orderDate.replace(/-/g, '');
    return `PO${datePart}${randomBytes(8).toString('hex').toUpperCase()}`;
}

export async function findSuppliers({ page, page_size }) {
    const result = await pool.query(
        `
        WITH matches AS (
            SELECT
                id::text AS id,
                name,
                contact_person,
                phone,
                tax_id,
                payment_terms
            FROM suppliers
        )
        SELECT
            COALESCE((
                SELECT json_agg(paged)
                FROM (
                    SELECT *
                    FROM matches
                    ORDER BY name, id::bigint
                    LIMIT $1 OFFSET $2
                ) AS paged
            ), '[]'::json) AS data,
            (SELECT count(*)::integer FROM matches) AS total
        `,
        [page_size, (page - 1) * page_size]
    );
    return {
        data: result.rows[0].data,
        meta: { page, page_size, total: result.rows[0].total }
    };
}

export async function insertSupplier(client, supplier) {
    const result = await client.query(
        `
        INSERT INTO suppliers (name, contact_person, phone, tax_id, payment_terms)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING
            id::text AS id,
            name,
            contact_person,
            phone,
            tax_id,
            payment_terms
        `,
        [
            supplier.name,
            supplier.contact_person,
            supplier.phone,
            supplier.tax_id,
            supplier.payment_terms
        ]
    );
    return result.rows[0];
}

export async function updateSupplier(id, changes) {
    const fields = ['contact_person', 'phone', 'tax_id'];
    const values = [id];
    const updates = fields.map(field => {
        values.push(changes[field] ?? null);
        const present = changes[field] !== undefined;
        values.push(present);
        const valueIndex = values.length - 1;
        const presentIndex = values.length;
        return `${field} = CASE WHEN $${presentIndex}::boolean THEN $${valueIndex} ELSE ${field} END`;
    });

    const result = await pool.query(
        `
        UPDATE suppliers
        SET ${updates.join(', ')}
        WHERE id = $1
        RETURNING
            id::text AS id,
            name,
            contact_person,
            phone,
            tax_id,
            payment_terms
        `,
        values
    );
    return result.rows[0] ?? null;
}

async function assertSupplierExists(client, supplierId) {
    const result = await client.query(
        'SELECT id FROM suppliers WHERE id = $1 FOR SHARE',
        [supplierId]
    );
    if (!result.rows[0]) {
        throw failure(404, 'RESOURCE_NOT_FOUND', '找不到指定的供應商');
    }
}

async function assertMaterialsExist(client, items) {
    const ids = [...new Set(items.map(item => item.material_id))];
    const result = await client.query(
        'SELECT id::text AS id FROM materials WHERE id = ANY($1::bigint[])',
        [ids]
    );
    if (result.rows.length !== ids.length) {
        throw failure(404, 'RESOURCE_NOT_FOUND', '採購明細包含不存在的原物料');
    }
}

async function insertPurchaseOrderItems(client, purchaseOrderId, items) {
    await client.query(
        `
        INSERT INTO purchase_order_items (
            purchase_order_id,
            material_id,
            ordered_qty,
            unit_price
        )
        SELECT $2, item.material_id, item.ordered_qty, item.unit_price
        FROM jsonb_to_recordset($1::jsonb) AS item(
            material_id bigint,
            ordered_qty numeric,
            unit_price numeric
        )
        ORDER BY item.material_id
        `,
        [JSON.stringify(items), purchaseOrderId]
    );
}

async function recalculatePurchaseOrderTotal(client, purchaseOrderId) {
    const totalResult = await client.query(
        `
        SELECT COALESCE(SUM(ROUND(ordered_qty * unit_price, 2)), 0)::text AS total_amount
        FROM purchase_order_items
        WHERE purchase_order_id = $1
        `,
        [purchaseOrderId]
    );
    const totalCents = toScaledInteger(totalResult.rows[0].total_amount, 2);
    if (totalCents > 999999999999n) {
        throw failure(
            422,
            'INVALID_PURCHASE_ORDER_AMOUNT',
            '採購金額超出資料庫可儲存範圍'
        );
    }
    await client.query(
        'UPDATE purchase_orders SET total_amount = $2 WHERE id = $1',
        [purchaseOrderId, fromScaledInteger(totalCents, 2)]
    );
}

export async function loadPurchaseOrder(client, id) {
    const result = await client.query(
        `
        SELECT
            po.id::text AS id,
            po.po_no,
            po.supplier_id::text AS supplier_id,
            s.name AS supplier_name,
            po.applicant_id::text AS applicant_id,
            to_char(po.order_date, 'YYYY-MM-DD') AS order_date,
            to_char(po.expected_date, 'YYYY-MM-DD') AS expected_date,
            po.total_amount::text AS total_amount,
            po.status,
            COALESCE((
                SELECT json_agg(
                    json_build_object(
                        'id', poi.id::text,
                        'material_id', poi.material_id::text,
                        'material_name', m.name,
                        'unit', m.unit,
                        'ordered_qty', poi.ordered_qty::text,
                        'received_qty', poi.received_qty::text,
                        'unit_price', poi.unit_price::text,
                        'subtotal', ROUND(poi.ordered_qty * poi.unit_price, 2)::text
                    )
                    ORDER BY poi.id
                )
                FROM purchase_order_items poi
                JOIN materials m ON m.id = poi.material_id
                WHERE poi.purchase_order_id = po.id
            ), '[]'::json) AS items
        FROM purchase_orders po
        JOIN suppliers s ON s.id = po.supplier_id
        WHERE po.id = $1
        `,
        [id]
    );
    return result.rows[0] ?? null;
}

export async function findPurchaseOrders(filters) {
    const values = [];
    const conditions = [];
    const addFilter = (sql, value) => {
        values.push(value);
        conditions.push(sql.replace('?', `$${values.length}`));
    };

    if (filters.supplier_id) addFilter('po.supplier_id = ?::bigint', filters.supplier_id);
    if (filters.status) addFilter('po.status = ?', filters.status);
    if (filters.start_date) addFilter('po.order_date >= ?::date', filters.start_date);
    if (filters.end_date) addFilter('po.order_date <= ?::date', filters.end_date);
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const result = await pool.query(
        `
        WITH matches AS (
            SELECT
                po.id::text AS id,
                po.po_no,
                po.supplier_id::text AS supplier_id,
                s.name AS supplier_name,
                po.applicant_id::text AS applicant_id,
                to_char(po.order_date, 'YYYY-MM-DD') AS order_date,
                to_char(po.expected_date, 'YYYY-MM-DD') AS expected_date,
                po.total_amount::text AS total_amount,
                po.status,
                COALESCE((
                    SELECT json_agg(
                        json_build_object(
                            'id', poi.id::text,
                            'material_id', poi.material_id::text,
                            'material_name', m.name,
                            'unit', m.unit,
                            'ordered_qty', poi.ordered_qty::text,
                            'received_qty', poi.received_qty::text,
                            'unit_price', poi.unit_price::text,
                            'subtotal', ROUND(poi.ordered_qty * poi.unit_price, 2)::text
                        )
                        ORDER BY poi.id
                    )
                    FROM purchase_order_items poi
                    JOIN materials m ON m.id = poi.material_id
                    WHERE poi.purchase_order_id = po.id
                ), '[]'::json) AS items
            FROM purchase_orders po
            JOIN suppliers s ON s.id = po.supplier_id
            ${where}
        )
        SELECT
            COALESCE((
                SELECT json_agg(paged)
                FROM (
                    SELECT *
                    FROM matches
                    ORDER BY order_date DESC, id::bigint DESC
                    LIMIT $${values.length + 1} OFFSET $${values.length + 2}
                ) AS paged
            ), '[]'::json) AS data,
            (SELECT count(*)::integer FROM matches) AS total
        `,
        [...values, filters.page_size, (filters.page - 1) * filters.page_size]
    );
    return {
        data: result.rows[0].data,
        meta: {
            page: filters.page,
            page_size: filters.page_size,
            total: result.rows[0].total
        }
    };
}

export async function createPurchaseOrder(client, applicantId, {
    supplier_id,
    expected_date,
    items
}) {
    await assertSupplierExists(client, supplier_id);
    await assertMaterialsExist(client, items);
    const dateResult = await client.query('SELECT CURRENT_DATE::text AS today');
    if (expected_date && expected_date < dateResult.rows[0].today) {
        throw failure(422, 'INVALID_EXPECTED_DATE', '預計到貨日不可早於採購日期');
    }

    const headerResult = await client.query(
        `
        INSERT INTO purchase_orders (
            po_no,
            supplier_id,
            applicant_id,
            expected_date
        )
        VALUES ($1, $2, $3, $4)
        RETURNING id::text AS id
        `,
        [
            makePurchaseOrderNumber(dateResult.rows[0].today),
            supplier_id,
            applicantId,
            expected_date ?? null
        ]
    );
    const id = headerResult.rows[0].id;
    await insertPurchaseOrderItems(client, id, items);
    await recalculatePurchaseOrderTotal(client, id);
    return loadPurchaseOrder(client, id);
}

export async function updatePurchaseOrder(client, id, { expected_date, items }) {
    const lockResult = await client.query(
        `
        SELECT status, order_date::text AS order_date
        FROM purchase_orders
        WHERE id = $1
        FOR UPDATE
        `,
        [id]
    );
    const purchaseOrder = lockResult.rows[0];
    if (!purchaseOrder) {
        throw failure(404, 'RESOURCE_NOT_FOUND', '找不到指定的採購單');
    }
    if (purchaseOrder.status !== '草稿') {
        throw failure(422, 'INVALID_STATUS_TRANSITION', '只有草稿狀態的採購單可以修改');
    }
    if (expected_date && expected_date < purchaseOrder.order_date) {
        throw failure(422, 'INVALID_EXPECTED_DATE', '預計到貨日不可早於採購日期');
    }

    if (expected_date !== undefined) {
        await client.query(
            'UPDATE purchase_orders SET expected_date = $2 WHERE id = $1',
            [id, expected_date]
        );
    }
    if (items) {
        await assertMaterialsExist(client, items);
        await client.query('DELETE FROM purchase_order_items WHERE purchase_order_id = $1', [id]);
        await insertPurchaseOrderItems(client, id, items);
        await recalculatePurchaseOrderTotal(client, id);
    }
    return loadPurchaseOrder(client, id);
}

export async function submitPurchaseOrder(client, id) {
    const result = await client.query(
        `
        UPDATE purchase_orders
        SET status = '已下單'
        WHERE id = $1 AND status = '草稿'
        RETURNING id::text AS id
        `,
        [id]
    );
    if (!result.rows[0]) {
        const current = await client.query(
            'SELECT status FROM purchase_orders WHERE id = $1',
            [id]
        );
        if (!current.rows[0]) {
            throw failure(404, 'RESOURCE_NOT_FOUND', '找不到指定的採購單');
        }
        throw failure(422, 'INVALID_STATUS_TRANSITION', '只有草稿狀態的採購單可以下單');
    }
    return loadPurchaseOrder(client, id);
}

export async function receivePurchaseOrder(client, id, items) {
    const poResult = await client.query(
        `
        SELECT status
        FROM purchase_orders
        WHERE id = $1
        FOR UPDATE
        `,
        [id]
    );
    const purchaseOrder = poResult.rows[0];
    if (!purchaseOrder) {
        throw failure(404, 'RESOURCE_NOT_FOUND', '找不到指定的採購單');
    }
    if (!['已下單', '部分驗收'].includes(purchaseOrder.status)) {
        throw failure(
            422,
            'INVALID_STATUS_TRANSITION',
            '只有已下單或部分驗收的採購單可以驗收'
        );
    }

    const itemIds = items.map(item => item.purchase_order_item_id);
    const itemResult = await client.query(
        `
        SELECT
            id::text AS id,
            material_id::text AS material_id,
            ordered_qty::text AS ordered_qty,
            received_qty::text AS received_qty
        FROM purchase_order_items
        WHERE purchase_order_id = $1 AND id = ANY($2::bigint[])
        ORDER BY material_id, id
        FOR UPDATE
        `,
        [id, itemIds]
    );
    if (itemResult.rows.length !== items.length) {
        throw failure(404, 'RESOURCE_NOT_FOUND', '驗收明細不屬於此採購單');
    }

    const itemsById = new Map(itemResult.rows.map(item => [item.id, item]));
    for (const requested of items) {
        const item = itemsById.get(requested.purchase_order_item_id);
        const newReceivedQty = toScaledInteger(item.received_qty, 3)
            + toScaledInteger(requested.receive_qty, 3);
        if (newReceivedQty > toScaledInteger(item.ordered_qty, 3)) {
            throw failure(
                422,
                'RECEIVE_QTY_EXCEEDS_ORDERED',
                '累計驗收數量不可超過訂購數量'
            );
        }
    }

    const materialIds = [...new Set(itemResult.rows.map(item => item.material_id))]
        .sort((left, right) => {
            const leftId = BigInt(left);
            const rightId = BigInt(right);
            return leftId < rightId ? -1 : leftId > rightId ? 1 : 0;
        });
    await client.query(
        'SELECT id FROM materials WHERE id = ANY($1::bigint[]) ORDER BY id FOR UPDATE',
        [materialIds]
    );

    for (const requested of items) {
        const item = itemsById.get(requested.purchase_order_item_id);
        await client.query(
            'UPDATE purchase_order_items SET received_qty = received_qty + $2::numeric WHERE id = $1',
            [item.id, requested.receive_qty]
        );
        const materialResult = await client.query(
            `
            UPDATE materials
            SET current_stock = current_stock + $2::numeric
            WHERE id = $1
            RETURNING current_stock::text AS after_qty
            `,
            [item.material_id, requested.receive_qty]
        );
        await client.query(
            `
            INSERT INTO inventory_transactions (
                material_id,
                purchase_order_id,
                transaction_type,
                change_qty,
                after_qty
            )
            VALUES ($1, $2, '進貨', $3, $4)
            `,
            [
                item.material_id,
                id,
                requested.receive_qty,
                materialResult.rows[0].after_qty
            ]
        );
    }

    const completionResult = await client.query(
        `
        SELECT COALESCE(bool_and(received_qty = ordered_qty), FALSE) AS complete
        FROM purchase_order_items
        WHERE purchase_order_id = $1
        `,
        [id]
    );
    const status = completionResult.rows[0].complete ? '已驗收' : '部分驗收';
    await client.query('UPDATE purchase_orders SET status = $2 WHERE id = $1', [id, status]);
    return loadPurchaseOrder(client, id);
}
