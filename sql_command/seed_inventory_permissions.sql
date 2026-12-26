INSERT INTO permissions (code, name, module)
VALUES
    ('inventory:read', '查詢原物料與庫存異動', '庫存管理'),
    ('inventory:write', '維護原物料與執行庫存異動', '庫存管理')
ON CONFLICT (code) DO NOTHING;
