import { listRoles, addRole } from "./roles.service.js";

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