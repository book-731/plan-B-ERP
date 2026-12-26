import { z } from 'zod';
import { idSchema } from '../../utils/request-schemas.js';

const page = z.string()
    .regex(/^\d+$/)
    .transform(Number)
    .pipe(z.int().min(1).max(2147483647));
const pagination = {
    page: page.default(1),
    page_size: page.pipe(z.number().max(100)).default(20)
};
const stockAmount = z.string()
    .regex(/^(?:0|[1-9]\d{0,8})(?:\.\d{1,3})?$/, '數量格式錯誤，最多保留三位小數');
const changeAmount = z.string()
    .regex(/^-?(?:0|[1-9]\d{0,8})(?:\.\d{1,3})?$/, '異動數量格式錯誤，最多保留三位小數')
    .refine(value => Number(value) !== 0, '異動數量不可為 0');
const category = z.enum(['食材', '飲料', '包材']);
const transactionType = z.enum([
    '進貨', '領料', '耗損', '調整', '銷售扣庫', '取消回補'
]);
const date = z.iso.date().refine(value => value >= '0001-01-01', '日期無效');

export const listMaterialsSchema = z.strictObject({
    ...pagination,
    category: category.optional()
});

export const createMaterialSchema = z.strictObject({
    name: z.string().trim().min(1).max(100),
    category,
    unit: z.string().trim().min(1).max(20),
    safety_stock: stockAmount.default('0.000')
});

export const updateMaterialSchema = z.strictObject({
    name: z.string().trim().min(1).max(100),
    unit: z.string().trim().min(1).max(20),
    safety_stock: stockAmount
}).partial().refine(changes => Object.keys(changes).length > 0, {
    message: '請至少提供一個要更新的欄位'
});

export const listInventoryTransactionsSchema = z.strictObject({
    ...pagination,
    material_id: idSchema.optional(),
    transaction_type: transactionType.optional(),
    order_id: idSchema.optional(),
    purchase_order_id: idSchema.optional(),
    start_date: date.optional(),
    end_date: date.optional()
}).refine(filters => (
    filters.start_date === undefined
    || filters.end_date === undefined
    || filters.start_date <= filters.end_date
), {
    path: ['end_date'],
    message: '結束日期不可早於開始日期'
});

export const createInventoryAdjustmentSchema = z.strictObject({
    material_id: idSchema,
    transaction_type: z.enum(['領料', '耗損', '調整']),
    change_qty: changeAmount
}).refine(adjustment => (
    adjustment.transaction_type === '調整'
    || adjustment.change_qty.startsWith('-')
), {
    path: ['change_qty'],
    message: '領料與耗損的異動數量必須為負數'
});
