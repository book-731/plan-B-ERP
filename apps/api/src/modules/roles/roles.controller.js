import { listPermissions, listRoles, addRole, setRolePermissions } from "./roles.service.js";

export async function listPermissionsController(req, res, next) {
    try {
        const permissions = await listPermissions();
        return res.status(200).json({
            success: true,
            message: "查詢成功",
            data: permissions
        });
    } catch (error) {
        return next(error);
    }
}

export async function listRolesController(req, res, next) { // 列出角色，並支援分頁
    try {
        const result = await listRoles(req.validatedQuery);

        return res.status(200).json({
            success: true,
            message: "查詢成功",
            data: result.roles,
            meta: {
                page: result.page,
                page_size: result.page_size,
                total: result.total
            }
        });
    } catch (error) {
        return next(error);
    }
}

export async function createRoleController(req, res, next) { // 建立新角色
    try {
        const role = await addRole(req.body);

        return res.status(201).json({
            success: true,
            message: "角色建立成功",
            data: role
        });
    } catch (error) {
        if (error.code === "DUPLICATE_RESOURCE") {
            return res.status(409).json({
                success: false,
                error: {
                    code: "DUPLICATE_RESOURCE",
                    message: error.message
                }
            });
        }
        return next(error);
    }
}

export async function setRolePermissionsController(req, res, next) { // 設定角色的權限
    try {
        const roleId = Number(req.params.id);

        if(!Number.isInteger(roleId) || roleId <= 0){
            return res.status(400).json({
                success: false,
                error: {
                    code: "VALIDATION_ERROR",
                    message: "角色 ID 必須是正整數"
                }
            });
        }

        const result = await setRolePermissions(roleId, req.body.permission_ids);

        return res.status(200).json({
            success: true,
            message: "角色權限設定成功",
            data: result
        });
    } catch (error) {
        if (error.code === "RESOURCE_NOT_FOUND") { // 角色不存在
            return res.status(404).json({
                success: false,
                error: {
                    code: "RESOURCE_NOT_FOUND", 
                    message: error.message
                }
            });
        }

        if (error.code === "INVALID_PERMISSION_IDS") { // 包含不存在的權限 ID
            return res.status(400).json({
                success: false,
                error: {
                    code: "VALIDATION_ERROR",
                    message: error.message
                }
            });
        }

        return next(error);
    }
}