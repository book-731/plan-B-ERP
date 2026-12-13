import { createMenuItem, findMenuItem } from './menu-items.repository.js';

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