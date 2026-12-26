INSERT INTO roles (name, description)
VALUES ('開發測試角色','本機登入測試')
ON CONFLICT (name) DO NOTHING; -- 如果 name 有衝突，則不插入

SELECT id FROM roles WHERE name = '開發測試角色';

INSERT INTO users (role_id, username, password_hash, is_active)
SELECT
    r.id,
    'dev_login_test',
    '$2b$12$OHRo5zZfFqakaZMobMF4Euhu2UZ2R8rFHHod4/xfOVtFB5HCmElIC',
    TRUE
FROM roles AS r
WHERE r.name = '開發測試角色'
ON CONFLICT (username) DO UPDATE
SET role_id = EXCLUDED.role_id,
    password_hash = EXCLUDED.password_hash,
    is_active = TRUE;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles AS r
JOIN permissions AS p ON p.code IN ('role:read', 'role:write', 'user:read', 'user:write')
WHERE r.name = '開發測試角色'
ON CONFLICT (role_id, permission_id) DO NOTHING;

