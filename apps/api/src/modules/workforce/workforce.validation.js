import { z } from 'zod';
import { dateRangeSchema, dateSchema, idSchema } from '../../utils/request-schemas.js';

const employmentStatus = z.enum(['在職', '留職停薪', '離職']);
const leaveStatus = z.enum(['待審核', '已核准', '已駁回']);
const phone = z.string().trim().min(1).max(30).nullable();
const jobTitle = z.string().trim().min(1).max(50);
const shiftTime = z.string()
    .regex(/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/, '時間須為 HH:mm 或 HH:mm:ss')
    .transform(time => time.length === 5 ? time + ':00' : time);

const page = z.string().regex(/^\d+$/).transform(Number).pipe(z.int().min(1).max(2147483647));
const pagination = {
    page: page.default(1),
    page_size: page.pipe(z.number().max(100)).default(20)
};

export const listEmployeesSchema = z.strictObject({
    ...pagination,
    status: employmentStatus.optional()
});
export const listShiftsSchema = z.strictObject(pagination);
export const listSchedulesSchema = dateRangeSchema.safeExtend({
    ...pagination,
    employee_id: idSchema.optional()
});
export const listLeaveRequestsSchema = z.strictObject({
    ...pagination,
    employee_id: idSchema.optional(),
    status: leaveStatus.optional()
});

export const createEmployeeSchema = z.strictObject({
    emp_no: z.string().trim().min(1).max(30),
    name: z.string().trim().min(1).max(100),
    phone: phone.default(null),
    job_title: jobTitle,
    hire_date: dateSchema,
    status: employmentStatus.default('在職')
});

export const updateEmployeeSchema = z.strictObject({
    phone: phone.optional(),
    job_title: jobTitle.optional(),
    status: employmentStatus.optional()
}).refine(changes => Object.keys(changes).length > 0, '請至少提供一個要更新的欄位');

export const createShiftSchema = z.strictObject({
    name: z.string().trim().min(1).max(50),
    start_time: shiftTime,
    end_time: shiftTime
}).refine(shift => shift.start_time !== shift.end_time, {
    path: ['end_time'],
    message: '班別起訖時間不可相同'
});

export const createSchedulesSchema = z.strictObject({
    schedules: z.array(z.strictObject({
        employee_id: idSchema,
        shift_id: idSchema,
        work_date: dateSchema
    })).min(1)
});

export const clockSchema = z.strictObject({}).default({});

export const createLeaveRequestSchema = z.strictObject({
    leave_type: z.enum(['事假', '病假', '特休', '公假', '喪假', '其他']),
    start_time: z.iso.datetime({ offset: true }),
    end_time: z.iso.datetime({ offset: true }),
    reason: z.string().trim().nullable().default(null)
}).refine(leave => Date.parse(leave.start_time) < Date.parse(leave.end_time), {
    path: ['end_time'],
    message: '請假結束時間必須晚於開始時間'
});

export const reviewLeaveRequestSchema = z.strictObject({
    status: z.enum(['已核准', '已駁回'])
});
