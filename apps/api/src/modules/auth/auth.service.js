import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import {
    findUserByUsername,
    findPermissionsByRoleId,
    findUserById
} from "./auth.repository.js";

// Login user
export async function loginUser({username, password}) {
    const user = await findUserByUsername(username);
    if (!user) { // User not found
        return null;
    }
    // 比較密碼，如果匹配則返回 true，否則返回 false
    const passwordMatch = await bcrypt.compare(password, user.password_hash);

    if (!user.is_active || !passwordMatch) { // 密碼不匹配或是帳號被停用
        return null;
    }

    const jwtSecret = process.env.JWT_SECRET;

    if (!jwtSecret) {
        throw new Error("JWT_SECRET is not configured");
    }

    const permissions = await findPermissionsByRoleId(user.role_id);
    const expiresIn = 8 * 60 * 60; // 8小時，單位為秒

    const accessToken = jwt.sign(
        {sub: String(user.id)},
        jwtSecret,
        {expiresIn}
    );
    return {
        accessToken,
        expiresIn,
        user: {
            id: user.id,
            username: user.username,
            role: {
                id: user.role_id,
                name: user.role_name,
            },
            employee: user.employee_id ? {
                id: user.employee_id,
                emp_no: user.emp_no,
                name: user.employee_name,
                job_title: user.job_title,
            } : null,
            permissions
        }
    };
}

//get user by id
export async function getCurrentUser(userId) {
    const user = await findUserById(userId);

    if (!user){
        return null;
    }

    const permissions = await findPermissionsByRoleId(user.role_id);

    return {
        id:user.id,
        username: user.username,
        role: {
            id: user.role_id,
            name: user.role_name,
        },
        employee: user.employee_id ? {
            id: user.employee_id,
            emp_no: user.emp_no,
            name: user.employee_name,
            job_title: user.job_title,
        } : null,
        permissions
        };
    }