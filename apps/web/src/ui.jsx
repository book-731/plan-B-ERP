import { cloneElement, useId } from 'react';

export const businessTimeZone = import.meta.env.VITE_ERP_TIME_ZONE || 'Asia/Taipei';

const dayFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: businessTimeZone });
const momentFormat = new Intl.DateTimeFormat('zh-TW', {
    timeZone: businessTimeZone, dateStyle: 'short', timeStyle: 'short'
});

export function today() {
    return dayFormat.format(new Date());
}

export function formatDateTime(iso) {
    return iso ? momentFormat.format(new Date(iso)) : '—';
}

export function formatAmount(value) {
    return String(value).replace(/\B(?=(\d{3})+(?:\.|$))/g, ',');
}

export function Field({ label, className = '', children }) {
    const id = useId();
    return <div className={'field ' + className}>
        <label htmlFor={id}>{label}</label>
        {cloneElement(children, { id })}
    </div>;
}

export function IdField({ label, name, options, value, onChange, required = false }) {
    return options
        ? <Field label={label}>
            <select name={name} value={value} onChange={onChange} required={required}>
                <option value="">{required ? '請選擇' : '全部'}</option>
                {options.map(option => <option key={option.id} value={option.id}>
                    {option.emp_no ? option.emp_no + ' · ' : ''}{option.name}
                </option>)}
            </select>
        </Field>
        : <Field label={label + ' ID'}>
            <input name={name} value={value} onChange={onChange} inputMode="numeric"
                pattern="[1-9][0-9]*" required={required} />
        </Field>;
}

export function Notice({ error, children }) {
    if (!error && !children) return null;
    const issue = Array.isArray(error?.details) ? error.details[0] : null;
    return <p className={'notice ' + (error ? 'notice-error' : 'notice-success')} role={error ? 'alert' : 'status'}>
        {error ? error.message : children}
        {issue && <>（{issue.field && issue.field + '：'}{issue.message}）</>}
    </p>;
}

export function QueryContent({ query, children }) {
    if (query.isError) return <div className="query-error">
        <Notice error={query.error} />
        <button onClick={() => query.refetch()}>重新查詢</button>
    </div>;
    if (query.isPending) return <p className="empty" role="status">載入中…</p>;
    return children(query.data);
}

export function Table({ rows, columns, empty = '沒有符合條件的資料' }) {
    if (!rows.length) return <p className="empty">{empty}</p>;
    return <div className="table-scroll"><table>
        <thead><tr>{columns.map(([key, title]) => <th key={key} scope="col">{title}</th>)}</tr></thead>
        <tbody>{rows.map((row, index) => <tr key={row.id ?? row.employee_id ?? row.material_id ?? row.menu_item_id ?? index}>
            {columns.map(([key, , render]) => <td key={key}>{render ? render(row) : (row[key] ?? '—')}</td>)}
        </tr>)}</tbody>
    </table></div>;
}

export function Pager({ meta, setPage }) {
    const last = Math.ceil(meta.total / meta.page_size) || 1;
    if (last === 1 && meta.page === 1) return null;
    return <div className="pager" aria-label="分頁">
        <span>共 {meta.total} 筆 · 第 {meta.page}／{last} 頁</span>
        <button disabled={meta.page <= 1} onClick={() => setPage(meta.page - 1)}>上一頁</button>
        <button disabled={meta.page >= last} onClick={() => setPage(meta.page + 1)}>下一頁</button>
    </div>;
}

export function Status({ value }) {
    const tones = {
        '在職': 'positive', '已核准': 'positive', '正常': 'positive', '加班': 'positive',
        '待審核': 'pending', '留職停薪': 'pending', '遲到': 'pending', '早退': 'pending',
        '已駁回': 'negative', '離職': 'negative', '缺勤': 'negative'
    };
    return <span className={'tag ' + (tones[value] ?? '')}>{value}</span>;
}

export function DateFields({ start, end }) {
    return <>
        <Field label="開始日期"><input name="start_date" type="date" required defaultValue={start} /></Field>
        <Field label="結束日期"><input name="end_date" type="date" required defaultValue={end} /></Field>
    </>;
}
