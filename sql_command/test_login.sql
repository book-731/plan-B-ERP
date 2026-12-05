INSERT INTO roles (name, description)
VALUES ('開發測試角色','本機登入測試')
ON CONFLICT (name) DO NOTHING; -- 如果 name 有衝突，則不插入

SELECT id FROM roles WHERE name = '開發測試角色';

INSERT INTO users (role_id, username, password_hash, is_active)
VALUES (
    1,
    'dev_login_test',
    '$2b$12$OHRo5zZfFqakaZMobMF4Euhu2UZ2R8rFHHod4/xfOVtFB5HCmElIC',
    TRUE
);

