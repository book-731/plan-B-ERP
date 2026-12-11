import { z } from "zod";

export const createCategorySchema = z.object({
    name: z.string().trim().min(1, { message: "請輸入分類名稱" }).max(50, { message: "分類名稱最多 50 個字元" }),
    sort_order: z.number().int().min(-2147483648, { message: "排序值過小" }).max(2147483647, { message: "排序值過大" }).default(0)  
}).strict();

export const updateCategorySchema = z.object({
    name: z.string().trim().min(1, { message: "請輸入分類名稱" }).max(50, { message: "分類名稱最多 50 個字元" }).optional(),
    sort_order: z.number().int().min(-2147483648, { message: "排序值過小" }).max(2147483647, { message: "排序值過大" }).optional()
}).strict().refine((data) => Object.keys(data).length > 0, {
    message: "請至少提供一個欄位進行更新"
});

export const categoryIdParamSchema = z.object({
    id: z.string().regex(/^[1-9]\d*$/, { message: "分類 ID 必須是正整數" })
});