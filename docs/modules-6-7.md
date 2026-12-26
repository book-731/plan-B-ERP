# 專案本機啟動與模組六、七說明

專案包含使用者與權限管理、菜單管理、POS 訂單、庫存、採購、員工排班考勤及營運報表。模組六涵蓋員工主檔、班別、排班、打卡和請假簽核；模組七提供銷售、庫存耗用和出勤報表。操作介面在 `apps/web`，用 `/api/v1/auth/login` 登入。

## 本機啟動

1. 安裝 Node.js 20.19+ 或 22.12+，並建立 PostgreSQL 資料庫。新資料庫先執行 `sql_command/create_table.sql`。
2. 執行 `sql_command/seed_modules_1_3_permissions.sql`、`sql_command/seed_inventory_permissions.sql`、`sql_command/seed_purchasing_permissions.sql`、`sql_command/seed_modules_6_7_permissions.sql`。權限 seed 可重複執行。
3. 在 `apps/api` 將 `.env.example` 複製為 `.env`，填入 `DB_HOST`、`DB_PORT`、`DB_USER`、`DB_PASSWORD`、`DB_NAME` 與自己的 `JWT_SECRET`。在此資料夾執行 `npm ci`，再用 `npm run dev` 開發（檔案變更會自動重啟）或 `npm start` 啟動。API 預設使用連接埠 3000。
4. 若要建立本機測試登入帳號，執行 `sql_command/test_login.sql`；它會建立「開發測試角色」及登入帳號，並授予帳號管理權限。使用角色與權限頁面將其他權限指派給適當角色。
5. 另開終端機，在 `apps/web` 執行 `npm ci`、`npm run dev`，開啟終端機顯示的網址。Vite 預設將 `/api` 轉送到 `http://127.0.0.1:3000`。使用不同 API 位址時，在 `apps/web/.env.local` 設定 `ERP_API_TARGET`。

執行 `cd apps/api` 後使用 `npm test` 可執行 API 單元測試；在 `apps/web` 執行 `npm run build` 可建置前端至 `apps/web/dist`。

門市時區預設為 `Asia/Taipei`。改用其他時區時，將後端的 `ERP_TIME_ZONE` 和前端的 `VITE_ERP_TIME_ZONE` 設為同一個 IANA 時區名稱。請假表單會標示輸入所使用的裝置時區，提交時轉為含時區的 ISO 8601 字串。

執行 `npm run build` 可建置前端至 `apps/web/dist`。可用 `npm run preview` 預覽，也可由同一個網站提供靜態檔案並將 `/api` 反向代理至後端。

## 權限

| 權限 | 可用功能 |
| --- | --- |
| `hr:read` | 查看員工與請假清單 |
| `hr:write` | 建立及更新員工主檔 |
| `hr:approve` | 核准或駁回待審核的請假單 |
| `schedule:read` | 查看班別及排班 |
| `schedule:write` | 建立班別、批次排班及刪除排班 |
| `report:read` | 查看三份營運報表 |

權限 seed 可重複執行。需要直接用 SQL 指派時，可將下列角色名稱換成要授權的管理角色。

```sql
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles AS r
CROSS JOIN permissions AS p
WHERE r.name = '請換成現有的管理角色名稱'
  AND p.code IN ('hr:read', 'hr:write', 'hr:approve', 'schedule:read', 'schedule:write', 'report:read')
ON CONFLICT DO NOTHING;
```

## 模組六請求格式

下列路徑皆加上 `/api/v1`，使用 `Authorization: Bearer <access_token>`。有 JSON 內容的請求使用 `Content-Type: application/json`。

| 方法及路徑 | Query 或 JSON 欄位 | 成功狀態 |
| --- | --- | --- |
| `GET /employees` | 選填 `status` | `200` |
| `POST /employees` | `emp_no`、`name`、`job_title`、`hire_date`。選填 `phone`、`status`（預設 `在職`） | `201` |
| `PUT /employees/{id}` | `phone`、`job_title`、`status` 至少一項。`phone: null` 清除電話 | `200` |
| `GET /shifts` | 分頁 | `200` |
| `POST /shifts` | `name`、`start_time`、`end_time`。時間使用 `HH:mm` 或 `HH:mm:ss` | `201` |
| `GET /schedules` | `start_date`、`end_date`，選填 `employee_id` | `200` |
| `POST /schedules` | `schedules` 陣列，元素含 `employee_id`、`shift_id`、`work_date` | `201` |
| `DELETE /schedules/{id}` | 路徑中的排班 ID | `200` |
| `POST /attendances/clock-in` | `{}` 或省略 body | `201` |
| `POST /attendances/clock-out` | `{}` 或省略 body | `200` |
| `GET /leave-requests` | 選填 `employee_id`、`status` | `200` |
| `POST /leave-requests` | `leave_type`、`start_time`、`end_time`，選填 `reason` | `201` |
| `PATCH /leave-requests/{id}/review` | `status` 為 `已核准` 或 `已駁回` | `200` |

- 所有模組六列表支援 `page`（預設 1）及 `page_size`（預設 20、上限 100）。成功回應的 `data` 是陣列，`meta` 提供頁碼、每頁筆數與總筆數。
- 純日期使用 `YYYY-MM-DD`。請假的開始與結束須帶時區，例如 `2026-11-20T09:00:00+08:00`。BIGINT 識別碼以字串回傳，JSON 中可送正整數字串或 JavaScript 安全整數。
- 員工狀態為 `在職`、`留職停薪`、`離職`。假別為 `事假`、`病假`、`特休`、`公假`、`喪假`、`其他`。新請假單預設 `待審核`。
- 批次排班、上下班打卡、提交請假和審核請假都須帶 `Idempotency-Key`。每個新操作使用一個新鍵，遇到暫時性錯誤時以原鍵及相同資料重送。已完成的操作會重播原回應。權限與請求格式先驗證，再進入冪等交易。

```json
{
  "schedules": [
    { "employee_id": "12", "shift_id": "2", "work_date": "2026-11-20" },
    { "employee_id": "12", "shift_id": "2", "work_date": "2026-11-21" }
  ]
}
```

```json
{
  "leave_type": "事假",
  "start_time": "2026-11-20T09:00:00+08:00",
  "end_time": "2026-11-20T12:00:00+08:00",
  "reason": "私人行程"
}
```

打卡採伺服器時間，員工身分取自登入帳號。上班打卡優先配對現在涵蓋到的班別，其次選擇當天開始時間最近的班別。跨夜班可延續到隔天，臨時支援也可在無排班時打卡。同一員工同時只能有一筆未下班紀錄。考勤表只有一個狀態欄位，結束時優先記錄 `早退` 或 `加班`，其餘情況保留上班時的狀態。

## 模組七報表格式

三份報表都需要 `report:read`、`start_date` 和 `end_date`。日期區間包含起訖兩日，依門市時區計算。金額和時數回傳兩位小數字串，物料數量回傳三位小數字串。

| 路徑 | 額外篩選 | `data` 欄位 |
| --- | --- | --- |
| `GET /reports/sales` | `group_by=day\|month`（預設 `day`）、`category_id` | `summary`、`daily_trend`、`payment_breakdown`、`top_selling_items` |
| `GET /reports/inventory-usage` | `category=食材\|飲料\|包材` | `summary`、`usage_by_unit`、`materials` |
| `GET /reports/attendance` | `employee_id` | `employees` |

- 銷售報表按已完成訂單的建立日統計。按月分組時，`daily_trend[].date` 為該月 1 日。分類篩選命中含該分類餐點的訂單，營業額與付款方式依整張訂單計算，熱銷排行則使用該分類的明細。付款佔比以所納入訂單的已登錄付款金額為分母。
- 庫存報表以庫存流水發生時間統計。淨銷售耗用扣除取消回補，若本期回補大於扣庫可呈負值。進貨金額為各筆進貨流水數量乘以該採購明細的單價。物料用量依單位加總，低庫存採目前庫存小於或等於安全庫存的品項數。
- 出勤次數按上班打卡日和紀錄的最終狀態計算。工時使用已完成的打卡區間，請假時數使用各筆已核准的申請區間。跨日紀錄只計入與報表期間重疊的時數。

以下是報表的主要回應欄位，外層皆使用 `{ "success": true, "message": "查詢成功", "data": … }`。

```json
{
  "summary": { "total_revenue": "290.00", "completed_orders": 2, "average_order_value": "145.00" },
  "daily_trend": [{ "date": "2026-11-20", "revenue": "290.00", "orders": 2 }],
  "payment_breakdown": [
    { "payment_method": "信用卡", "amount": "150.00", "percentage": "51.72" },
    { "payment_method": "現金", "amount": "140.00", "percentage": "48.28" }
  ],
  "top_selling_items": [{ "menu_item_id": "1", "name": "經典咖哩", "total_qty": 4, "total_sales": "360.00" }]
}
```

```json
{
  "summary": { "purchase_received_amount": "29.40", "low_stock_count": 1 },
  "usage_by_unit": [{ "unit": "g", "net_sales_usage": "7.875", "waste_qty": "0.500", "issued_qty": "1.250" }],
  "materials": [
    {
      "material_id": "1", "name": "紅茶葉", "category": "飲料", "unit": "g",
      "net_sales_usage": "7.875", "waste_qty": "0.500", "issued_qty": "1.250", "received_amount": "29.40",
      "current_stock": "2.500", "safety_stock": "2.500", "low_stock": true
    }
  ]
}
```

```json
{
  "employees": [
    {
      "employee_id": "12", "emp_no": "EMP012", "name": "門市夥伴", "worked_hours": "8.00",
      "normal_count": 0, "late_count": 1, "early_leave_count": 1, "overtime_count": 0,
      "absent_count": 0, "approved_leave_hours": "2.00"
    }
  ]
}
```
