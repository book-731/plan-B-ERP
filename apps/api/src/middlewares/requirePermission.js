import { userHasPermission } from '../modules/auth/auth.repository.js';

export function requirePermission(permissionCode) { // 檢查使用者是否具有指定的權限
    return async (req, res, next) => {
        if (!req.auth?.userId) {
            return res.status(401).json({
                success: false,
                error: {
                    code: "UNAUTHORIZED",
                    message: "請先登入"
                }
            });
        }

        try {
            const allowed = await userHasPermission(req.auth.userId, permissionCode);
            if (!allowed) {
                return res.status(403).json({
                    success: false,
                    error: {
                        code: "FORBIDDEN",
                        message: "您沒有權限執行此操作"
                    }
                });
            }

            return next();
        } catch (error) {
            return next(error);
        }
    };
}
