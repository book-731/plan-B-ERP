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