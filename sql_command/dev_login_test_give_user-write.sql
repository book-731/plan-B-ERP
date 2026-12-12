BEGIN;

INSERT INTO permissions (code, name, module)
VALUES ('user:write', '使用者列表寫入', '使用者與權限')
ON CONFLICT (code) DO NOTHING;

-- 將權限指派給開發測試角色
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles AS r
JOIN permissions AS p ON p.code = 'user:write'
WHERE r.name = '開發測試角色'
ON CONFLICT (role_id, permission_id) DO NOTHING;

COMMIT;