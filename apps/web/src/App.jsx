import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAction, useAuth, useResource } from './api.js';
import { businessTimeZone, Field, Notice, QueryContent } from './ui.jsx';
import { Attendance, Employees, LeaveRequests, Schedules, Shifts } from './workforce.jsx';
import { Reports } from './reports.jsx';

const pages = [
    { id: 'reports', title: '營運報表', glyph: '▥', permissions: ['report:read'], Screen: Reports },
    { id: 'employees', title: '員工資料', glyph: '◉', permissions: ['hr:read', 'hr:write'], Screen: Employees },
    { id: 'shifts', title: '班別設定', glyph: '◷', permissions: ['schedule:read', 'schedule:write'], Screen: Shifts },
    { id: 'schedules', title: '門市排班', glyph: '▦', permissions: ['schedule:read', 'schedule:write'], Screen: Schedules },
    { id: 'attendance', title: '出勤打卡', glyph: '◫', Screen: Attendance },
    { id: 'leave', title: '請假管理', glyph: '▤', Screen: LeaveRequests }
];

function Brand() {
    return <div className="brand"><span className="brand-mark" aria-hidden="true">B</span>
        <div><strong>Plan B ERP</strong><small>門市營運系統</small></div>
    </div>;
}

function Login() {
    const queryClient = useQueryClient();
    const login = useAction();
    const signIn = useAuth(state => state.signIn);

    function submit(event) {
        event.preventDefault();
        const body = Object.fromEntries(new FormData(event.currentTarget));
        login.mutate({ path: '/auth/login', body }, {
            onSuccess: result => {
                queryClient.clear();
                signIn(result.data);
            }
        });
    }

    return <main className="login">
        <div className="login-panel">
            <Brand />
            <h1>登入門市系統</h1>
            <form onSubmit={submit} className="form-stack">
                <Field label="帳號"><input name="username" autoComplete="username" maxLength={50} required /></Field>
                <Field label="密碼"><input name="password" type="password" autoComplete="current-password" required /></Field>
                <Notice error={login.error} />
                <button className="primary" disabled={login.isPending}>{login.isPending ? '登入中…' : '登入'}</button>
            </form>
        </div>
    </main>;
}

function Workspace({ user }) {
    const queryClient = useQueryClient();
    const signOut = useAuth(state => state.signOut);
    const [active, setActive] = useState('reports');
    const can = permission => user.permissions.includes(permission);
    const visible = pages.filter(page => !page.permissions || page.permissions.some(can));
    const current = visible.find(page => page.id === active) ?? visible[0];
    const Screen = current.Screen;

    return <div className="workspace">
        <aside className="sidebar">
            <Brand />
            <nav aria-label="門市功能">
                {visible.map(page => <button key={page.id} aria-current={page.id === current.id ? 'page' : undefined}
                    onClick={() => setActive(page.id)}>
                    <span aria-hidden="true">{page.glyph}</span>{page.title}
                </button>)}
            </nav>
        </aside>
        <div className="work-area">
            <header className="topbar">
                <small>門市時區 · {businessTimeZone}</small>
                <div className="identity">
                    <div><strong>{user.employee?.name ?? user.username}</strong><small>{user.role.name}</small></div>
                    <button onClick={() => { signOut(); queryClient.clear(); }}>登出</button>
                </div>
            </header>
            <main className="content"><h1>{current.title}</h1><Screen user={user} can={can} /></main>
        </div>
    </div>;
}

function Session({ token }) {
    const currentUser = useResource('/auth/me', undefined);
    return <QueryContent query={currentUser}>
        {response => <Workspace user={response.data} key={token} />}
    </QueryContent>;
}

export function App() {
    const token = useAuth(state => state.token);
    return token ? <Session token={token} /> : <Login />;
}
