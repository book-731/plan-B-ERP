import * as workforce from './workforce.repository.js';
import * as attendance from './attendance.repository.js';

function rejection(httpStatus, code, message) {
    return Object.assign(new Error(message), { httpStatus, code });
}

export async function addEmployee(data) {
    try {
        return await workforce.insertEmployee(data);
    } catch (error) {
        if (error.code === '23505' && error.constraint === 'employees_emp_no_key') {
            throw rejection(409, 'DUPLICATE_RESOURCE', '員工編號已存在');
        }
        throw error;
    }
}

export async function editEmployee(id, data) {
    const employee = await workforce.updateEmployee(id, data);
    if (!employee) {
        throw rejection(404, 'RESOURCE_NOT_FOUND', '找不到指定的員工');
    }
    return employee;
}

export async function addSchedules(client, schedules) {
    try {
        return await workforce.insertSchedules(client, schedules);
    } catch (error) {
        if (error.code === '23505') {
            throw rejection(409, 'DUPLICATE_RESOURCE', '同一位員工在當天已有相同班別');
        }
        if (error.code === '23503') {
            throw rejection(404, 'RESOURCE_NOT_FOUND', '排班指定的員工或班別不存在');
        }
        throw error;
    }
}

export async function removeSchedule(id) {
    const schedule = await workforce.deleteSchedule(id);
    if (!schedule) {
        throw rejection(404, 'RESOURCE_NOT_FOUND', '找不到指定的排班');
    }
    return schedule;
}

async function employeeForUser(client, userId) {
    const employeeId = await attendance.lockEmployeeForUser(client, userId);
    if (!employeeId) {
        throw rejection(403, 'FORBIDDEN', '此帳號未綁定員工資料');
    }
    return employeeId;
}

export async function clockIn(client, userId) {
    const employeeId = await employeeForUser(client, userId);
    if (await attendance.hasOpenAttendance(client, employeeId)) {
        throw rejection(409, 'DUPLICATE_RESOURCE', '已有上班打卡，請先下班打卡');
    }
    const punch = await attendance.insertClockIn(client, employeeId);
    if (!punch) {
        throw rejection(409, 'DUPLICATE_RESOURCE', '這個班別已有打卡紀錄');
    }
    return punch;
}

export async function clockOut(client, userId) {
    const employeeId = await employeeForUser(client, userId);
    const punch = await attendance.updateClockOut(client, employeeId);
    if (!punch) {
        throw rejection(422, 'INVALID_STATUS_TRANSITION', '沒有可下班打卡的紀錄');
    }
    return punch;
}

export async function requestLeave(client, userId, data) {
    const employeeId = await employeeForUser(client, userId);
    return workforce.insertLeaveRequest(client, employeeId, data);
}

export async function decideLeave(client, id, userId, status) {
    const leave = await workforce.lockLeaveRequest(client, id);
    if (!leave) {
        throw rejection(404, 'RESOURCE_NOT_FOUND', '找不到指定的請假單');
    }
    if (leave.status !== '待審核') {
        throw rejection(422, 'INVALID_STATUS_TRANSITION', '此請假單已完成審核');
    }
    return workforce.reviewLeaveRequest(client, id, userId, status);
}
