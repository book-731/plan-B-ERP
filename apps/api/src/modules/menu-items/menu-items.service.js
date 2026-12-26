import {
    createMenuItem,
    findMenuItem,
    findMenuItemRecipes,
    updateMenuItem,
    updateMenuItemStatus,
    replaceMenuItemRecipes,
    replaceMenuItemCustomizationGroups
} from './menu-items.repository.js';

export async function addMenuItem(menuItemData) {
    try {
        return await createMenuItem(menuItemData);
    } catch (error) {
        if (error.code === 'INVALID_CATEGORY_ID') {
            throw error;
        }
        if (error.code === 'INVALID_COMBO_ITEMS') {
            throw error;
        } 
        throw error;
    }
}

export async function getMenuItems({ page, page_size }) {
    const { menuItems, total } = await findMenuItem({
        page,
        pageSize: page_size
    });

    return {
        menuItems,
        page,
        page_size,
        total
    };
}

export async function editMenuItem(menuItemId, menuItemData) {
    try {
        return await updateMenuItem(menuItemId, menuItemData);
    } catch (error) {
        if (error.code === 'RESOURCE_NOT_FOUND'
            || error.code === 'INVALID_CATEGORY_ID'
            || error.code === 'INVALID_COMBO_ITEMS') {
            throw error;
        }
        throw error;
    }
}

export async function changeMenuItemStatus(menuItemId, status) {
    return updateMenuItemStatus(menuItemId, status);
}

export async function setMenuItemRecipes(menuItemId, recipes) {
    return replaceMenuItemRecipes(menuItemId, recipes);
}

export async function getMenuItemRecipes(menuItemId) {
    return findMenuItemRecipes(menuItemId);
}

export async function setMenuItemCustomizationGroups(menuItemId, groupIds) {
    return replaceMenuItemCustomizationGroups(menuItemId, groupIds);
}