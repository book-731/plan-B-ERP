import { findAllCategoriesOrderBySortOrder } from "./categories.repository.js";

export async function getAllCategories() {
    return findAllCategoriesOrderBySortOrder();
}


