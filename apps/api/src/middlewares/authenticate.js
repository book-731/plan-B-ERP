import jwt from 'jsonwebtoken';
import { findActiveUserById } from '../modules/auth/auth.repository.js';

function sendUnauthorized(res){ // 發送未授權的回應
    return res.status(401).json({
        success: false,
        error: {
            code:"UNAUTHORIZED",
            message:"Token 無效或已過期"
        }
    });
}

export async function authenticate(req, res, next) { // 驗證使用者身份的中介軟體
    const authHeader = req.get('authorization'); // 從請求標頭中取得授權資訊
    const match = authHeader?.match(/^Bearer (.+)$/i); // 使用正則表達式匹配 Bearer Token

    if (!match) {
        return sendUnauthorized(res); // 如果沒有匹配到，回傳未授權的回應
    }

    const jwtToken = process.env.JWT_SECRET; // 從環境變數中取得 JWT 密鑰

    if (!jwtToken) {
        return next(new Error("JWT_SECRET is not configured")); // 如果沒有設定 JWT 密鑰，拋出錯誤
    }

    let payload;

    try{
        payload = jwt.verify(match[1], jwtToken); // 驗證 JWT Token

    }catch {
        return sendUnauthorized(res); // 如果驗證失敗，回傳未授權的回應
    }

    if (typeof payload !== 'object' || !/^\d+$/.test(payload.sub ?? '')) { // 檢查 payload 是否為物件且 sub 是否為數字
        return sendUnauthorized(res); // 如果檢查失敗，回傳未授權的回應
    }

    const result = await findActiveUserById(payload.sub); // 查找使用者是否存在且帳號是否啟用

    if (!result) { // 檢查使用者是否存在且帳號是否啟用
        return sendUnauthorized(res); // 如果檢查失敗，回傳未授權的回應
    }

    req.auth = {userId: payload.sub}; // 將使用者 ID 存入請求物件中，供後續中介軟體或路由使用
    return next(); // 呼叫下一個中介軟體或路由處理函式
}