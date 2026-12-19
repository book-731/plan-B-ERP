import { z } from 'zod';

const positiveIdSchema = z.union([
    z.string().regex(/^[1-9]\d*$/, {
        message: 'ID 必須是正整數'
    }),
    z.number().int().positive().max(Number.MAX_SAFE_INTEGER)
]).transform(value => String(value));

const moneySchema = z.string()
    .regex(/^\d+(?:\.\d{1,2})?$/, {
        message: '金額格式不正確，最多保留兩位小數'
    })
    .refine(value => value.split('.')[0].replace(/^0+/, '').length <= 8, {
        message: '金額不可超過 99999999.99'
    });

const dateSchema = z.string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, {
        message: '日期格式必須為 YYYY-MM-DD'
    })
    .refine(value => {
        const date = new Date(`${value}T00:00:00.000Z`);
        return Number(value.slice(0, 4)) >= 1
            && !Number.isNaN(date.getTime())
            && date.toISOString().slice(0, 10) === value;
    }, {
        message: '日期無效'
    });

export const listOrdersQuerySchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    page_size: z.coerce.number().int().min(1).max(100).default(20),
    start_date: dateSchema.optional(),
    end_date: dateSchema.optional(),
    status: z.enum(['待處理', '製作中', '已完成', '已取消']).optional(),
    order_type: z.enum(['內用', '外帶', '外送']).optional(),
    table_no: z.string().trim().min(1).max(20).optional()
}).refine(data => (
    data.start_date === undefined
    || data.end_date === undefined
    || data.start_date <= data.end_date
), {
    path: ['end_date'],
    message: 'end_date 不可早於 start_date'
});

export const orderIdParamSchema = z.object({
    id: z.string()
        .regex(/^[1-9]\d*$/, {
            message: '訂單 ID 必須是正整數'
        })
        .refine(id => id.length < 19
            || (id.length === 19 && id <= '9223372036854775807'), {
            message: '訂單 ID 超出資料庫可接受範圍'
        })
});

export const updateOrderStatusSchema = z.object({
    status: z.enum(['製作中', '已完成', '已取消'])
}).strict();

export const addOrderPaymentSchema = z.object({
    payment_method: z.string().trim().min(1).max(30),
    amount: moneySchema.refine(value => Number(value) > 0, {
        message: '付款金額必須大於 0'
    })
}).strict();

export const createOrderSchema = z.object({
    order_type: z.enum(['內用', '外帶', '外送']),
    table_no: z.string().trim().min(1).max(20).nullable().optional(),
    discount_amount: moneySchema.default('0.00'),
    service_fee: moneySchema.default('0.00'),
    items: z.array(z.object({
        menu_item_id: positiveIdSchema,
        quantity: z.number().int().min(1).max(2147483647),
        customization_option_ids: z.array(positiveIdSchema).default([])
            .refine(ids => ids.length === new Set(ids).size, {
                message: '客製化選項不能重複'
            })
    }).strict()).min(1, {
        message: '訂單至少需要一個餐點'
    }),
    payments: z.array(z.object({
        payment_method: z.string().trim().min(1).max(30),
        amount: moneySchema.refine(value => Number(value) > 0, {
            message: '付款金額必須大於 0'
        })
    }).strict()).default([])
}).strict();

export const idempotencyKeyHeaderSchema = z.string().trim().min(1).max(100);
