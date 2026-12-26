import express from "express";
import healthRoutes from "./routes/health.routes.js";
import authRoutes from "./modules/auth/auth.routes.js";
import rolesRoutes from "./modules/roles/roles.routes.js";
import usersRoutes from "./modules/users/users.routes.js";
import categoriesRoutes from "./modules/categories/categories.routes.js";
import menuItemsRoutes from "./modules/menu-items/menu-items.routes.js";
import customizationGroupsRoutes from "./modules/customization-groups/customization-groups.routes.js";
import ordersRoutes from "./modules/orders/orders.routes.js";
import workforceRoutes from "./modules/workforce/workforce.routes.js";
import reportsRoutes from "./modules/reports/reports.routes.js";
import inventoryRoutes from "./modules/inventory/inventory.routes.js";
import purchasingRoutes from "./modules/purchasing/purchasing.routes.js";

const app = express();

app.use(express.json()); // 解析 JSON 格式

// 使用健康檢查路由
app.use('/api/v1', healthRoutes);

// 使用認證路由
app.use('/api/v1/auth', authRoutes);

// 使用角色路由
app.use('/api/v1/roles', rolesRoutes);

// 使用用戶路由
app.use('/api/v1/users', usersRoutes);

// 使用分類路由
app.use('/api/v1/categories', categoriesRoutes);

// 使用菜單項目路由
app.use('/api/v1/menu-items', menuItemsRoutes);

// 使用客製化群組路由
app.use('/api/v1/customization-groups', customizationGroupsRoutes);

// 使用訂單路由
app.use('/api/v1/orders', ordersRoutes);

app.use('/api/v1', workforceRoutes);
app.use('/api/v1', inventoryRoutes);
app.use('/api/v1', purchasingRoutes);
app.use('/api/v1/reports', reportsRoutes);

// 404 錯誤處理
app.use((req, res) => {
    res.status(404).json({
        success: false,
        error: {
            code: "RESOURCE_NOT_FOUND",
            message: `找不到路由:${req.method} ${req.originalUrl}`
        }
    });
});

// 500 錯誤處理
app.use((error, req, res, next) => {
    if (
        error.status === 400 &&
        error.type === 'entity.parse.failed'
    ) {
        return res.status(400).json({
            success: false,
            error: {
                code: "INVALID_REQUEST_BODY",
                message: "請求主體格式無效"
            }
        });
    }

    console.error(error);

    return res.status(500).json({
        success:false,
        error: {
            code: "INTERNAL_SERVER_ERROR",
            message: "伺服器內部錯誤"
        }
    });
});

export default app; // 導出 app 實例