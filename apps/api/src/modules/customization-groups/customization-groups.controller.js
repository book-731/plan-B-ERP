import {
    listCustomizationGroups,
    addCustomizationGroup
} from './customization-groups.service.js';

export async function listCustomizationGroupsController(req, res, next) {
    try {
        const result = await listCustomizationGroups(req.validatedQuery);

        return res.status(200).json({
            success: true,
            message: '客製化群組已成功取得',
            data: result.groups,
            meta: {
                page: result.page,
                page_size: result.page_size,
                total: result.total
            }
        });
    } catch (error) {
        return next(error);
    }
}

export async function createCustomizationGroupController(req, res, next) {
    try {
        const group = await addCustomizationGroup(req.body);

        return res.status(201).json({
            success: true,
            message: '客製化群組已成功建立',
            data: group
        });
    } catch (error) {
        if (error.code === 'INVALID_MATERIAL_IDS') {
            return res.status(400).json({
                success: false,
                error: {
                    code: 'VALIDATION_ERROR',
                    message: error.message
                }
            });
        }

        return next(error);
    }
}
