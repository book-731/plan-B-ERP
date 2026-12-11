import { findAllCategoriesOrderBySortOrder, createCategory, updateCategory as updateCategoryById, deleteCategoryById} from "./categories.repository.js";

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

export async function deleteCategory(id) {
    try {
        return await deleteCategoryById(id);
    } catch (error) {
        if (error.code === '23503' && error.constraint === 'menu_items_category_id_fkey') { // PostgreSQL foreign key violation error code
            const foreignKeyError = new Error("無法刪除分類，因為有餐點使用此分類");
            foreignKeyError.code = 'CATEGORY_HAS_MENU_ITEMS';
            throw foreignKeyError;
        }
        throw error;
    }
}