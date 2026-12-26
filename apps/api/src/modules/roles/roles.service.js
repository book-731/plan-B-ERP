import { findRoles, findPermissions, createRole, replaceRolePermissions } from "./roles.repository.js";

export async function listRoles({ page, page_size }) { // 列出角色，並支援分頁
    const { roles, total } = await findRoles({ page, pageSize: page_size });

    return {
        roles,
        page,
        page_size,
        total
    };
}

export async function listPermissions() {
    return findPermissions();
}

export async function addRole({ name, description }) { // 建立新角色
    try {
        return await createRole({ name, description });
    } catch (error) {
        if (error.code === "23505") { // unique_violation
            const duplicateError = new Error("角色名稱已存在");
            duplicateError.code = "DUPLICATE_RESOURCE";
            throw duplicateError;
        }
        throw error;
    }
}

export async function setRolePermissions(roleId, permissionIds) { // 設定角色的權限
    return await replaceRolePermissions(roleId, permissionIds);
}