import { z } from 'zod';

export const listUsersQuerySchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    page_size: z.coerce.number().int().min(1).max(100).default(20),
    role_id: z.coerce.number().int().positive().optional(),
    is_active: z.enum(['true', 'false']).transform((value) => value === 'true').optional()
});

export const createUserSchema = z.object({
    username: z.string().trim().min(3).max(50),
    password: z.string().min(8).max(100).regex(/^\S+$/, '密碼不能包含空白'),
    role_id: z.coerce.number().int().positive(),
    employee_id: z.coerce.number().int().positive().nullable().optional()
});

export const updateUserSchema = z.object({
    role_id: z.coerce.number().int().positive().optional(),
    password: z.string().min(8).max(100).regex(/^\S+$/, '密碼不能包含空白').optional(),
    is_active: z.boolean().optional()
}).strict().refine((data) => Object.keys(data).length > 0, {
    message: '至少需要提供一個欄位進行更新'
});

export const userIdParamSchema = z.object({
    id: z.string().regex(/^[1-9]\d*$/, '使用者 ID 必須是正整數')
});