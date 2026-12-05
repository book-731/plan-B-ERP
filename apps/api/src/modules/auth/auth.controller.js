import {loginUser, getCurrentUser} from './auth.service.js';

export async function loginController(req, res, next) {
    try {
        const result = await loginUser(req.body);

        if (!result) {
            return res.status(401).json({
                success: false,
                error:{
                    code: 'UNAUTHORIZED',
                    message: '帳號或密碼錯誤'
                }

            });
        }

        return res.status(200).json({
            success: true,
            message: '登入成功',
            data: {
                access_token: result.accessToken,
                token_type: 'Bearer',
                expires_in: result.expiresIn,
                user: result.user
            }
        });
    } catch (error) {
        next(error);
    }
}

export async function currentUserController(req, res, next) {
    try {
        const user = await getCurrentUser(req.auth.userId);

        if (!user) {
            return res.status(401).json({
                success:false,
                error:{
                    code: "UNAUTHORIZED",
                    message: "Token 無效或帳號已停用"
                }
            });
        }

        return res.status(200).json({
            success: true,
            message: "查詢成功",
            data: user
        });
    } catch (error) {
        return next(error);
    }
}