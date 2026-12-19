import { randomBytes } from 'node:crypto';

export function createOrderError(code, message, status = 400) {
    const error = new Error(message);
    error.code = code;
    error.httpStatus = status;
    return error;
}

export function toScaledInteger(value, scale) {
    const [whole, fraction = ''] = String(value).split('.');
    const negative = whole.startsWith('-');
    const absoluteWhole = negative ? whole.slice(1) : whole;
    const factor = 10n ** BigInt(scale);
    const fractionalValue = BigInt((fraction + '0'.repeat(scale)).slice(0, scale));
    const scaledValue = BigInt(absoluteWhole) * factor + fractionalValue;
    return negative ? -scaledValue : scaledValue;
}

export function fromScaledInteger(value, scale) {
    const negative = value < 0n;
    const absoluteValue = negative ? -value : value;
    const factor = 10n ** BigInt(scale);
    const whole = absoluteValue / factor;
    const fraction = String(absoluteValue % factor).padStart(scale, '0');
    return `${negative ? '-' : ''}${whole}.${fraction}`;
}

export function makeOrderNumber() {
    const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const randomPart = randomBytes(10).toString('hex').toUpperCase();
    return `ORD${datePart}${randomPart}`;
}

function groupRowsBy(rows, key) {
    const grouped = new Map();
    for (const row of rows) {
        const values = grouped.get(row[key]) ?? [];
        values.push(row);
        grouped.set(row[key], values);
    }
    return grouped;
}

function addMaterialConsumption(consumptionByMaterial, materialId, quantity) {
    if (quantity === 0n) {
        return;
    }

    const currentQuantity = consumptionByMaterial.get(materialId) ?? 0n;
    consumptionByMaterial.set(materialId, currentQuantity + quantity);
}

export function prepareOrder(order, {
    menuItems,
    comboItems,
    includedMenuItems,
    boundGroups,
    selectedOptions,
    recipes
}) {
    const requestedMenuItemIds = [...new Set(order.items.map(item => item.menu_item_id))];
    const menuItemsById = new Map(menuItems.map(item => [item.id, item]));

    if (menuItemsById.size !== requestedMenuItemIds.length) {
        throw createOrderError('INVALID_MENU_ITEMS', '包含不存在的餐點');
    }

    for (const menuItem of menuItemsById.values()) {
        if (menuItem.status !== '上架') {
            throw createOrderError(
                'MENU_ITEM_NOT_AVAILABLE',
                `餐點「${menuItem.name}」目前未上架`
            );
        }
    }

    const comboItemsByComboId = groupRowsBy(comboItems, 'combo_item_id');
    const comboMenuItemIds = [...menuItemsById.values()]
        .filter(menuItem => menuItem.is_combo)
        .map(menuItem => menuItem.id);

    for (const comboMenuItemId of comboMenuItemIds) {
        if (!comboItemsByComboId.get(comboMenuItemId)?.length) {
            throw createOrderError(
                'INVALID_COMBO_CONFIGURATION',
                '套餐尚未設定內含餐點'
            );
        }
    }

    const includedItemsById = new Map(includedMenuItems.map(item => [item.id, item]));
    const includedMenuItemIds = [...new Set(
        comboItems.map(item => item.included_item_id)
    )];

    for (const includedItemId of includedMenuItemIds) {
        const includedItem = includedItemsById.get(includedItemId);
        if (!includedItem || includedItem.is_combo || includedItem.status !== '上架') {
            throw createOrderError(
                'INVALID_COMBO_CONFIGURATION',
                '套餐只能包含已上架的單點餐點'
            );
        }
    }

    const groupsByMenuItem = groupRowsBy(boundGroups, 'menu_item_id');
    const optionsById = new Map(selectedOptions.map(option => [option.id, option]));
    const selectedOptionIds = [...new Set(
        order.items.flatMap(item => item.customization_option_ids)
    )];

    if (optionsById.size !== selectedOptionIds.length) {
        throw createOrderError(
            'INVALID_CUSTOMIZATION_OPTIONS',
            '包含不存在的客製化選項'
        );
    }

    const preparedItems = [];
    let subtotalCents = 0n;

    for (const item of order.items) {
        const menuItem = menuItemsById.get(item.menu_item_id);
        const itemGroups = groupsByMenuItem.get(item.menu_item_id) ?? [];
        const boundGroupIds = new Set(itemGroups.map(group => group.group_id));
        const itemOptions = item.customization_option_ids.map(optionId => {
            const option = optionsById.get(optionId);
            if (!boundGroupIds.has(option.group_id)) {
                throw createOrderError(
                    'INVALID_CUSTOMIZATION_OPTIONS',
                    '客製化選項不屬於此餐點適用的客製化群組'
                );
            }
            return option;
        });

        const selectedCountByGroup = new Map();
        for (const option of itemOptions) {
            selectedCountByGroup.set(
                option.group_id,
                (selectedCountByGroup.get(option.group_id) ?? 0) + 1
            );
        }

        for (const group of itemGroups) {
            const selectedCount = selectedCountByGroup.get(group.group_id) ?? 0;
            if (group.is_required && selectedCount === 0) {
                throw createOrderError(
                    'REQUIRED_CUSTOMIZATION_MISSING',
                    '必選客製化群組尚未選擇'
                );
            }
            if (selectedCount > group.max_selections) {
                throw createOrderError(
                    'TOO_MANY_CUSTOMIZATION_OPTIONS',
                    '所選客製化選項超過群組可選數量'
                );
            }
        }

        const extraPriceCents = itemOptions.reduce(
            (sum, option) => sum + toScaledInteger(option.extra_price, 2),
            0n
        );
        const unitPriceCents = toScaledInteger(menuItem.price, 2) + extraPriceCents;
        const itemSubtotalCents = unitPriceCents * BigInt(item.quantity);
        subtotalCents += itemSubtotalCents;
        preparedItems.push({
            ...item,
            menuItem,
            selectedOptions: itemOptions,
            unitPriceCents,
            itemSubtotalCents
        });
    }

    const discountCents = toScaledInteger(order.discount_amount, 2);
    const serviceFeeCents = toScaledInteger(order.service_fee, 2);
    const totalCents = subtotalCents - discountCents + serviceFeeCents;
    const maximumOrderCents = 9999999999n;

    if (discountCents > subtotalCents || totalCents < 0n) {
        throw createOrderError(
            'INVALID_ORDER_AMOUNT',
            '折扣金額不可大於餐點小計'
        );
    }
    if (subtotalCents > maximumOrderCents || totalCents > maximumOrderCents) {
        throw createOrderError(
            'INVALID_ORDER_AMOUNT',
            '訂單金額超出資料庫可儲存範圍'
        );
    }

    const paymentTotalCents = order.payments.reduce(
        (sum, payment) => sum + toScaledInteger(payment.amount, 2),
        0n
    );
    if (paymentTotalCents > totalCents) {
        throw createOrderError(
            'PAYMENT_EXCEEDS_TOTAL',
            '付款總額不可超過訂單應付金額'
        );
    }
    if (order.payments.length > 0 && paymentTotalCents !== totalCents) {
        throw createOrderError(
            'PAYMENT_TOTAL_MISMATCH',
            '付款總額必須等於訂單應付金額'
        );
    }

    const recipesByMenuItem = groupRowsBy(recipes, 'menu_item_id');
    const consumptionByMaterial = new Map();

    for (const item of preparedItems) {
        if (item.menuItem.is_combo) {
            for (const includedItem of comboItemsByComboId.get(item.menu_item_id)) {
                const multiplier = BigInt(item.quantity) * BigInt(includedItem.quantity);
                for (const recipe of recipesByMenuItem.get(includedItem.included_item_id) ?? []) {
                    addMaterialConsumption(
                        consumptionByMaterial,
                        recipe.material_id,
                        toScaledInteger(recipe.quantity, 3) * multiplier
                    );
                }
            }
        } else {
            for (const recipe of recipesByMenuItem.get(item.menu_item_id) ?? []) {
                addMaterialConsumption(
                    consumptionByMaterial,
                    recipe.material_id,
                    toScaledInteger(recipe.quantity, 3) * BigInt(item.quantity)
                );
            }
        }

        for (const option of item.selectedOptions) {
            if (option.material_id !== null) {
                addMaterialConsumption(
                    consumptionByMaterial,
                    option.material_id,
                    toScaledInteger(option.consume_qty, 3) * BigInt(item.quantity)
                );
            }
        }
    }

    return {
        preparedItems,
        subtotalCents,
        discountCents,
        serviceFeeCents,
        totalCents,
        consumptionByMaterial
    };
}
