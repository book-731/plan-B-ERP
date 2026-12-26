import { useState } from 'react';
import { useAction, useChoices, useResource } from './api.js';
import {
    Field, IdField, Notice, Pager, QueryContent, Table, formatAmount
} from './ui.jsx';

const categories = ['食材', '飲料', '包材'];
const transactionTypes = ['進貨', '領料', '耗損', '調整', '銷售扣庫', '取消回補'];
const formFields = event => Object.fromEntries(new FormData(event.currentTarget));
const amount = (key, title) => [key, title, row => formatAmount(row[key])];

function Materials({ can, action }) {
    const [page, setPage] = useState(1);
    const [category, setCategory] = useState('');
    const [draft, setDraft] = useState(null);
    const result = useResource('/materials', { page, category }, can('inventory:read'));

    function submit(event) {
        event.preventDefault();
        const body = formFields(event);
        action.mutate({
            path: draft.id ? '/materials/' + draft.id : '/materials',
            method: draft.id ? 'PUT' : 'POST',
            body,
            idempotent: !draft.id
        }, { onSuccess: () => setDraft(null) });
    }

    const columns = [
        ['name', '原物料'], ['category', '分類'], ['unit', '單位'],
        amount('current_stock', '目前庫存'),
        ['safety_stock', '安全存量', row => formatAmount(row.safety_stock)],
        ['low_stock', '庫存狀態', row => row.low_stock
            ? <span className="tag pending">低庫存</span>
            : <span className="tag positive">正常</span>]
    ];
    if (can('inventory:write')) {
        columns.push(['edit', '操作', row => <button onClick={() => {
            action.reset();
            setDraft(row);
        }}>編輯</button>]);
    }

    return <div className="stack">
        {can('inventory:write') && draft && <section className="panel">
            <h2>{draft.id ? '編輯原物料' : '新增原物料'}</h2>
            <form key={draft.id ?? 'new'} onSubmit={submit} className="form-grid">
                <Field label="名稱"><input name="name" maxLength={100} defaultValue={draft.name} required /></Field>
                {!draft.id && <Field label="分類"><select name="category" defaultValue="食材">
                    {categories.map(value => <option key={value}>{value}</option>)}
                </select></Field>}
                <Field label="單位"><input name="unit" maxLength={20} defaultValue={draft.unit} required /></Field>
                <Field label="安全存量"><input name="safety_stock" type="number" min="0"
                    step="0.001" defaultValue={draft.safety_stock ?? '0.000'} required /></Field>
                <div className="form-actions">
                    <button className="primary" disabled={action.isPending}>儲存</button>
                    <button type="button" onClick={() => setDraft(null)}>取消</button>
                </div>
            </form>
        </section>}

        {can('inventory:read') ? <section className="panel">
            <div className="panel-heading">
                <h2>原物料清單</h2>
                {can('inventory:write') && <button className="primary" onClick={() => {
                    action.reset();
                    setDraft({});
                }}>新增原物料</button>}
            </div>
            <div className="filters">
                <Field label="物料分類"><select value={category} onChange={event => {
                    setCategory(event.target.value);
                    setPage(1);
                }}>
                    <option value="">全部</option>
                    {categories.map(value => <option key={value}>{value}</option>)}
                </select></Field>
            </div>
            <QueryContent query={result}>{response => <>
                <Table rows={response.data} columns={columns} />
                <Pager meta={response.meta} setPage={setPage} />
            </>}</QueryContent>
        </section> : <p className="empty">此帳號沒有原物料查詢權限。</p>}
    </div>;
}

function LowStock({ can }) {
    const [page, setPage] = useState(1);
    const [category, setCategory] = useState('');
    const result = useResource('/materials/low-stock', { page, category }, can('inventory:read'));

    return <section className="panel">
        <h2>低庫存預警</h2>
        <div className="filters">
            <Field label="物料分類"><select value={category} onChange={event => {
                setCategory(event.target.value);
                setPage(1);
            }}>
                <option value="">全部</option>
                {categories.map(value => <option key={value}>{value}</option>)}
            </select></Field>
        </div>
        <QueryContent query={result}>{response => <>
            <Table rows={response.data} columns={[
                ['name', '原物料'], ['category', '分類'], ['unit', '單位'],
                amount('current_stock', '目前庫存'), amount('safety_stock', '安全存量')
            ]} />
            <Pager meta={response.meta} setPage={setPage} />
        </>}</QueryContent>
    </section>;
}

function Adjustment({ action, can }) {
    const materials = useChoices('/materials', can('inventory:read'));

    function submit(event) {
        event.preventDefault();
        const form = event.currentTarget;
        const body = formFields(event);
        action.mutate({
            path: '/inventory/adjustments',
            body,
            idempotent: true
        }, { onSuccess: () => form.reset() });
    }

    return <section className="panel">
        <h2>手動庫存異動</h2>
        <p className="hint">領料、耗損請輸入負數；盤點調整可輸入正數或負數。異動後庫存不得低於 0。</p>
        <form onSubmit={submit} className="form-grid">
            <IdField label="原物料" name="material_id"
                options={can('inventory:read') ? materials : undefined} required />
            <Field label="異動類型"><select name="transaction_type" defaultValue="領料">
                {['領料', '耗損', '調整'].map(value => <option key={value}>{value}</option>)}
            </select></Field>
            <Field label="異動數量"><input name="change_qty" type="number" step="0.001"
                min="-999999999.999" max="999999999.999" required /></Field>
            <div className="form-actions">
                <button className="primary" disabled={action.isPending}>確認異動</button>
            </div>
        </form>
    </section>;
}

function Transactions({ can }) {
    const [filters, setFilters] = useState({});
    const [page, setPage] = useState(1);
    const materials = useChoices('/materials', can('inventory:read'));
    const result = useResource(
        '/inventory/transactions',
        { ...filters, page },
        can('inventory:read')
    );

    function apply(event) {
        event.preventDefault();
        setFilters(formFields(event));
        setPage(1);
    }

    return <section className="panel">
        <h2>庫存異動流水</h2>
        <form onSubmit={apply} className="filters">
            <IdField label="原物料" name="material_id" options={materials} />
            <Field label="異動類型"><select name="transaction_type" defaultValue="">
                <option value="">全部</option>
                {transactionTypes.map(value => <option key={value}>{value}</option>)}
            </select></Field>
            <Field label="關聯訂單 ID"><input name="order_id" inputMode="numeric"
                pattern="[1-9][0-9]*" /></Field>
            <Field label="關聯採購單 ID"><input name="purchase_order_id" inputMode="numeric"
                pattern="[1-9][0-9]*" /></Field>
            <Field label="開始日期"><input name="start_date" type="date" /></Field>
            <Field label="結束日期"><input name="end_date" type="date" /></Field>
            <button>查詢流水</button>
        </form>
        <QueryContent query={result}>{response => <>
            <Table rows={response.data} columns={[
                ['created_at', '異動時間', row => new Date(row.created_at).toLocaleString('zh-TW')],
                ['material_name', '原物料'], ['material_category', '分類'],
                ['transaction_type', '異動類型'], amount('change_qty', '異動數量'),
                amount('after_qty', '異動後庫存'),
                ['reference', '關聯單號', row => row.order_id
                    ? '訂單 #' + row.order_id
                    : row.purchase_order_id ? '採購單 #' + row.purchase_order_id : '—']
            ]} />
            <Pager meta={response.meta} setPage={setPage} />
        </>}</QueryContent>
    </section>;
}

export function Inventory({ can }) {
    const [tab, setTab] = useState('materials');
    const action = useAction([
        '/materials',
        '/materials/low-stock',
        '/inventory/transactions'
    ]);
    const tabs = [
        (can('inventory:read') || can('inventory:write')) && ['materials', '原物料'],
        can('inventory:read') && ['low-stock', '低庫存預警'],
        can('inventory:write') && ['adjustment', '手動異動'],
        can('inventory:read') && ['transactions', '異動流水']
    ].filter(Boolean);
    const activeTab = tabs.some(([key]) => key === tab) ? tab : tabs[0]?.[0];

    return <div className="stack">
        <Notice error={action.error}>{action.data?.message}</Notice>
        <nav className="tabs" aria-label="庫存管理功能">
            {tabs.map(([key, title]) => <button key={key} aria-pressed={key === activeTab}
                onClick={() => setTab(key)}>{title}</button>)}
        </nav>
        {activeTab === 'materials' && <Materials can={can} action={action} />}
        {activeTab === 'low-stock' && <LowStock can={can} />}
        {activeTab === 'adjustment' && <Adjustment action={action} can={can} />}
        {activeTab === 'transactions' && <Transactions can={can} />}
    </div>;
}
