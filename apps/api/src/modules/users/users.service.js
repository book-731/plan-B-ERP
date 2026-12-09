import bcrypt from 'bcryptjs';
import { 
    findUsers, 
    createUser as insertUser, 
    updateUser as updateUserById
} from './users.repository.js';

export async function listUsers({ 
    page, 
    page_size,
    role_id, 
    is_active }) {
    const { users, total } = await findUsers({ 
        page, 
        pageSize: page_size, 
        roleId: role_id, 
        isActive: is_active 
    });

    return {
        users,
        page,
        page_size,
        total
    };
}

export async function addUser({ username, password, role_id, employee_id }) {
    const passwordHash = await bcrypt.hash(password, 12); // 將密碼進行雜湊處理，增加安全性
    
    try{
        return await insertUser({
            username,
            passwordHash,
            roleId: role_id,
            employeeId: employee_id
        });
    } catch (error) {
        if (
            error.code ==='23505' &&
            error.constraint === 'users_username_key'
        ) {
            const duplicateError = new Error('帳號名稱已存在');
            duplicateError.code = 'DUPLICATE_RESOURCE';
            throw duplicateError;
        }

        if (
            error.code === '23505' &&
            error.constraint === 'users_employee_id_key'
        ) {
            const duplicateError = new Error('此員工已綁定其他系統帳號');
            duplicateError.code = 'DUPLICATE_RESOURCE';
            throw duplicateError;
        }

        if (
            error.code === '23503' &&
            error.constraint === 'users_role_id_fkey'
        ){
            const validationError = new Error('指定的角色不存在');
            validationError.code = 'INVALID_ROLE_ID';
            throw validationError;
        }

        if (
            error.code === '23503' &&
            error.constraint === 'users_employee_id_fkey'
        ) {
            const validationError = new Error('指定的員工不存在');
            validationError.code = 'INVALID_EMPLOYEE_ID';
            throw validationError;
        }
        throw error;
    }
}

export async function updateUser(userId, { role_id, password, is_active }) {
    const updateData = {};

    if (role_id !== undefined) {
        updateData.roleId = role_id;
    }

    if (password !== undefined) {
        updateData.passwordHash = await bcrypt.hash(password, 12);
    }

    if (is_active !== undefined) {
        updateData.isActive = is_active;
    }

    try {
        return await updateUserById(userId, updateData);
    } catch (error) {
        if (
            error.code === '23503' &&
            error.constraint === 'users_role_id_fkey'
        ) {
            const validationError = new Error('指定的角色不存在');
            validationError.code = 'INVALID_ROLE_ID';
            throw validationError;
        }
        throw error;
    }
}