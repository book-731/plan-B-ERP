import { z } from 'zod';

export const listCustomizationGroupsQuerySchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    page_size: z.coerce.number().int().min(1).max(100).default(20)
});

export const createCustomizationGroupSchema = z.object({
    name: z.string().trim().min(1, {
        message: "群組名稱不能為空"
    }).max(50, {
        message: "群組名稱不能超過 50 個字元"
    }),
    is_required: z.boolean().default(false),
    max_selections: z.coerce.number().int().min(1).default(1),
    options: z.array(z.object({
        name: z.string().trim().min(1, {
            message: "選項名稱不能為空"
        }).max(50, {
            message: "選項名稱不能超過 50 個字元"
        }),
        material_id: z.union([
            z.string().regex(/^[1-9]\d*$/, {
                message: "material_id 必須是正整數"
            }),
            z.number().int().positive()
        ]).transform((value) => String(value)).nullable().optional(),
        extra_price: z.string().regex(/^\d+(?:\.\d{1,2})?$/, {
            message: "加價格式不正確"
        }).default("0.00"),
        consume_qty: z.string().regex(/^\d+(?:\.\d{1,3})?$/, {
            message: "消耗數量格式不正確"
        }).default("0.000")
    }).strict()).min(1, {
        message: "至少需要一個選項"
    })
}).strict()
