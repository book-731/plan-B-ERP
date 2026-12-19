INSERT INTO permissions (code, name, module)
VALUES
    ('hr:read', '查看員工與請假申請', '員工與排班'),
    ('hr:write', '維護員工資料', '員工與排班'),
    ('hr:approve', '審核請假申請', '員工與排班'),
    ('schedule:read', '查看班別與班表', '員工與排班'),
    ('schedule:write', '維護班別與班表', '員工與排班'),
    ('report:read', '檢視營運報表', '報表與分析')
ON CONFLICT (code) DO NOTHING;
