BEGIN;
-- 建立角色列表讀取權限；若已存在就不重複新增
INSERT INTO permissions (code, name, module)
VALUES ('order:status', '訂單狀態更新', '訂單與銷售管理')
ON CONFLICT (code) DO NOTHING;

-- 將權限指派給開發測試角色
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles AS r
JOIN permissions AS p ON p.code = 'order:status'
WHERE r.name = '開發測試角色'
ON CONFLICT (role_id, permission_id) DO NOTHING;

COMMIT;