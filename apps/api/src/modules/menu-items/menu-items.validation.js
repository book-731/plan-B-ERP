import { z } from 'zod';

export const listMenuItemsQuerySchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    page_size: z.coerce.number().int().min(1).max(100).default(20)
});

export const createMenuItemSchema = z.object({
    category_id: z.coerce.number().int().positive(),
    name: z.string().trim().min(1, { message: "名字不能為空" }).max(100, { message: "名字不能超過 100 個字元" }),
    price: z.string().regex(/^\d+(\.\d{1,2})?$/, { message: "價格格式不正確" }),
    image_url: z.union([z.url(), z.literal("")], { message: "圖片 URL 格式不正確" }).nullable().optional().transform((value) => value || null),
    is_combo: z.boolean().default(false),
    status: z.enum(["上架", "停售", "下架"]).default("上架"),
    combo_items: z.array(z.object({
        included_item_id: z.coerce.number().int().positive(),
        quantity: z.coerce.number().int().positive(),
    })).optional(),
}).strict().superRefine((data, ctx) => {
    if (!data.is_combo && data.combo_items !== undefined) {
        ctx.addIssue({
            code: "custom",
            path: ["combo_items"],
            message: "非套餐項目不能包含 combo_items",
        });
    }
    if (data.is_combo && data.combo_items) {
        const includedItemIds = data.combo_items.map(item => item.included_item_id);
        const uniqueIncludedItemIds = [...new Set(includedItemIds)];
        if (includedItemIds.length !== uniqueIncludedItemIds.length) {
            ctx.addIssue({
                code: "custom",
                path: ["combo_items"],
                message: "combo_items 中的 included_item_id 不能重複",
            });
        }
    }

    if (data.is_combo && (!data.combo_items || data.combo_items.length === 0)) {
        ctx.addIssue({
            code: "custom",
            path: ["combo_items"],
            message: "套餐項目必須包含 combo_items",
        });
    }


});