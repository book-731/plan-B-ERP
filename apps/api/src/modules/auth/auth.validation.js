import {z} from 'zod';

export const loginSchema = z.object({
    username: z.string().trim().min(1,'請輸入帳號').max(50,'帳號長度不能超過 50 個字元'),
    password:z.string().min(1,'請輸入密碼').max(50,'密碼長度不能超過 50 個字元').regex(/^\S+$/,'密碼不能包含空白字元')
});