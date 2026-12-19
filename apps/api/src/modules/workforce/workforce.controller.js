import { idempotentMutation } from '../../middlewares/idempotentMutation.js';
import {
    findEmployees,
    findShifts,
    findSchedules,
    findLeaveRequests,
    insertShift
} from './workforce.repository.js';
import {
    addEmployee,
    editEmployee,
    addSchedules,
    removeSchedule,
    clockIn,
    clockOut,
    requestLeave,
    decideLeave
} from './workforce.service.js';

function list(find) {
    return async (req, res) => {
        const { data, meta } = await find(req.validatedQuery);
        res.json({ success: true, message: '查詢成功', data, meta });
    };
}

export const listEmployees = list(findEmployees);
export const listShifts = list(findShifts);
export const listSchedules = list(findSchedules);
export const listLeaveRequests = list(findLeaveRequests);

export async function createEmployee(req, res) {
    const data = await addEmployee(req.body);
    res.status(201).json({ success: true, message: '新增員工成功', data });
}

export async function updateEmployee(req, res) {
    const data = await editEmployee(req.validatedParams.id, req.body);
    res.json({ success: true, message: '更新員工成功', data });
}

export async function createShift(req, res) {
    const data = await insertShift(req.body);
    res.status(201).json({ success: true, message: '新增班別成功', data });
}

export const createSchedules = idempotentMutation(201, '新增排班成功',
    (client, req) => addSchedules(client, req.body.schedules));

export async function deleteSchedule(req, res) {
    const data = await removeSchedule(req.validatedParams.id);
    res.json({ success: true, message: '刪除排班成功', data });
}

export const postClockIn = idempotentMutation(201, '上班打卡成功',
    (client, req) => clockIn(client, req.auth.userId));

export const postClockOut = idempotentMutation(200, '下班打卡成功',
    (client, req) => clockOut(client, req.auth.userId));

export const createLeaveRequest = idempotentMutation(201, '已提交請假申請',
    (client, req) => requestLeave(client, req.auth.userId, req.body));

export const reviewLeaveRequest = idempotentMutation(200, '請假審核完成',
    (client, req) => decideLeave(client, req.validatedParams.id, req.auth.userId, req.body.status));

export function workforceError(error, req, res, next) {
    if (!error.httpStatus) {
        return next(error);
    }
    return res.status(error.httpStatus).json({
        success: false,
        error: { code: error.code, message: error.message }
    });
}
