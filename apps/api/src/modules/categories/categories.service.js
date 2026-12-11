import { findAllCategoriesOrderBySortOrder, createCategory, updateCategory as updateCategoryById} from "./categories.repository.js";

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

export async function updateCategory(id, { name, sort_order }) {
    try {
        const update = {};
        if (name !== undefined) {
            update.name = name;
        }
        if (sort_order !== undefined) {
            update.sort_order = sort_order;
        }
        return await updateCategoryById(id, update);
    } catch (error) {
        if (error.code === '23505' && error.constraint === 'categories_name_key') { // PostgreSQL unique violation error code
            const duplicateError = new Error("分類名稱已存在");
            duplicateError.code = 'DUPLICATE_RESOURCE';
            throw duplicateError;
        }
        throw error;
    }
}