INSERT INTO permissions (code, name, module)
VALUES
    ('po:read', '查詢供應商與採購單', '採購與供應商'),
    ('po:write', '維護供應商與採購單', '採購與供應商'),
    ('po:receive', '執行採購進貨驗收', '採購與供應商')
ON CONFLICT (code) DO NOTHING;
