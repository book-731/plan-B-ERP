import { useRef, useState } from 'react';
import { useAction, useChoices, useResource } from './api.js';
import {
    Field, Notice, Pager, QueryContent, Status, Table, formatAmount, formatDateTime
} from './ui.jsx';

const orderStatuses = ['待處理', '製作中', '已完成', '已取消'];
const orderTypes = ['內用', '外帶', '外送'];
const paymentMethods = ['現金', '信用卡', '行動支付', '轉帳'];
const formFields = event => Object.fromEntries(new FormData(event.currentTarget));
const centsPattern = /^\d+(?:\.\d{1,2})?$/;

function toCents(value) {
    if (!centsPattern.test(String(value))) return null;
    const [whole, fraction = ''] = String(value).split('.');
    return BigInt(whole) * 100n + BigInt((fraction + '00').slice(0, 2));
}

function showCents(value) {
    return formatAmount((value / 100n).toString()) + '.' + String(value % 100n).padStart(2, '0');
}

function paymentTotal(payments) {
    return payments.reduce((sum, payment) => sum + (toCents(payment.amount) ?? 0n), 0n);
}

function estimate(lines, menuItems, discount, serviceFee) {
    let subtotal = 0n;
    for (const line of lines) {
        const item = menuItems.find(choice => String(choice.id) === line.menu_item_id);
        if (!item || !/^[1-9]\d*$/.test(line.quantity)) continue;
        let unit = toCents(item.price) ?? 0n;
        for (const group of item.customization_groups ?? []) {
            for (const option of group.options ?? []) {
                if (line.optionIds.includes(String(option.id))) {
                    unit += toCents(option.extra_price) ?? 0n;
                }
            }
        }
        subtotal += unit * BigInt(line.quantity);
    }
    const discountCents = toCents(discount);
    const serviceCents = toCents(serviceFee);
    if (discountCents === null || serviceCents === null) return null;
    return { subtotal, total: subtotal - discountCents + serviceCents };
}

function blankLine(key) {
    return { key, menu_item_id: '', quantity: '1', optionIds: [] };
}

function OrderComposer({ menuItems, action, onCreated }) {
    const nextKey = useRef(1);
    const [lines, setLines] = useState(() => [blankLine(0)]);
    const [payments, setPayments] = useState([]);
    const [orderType, setOrderType] = useState('內用');
    const [discount, setDiscount] = useState('0.00');
    const [serviceFee, setServiceFee] = useState('0.00');
    const [tableNo, setTableNo] = useState('');
    const [formError, setFormError] = useState('');
    const total = estimate(lines, menuItems, discount, serviceFee)?.total;

    function updateLine(key, changes) {
        setLines(current => current.map(line => line.key === key ? { ...line, ...changes } : line));
    }

    function submit(event) {
        event.preventDefault();
        setFormError('');
        const items = [];
        for (const line of lines) {
            const menuItem = menuItems.find(item => String(item.id) === line.menu_item_id);
            if (!menuItem || !/^[1-9]\d*$/.test(line.quantity)
                || BigInt(line.quantity) > 2147483647n) {
                setFormError('請選擇餐點並輸入有效的正整數數量。');
                return;
            }
            for (const group of menuItem.customization_groups ?? []) {
                const count = (group.options ?? []).filter(option => line.optionIds.includes(String(option.id))).length;
                if ((group.is_required && count === 0) || count > group.max_selections) {
                    setFormError(`「${menuItem.name}」的客製化群組「${group.name}」選擇數量不符。`);
                    return;
                }
            }
            items.push({
                menu_item_id: line.menu_item_id,
                quantity: Number(line.quantity),
                customization_option_ids: line.optionIds
            });
        }

        const discountCents = toCents(discount);
        const serviceCents = toCents(serviceFee);
        if (discountCents === null || serviceCents === null || discountCents < 0n || serviceCents < 0n) {
            setFormError('折扣與服務費請輸入非負金額，最多兩位小數。');
            return;
        }
        const computed = estimate(lines, menuItems, discount, serviceFee);
        if (!computed || computed.total < 0n || discountCents > computed.subtotal) {
            setFormError('折扣不可大於餐點小計，訂單應付金額不可為負數。');
            return;
        }

        const enteredPayments = payments
            .filter(payment => payment.payment_method.trim() || payment.amount.trim())
            .map(payment => ({
                payment_method: payment.payment_method.trim(),
                amount: payment.amount.trim()
            }));
        if (enteredPayments.some(payment => !payment.payment_method || toCents(payment.amount) === null
            || toCents(payment.amount) <= 0n)) {
            setFormError('每筆付款都需要付款方式與大於 0 的有效金額。');
            return;
        }
        if (enteredPayments.length && paymentTotal(enteredPayments) !== computed.total) {
            setFormError('付款拆帳總額必須等於訂單應付金額；若要後結帳，請勿填寫付款。');
            return;
        }

        action.mutate({
            path: '/orders',
            body: {
                order_type: orderType,
                table_no: orderType === '內用' ? tableNo.trim() : null,
                discount_amount: discount,
                service_fee: serviceFee,
                items,
                payments: enteredPayments
            },
            idempotent: true
        }, {
            onSuccess: response => {
                setLines([blankLine(nextKey.current++)]);
                setPayments([]);
                setDiscount('0.00');
                setServiceFee('0.00');
                setTableNo('');
                onCreated(response.data?.id);
            }
        });
    }

    return <section className="panel">
        <h2>建立銷售訂單</h2>
        <form className="form-stack" onSubmit={submit}>
            <div className="form-grid">
                <Field label="訂單類型">
                    <select value={orderType} onChange={event => setOrderType(event.target.value)}>
                        {orderTypes.map(type => <option key={type}>{type}</option>)}
                    </select>
                </Field>
                {orderType === '內用' && <Field label="桌號">
                    <input value={tableNo} onChange={event => setTableNo(event.target.value)}
                        maxLength={20} required />
                </Field>}
                <Field label="折扣金額">
                    <input type="text" inputMode="decimal" value={discount}
                        onChange={event => setDiscount(event.target.value)} pattern="[0-9]+(\.[0-9]{1,2})?" required />
                </Field>
                <Field label="服務費">
                    <input type="text" inputMode="decimal" value={serviceFee}
                        onChange={event => setServiceFee(event.target.value)} pattern="[0-9]+(\.[0-9]{1,2})?" required />
                </Field>
            </div>

            <h3>餐點明細</h3>
            {lines.map(line => {
                const selectedItem = menuItems.find(item => String(item.id) === line.menu_item_id);
                return <div key={line.key} className="panel">
                    <div className="form-grid">
                        <Field label="餐點">
                            <select value={line.menu_item_id} required onChange={event => updateLine(line.key, {
                                menu_item_id: event.target.value, optionIds: []
                            })}>
                                <option value="">請選擇上架餐點</option>
                                {menuItems.filter(item => item.status === '上架').map(item =>
                                    <option key={item.id} value={item.id}>
                                        {item.name} · {formatAmount(item.price)}{item.is_combo ? ' · 套餐' : ''}
                                    </option>)}
                            </select>
                        </Field>
                        <Field label="數量">
                            <input type="number" min="1" max="2147483647" step="1" required
                                value={line.quantity} onChange={event => updateLine(line.key, { quantity: event.target.value })} />
                        </Field>
                        {selectedItem && <p className="hint">
                            {selectedItem.category_name} · 單價 {formatAmount(selectedItem.price)}
                        </p>}
                    </div>
                    {selectedItem?.customization_groups?.map(group => {
                        const selected = (group.options ?? []).filter(option => line.optionIds.includes(String(option.id))).length;
                        return <fieldset key={group.group_id} className="form-stack">
                            <legend>{group.name}{group.is_required ? '（必選）' : '（選填）'} · 最多 {group.max_selections} 項</legend>
                            <div className="button-row">
                                {(group.options ?? []).map(option => {
                                    const id = String(option.id);
                                    const checked = line.optionIds.includes(id);
                                    return <label key={id}>
                                        <input type="checkbox" checked={checked}
                                            disabled={!checked && selected >= group.max_selections}
                                            onChange={event => updateLine(line.key, {
                                                optionIds: event.target.checked
                                                    ? [...line.optionIds, id]
                                                    : line.optionIds.filter(optionId => optionId !== id)
                                            })} />
                                        {' '}{option.name}{(toCents(option.extra_price) ?? 0n) > 0n
                                            ? `（+${formatAmount(option.extra_price)}）` : ''}
                                    </label>;
                                })}
                            </div>
                        </fieldset>;
                    })}
                    <button type="button" disabled={lines.length === 1}
                        onClick={() => setLines(current => current.filter(item => item.key !== line.key))}>移除此餐點</button>
                </div>;
            })}
            <button type="button" onClick={() => {
                const line = blankLine(nextKey.current++);
                setLines(current => [...current, line]);
            }}>＋ 新增餐點</button>

            <div className="panel">
                <div className="panel-heading"><h3>付款拆帳（選填，後結帳可留空）</h3>
                    <button type="button" onClick={() => setPayments(current => [...current, { payment_method: '現金', amount: '' }])}>
                        ＋ 新增付款
                    </button>
                </div>
                {payments.map((payment, index) => <div className="form-grid" key={index}>
                    <Field label="付款方式"><input list="order-payment-methods" required maxLength={30}
                        value={payment.payment_method} onChange={event => setPayments(current => current.map((item, i) =>
                            i === index ? { ...item, payment_method: event.target.value } : item))} /></Field>
                    <Field label="付款金額"><input type="text" inputMode="decimal" pattern="[0-9]+(\.[0-9]{1,2})?"
                        required value={payment.amount} onChange={event => setPayments(current => current.map((item, i) =>
                            i === index ? { ...item, amount: event.target.value } : item))} /></Field>
                    <button type="button" onClick={() => setPayments(current => current.filter((_, i) => i !== index))}>移除付款</button>
                </div>)}
                <datalist id="order-payment-methods">
                    {paymentMethods.map(method => <option key={method} value={method} />)}
                </datalist>
            </div>
            <p className="hint">
                預估小計 {total === undefined ? '—' : showCents(estimate(lines, menuItems, discount, serviceFee).subtotal)}
                {' · '}應付 {total === undefined ? '—' : showCents(total)}
                {payments.length > 0 && total !== undefined && <> · 已拆帳 {showCents(paymentTotal(payments))}</>}
            </p>
            {formError && <p className="notice notice-error" role="alert">{formError}</p>}
            <Notice error={action.error}>{action.data?.message}</Notice>
            <div className="form-actions">
                <button className="primary" disabled={action.isPending}>
                    {action.isPending ? '建立中…' : '建立訂單'}
                </button>
            </div>
        </form>
    </section>;
}

function OrderDetail({ id, can, action }) {
    const detail = useResource('/orders/' + id, undefined, can('order:read'));
    const [paymentMethod, setPaymentMethod] = useState('現金');
    const [paymentAmount, setPaymentAmount] = useState('');
    const [paymentError, setPaymentError] = useState('');

    return <section className="panel">
        <div className="panel-heading"><h2>訂單明細</h2><strong>#{id}</strong></div>
        <QueryContent query={detail}>{response => {
            const order = response.data;
            const paid = paymentTotal(order.payments ?? []);
            const remaining = (toCents(order.total_amount) ?? 0n) - paid;
            const nextStatuses = order.status === '待處理' ? ['製作中'] : order.status === '製作中' ? ['已完成'] : [];
            if (order.status !== '已完成' && order.status !== '已取消') nextStatuses.push('已取消');
            const statusActions = can('order:status') ? nextStatuses.filter(status =>
                status !== '已取消' || can('order:cancel')) : [];
            const items = (order.items ?? []).map(item => ({
                ...item,
                customization_names: (item.customizations ?? []).map(option =>
                    `${option.group_name}：${option.option_name}`).join('、') || '—'
            }));
            return <div className="stack">
                <dl className="punch-result">
                    <div><dt>訂單編號</dt><dd>{order.order_no}</dd></div>
                    <div><dt>狀態</dt><dd><Status value={order.status} /></dd></div>
                    <div><dt>類型／桌號</dt><dd>{order.order_type}{order.table_no ? ` · ${order.table_no}` : ''}</dd></div>
                    <div><dt>建立時間</dt><dd>{formatDateTime(order.created_at)}</dd></div>
                    <div><dt>小計</dt><dd>{formatAmount(order.subtotal)}</dd></div>
                    <div><dt>折扣／服務費</dt><dd>{formatAmount(order.discount_amount)} / {formatAmount(order.service_fee)}</dd></div>
                    <div><dt>應付金額</dt><dd>{formatAmount(order.total_amount)}</dd></div>
                    <div><dt>已付款／未付</dt><dd>{showCents(paid)} / {showCents(remaining > 0n ? remaining : 0n)}</dd></div>
                </dl>
                <h3>餐點</h3>
                <Table rows={items} columns={[
                    ['menu_item_name', '餐點'], ['quantity', '數量'],
                    ['unit_price', '單價', row => formatAmount(row.unit_price)],
                    ['subtotal', '小計', row => formatAmount(row.subtotal)],
                    ['customization_names', '客製化']
                ]} />
                <h3>付款紀錄</h3>
                <Table rows={order.payments ?? []} columns={[
                    ['payment_method', '付款方式'],
                    ['amount', '金額', row => formatAmount(row.amount)],
                    ['paid_at', '付款時間', row => formatDateTime(row.paid_at)]
                ]} />
                {statusActions.length > 0 && <div className="button-row">
                    {statusActions.map(status => <button key={status}
                        className={status === '已取消' ? 'danger' : 'primary'}
                        disabled={action.isPending}
                        onClick={() => {
                            if (status === '已取消' && !window.confirm(`確定取消訂單 ${order.order_no}？系統將自動回補庫存。`)) return;
                            action.mutate({
                                path: '/orders/' + id + '/status',
                                method: 'PATCH',
                                body: { status },
                                idempotent: true
                            });
                        }}>{status === '已取消' ? '取消訂單' : `更新為${status}`}</button>)}
                </div>}
                {can('order:payment') && order.status !== '已取消' && remaining > 0n && <form className="form-grid"
                    onSubmit={event => {
                        event.preventDefault();
                        setPaymentError('');
                        const amount = paymentAmount.trim();
                        const amountCents = toCents(amount);
                        if (!paymentMethod.trim() || amountCents === null || amountCents <= 0n || amountCents > remaining) {
                            setPaymentError('請輸入有效付款方式與不超過未付餘額的金額。');
                            return;
                        }
                        action.mutate({
                            path: '/orders/' + id + '/payments',
                            body: { payment_method: paymentMethod.trim(), amount },
                            idempotent: true
                        }, { onSuccess: () => { setPaymentAmount(''); setPaymentError(''); } });
                    }}>
                    <Field label="新增付款方式"><input list="order-payment-methods-detail" maxLength={30}
                        value={paymentMethod} onChange={event => setPaymentMethod(event.target.value)} required /></Field>
                    <datalist id="order-payment-methods-detail">
                        {paymentMethods.map(method => <option key={method} value={method} />)}
                    </datalist>
                    <Field label={`付款金額（餘額 ${showCents(remaining)}）`}>
                        <input type="text" inputMode="decimal" pattern="[0-9]+(\.[0-9]{1,2})?"
                            value={paymentAmount} onChange={event => setPaymentAmount(event.target.value)} required />
                    </Field>
                    <button className="primary" disabled={action.isPending}>新增付款</button>
                    {paymentError && <p className="notice notice-error" role="alert">{paymentError}</p>}
                </form>}
                <Notice error={action.error}>{action.data?.message}</Notice>
            </div>;
        }}</QueryContent>
    </section>;
}

export function Orders({ can }) {
    const [filters, setFilters] = useState({});
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState('');
    const [selectedId, setSelectedId] = useState('');
    const orders = useResource('/orders', { ...filters, page, page_size: 20 }, can('order:read'));
    const menuItems = useChoices('/menu-items', can('order:create') && can('menu:read')) ?? [];
    const action = useAction(['/orders']);

    const columns = [
        ['order_no', '訂單編號', row => <button onClick={() => setSelectedId(row.id)}>{row.order_no}</button>],
        ['order_type', '類型'], ['table_no', '桌號'],
        ['status', '狀態', row => <Status value={row.status} />],
        ['total_amount', '應付', row => formatAmount(row.total_amount)],
        ['created_at', '建立時間', row => formatDateTime(row.created_at)],
        ['details', '查看', row => <button onClick={() => setSelectedId(row.id)}>明細</button>]
    ];

    return <div className="stack">
        {can('order:create') && (can('menu:read')
            ? <OrderComposer menuItems={menuItems} action={action} onCreated={id => {
                setPage(1);
                if (id) setSelectedId(String(id));
            }} />
            : <p className="empty">建立訂單需要「menu:read」權限以載入餐點及客製化選項。</p>)}

        {can('order:read') ? <section className="panel">
            <h2>訂單查詢</h2>
            <form className="filters" onSubmit={event => {
                event.preventDefault();
                setFilters(formFields(event));
                setPage(1);
            }}>
                <Field label="開始日期"><input name="start_date" type="date" /></Field>
                <Field label="結束日期"><input name="end_date" type="date" /></Field>
                <Field label="狀態"><select name="status" defaultValue="">
                    <option value="">全部</option>{orderStatuses.map(status => <option key={status}>{status}</option>)}
                </select></Field>
                <Field label="訂單類型"><select name="order_type" defaultValue="">
                    <option value="">全部</option>{orderTypes.map(type => <option key={type}>{type}</option>)}
                </select></Field>
                <Field label="桌號"><input name="table_no" maxLength={20} /></Field>
                <button>查詢</button>
            </form>
            <Field label="搜尋單號／ID（目前頁面）">
                <input value={search} onChange={event => setSearch(event.target.value.trim().toLowerCase())} />
            </Field>
            <QueryContent query={orders}>{response => {
                const rows = response.data.filter(order => !search
                    || String(order.id).toLowerCase().includes(search)
                    || order.order_no.toLowerCase().includes(search));
                return <>
                    <Table rows={rows} columns={columns} />
                    <Pager meta={response.meta} setPage={setPage} />
                </>;
            }}</QueryContent>
        </section> : <p className="empty">此帳號沒有訂單查詢權限。</p>}

        {selectedId && can('order:read') && <OrderDetail key={selectedId} id={selectedId} can={can} action={action} />}
    </div>;
}
