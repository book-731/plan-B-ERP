import { findAllCategoriesOrderBySortOrder, createCategory } from "./categories.repository.js";

export async function getAllCategories() {
    return findAllCategoriesOrderBySortOrder();
}

export async function addCategory(name, sortOrder) {
    try {
        return await createCategory(name, sortOrder);
    } catch (error) {
        if (error.code === '23505' && error.constraint === 'categories_name_key') { // PostgreSQL unique violation error code
            const duplicateError = new Error("分類名稱已存在");
            duplicateError.code = 'DUPLICATE_RESOURCE';
            throw duplicateError;
        }
        throw error;
    }
}
