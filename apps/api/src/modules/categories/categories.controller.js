import { getAllCategories, addCategory, updateCategory, deleteCategory } from "./categories.service.js";

export async function listCategoriesController(req, res, next) {
    try {
        const categories = await getAllCategories();

        return res.status(200).json({
            success: true,
            message: "查詢成功",
            data: categories
        });
    } catch (error) {
        return next(error);
    }
}

export async function addCategoryController(req, res, next) {
    try {
        const { name, sort_order } = req.body;
        const newCategory = await addCategory(name, sort_order);

        return res.status(201).json({
            success: true,
            message: "新增分類成功",
            data: newCategory
        });
    } catch (error) {
        if (error.code === 'DUPLICATE_RESOURCE') {
            return res.status(409).json({
                success: false,
                error: {
                    code: "DUPLICATE_RESOURCE",
                    message: "分類名稱已存在"
                }
            });
        }
        return next(error);
    }
}

export async function updateCategoryController(req, res, next) {
    try {
        const categoryId = req.validatedParams.id;
        const updatedCategory = await updateCategory(categoryId, req.body);
        if (!updatedCategory) {
            return res.status(404).json({
                success: false,
                error: {
                    code: "RESOURCE_NOT_FOUND",
                    message: "找不到指定的分類"
                }
            });
        }
        return res.status(200).json({
            success: true,
            message: "更新分類成功",
            data: updatedCategory
        });
    } catch (error) {
        if (error.code === 'DUPLICATE_RESOURCE') {
            return res.status(409).json({
                success: false,
                error: {
                    code: "DUPLICATE_RESOURCE",
                    message: "分類名稱已存在"
                }
            });
        }
        return next(error);
    }
}

export async function deleteCategoryController(req, res, next) {
    try {
        const categoryId = req.validatedParams.id;
        const deletedCategory = await deleteCategory(categoryId);
        if (!deletedCategory) {
            return res.status(404).json({
                success: false,
                error: {
                    code: "RESOURCE_NOT_FOUND",
                    message: "找不到指定的分類"
                }
            });
        }
        return res.status(200).json({
            success: true,
            message: "刪除分類成功",
            data: deletedCategory
        });
    } catch (error) {
        if (error.code === 'CATEGORY_HAS_MENU_ITEMS') {
            return res.status(409).json({
                success: false,
                error: {
                    code: error.code,
                    message: error.message
                }
            });
        }
        return next(error);
    }
}