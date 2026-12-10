import { getAllCategories, addCategory } from "./categories.service.js";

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
