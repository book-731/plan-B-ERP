import { z } from 'zod';

const idTextSchema = z.string()
    .regex(/^[1-9]\d{0,18}$/, 'ID 必須是正整數')
    .refine(value => value.length < 19 || value <= '9223372036854775807', 'ID 超出範圍');

export const idSchema = z.union([
    idTextSchema,
    z.number().int().min(1).max(Number.MAX_SAFE_INTEGER).transform(String)
]);

export const idParamSchema = z.object({ id: idTextSchema });

export const dateSchema = z.iso.date().refine(date => date >= '0001-01-01', '日期無效');

export const dateRangeSchema = z.strictObject({
    start_date: dateSchema,
    end_date: dateSchema
}).refine(range => range.start_date <= range.end_date, {
    path: ['end_date'],
    message: '結束日期不可早於開始日期'
});
