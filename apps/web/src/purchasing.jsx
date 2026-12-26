import { useRef, useState } from 'react';
import { useAction, useChoices, useResource } from './api.js';
import {
    Field, IdField, Notice, Pager, QueryContent, Table, formatAmount
} from './ui.jsx';

const poStatuses = ['草稿', '已下單', '部分驗收', '已驗收', '已取消'];
const readFields = event => Object.fromEntries(new FormData(event.currentTarget));
const amount = (key, title) => [key, title, row => formatAmount(row[key])];

function Suppliers({ can, action }) {
    const [page, setPage] = useState(1);
    const [draft, setDraft] = useState(null);
    const result = useResource('/suppliers', { page }, can('po:read'));

    function submit(event) {
        event.preventDefault();
        const body = readFields(event);
        for (const field of ['contact_person', 'phone', 'tax_id', 'payment_terms']) {
            if (body[field] === '') body[field] = null;
        }
        action.mutate({
            path: draft.id ? '/suppliers/' + draft.id : '/suppliers',
            method: draft.id ? 'PUT' : 'POST',
            body,
            idempotent: !draft.id
        }, { onSuccess: () => setDraft(null) });
    }

    const columns = [
        ['name', '供應商'], ['contact_person', '聯絡窗口'], ['phone', '電話'],
        ['tax_id', '統一編號'], ['payment_terms', '付款條件']
    ];
    if (can('po:write')) {
        columns.push(['edit', '操作', row => <button onClick={() => {
            action.reset();
            setDraft(row);
        }}>編輯</button>]);
    }

    return <div className="stack">
        {can('po:write') && draft && <section className="panel">
            <h2>{draft.id ? '編輯供應商' : '新增供應商'}</h2>
            <form key={draft.id ?? 'new'} onSubmit={submit} className="form-grid">
                {!draft.id && <Field label="供應商名稱">
                    <input name="name" maxLength={100} required />
                </Field>}
                <Field label="聯絡窗口"><input name="contact_person" maxLength={50}
                    defaultValue={draft.contact_person ?? ''} /></Field>
                <Field label="電話"><input name="phone" maxLength={30}
                    defaultValue={draft.phone ?? ''} /></Field>
                <Field label="統一編號"><input name="tax_id" maxLength={20}
                    defaultValue={draft.tax_id ?? ''} /></Field>
                {!draft.id && <Field label="付款條件"><input name="payment_terms" maxLength={100} /></Field>}
                <div className="form-actions">
                    <button className="primary" disabled={action.isPending}>儲存</button>
                    <button type="button" onClick={() => setDraft(null)}>取消</button>
                </div>
            </form>
        </section>}

        {can('po:read') ? <section className="panel">
            <div className="panel-heading">
                <h2>供應商清單</h2>
                {can('po:write') && <button className="primary" onClick={() => {
                    action.reset();
                    setDraft({});
                }}>新增供應商</button>}
            </div>
            <QueryContent query={result}>{response => <>
                <Table rows={response.data} columns={columns} />
                <Pager meta={response.meta} setPage={setPage} />
            }</>}</QueryContent>
        </section> : <p className="empty">此帳號沒有供應商查詢權限。</p>}
    </div>;
}

function PurchaseOrderEditor({
    order,
    action,
    can,
    suppliers,
    onCancel,
    onSaved
}) {
    const nextKey = useRef(0);
    const [items, setItems] = useState(() => order?.items.map(item => ({
        key: nextKey.current++,
        material_id: item.material_id,
        ordered_qty: item.ordered_qty,
        unit_price: item.unit_price
    })) ?? [{ key: nextKey.current++, material_id: '', ordered_qty: '', unit_price: '' }]);
    const materials = useChoices('/materials', can('inventory:read'));

    function updateItem(key, event) {
        const { name, value } = event.target;
        setItems(current => current.map(item => item.key === key
            ? { ...item, [name]: value }
            : item));
    }

    function submit(event) {
        event.preventDefault();
        const fields = readFields(event);
        const body = {
            expected_date: fields.expected_date || null,
            items: items.map(({ material_id, ordered_qty, unit_price }) => ({
                material_id,
                ordered_qty,
                unit_price
            }))
        };
        if (!order) body.supplier_id = fields.supplier_id;
        action.mutate({
            path: order ? '/purchase-orders/' + order.id : '/purchase-orders',
            method: order ? 'PUT' : 'POST',
            body,
            idempotent: !order
        }, { onSuccess: onSaved });
    }

    return <section className="panel">
        <h2>{order ? `編輯草稿 · ${order.po_no}` : '建立採購申請單'}</h2>
        <form onSubmit={submit} className="form-stack">
            <div className="form-grid">
                {!order && <IdField label="供應商" name="supplier_id"
                    options={can('po:read') ? suppliers : undefined} required />}
                <Field label="預計到貨日"><input name="expected_date" type="date"
                    defaultValue={order?.expected_date ?? ''} /></Field>
            </div>
            <h3>採購明細</h3>
            {items.map(item => <div className="batch-row" key={item.key}>
                <IdField label="原物料" name="material_id"
                    options={can('inventory:read') ? materials : undefined}
                    value={item.material_id}
                    onChange={event => updateItem(item.key, event)} required />
                <Field label="訂購數量">
                    <input name="ordered_qty" type="number" min="0.001" step="0.001"
                        value={item.ordered_qty} onChange={event => updateItem(item.key, event)} required />
                </Field>
                <Field label="單價">
                    <input name="unit_price" type="number" min="0" step="0.01"
                        value={item.unit_price} onChange={event => updateItem(item.key, event)} required />
                </Field>
                <button type="button" disabled={items.length === 1}
                    onClick={() => setItems(current => current.filter(line => line.key !== item.key))}>
                    移除此列
                </button>
            </div>)}
            <div className="button-row">
                <button type="button" onClick={() => setItems(current => [
                    ...current,
                    { key: nextKey.current++, material_id: '', ordered_qty: '', unit_price: '' }
                ])}>＋ 新增物料</button>
                <button className="primary" disabled={action.isPending}>儲存採購單</button>
                <button type="button" onClick={onCancel}>取消</button>
            </div>
        </form>
    </section>;
}

function ReceiveForm({ order, action, onCancel }) {
    const [quantities, setQuantities] = useState({});
    const [error, setError] = useState(null);
    const openItems = order.items.filter(item => Number(item.received_qty) < Number(item.ordered_qty));

    function submit(event) {
        event.preventDefault();
        const items = Object.entries(quantities)
            .filter(([, value]) => value !== '')
            .map(([purchase_order_item_id, receive_qty]) => ({
                purchase_order_item_id,
                receive_qty
            }));
        if (!items.length) {
            setError(new Error('請至少輸入一筆本次驗收數量'));
            return;
        }
        setError(null);
        action.mutate({
            path: `/purchase-orders/${order.id}/receive`,
            body: { items },
            idempotent: true
        }, { onSuccess: onCancel });
    }

    return <section className="panel">
        <h2>進貨驗收 · {order.po_no}</h2>
        <form onSubmit={submit} className="form-stack">
            {openItems.map(item => {
                const remaining = Number(item.ordered_qty) - Number(item.received_qty);
                return <div className="batch-row" key={item.id}>
                    <Field label="原物料"><input value={`${item.material_name}（${item.unit}）`} readOnly /></Field>
                    <Field label="尚未驗收">
                        <input value={remaining.toFixed(3)} readOnly />
                    </Field>
                    <Field label="本次驗收數量">
                        <input type="number" min="0.001" step="0.001" max={remaining}
                            value={quantities[item.id] ?? ''}
                            onChange={event => setQuantities(current => ({
                                ...current,
                                [item.id]: event.target.value
                            }))} />
                    </Field>
                    <span />
                </div>;
            })}
            <Notice error={error} />
            <div className="button-row">
                <button className="primary" disabled={action.isPending}>確認驗收</button>
                <button type="button" onClick={onCancel}>取消</button>
            </div>
        </form>
    </section>;
}

function PurchaseOrders({ can, action }) {
    const [page, setPage] = useState(1);
    const [filters, setFilters] = useState({});
    const [editor, setEditor] = useState(null);
    const [receiving, setReceiving] = useState(null);
    const suppliers = useChoices('/suppliers', can('po:read'));
    const result = useResource(
        '/purchase-orders',
        { ...filters, page },
        can('po:read')
    );

    function apply(event) {
        event.preventDefault();
        setFilters(readFields(event));
        setPage(1);
    }

    const columns = [
        ['po_no', '採購單號'], ['supplier_name', '供應商'], ['order_date', '採購日期'],
        ['expected_date', '預計到貨'], amount('total_amount', '採購金額'),
        ['status', '狀態'],
        ['items', '明細', row => row.items.map(item =>
            `${item.material_name} ${item.received_qty}/${item.ordered_qty} ${item.unit}`
        ).join('、')]
    ];
    if (can('po:write') || can('po:receive')) {
        columns.push(['actions', '操作', row => <div className="button-row">
            {can('po:write') && row.status === '草稿' && <>
                <button onClick={() => { action.reset(); setEditor(row); }}>編輯</button>
                <button disabled={action.isPending} onClick={() => action.mutate({
                    path: `/purchase-orders/${row.id}/submit`,
                    method: 'PATCH',
                    body: {},
                    idempotent: true
                })}>確認下單</button>
            </>}
            {can('po:receive') && ['已下單', '部分驗收'].includes(row.status)
                && <button onClick={() => { action.reset(); setReceiving(row); }}>進貨驗收</button>}
        </div>]);
    }

    return <div className="stack">
        {can('po:write') && <div className="panel-heading">
            <span />
            <button className="primary" onClick={() => {
                action.reset();
                setEditor({});
                setReceiving(null);
            }}>新增採購單</button>
        </div>}
        {editor && <PurchaseOrderEditor
            key={editor.id ?? 'new'}
            order={editor.id ? editor : null}
            action={action}
            can={can}
            suppliers={suppliers}
            onCancel={() => setEditor(null)}
            onSaved={() => { setEditor(null); setPage(1); }}
        />}
        {receiving && <ReceiveForm
            key={receiving.id}
            order={receiving}
            action={action}
            onCancel={() => setReceiving(null)}
        />}
        {can('po:read') ? <section className="panel">
            <h2>採購單清單</h2>
            <form onSubmit={apply} className="filters">
                <IdField label="供應商" name="supplier_id" options={suppliers} />
                <Field label="狀態"><select name="status" defaultValue="">
                    <option value="">全部</option>
                    {poStatuses.map(value => <option key={value}>{value}</option>)}
                </select></Field>
                <Field label="採購日期起"><input name="start_date" type="date" /></Field>
                <Field label="採購日期迄"><input name="end_date" type="date" /></Field>
                <button>查詢採購單</button>
            </form>
            <QueryContent query={result}>{response => <>
                <Table rows={response.data} columns={columns} />
                <Pager meta={response.meta} setPage={setPage} />
            }</>}</QueryContent>
        </section> : !editor && !receiving && <p className="empty">此帳號沒有採購單查詢權限。</p>}
    </div>;
}

export function Purchasing({ can }) {
    const [tab, setTab] = useState('purchase-orders');
    const action = useAction([
        '/suppliers',
        '/purchase-orders',
        '/materials',
        '/materials/low-stock',
        '/inventory/transactions'
    ]);
    const tabs = [
        (can('po:read') || can('po:write')) && ['suppliers', '供應商'],
        (can('po:read') || can('po:write') || can('po:receive')) && ['purchase-orders', '採購單']
    ].filter(Boolean);
    const activeTab = tabs.some(([key]) => key === tab) ? tab : tabs[0]?.[0];

    return <div className="stack">
        <Notice error={action.error}>{action.data?.message}</Notice>
        <nav className="tabs" aria-label="採購管理功能">
            {tabs.map(([key, title]) => <button key={key} aria-pressed={key === activeTab}
                onClick={() => setTab(key)}>{title}</button>)}
        </nav>
        {activeTab === 'suppliers' && <Suppliers can={can} action={action} />}
        {activeTab === 'purchase-orders' && <PurchaseOrders can={can} action={action} />}
    </div>;
}
