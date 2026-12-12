BEGIN;

INSERT INTO permissions (code, name, module)
VALUES ('menu:write', '創建菜單分類', '菜單與商品管理')
ON CONFLICT (code) DO NOTHING;

-- 將權限指派給開發測試角色
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles AS r
JOIN permissions AS p ON p.code = 'menu:write'
WHERE r.name = '開發測試角色'
ON CONFLICT (role_id, permission_id) DO NOTHING;

COMMIT;