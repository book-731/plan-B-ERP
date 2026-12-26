import express from "express";
import { authenticate } from "../../middlewares/authenticate.js"; // 驗證使用者身份的中介軟體
import { requirePermission } from "../../middlewares/requirePermission.js"; // 檢查使用者是否具有指定的權限
import { validateQuery } from "../../middlewares/validateQuery.js"; // 驗證查詢參數的中介軟體
import { validateBody } from "../../middlewares/validateBody.js"; // 驗證請求主體的中介軟體
import { listPermissionsController, listRolesController, createRoleController, setRolePermissionsController } from "./roles.controller.js"; // 列出角色的控制器
import { listRolesQuerySchema, createRoleSchema, setRolePermissionsSchema } from "./roles.validation.js"; // 列出角色查詢參數的驗證規則

const router = express.Router();

router.get(
    "/permissions",
    authenticate,
    requirePermission("role:read"),
    listPermissionsController
);

router.get(
    "/",
    authenticate, // 驗證使用者身份
    requirePermission("role:read"), // 檢查使用者是否具有 roles:read 權限
    validateQuery(listRolesQuerySchema), // 驗證查詢參數
    listRolesController // 列出角色的控制器
);

router.post(
    "/",
    authenticate, // 驗證使用者身份
    requirePermission("role:write"), // 檢查使用者是否具有 roles:write 權限
    validateBody(createRoleSchema), // 驗證請求主體
    createRoleController // 建立新角色的控制器
);

router.put(
    "/:id/permissions",
    authenticate, // 驗證使用者身份
    requirePermission("role:write"), // 檢查使用者是否具有 roles:write 權限
    validateBody(setRolePermissionsSchema), // 驗證請求主體
    setRolePermissionsController // 設定角色權限的控制器
);
export default router;