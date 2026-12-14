import { listCustomizationGroups } from './customization-groups.service.js';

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
