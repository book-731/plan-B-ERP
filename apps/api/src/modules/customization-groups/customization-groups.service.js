import {
    findCustomizationGroups,
    createCustomizationGroup
} from './customization-groups.repository.js';

export async function listCustomizationGroups({ page, page_size }) {
    const { groups, total } = await findCustomizationGroups({
        page,
        pageSize: page_size
    });

    return {
        groups,
        page,
        page_size,
        total
    };
}

export async function addCustomizationGroup(groupData) {
    return createCustomizationGroup(groupData);
}
