import { useState } from 'react';
import { useAction, useChoices, useResource } from './api.js';
import { Field, IdField, Notice, Pager, QueryContent, Table, formatDateTime } from './ui.jsx';

const formFields = event => Object.fromEntries(new FormData(event.currentTarget));

export function Administration({ can }) {
    const [tab, setTab] = useState('roles');
    const [rolePage, setRolePage] = useState(1);
    const [userPage, setUserPage] = useState(1);
    const [roleDraft, setRoleDraft] = useState(null);
    const [userDraft, setUserDraft] = useState(null);
    const [filters, setFilters] = useState({ role_id: '', is_active: '' });
    const [permissionError, setPermissionError] = useState('');
    const [selectedPermissionIds, setSelectedPermissionIds] = useState([]);
    const [newUserOpen, setNewUserOpen] = useState(false);

    const roles = useResource('/roles', { page: rolePage }, can('role:read'));
    const roleChoices = useChoices('/roles', can('role:read'));
    const permissionQuery = useResource('/roles/permissions', undefined, can('role:read'));
    const permissionChoices = permissionQuery.data?.data ?? [];
    const users = useResource('/users', { ...filters, page: userPage }, can('user:read'));
    const employees = useChoices('/employees', can('hr:read') && newUserOpen);
    const roleAction = useAction(['/roles', '/users']);
    const userAction = useAction(['/users']);

    const tabs = [
        (can('role:read') || can('role:write')) && ['roles', '角色與權限'],
        (can('user:read') || can('user:write')) && ['users', '系統帳號']
    ].filter(Boolean);
    const activeTab = tabs.some(([key]) => key === tab) ? tab : tabs[0]?.[0];

    function createRole(event) {
        event.preventDefault();
        const form = event.currentTarget;
        const body = formFields(event);
        body.name = body.name.trim();
        body.description = body.description.trim();
        if (!body.description) delete body.description;
        roleAction.mutate({ path: '/roles', body, idempotent: true }, {
            onSuccess: () => form.reset()
        });
    }

    function savePermissions(event) {
        event.preventDefault();
        const values = formFields(event);
        const permissionIds = can('role:read')
            ? selectedPermissionIds.map(Number)
            : values.permission_ids.trim().split(/[,\s]+/).filter(Boolean).map(Number);
        if (!permissionIds.length || permissionIds.some(id => !Number.isInteger(id) || id < 1)) {
            setPermissionError('請輸入一個以上以逗號或空白分隔的正整數權限 ID。');
            return;
        }
        setPermissionError('');
        roleAction.mutate({
            path: '/roles/' + roleDraft.id + '/permissions',
            method: 'PUT',
            body: { permission_ids: [...new Set(permissionIds)] },
            idempotent: true
        }, { onSuccess: () => setRoleDraft(null) });
    }

    function createUser(event) {
        event.preventDefault();
        const form = event.currentTarget;
        const body = formFields(event);
        body.username = body.username.trim();
        body.role_id = Number(body.role_id);
        body.employee_id = body.employee_id ? Number(body.employee_id) : null;
        userAction.mutate({ path: '/users', body, idempotent: true }, {
            onSuccess: () => {
                form.reset();
                setNewUserOpen(false);
                setUserPage(1);
            }
        });
    }

    function updateUser(body) {
        userAction.mutate({
            path: '/users/' + userDraft.id,
            method: 'PATCH',
            body,
            idempotent: true
        }, { onSuccess: () => setUserDraft(null) });
    }

    const roleColumns = [
        ['id', 'ID'], ['name', '角色名稱'], ['description', '說明']
    ];
    if (can('role:write')) roleColumns.push(['permissions', '操作', row =>
        <button onClick={() => {
            roleAction.reset();
            setPermissionError('');
            setRoleDraft(row);
            setSelectedPermissionIds((row.permission_ids ?? []).map(String));
        }}>設定權限</button>
    ]);

    const userColumns = [
        ['id', 'ID'], ['username', '帳號'], ['role_name', '角色'],
        ['employee', '關聯員工', row => row.employee_name
            ? [row.emp_no, row.employee_name].filter(Boolean).join(' · ')
            : '未綁定'],
        ['created_at', '建立時間', row => formatDateTime(row.created_at)],
        ['is_active', '狀態', row => <span className={'tag ' + (row.is_active ? 'positive' : 'negative')}>
            {row.is_active ? '啟用' : '停用'}
        </span>]
    ];
    if (can('user:write')) userColumns.push(['actions', '操作', row =>
        <div className="button-row">
            <button onClick={() => {
                userAction.reset();
                setUserDraft(row);
            }}>管理</button>
            <button className={row.is_active ? 'danger' : ''}
                disabled={userAction.isPending}
                onClick={() => userAction.mutate({
                    path: '/users/' + row.id,
                    method: 'PATCH',
                    body: { is_active: !row.is_active },
                    idempotent: true
                })}>{row.is_active ? '停用' : '啟用'}</button>
        </div>
    ]);

    return <div className="stack">
        <nav className="tabs" aria-label="使用者與權限管理">
            {tabs.map(([key, title]) => <button key={key} aria-pressed={key === activeTab}
                onClick={() => setTab(key)}>{title}</button>)}
        </nav>

        {activeTab === 'roles' && <div className="stack">
            <Notice error={roleAction.error}>{roleAction.data?.message}</Notice>
            {can('role:write') && <section className="panel">
                <h2>建立角色</h2>
                <form className="form-grid" onSubmit={createRole}>
                    <Field label="角色名稱"><input name="name" maxLength={50} required /></Field>
                    <Field label="角色說明"><input name="description" maxLength={255} /></Field>
                    <div className="form-actions">
                        <button className="primary" disabled={roleAction.isPending}>建立角色</button>
                    </div>
                </form>
            </section>}

            {can('role:write') && !can('role:read') && <section className="panel">
                <h2>依角色 ID 設定權限</h2>
                <form className="form-grid" onSubmit={event => {
                    event.preventDefault();
                    const id = formFields(event).role_id;
                    roleAction.reset();
                    setPermissionError('');
                    setRoleDraft({ id, name: '角色 ID ' + id });
                }}>
                    <Field label="角色 ID"><input name="role_id" inputMode="numeric"
                        pattern="[1-9][0-9]*" required /></Field>
                    <div className="form-actions"><button>設定權限</button></div>
                </form>
            </section>}

            {can('role:write') && roleDraft && <section className="panel">
                <h2>設定角色權限 · {roleDraft.name}</h2>
                {can('role:read') ? <div className="permission-grid">
                    {permissionChoices.map(permission => <label key={permission.id} className="check-option">
                        <input type="checkbox" checked={selectedPermissionIds.includes(String(permission.id))}
                            onChange={event => setSelectedPermissionIds(current => event.target.checked
                                ? [...current, String(permission.id)]
                                : current.filter(id => id !== String(permission.id)))} />
                        <span><strong>{permission.name}</strong><small>{permission.module} · {permission.code}</small></span>
                    </label>)}
                    {permissionQuery.isLoading && <p className="hint">載入權限清單中…</p>}
                    {permissionQuery.isSuccess && !permissionChoices.length &&
                        <p className="empty">尚未建立權限資料，請先執行權限 seed SQL。</p>}
                </div> : <p className="hint">輸入資料庫中的權限 ID，逗號或空白分隔。</p>}
                <Notice error={permissionQuery.error} />
                <form className="form-stack" onSubmit={savePermissions}>
                {!can('role:read') && <Field label="權限 ID 清單">
                    <textarea name="permission_ids" rows={2} placeholder="例如：1, 2, 5" required />
                </Field>}
                    <Notice error={permissionError ? new Error(permissionError) : null} />
                    <div className="button-row">
                        <button className="primary" disabled={roleAction.isPending}>儲存權限</button>
                        <button type="button" onClick={() => setRoleDraft(null)}>取消</button>
                    </div>
                </form>
            </section>}

            {can('role:read') ? <section className="panel">
                <h2>角色清單</h2>
                <QueryContent query={roles}>{response => <>
                    <Table rows={response.data} columns={roleColumns} />
                    <Pager meta={response.meta} setPage={setRolePage} />
                </>}</QueryContent>
            </section> : <p className="empty">此角色沒有角色清單的查看權限。</p>}
        </div>}

        {activeTab === 'users' && <div className="stack">
            <Notice error={userAction.error}>{userAction.data?.message}</Notice>
            {can('user:write') && <section className="panel">
                <div className="panel-heading">
                    <h2>新增系統帳號</h2>
                    <button className={newUserOpen ? '' : 'primary'} onClick={() => setNewUserOpen(!newUserOpen)}>
                        {newUserOpen ? '收起表單' : '新增帳號'}
                    </button>
                </div>
                {newUserOpen && <form className="form-grid" onSubmit={createUser}>
                    <Field label="帳號"><input name="username" minLength={3} maxLength={50} autoComplete="username" required /></Field>
                    <Field label="初始密碼"><input name="password" type="password" minLength={8}
                        maxLength={100} autoComplete="new-password" required /></Field>
                    <IdField label="角色" name="role_id" options={can('role:read') ? roleChoices : undefined} required />
                    <IdField label="員工" name="employee_id" options={can('hr:read') ? employees : undefined} />
                    <p className="hint full">員工為選填；未綁定員工時可留空。</p>
                    <div className="form-actions">
                        <button className="primary" disabled={userAction.isPending}>建立帳號</button>
                    </div>
                </form>}
            </section>}

            {can('user:write') && userDraft && <section className="panel">
                <h2>管理帳號 · {userDraft.username}</h2>
                <form className="form-grid" onSubmit={event => {
                    event.preventDefault();
                    const body = formFields(event);
                    updateUser({ role_id: can('role:read') ? Number(body.role_id) : Number(body.manual_role_id) });
                }}>
                    {can('role:read')
                        ? <IdField label="指派角色" name="role_id" options={roleChoices}
                            value={String(userDraft.role_id)} onChange={event => {
                                setUserDraft({ ...userDraft, role_id: event.target.value });
                            }} required />
                        : <Field label="角色 ID"><input name="manual_role_id" inputMode="numeric"
                            pattern="[1-9][0-9]*" required /></Field>}
                    <div className="form-actions">
                        <button className="primary" disabled={userAction.isPending}>更新角色</button>
                    </div>
                </form>
                <form className="form-grid" onSubmit={event => {
                    event.preventDefault();
                    updateUser({ password: formFields(event).password });
                }}>
                    <Field label="重設密碼"><input name="password" type="password" minLength={8} maxLength={100}
                        autoComplete="new-password" required /></Field>
                    <div className="form-actions">
                        <button disabled={userAction.isPending}>重設密碼</button>
                        <button type="button" onClick={() => setUserDraft(null)}>完成</button>
                    </div>
                </form>
            </section>}

            {can('user:read') ? <section className="panel">
                <h2>系統帳號</h2>
                <form className="filters" onSubmit={event => {
                    event.preventDefault();
                    setFilters(formFields(event));
                    setUserPage(1);
                }}>
                    <IdField label="角色" name="role_id" options={can('role:read') ? roleChoices : undefined} />
                    <Field label="帳號狀態"><select name="is_active" defaultValue={filters.is_active}>
                        <option value="">全部</option>
                        <option value="true">啟用</option>
                        <option value="false">停用</option>
                    </select></Field>
                    <button>查詢帳號</button>
                </form>
                <QueryContent query={users}>{response => <>
                    <Table rows={response.data} columns={userColumns} />
                    <Pager meta={response.meta} setPage={setUserPage} />
                </>}</QueryContent>
            </section> : <p className="empty">此角色沒有系統帳號清單的查看權限。</p>}
        </div>}

        {!tabs.length && <p className="empty">此角色沒有使用者與權限管理的存取權限。</p>}
    </div>;
}
