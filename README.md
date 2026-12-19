# 🍽️ 餐飲業整合型 ERP 系統 (Restaurant Integrated ERP System)

一個專為餐飲門市設計的整合型企業資源規劃系統，涵蓋點餐銷售（POS）、BOM 配方自動扣庫、進銷存管理、員工排班考勤與營運數據分析。

員工與排班及營運報表的前後端啟動方式、權限與實際請求格式請見 [模組六、七整合說明](docs/modules-6-7.md)。

## 🛠️ 技術使用 (Tech Stack)

### 前端 (Frontend)

![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![TanStack Query](https://img.shields.io/badge/TanStack_Query-FF4154?style=for-the-badge&logo=reactquery&logoColor=white)
![Zustand](https://img.shields.io/badge/Zustand-443E38?style=for-the-badge&logo=react&logoColor=white)

* **React + Vite + JavaScript**：建構高效能單頁式應用程式（SPA）與門市操作介面。
* **TanStack Query**：負責前端伺服器狀態管理、API 資料快取與非同步請求同步。
* **Zustand**：管理輕量級的全域 UI 狀態（如購物車、登入資訊、介面互動狀態）。

### 後端 (Backend)

![Node.js](https://img.shields.io/badge/Node.js_20%2F22-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-000000?style=for-the-badge&logo=express&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript_(ESM)-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![Zod](https://img.shields.io/badge/Zod-3E67B1?style=for-the-badge&logo=zod&logoColor=white)
![JWT](https://img.shields.io/badge/JWT-000000?style=for-the-badge&logo=jsonwebtokens&logoColor=white)

* **Node.js 20/22 + Express + JavaScript**：建構 RESTful API 伺服器，處理核心業務邏輯、冪等性（Idempotency）控制與後端金額精算。
* **Zod (ES Module)**：進行嚴格的請求參數與資料結構驗證（Schema Validation）。
* **JWT**：負責無狀態的身份驗證與基於角色的權限控管（RBAC）。

### 資料庫 (Database)

![PostgreSQL](https://img.shields.io/badge/PostgreSQL-316192?style=for-the-badge&logo=postgresql&logoColor=white)
![Raw SQL](https://img.shields.io/badge/Raw_SQL-4479A1?style=for-the-badge&logo=postgresql&logoColor=white)

* **PostgreSQL + 原生 SQL**：直接撰寫高效能原生 SQL 查詢與資料庫交易（Transaction），搭配列級鎖定（`SELECT ... FOR UPDATE`）確保高併發下的庫存扣減與帳務一致性。

### 開發與測試工具 (Dev & Testing Tools)

![npm](https://img.shields.io/badge/npm-CB3837?style=for-the-badge&logo=npm&logoColor=white)
![Postman](https://img.shields.io/badge/Postman-FF6C37?style=for-the-badge&logo=postman&logoColor=white)

* **npm**：統一管理前後端專案依賴套件與腳本執行。
* **Postman**：用於 RESTful API 端點功能驗證、權限測試與冪等性壓力測試。