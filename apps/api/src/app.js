import express from "express";
import healthRoutes from "./routes/health.routes.js";
import authRoutes from "./modules/auth/auth.routes.js";
import rolesRoutes from "./modules/roles/roles.routes.js";

const app = express();

app.use(express.json()); // 解析 JSON 格式

// 使用健康檢查路由
app.use('/api/v1', healthRoutes);

// 使用認證路由
app.use('/api/v1/auth', authRoutes);

// 使用角色路由
app.use('/api/v1/roles', rolesRoutes);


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
    console.error(error);

    res.status(500).json({
        success:false,
        error: {
            code: "INTERNAL_SERVER_ERROR",
            message: "伺服器內部錯誤"
        }
    });
});

export default app; // 導出 app 實例