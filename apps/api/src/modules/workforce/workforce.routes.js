import express from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { requirePermission } from '../../middlewares/requirePermission.js';
import { validateBody } from '../../middlewares/validateBody.js';
import { validateIdempotencyKey } from '../../middlewares/validateIdempotencyKey.js';
import { validateParams } from '../../middlewares/validateParams.js';
import { validateQuery } from '../../middlewares/validateQuery.js';
import { idParamSchema } from '../../utils/request-schemas.js';
import * as handler from './workforce.controller.js';
import * as schema from './workforce.validation.js';

const router = express.Router();

router.get('/employees', authenticate, requirePermission('hr:read'),
    validateQuery(schema.listEmployeesSchema), handler.listEmployees);
router.post('/employees', authenticate, requirePermission('hr:write'),
    validateBody(schema.createEmployeeSchema), handler.createEmployee);
router.put('/employees/:id', authenticate, requirePermission('hr:write'),
    validateParams(idParamSchema), validateBody(schema.updateEmployeeSchema), handler.updateEmployee);

router.get('/shifts', authenticate, requirePermission('schedule:read'),
    validateQuery(schema.listShiftsSchema), handler.listShifts);
router.post('/shifts', authenticate, requirePermission('schedule:write'),
    validateBody(schema.createShiftSchema), handler.createShift);

router.get('/schedules', authenticate, requirePermission('schedule:read'),
    validateQuery(schema.listSchedulesSchema), handler.listSchedules);
router.post('/schedules', authenticate, requirePermission('schedule:write'),
    validateIdempotencyKey, validateBody(schema.createSchedulesSchema), handler.createSchedules);
router.delete('/schedules/:id', authenticate, requirePermission('schedule:write'),
    validateParams(idParamSchema), handler.deleteSchedule);

router.post('/attendances/clock-in', authenticate, validateIdempotencyKey,
    validateBody(schema.clockSchema), handler.postClockIn);
router.post('/attendances/clock-out', authenticate, validateIdempotencyKey,
    validateBody(schema.clockSchema), handler.postClockOut);

router.get('/leave-requests', authenticate, requirePermission('hr:read'),
    validateQuery(schema.listLeaveRequestsSchema), handler.listLeaveRequests);
router.post('/leave-requests', authenticate, validateIdempotencyKey,
    validateBody(schema.createLeaveRequestSchema), handler.createLeaveRequest);
router.patch('/leave-requests/:id/review', authenticate, requirePermission('hr:approve'),
    validateParams(idParamSchema), validateIdempotencyKey,
    validateBody(schema.reviewLeaveRequestSchema), handler.reviewLeaveRequest);

router.use(handler.workforceError);

export default router;
