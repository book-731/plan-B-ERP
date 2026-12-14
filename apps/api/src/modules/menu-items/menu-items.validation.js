import { z } from 'zod';

export const listMenuItemsQuerySchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    page_size: z.coerce.number().int().min(1).max(100).default(20)
});

export const menuItemIdParamSchema = z.object({
    id: z.string().regex(/^[1-9]\d*$/, {
        message: "餐點 ID 必須是正整數"
    })
});

export const updateMenuItemStatusSchema = z.object({
    status: z.enum(["上架", "停售", "下架"], {
        message: "狀態必須是上架、停售或下架"
    })
}).strict();

export const updateMenuItemRecipesSchema = z.object({
    recipes: z.array(z.object({
        material_id: z.union([
            z.string().regex(/^[1-9]\d*$/, {
                message: "material_id 必須是正整數"
            }),
            z.number().int().positive()
        ]).transform((value) => String(value)),
        quantity: z.string().regex(/^\d+(?:\.\d{1,3})?$/, {
            message: "數量格式不正確，最多保留三位小數"
        }).refine((value) => Number(value) > 0, {
            message: "數量必須大於 0"
        })
    }).strict()).refine((recipes) => {
        const materialIds = recipes.map(recipe => recipe.material_id);
        return materialIds.length === new Set(materialIds).size;
    }, {
        message: "recipes 中的 material_id 不能重複"
    })
}).strict();

export const updateMenuItemCustomizationGroupsSchema = z.object({
    group_ids: z.array(z.union([
        z.string().regex(/^[1-9]\d*$/, {
            message: "group_id 必須是正整數"
        }),
        z.number().int().positive().max(Number.MAX_SAFE_INTEGER)
    ]).transform((value) => String(value))).refine((groupIds) => {
        return groupIds.length === new Set(groupIds).size;
    }, {
        message: "group_ids 不能重複"
    })
}).strict();

export const updateMenuItemSchema = z.object({
    category_id: z.string().regex(/^[1-9]\d*$/, {
        message: "分類 ID 必須是正整數"
    }).optional(),
    name: z.string().trim().min(1, {
        message: "名字不能為空"
    }).max(100, {
        message: "名字不能超過 100 個字元"
    }).optional(),
    price: z.string().regex(/^\d+(?:\.\d{1,2})?$/, {
        message: "價格格式不正確"
    }).optional(),
    image_url: z.union([
        z.url(),
        z.literal("")
    ], {
        message: "圖片 URL 格式不正確"
    }).nullable().transform((value) => value || null).optional(),
    is_combo: z.boolean().optional(),
    status: z.enum(["上架", "停售", "下架"]).optional(),
    combo_items: z.array(z.object({
        included_item_id: z.string().regex(/^[1-9]\d*$/, {
            message: "included_item_id 必須是正整數"
        }),
        quantity: z.coerce.number().int().positive()
    })).optional()
}).strict().refine((data) => Object.keys(data).length > 0, {
    message: "請至少提供一個欄位進行更新"
}).superRefine((data, ctx) => {
    if (data.combo_items !== undefined && data.is_combo !== true) {
        ctx.addIssue({
            code: "custom",
            path: ["combo_items"],
            message: "非套餐項目不能包含 combo_items"
        });
    }

    if (data.combo_items) {
        const includedItemIds = data.combo_items.map(item => item.included_item_id);
        if (includedItemIds.length !== new Set(includedItemIds).size) {
            ctx.addIssue({
                code: "custom",
                path: ["combo_items"],
                message: "combo_items 中的 included_item_id 不能重複"
            });
        }
    }
});

export const createMenuItemSchema = z.object({
    category_id: z.coerce.number().int().positive(),
    name: z.string().trim().min(1, { message: "名字不能為空" }).max(100, { message: "名字不能超過 100 個字元" }),
    price: z.string().regex(/^\d+(\.\d{1,2})?$/, { message: "價格格式不正確" }),
    image_url: z.union([z.url(), z.literal("")], { message: "圖片 URL 格式不正確" }).nullable().transform((value) => value || null).optional(),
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