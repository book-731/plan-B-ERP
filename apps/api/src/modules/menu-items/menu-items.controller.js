import {
    addMenuItem,
    getMenuItems,
    getMenuItemRecipes,
    editMenuItem,
    changeMenuItemStatus,
    setMenuItemRecipes,
    setMenuItemCustomizationGroups
} from './menu-items.service.js';

export async function createMenuItemController(req, res, next) {
    try {
        const menuItem = await addMenuItem(req.body);

        return res.status(201).json({
            success: true,
            message: '菜單項目已成功建立',
            data: menuItem,
        })
    } catch (error) {
        if (error.code === 'INVALID_CATEGORY_ID') {
            return res.status(400).json({
                success: false,
                error: {
                    code: 'VALIDATION_ERROR',
                    message: error.message
                }
            });
        }

        if (error.code === 'INVALID_COMBO_ITEMS') {
            return res.status(400).json({
                success: false,
                error: {
                    code: 'VALIDATION_ERROR',
                    message: error.message
                }
            });
        }
        if (error.code === '23505' && error.constraint === 'menu_items_category_id_name_key') { // 同一分類下菜單名稱不可重複
            return res.status(409).json({
                success: false,
                error: {
                    code: 'DUPLICATE_RESOURCE',
                    message: '同一分類下菜單名稱不可重複'
                }
            });
        }
        next(error);
    }
}

export async function listMenuItemsController(req, res, next) {
    try {
        const result = await getMenuItems(req.validatedQuery);
        return res.status(200).json({
            success: true,
            message: '菜單項目已成功取得',
            data: result.menuItems,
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

export async function updateMenuItemController(req, res, next) {
    try {
        const menuItem = await editMenuItem(req.validatedParams.id, req.body);

        return res.status(200).json({
            success: true,
            message: '菜單項目已成功更新',
            data: menuItem
        });
    } catch (error) {
        if (error.code === 'RESOURCE_NOT_FOUND') {
            return res.status(404).json({
                success: false,
                error: {
                    code: 'RESOURCE_NOT_FOUND',
                    message: error.message
                }
            });
        }

        if (error.code === 'INVALID_CATEGORY_ID'
            || error.code === 'INVALID_COMBO_ITEMS') {
            return res.status(400).json({
                success: false,
                error: {
                    code: 'VALIDATION_ERROR',
                    message: error.message
                }
            });
        }

        if (error.code === '23505'
            && error.constraint === 'menu_items_category_id_name_key') {
            return res.status(409).json({
                success: false,
                error: {
                    code: 'DUPLICATE_RESOURCE',
                    message: '同一分類下菜單名稱不可重複'
                }
            });
        }

        return next(error);
    }
}

export async function updateMenuItemStatusController(req, res, next) {
    try {
        const menuItem = await changeMenuItemStatus(
            req.validatedParams.id,
            req.body.status
        );

        if (!menuItem) {
            return res.status(404).json({
                success: false,
                error: {
                    code: 'RESOURCE_NOT_FOUND',
                    message: '餐點不存在'
                }
            });
        }

        return res.status(200).json({
            success: true,
            message: '菜單項目狀態已成功更新',
            data: menuItem
        });
    } catch (error) {
        return next(error);
    }
}

export async function updateMenuItemRecipesController(req, res, next) {
    try {
        const recipes = await setMenuItemRecipes(
            req.validatedParams.id,
            req.body.recipes
        );

        return res.status(200).json({
            success: true,
            message: '菜單項目配方已成功更新',
            data: {
                menu_item_id: req.validatedParams.id,
                recipes
            }
        });
    } catch (error) {
        if (error.code === 'RESOURCE_NOT_FOUND') {
            return res.status(404).json({
                success: false,
                error: {
                    code: 'RESOURCE_NOT_FOUND',
                    message: error.message
                }
            });
        }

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

export async function getMenuItemRecipesController(req, res, next) {
    try {
        const recipes = await getMenuItemRecipes(req.validatedParams.id);
        return res.status(200).json({
            success: true,
            message: '菜單項目配方已成功取得',
            data: {
                menu_item_id: req.validatedParams.id,
                recipes
            }
        });
    } catch (error) {
        if (error.code === 'RESOURCE_NOT_FOUND') {
            return res.status(404).json({
                success: false,
                error: {
                    code: 'RESOURCE_NOT_FOUND',
                    message: error.message
                }
            });
        }
        return next(error);
    }
}

export async function updateMenuItemCustomizationGroupsController(req, res, next) {
    try {
        const groupIds = await setMenuItemCustomizationGroups(
            req.validatedParams.id,
            req.body.group_ids
        );

        return res.status(200).json({
            success: true,
            message: '餐點適用的客製化群組已成功更新',
            data: {
                menu_item_id: req.validatedParams.id,
                group_ids: groupIds
            }
        });
    } catch (error) {
        if (error.code === 'RESOURCE_NOT_FOUND') {
            return res.status(404).json({
                success: false,
                error: {
                    code: 'RESOURCE_NOT_FOUND',
                    message: error.message
                }
            });
        }

        if (error.code === 'INVALID_GROUP_IDS') {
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