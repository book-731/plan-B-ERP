import { listUsers ,addUser, updateUser} from './users.service.js';

export async function listUsersController(req, res, next) {
    try {
        const result = await listUsers(req.validatedQuery);
        return res.status(200).json({
            success: true,
            message: "查詢成功",
            data: result.users,
            meta: {
                page: result.page,
                page_size: result.page_size,
                total: result.total
            }
        });
    } catch (error) {
        next(error);
    }
}

export async function addUserController(req, res, next) {
    try {
        const user = await addUser(req.body);

        return res.status(201).json({
            success:true,
            message: "使用者帳號建立成功",
            data: user
        });
    } catch (error) {
        if (error.code === 'DUPLICATE_RESOURCE') {
            return res.status(409).json({
                success: false,
                error:{
                    code: 'DUPLICATE_RESOURCE',
                    message: error.message
                }
            });
        }
        if (error.code === 'INVALID_ROLE_ID' || error.code === 'INVALID_EMPLOYEE_ID') {
            return res.status(400).json({
                success: false,
                error:{
                    code: 'VALIDATION_ERROR',
                    message: error.message
                }
            });
        }

        return next(error);
    }
}

export async function updateUserController(req, res, next) {
    try {
        const userId = req.validatedParams.id;

        const updatedUser = await updateUser(userId, req.body);

        if (!updatedUser) {
            return res.status(404).json({
                success: false,
                error: {
                    code: 'RESOURCE_NOT_FOUND',
                    message: '使用者不存在'
                }
            });
        }

        return res.status(200).json({
            success: true,
            message: "使用者帳號更新成功",
            data: updatedUser
        });
    } catch (error) {
        if (error.code === 'RESOURCE_NOT_FOUND') {
            return res.status(404).json({
                success: false,
                error:{
                    code: 'RESOURCE_NOT_FOUND',
                    message: error.message
                }
            });
        }
        if (error.code === 'INVALID_ROLE_ID') {
            return res.status(400).json({
                success: false,
                error:{
                    code: 'VALIDATION_ERROR',
                    message: error.message
                }
            });
        }



        return next(error);
    }
}