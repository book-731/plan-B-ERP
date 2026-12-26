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
const date = z.iso.date().refine(value => value >= '0001-01-01', '日期無效');
const quantity = z.string()
    .regex(/^(?:0|[1-9]\d{0,8})(?:\.\d{1,3})?$/, '數量格式錯誤，最多保留三位小數')
    .refine(value => Number(value) > 0, '數量必須大於 0');
const receiveQuantity = quantity;
const unitPrice = z.string()
    .regex(/^(?:0|[1-9]\d{0,7})(?:\.\d{1,2})?$/, '單價格式錯誤，最多保留兩位小數');
const poStatuses = z.enum(['草稿', '已下單', '部分驗收', '已驗收', '已取消']);
const purchaseOrderItems = z.array(z.strictObject({
    material_id: idSchema,
    ordered_qty: quantity,
    unit_price: unitPrice
})).min(1, '採購單至少需要一項物料')
    .refine(items => items.length === new Set(items.map(item => item.material_id)).size, {
        message: '同一張採購單的物料不可重複'
    });

export const listSuppliersSchema = z.strictObject(pagination);

export const createSupplierSchema = z.strictObject({
    name: z.string().trim().min(1).max(100),
    contact_person: z.string().trim().min(1).max(50).nullable().default(null),
    phone: z.string().trim().min(1).max(30).nullable().default(null),
    tax_id: z.string().trim().min(1).max(20).nullable().default(null),
    payment_terms: z.string().trim().min(1).max(100).nullable().default(null)
});

export const updateSupplierSchema = z.strictObject({
    contact_person: z.string().trim().min(1).max(50).nullable().optional(),
    phone: z.string().trim().min(1).max(30).nullable().optional(),
    tax_id: z.string().trim().min(1).max(20).nullable().optional()
}).refine(changes => Object.keys(changes).length > 0, {
    message: '請至少提供一個要更新的欄位'
});

export const listPurchaseOrdersSchema = z.strictObject({
    ...pagination,
    supplier_id: idSchema.optional(),
    status: poStatuses.optional(),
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

export const createPurchaseOrderSchema = z.strictObject({
    supplier_id: idSchema,
    expected_date: date.nullable().optional(),
    items: purchaseOrderItems
});

export const updatePurchaseOrderSchema = z.strictObject({
    expected_date: date.nullable().optional(),
    items: purchaseOrderItems.optional()
}).refine(changes => Object.keys(changes).length > 0, {
    message: '請至少提供預計到貨日或採購明細'
});

export const submitPurchaseOrderSchema = z.strictObject({}).default({});

export const receivePurchaseOrderSchema = z.strictObject({
    items: z.array(z.strictObject({
        purchase_order_item_id: idSchema,
        receive_qty: receiveQuantity
    })).min(1, '至少需要一筆驗收明細')
        .refine(items => (
            items.length === new Set(items.map(item => item.purchase_order_item_id)).size
        ), {
            message: '驗收明細不可重複指定同一個採購項目'
        })
});
