export function validateBody(schema) {
    return (req, res, next) => {
        const result = schema.safeParse(req.body);
    
    if (!result.success) {
        return res.status(400).json({
            success: false,
            error: {
                code: "VALIDATION_ERROR",
                message: "請求的資料格式錯誤",
                details: result.error.issues.map(issue => ({
                    field: issue.path.join('.'),
                    message: issue.message
                }))
            }
        });
    }
    
    req.body = result.data; // 將驗證後的資料覆蓋原始的 req.body
    next();
    };
}
