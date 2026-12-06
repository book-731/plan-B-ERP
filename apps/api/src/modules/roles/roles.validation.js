import { z } from "zod";

export const listRolesQuerySchema = z.object({
    page: z.coerce.number().int().min(1).default(1), // 頁碼，預設為 1
    page_size: z.coerce.number().int().min(1).max(100).default(20) // 每頁顯示的資料筆數，預設為 20，最大為 100
});

export const createRoleSchema = z.object({
    name: z.string().trim().min(1, "角色名不能為空").max(50, "角色名不能超過 50 個字元"),
    description: z.string().trim().max(255, "角色描述不能超過 255 個字元").optional() // 角色描述為可選欄位，最大長度為 255
});

export const setRolePermissionsSchema = z.object({
    permission_ids:z.array(
        z.coerce.number().int().positive()).min(1, "至少需要一項權限")
});