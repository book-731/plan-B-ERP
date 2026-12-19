import express from 'express';
import { z } from 'zod';
import { authenticate } from '../../middlewares/authenticate.js';
import { requirePermission } from '../../middlewares/requirePermission.js';
import { validateQuery } from '../../middlewares/validateQuery.js';
import { dateRangeSchema, idSchema } from '../../utils/request-schemas.js';
import {
    findSalesReport,
    findInventoryUsageReport,
    findAttendanceReport
} from './reports.repository.js';

const router = express.Router();
router.use(authenticate, requirePermission('report:read'));

function report(find) {
    return async (req, res) => {
        const data = await find(req.validatedQuery);
        res.json({ success: true, message: '查詢成功', data });
    };
}

router.get('/sales', validateQuery(dateRangeSchema.safeExtend({
    group_by: z.enum(['day', 'month']).default('day'),
    category_id: idSchema.optional()
})), report(findSalesReport));

router.get('/inventory-usage', validateQuery(dateRangeSchema.safeExtend({
    category: z.enum(['食材', '飲料', '包材']).optional()
})), report(findInventoryUsageReport));

router.get('/attendance', validateQuery(dateRangeSchema.safeExtend({
    employee_id: idSchema.optional()
})), report(findAttendanceReport));

export default router;
