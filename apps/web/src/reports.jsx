import { useState } from 'react';
import { useChoices, useResource } from './api.js';
import { DateFields, Field, IdField, QueryContent, Table, formatAmount, today } from './ui.jsx';

const reportTypes = [
    ['sales', '銷售分析'],
    ['inventory-usage', '庫存耗用'],
    ['attendance', '出勤統計']
];
const amount = (key, title) => [key, title, row => formatAmount(row[key])];

function Metrics({ values }) {
    return <dl className="metrics">
        {values.map(([title, value]) => <div key={title}>
            <dt>{title}</dt><dd>{formatAmount(value)}</dd>
        </div>)}
    </dl>;
}

function Sales({ data, monthly }) {
    const { summary, daily_trend, payment_breakdown, top_selling_items } = data;
    const peak = daily_trend.reduce((max, row) => Math.max(max, Number(row.revenue)), 1);
    return <>
        <Metrics values={[
            ['總營業額', summary.total_revenue], ['已完成訂單', summary.completed_orders],
            ['平均客單價', summary.average_order_value]
        ]} />
        <section className="panel">
            <h2>{monthly ? '每月營收' : '每日營收'}</h2>
            {daily_trend.length === 0 ? <p className="empty">期間內沒有已完成訂單</p>
                : <ul className="trend" aria-label="營收與訂單數">
                    {daily_trend.map(row => <li key={row.date}>
                        <span>{monthly ? row.date.slice(0, 7) : row.date}</span>
                        <div className="bar-track" aria-hidden="true">
                            <div style={{ width: Number(row.revenue) / peak * 100 + '%' }} />
                        </div>
                        <strong>{formatAmount(row.revenue)}</strong><span>{row.orders} 筆</span>
                    </li>)}
                </ul>}
        </section>
        <div className="report-columns">
            <section className="panel">
                <h2>熱銷餐點前 10 名</h2>
                <Table rows={top_selling_items} columns={[
                    ['name', '餐點'], amount('total_qty', '銷售數量'), amount('total_sales', '明細銷售額')
                ]} />
            </section>
            <section className="panel">
                <h2>付款方式佔比</h2>
                <Table rows={payment_breakdown} columns={[
                    ['payment_method', '付款方式'], amount('amount', '付款金額'),
                    ['percentage', '佔比', row => row.percentage + '%']
                ]} />
            </section>
        </div>
    </>;
}

function Inventory({ data }) {
    return <>
        <Metrics values={[
            ['採購進貨金額', data.summary.purchase_received_amount], ['低庫存品項', data.summary.low_stock_count]
        ]} />
        <section className="panel">
            <h2>依單位彙總用量</h2>
            <Table rows={data.usage_by_unit} columns={[
                ['unit', '單位'], amount('net_sales_usage', '淨銷售耗用'),
                amount('waste_qty', '耗損量'), amount('issued_qty', '領料量')
            ]} />
        </section>
        <section className="panel">
            <h2>物料明細</h2>
            <Table rows={data.materials} columns={[
                ['name', '物料'], ['category', '分類'], ['unit', '單位'],
                amount('net_sales_usage', '淨銷售耗用'), amount('waste_qty', '耗損量'), amount('issued_qty', '領料量'),
                amount('received_amount', '進貨金額'),
                ['current_stock', '即時庫存', row => <span className={row.low_stock ? 'tag pending' : undefined}>
                    {formatAmount(row.current_stock)}{row.low_stock ? ' · 低庫存' : ''}
                </span>],
                amount('safety_stock', '安全庫存')
            ]} />
        </section>
    </>;
}

function AttendanceReport({ data }) {
    return <section className="panel">
        <h2>員工出勤明細</h2>
        <Table rows={data.employees} columns={[
            ['emp_no', '員工編號'], ['name', '姓名'], amount('worked_hours', '出勤時數'),
            ['normal_count', '正常'], ['late_count', '遲到'], ['early_leave_count', '早退'],
            ['overtime_count', '加班'], ['absent_count', '缺勤'],
            amount('approved_leave_hours', '核准請假時數')
        ]} />
    </section>;
}

function ReportView({ type, can }) {
    const [params, setParams] = useState(() => ({
        start_date: today().slice(0, 7) + '-01', end_date: today()
    }));
    const categories = useChoices('/categories', type === 'sales' && can('menu:read'));
    const employees = useChoices('/employees', type === 'attendance' && can('hr:read'));
    const result = useResource('/reports/' + type, params);

    function apply(event) {
        event.preventDefault();
        setParams(Object.fromEntries(new FormData(event.currentTarget)));
    }

    return <>
        <section className="panel">
            <h2>查詢條件</h2>
            <form onSubmit={apply} className="filters">
                <DateFields start={params.start_date} end={params.end_date} />
                {type === 'sales' && <>
                    <Field label="統計週期"><select name="group_by"><option value="day">每日</option>
                        <option value="month">每月</option></select></Field>
                    <IdField label="餐點分類" options={categories} name="category_id" />
                </>}
                {type === 'inventory-usage' && <Field label="物料分類">
                    <select name="category">
                        <option value="">全部</option>
                        {['食材', '飲料', '包材'].map(value => <option key={value}>{value}</option>)}
                    </select>
                </Field>}
                {type === 'attendance' && <IdField label="員工" options={employees} name="employee_id" />}
                <button className="primary">查詢報表</button>
            </form>
        </section>
        <QueryContent query={result}>{({ data }) => <>
            {type === 'sales' && <Sales data={data} monthly={params.group_by === 'month'} />}
            {type === 'inventory-usage' && <Inventory data={data} />}
            {type === 'attendance' && <AttendanceReport data={data} />}
        </>}</QueryContent>
    </>;
}

export function Reports({ can }) {
    const [type, setType] = useState('sales');
    return <div className="stack">
        <nav className="tabs" aria-label="報表類型">
            {reportTypes.map(([key, title]) => <button key={key} aria-pressed={key === type}
                onClick={() => setType(key)}>{title}</button>)}
        </nav>
        <ReportView key={type} type={type} can={can} />
    </div>;
}
