import { getAllCategories } from "./categories.service.js";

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