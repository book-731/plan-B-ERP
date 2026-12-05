import express from "express";
import {pool} from "../config/database.js";

const router = express.Router();

//測試API路由
router.get('/health', (req, res) => {
    res.status(200).json({ 
        success: true,
        message: "API 正常運作",
        data:{
            status: "ok"
        }
    })
});

router.get('/health/db', async (req, res) => {
    try{
        const result = await pool.query('SELECT NOW() AS current_time');

        res.status(200).json({
            success: true,
            message: "資料庫連線正常",
            data: {
                current_time: result.rows[0].current_time
            }
        });
    } catch (error) {
        console.error('Error querying database:', error);

        res.status(503).json({
            success: false,
            error: {
                code: "DB_UNAVAILABLE",
                message: "資料庫連線失敗"
            }
        });
    }
});

export default router;