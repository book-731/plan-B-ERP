import { useRef, useState } from 'react';
import { useAction, useChoices, useResource } from './api.js';
import {
    DateFields, Field, IdField, Notice, Pager, QueryContent, Status, Table, formatDateTime, today
} from './ui.jsx';

const employment = ['在職', '留職停薪', '離職'];
const leaveTypes = ['事假', '病假', '特休', '公假', '喪假', '其他'];
const approval = ['待審核', '已核准', '已駁回'];
const fields = event => Object.fromEntries(new FormData(event.currentTarget));

function RecordList({ query, columns, setPage }) {
    return <QueryContent query={query}>{response => <>
        <Table rows={response.data} columns={columns} />
        <Pager meta={response.meta} setPage={setPage} />
    </>}</QueryContent>;
}

export function Employees({ can }) {
    const [page, setPage] = useState(1);
    const [status, setStatus] = useState('');
    const [draft, setDraft] = useState(null);
    const employees = useResource('/employees', { page, status }, can('hr:read'));
    const action = useAction(['/employees']);
    const columns = [
        ['emp_no', '員工編號'], ['name', '姓名'], ['job_title', '職務'], ['phone', '電話'],
        ['hire_date', '到職日期'], ['status', '狀態', row => <Status value={row.status} />]
    ];
    if (can('hr:write')) columns.push(['edit', '操作', row => <button
        aria-label={'編輯 ' + row.name} onClick={() => { action.reset(); setDraft(row); }}>編輯</button>]);

    function submit(event) {
        event.preventDefault();
        const body = fields(event);
        body.phone = body.phone.trim() || null;
        action.mutate({
            path: draft.id ? '/employees/' + draft.id : '/employees',
            method: draft.id ? 'PUT' : 'POST',
            body
        }, { onSuccess: () => setDraft(null) });
    }

    return <div className="stack">
        <Notice error={action.error}>{action.data?.message}</Notice>
        {draft && <section className="panel">
            <h2>{draft.id ? '編輯員工 · ' + draft.name : '新增員工'}</h2>
            <form key={draft.id ?? 'new'} onSubmit={submit} className="form-grid">
                {!draft.id && <>
                    <Field label="員工編號"><input name="emp_no" maxLength={30} required /></Field>
                    <Field label="姓名"><input name="name" maxLength={100} required /></Field>
                    <Field label="到職日期"><input name="hire_date" type="date" defaultValue={today()} required /></Field>
                </>}
                <Field label="職務"><input name="job_title" maxLength={50} defaultValue={draft.job_title} required /></Field>
                <Field label="電話"><input name="phone" type="tel" maxLength={30} defaultValue={draft.phone ?? ''} /></Field>
                <Field label="在職狀態">
                    <select name="status" defaultValue={draft.status ?? '在職'}>
                        {employment.map(value => <option key={value}>{value}</option>)}
                    </select>
                </Field>
                <div className="form-actions">
                    <button className="primary" disabled={action.isPending}>儲存員工</button>
                    <button type="button" onClick={() => setDraft(null)}>取消</button>
                </div>
            </form>
        </section>}
        <section className="panel">
            <div className="panel-heading">
                <h2>員工名單</h2>
                {can('hr:write') && <button className="primary" onClick={() => { action.reset(); setDraft({}); }}>新增員工</button>}
            </div>
            {can('hr:read') ? <>
                <div className="filters">
                    <Field label="在職狀態">
                        <select value={status} onChange={event => { setStatus(event.target.value); setPage(1); }}>
                            <option value="">全部</option>
                            {employment.map(value => <option key={value}>{value}</option>)}
                        </select>
                    </Field>
                </div>
                <RecordList query={employees} columns={columns} setPage={setPage} />
            </> : <p className="empty">此角色沒有員工名單的查看權限。</p>}
        </section>
    </div>;
}

export function Shifts({ can }) {
    const [page, setPage] = useState(1);
    const shifts = useResource('/shifts', { page }, can('schedule:read'));
    const action = useAction(['/shifts']);

    function submit(event) {
        event.preventDefault();
        const form = event.currentTarget;
        action.mutate({ path: '/shifts', body: fields(event) }, { onSuccess: () => form.reset() });
    }

    return <div className="stack">
        {can('schedule:write') && <section className="panel">
            <h2>新增班別</h2>
            <form className="form-grid" onSubmit={submit}>
                <Field label="班別名稱"><input name="name" maxLength={50} required /></Field>
                <Field label="開始時間"><input name="start_time" type="time" required /></Field>
                <Field label="結束時間"><input name="end_time" type="time" required /></Field>
                <div className="form-actions"><button className="primary" disabled={action.isPending}>儲存班別</button></div>
            </form>
            <p className="hint">結束時間早於開始時間時，視為隔日下班。</p>
            <Notice error={action.error}>{action.data?.message}</Notice>
        </section>}
        {can('schedule:read') && <section className="panel">
            <h2>班別清單</h2>
            <RecordList query={shifts} setPage={setPage} columns={[
                ['name', '班別'], ['start_time', '開始時間'],
                ['end_time', '結束時間', row => row.end_time + (row.end_time < row.start_time ? '（隔日）' : '')]
            ]} />
        </section>}
    </div>;
}

function ScheduleBatch({ employees, shifts, action, onSaved }) {
    const nextId = useRef(1);
    const blank = key => ({ key, employee_id: '', shift_id: '', work_date: today() });
    const [rows, setRows] = useState(() => [blank(0)]);

    function change(key, event) {
        const { name, value } = event.target;
        setRows(current => current.map(row => row.key === key ? { ...row, [name]: value } : row));
    }

    function submit(event) {
        event.preventDefault();
        const schedules = rows.map(({ employee_id, shift_id, work_date }) => ({ employee_id, shift_id, work_date }));
        action.mutate({ path: '/schedules', body: { schedules }, idempotent: true }, { onSuccess: onSaved });
    }

    return <form onSubmit={submit} className="form-stack">
        {rows.map(row => <div key={row.key} className="batch-row">
            <Field label="上班日期"><input name="work_date" type="date" value={row.work_date}
                onChange={event => change(row.key, event)} required /></Field>
            <IdField label="員工" name="employee_id" options={employees} value={row.employee_id}
                onChange={event => change(row.key, event)} required />
            <IdField label="班別" name="shift_id" options={shifts} value={row.shift_id}
                onChange={event => change(row.key, event)} required />
            <button type="button" disabled={rows.length === 1}
                onClick={() => setRows(current => current.filter(item => item.key !== row.key))}>移除此列</button>
        </div>)}
        <div className="button-row">
            <button type="button" onClick={() => {
                const newRow = blank(nextId.current++);
                setRows(current => [...current, newRow]);
            }}>＋ 新增一列</button>
            <button className="primary" disabled={action.isPending}>儲存排班</button>
        </div>
    </form>;
}

export function Schedules({ can }) {
    const [filters, setFilters] = useState(() => ({
        start_date: today(),
        end_date: new Date(Date.parse(today()) + 7 * 86400000).toISOString().slice(0, 10)
    }));
    const [page, setPage] = useState(1);
    const [showBatch, setShowBatch] = useState(false);
    const schedules = useResource('/schedules', { ...filters, page }, can('schedule:read'));
    const employees = useChoices('/employees', can('hr:read'));
    const shifts = useChoices('/shifts', can('schedule:read') && showBatch);
    const action = useAction(['/schedules']);

    const columns = [
        ['work_date', '上班日期'], ['emp_no', '員工編號'], ['employee_name', '員工'], ['shift_name', '班別'],
        ['time', '工作時段', row => row.start_time.slice(0, 5) + '–' + row.end_time.slice(0, 5)
            + (row.end_time < row.start_time ? '（隔日）' : '')]
    ];
    if (can('schedule:write')) columns.push(['delete', '操作', row => <button className="danger"
        disabled={action.isPending}
        onClick={() => {
            if (window.confirm('刪除 ' + row.employee_name + ' 在 ' + row.work_date + ' 的排班？')) {
                action.mutate({ path: '/schedules/' + row.id, method: 'DELETE' });
            }
        }}>刪除</button>]);

    return <div className="stack">
        <Notice error={action.error}>{action.data?.message}</Notice>
        {can('schedule:write') && <section className="panel">
            <div className="panel-heading"><h2>批次排班</h2>
                <button className={showBatch ? '' : 'primary'} onClick={() => setShowBatch(!showBatch)}>
                    {showBatch ? '收起表單' : '新增排班'}
                </button>
            </div>
            {showBatch && <ScheduleBatch employees={employees} shifts={shifts} action={action}
                onSaved={() => { setShowBatch(false); setPage(1); }} />}
        </section>}
        {can('schedule:read') && <section className="panel">
            <h2>班表查詢</h2>
            <form className="filters" onSubmit={event => {
                event.preventDefault();
                setFilters(fields(event));
                setPage(1);
            }}>
                <DateFields start={filters.start_date} end={filters.end_date} />
                <IdField label="員工" name="employee_id" options={employees} />
                <button>查詢班表</button>
            </form>
            <RecordList query={schedules} columns={columns} setPage={setPage} />
        </section>}
    </div>;
}

export function Attendance({ user }) {
    const action = useAction(['/reports/attendance']);
    const punch = action.data?.data;

    return <section className="panel attendance">
        <h2>我的打卡</h2>
        {user.employee ? <>
            <p className="hint">{user.employee.emp_no} · {user.employee.name}</p>
            <div className="button-row">
                <button className="primary" disabled={action.isPending} onClick={() => action.mutate({
                    path: '/attendances/clock-in', body: {}, idempotent: true
                })}>上班打卡</button>
                <button disabled={action.isPending} onClick={() => action.mutate({
                    path: '/attendances/clock-out', body: {}, idempotent: true
                })}>下班打卡</button>
            </div>
            <Notice error={action.error}>{action.data?.message}</Notice>
            {punch && <dl className="punch-result">
                <div><dt>上班時間</dt><dd>{formatDateTime(punch.clock_in)}</dd></div>
                <div><dt>下班時間</dt><dd>{formatDateTime(punch.clock_out)}</dd></div>
                <div><dt>考勤狀態</dt><dd><Status value={punch.status} /></dd></div>
            </dl>}
        </> : <p className="empty">請由管理員將此帳號綁定員工資料後再打卡。</p>}
    </section>;
}

export function LeaveRequests({ can, user }) {
    const [filters, setFilters] = useState({});
    const [page, setPage] = useState(1);
    const leaves = useResource('/leave-requests', { ...filters, page }, can('hr:read'));
    const employees = useChoices('/employees', can('hr:read'));
    const action = useAction(['/leave-requests', '/reports/attendance']);
    const columns = [
        ['employee_name', '員工'], ['leave_type', '假別'],
        ['start_time', '開始時間', row => formatDateTime(row.start_time)],
        ['end_time', '結束時間', row => formatDateTime(row.end_time)],
        ['reason', '事由'], ['status', '審核狀態', row => <Status value={row.status} />]
    ];
    if (can('hr:approve')) columns.push(['review', '審核', row => row.status === '待審核'
        ? <div className="button-row">
            {['已核准', '已駁回'].map(status => <button key={status} disabled={action.isPending}
                className={status === '已駁回' ? 'danger' : ''}
                onClick={() => action.mutate({
                    path: '/leave-requests/' + row.id + '/review', method: 'PATCH', body: { status }, idempotent: true
                })}>{status.slice(1)}</button>)}
        </div>
        : '—']);

    function submit(event) {
        event.preventDefault();
        const form = event.currentTarget;
        const body = fields(event);
        body.start_time = new Date(body.start_time).toISOString();
        body.end_time = new Date(body.end_time).toISOString();
        body.reason = body.reason.trim() || null;
        action.mutate({ path: '/leave-requests', body, idempotent: true }, {
            onSuccess: () => { form.reset(); setPage(1); }
        });
    }

    return <div className="stack">
        <Notice error={action.error}>{action.data?.message}</Notice>
        {user.employee && <section className="panel">
            <h2>申請請假</h2>
            <p className="hint">請填寫裝置當地時間（{Intl.DateTimeFormat().resolvedOptions().timeZone}）。</p>
            <form className="form-grid" onSubmit={submit}>
                <Field label="假別"><select name="leave_type">{leaveTypes.map(value => <option key={value}>{value}</option>)}</select></Field>
                <Field label="開始時間"><input name="start_time" type="datetime-local" required /></Field>
                <Field label="結束時間"><input name="end_time" type="datetime-local" required /></Field>
                <Field label="事由" className="full"><textarea name="reason" rows={2} /></Field>
                <div className="form-actions"><button className="primary" disabled={action.isPending}>提交申請</button></div>
            </form>
        </section>}
        {can('hr:read') && <section className="panel">
            <h2>請假紀錄</h2>
            <form className="filters" onSubmit={event => {
                event.preventDefault();
                setFilters(fields(event));
                setPage(1);
            }}>
                <IdField label="員工" name="employee_id" options={employees} />
                <Field label="審核狀態"><select name="status">
                    <option value="">全部</option>
                    {approval.map(value => <option key={value}>{value}</option>)}
                </select></Field>
                <button>查詢請假</button>
            </form>
            <RecordList query={leaves} columns={columns} setPage={setPage} />
        </section>}
        {!user.employee && !can('hr:read') && <p className="empty">此帳號未綁定員工資料。</p>}
    </div>;
}
