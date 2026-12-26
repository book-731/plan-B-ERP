INSERT INTO permissions (code, name, module)
VALUES
    ('role:read', '檢視角色與權限', '使用者與權限'),
    ('role:write', '管理角色與權限', '使用者與權限'),
    ('user:read', '檢視系統帳號', '使用者與權限'),
    ('user:write', '管理系統帳號', '使用者與權限'),
    ('menu:read', '檢視菜單與商品', '菜單與商品管理'),
    ('menu:write', '管理菜單與商品', '菜單與商品管理'),
    ('order:read', '檢視訂單', '訂單與銷售管理'),
    ('order:create', '建立訂單', '訂單與銷售管理'),
    ('order:payment', '處理訂單付款', '訂單與銷售管理'),
    ('order:status', '更新訂單狀態', '訂單與銷售管理'),
    ('order:cancel', '取消訂單', '訂單與銷售管理')
ON CONFLICT (code) DO NOTHING;
