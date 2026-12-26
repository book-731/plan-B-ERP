import { useRef, useState } from 'react';
import { useAction, useChoices, useResource } from './api.js';
import { Field, Notice, Pager, QueryContent, Status, Table } from './ui.jsx';

const fields = event => Object.fromEntries(new FormData(event.currentTarget));
const saleStatuses = ['上架', '停售', '下架'];
const emptyOption = () => ({ name: '', material_id: '', extra_price: '0.00', consume_qty: '0.000' });

function CategoryEditor({ draft, action, onCancel }) {
    function submit(event) {
        event.preventDefault();
        const body = fields(event);
        body.sort_order = Number(body.sort_order);
        action.mutate({
            path: draft.id ? '/categories/' + draft.id : '/categories',
            method: draft.id ? 'PUT' : 'POST',
            body
        }, { onSuccess: onCancel });
    }

    return <section className="panel">
        <h2>{draft.id ? '編輯分類' : '新增分類'}</h2>
        <form className="form-grid" onSubmit={submit}>
            <Field label="分類名稱">
                <input name="name" maxLength={50} required defaultValue={draft.name} />
            </Field>
            <Field label="排序">
                <input name="sort_order" type="number" step="1" defaultValue={draft.sort_order ?? 0} required />
            </Field>
            <div className="form-actions">
                <button className="primary" disabled={action.isPending}>儲存分類</button>
                <button type="button" onClick={onCancel}>取消</button>
            </div>
        </form>
        <Notice error={action.error}>{action.data?.message}</Notice>
    </section>;
}

function MenuItemEditor({ draft, categories, menuChoices, groups, action, onCancel }) {
    const nextKey = useRef(1);
    const [isCombo, setIsCombo] = useState(!!draft.is_combo);
    const [comboItems, setComboItems] = useState(() => (draft.combo_items ?? []).map((item, index) => ({
        key: index, included_item_id: String(item.included_item_id), quantity: String(item.quantity)
    })));

    function updateCombo(key, event) {
        const { name, value } = event.target;
        setComboItems(current => current.map(item => item.key === key ? { ...item, [name]: value } : item));
    }

    function submit(event) {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        const body = {
            category_id: String(formData.get('category_id')),
            name: formData.get('name'),
            price: formData.get('price'),
            image_url: formData.get('image_url'),
            status: formData.get('status')
        };
        body.is_combo = isCombo;
        if (body.is_combo) {
            body.combo_items = comboItems.map(({ included_item_id, quantity }) => ({
                included_item_id, quantity: Number(quantity)
            }));
        } else {
            delete body.combo_items;
        }
        action.mutate({
            path: draft.id ? '/menu-items/' + draft.id : '/menu-items',
            method: draft.id ? 'PUT' : 'POST',
            body
        }, { onSuccess: onCancel });
    }

    return <section className="panel">
        <h2>{draft.id ? '編輯餐點 · ' + draft.name : '新增餐點或套餐'}</h2>
        <form className="form-grid" onSubmit={submit}>
            <Field label="分類">
                <select name="category_id" defaultValue={draft.category_id ?? ''} required>
                    <option value="">請選擇</option>
                    {(categories ?? []).map(category =>
                        <option key={category.id} value={category.id}>{category.name}</option>)}
                </select>
            </Field>
            <Field label="名稱">
                <input name="name" maxLength={100} defaultValue={draft.name} required />
            </Field>
            <Field label="價格">
                <input name="price" type="number" min="0" step="0.01" defaultValue={draft.price} required />
            </Field>
            <Field label="圖片網址">
                <input name="image_url" type="url" defaultValue={draft.image_url ?? ''} />
            </Field>
            <Field label="販售狀態">
                <select name="status" defaultValue={draft.status ?? '上架'}>
                    {saleStatuses.map(status => <option key={status}>{status}</option>)}
                </select>
            </Field>
            <Field label="餐點類型">
                <select name="is_combo" value={isCombo ? 'true' : 'false'}
                    onChange={event => {
                        const nextIsCombo = event.target.value === 'true';
                        setIsCombo(nextIsCombo);
                        if (nextIsCombo && comboItems.length === 0) {
                            setComboItems([{ key: nextKey.current++, included_item_id: '', quantity: '1' }]);
                        }
                    }}>
                    <option value="false">單點</option>
                    <option value="true">套餐</option>
                </select>
            </Field>
            {isCombo && <div className="full">
                <h3>套餐內容</h3>
                {comboItems.map(item => <div className="batch-row" key={item.key}>
                    <Field label="包含餐點">
                        <select name="included_item_id" value={item.included_item_id}
                            onChange={event => updateCombo(item.key, event)} required>
                            <option value="">請選擇</option>
                            {(menuChoices ?? []).filter(choice => String(choice.id) !== String(draft.id)
                                && (String(choice.id) === item.included_item_id
                                    || !comboItems.some(other => other.key !== item.key
                                        && other.included_item_id === String(choice.id))))
                                .map(choice => <option key={choice.id} value={choice.id}>
                                    {choice.name} · #{choice.id}
                                </option>)}
                        </select>
                    </Field>
                    <Field label="數量">
                        <input name="quantity" type="number" min="1" step="1" value={item.quantity}
                            onChange={event => updateCombo(item.key, event)} required />
                    </Field>
                    <button type="button" disabled={comboItems.length === 1}
                        onClick={() => setComboItems(current => current.filter(row => row.key !== item.key))}>
                        移除此項
                    </button>
                </div>)}
                <button type="button" onClick={() => setComboItems(current => [
                    ...current, { key: nextKey.current++, included_item_id: '', quantity: '1' }
                ])}>＋ 加入套餐餐點</button>
            </div>}
            <div className="form-actions">
                <button className="primary" disabled={action.isPending}>儲存餐點</button>
                <button type="button" onClick={onCancel}>取消</button>
            </div>
        </form>
        <Notice error={action.error}>{action.data?.message}</Notice>
        {draft.id && <CustomizationBinding key={draft.id} item={draft} groups={groups} action={action} />}
    </section>;
}

function CustomizationBinding({ item, groups, action }) {
    const [groupIds, setGroupIds] = useState(() =>
        (item.customization_groups ?? []).map(group => String(group.group_id))
    );

    function submit(event) {
        event.preventDefault();
        action.mutate({
            path: '/menu-items/' + item.id + '/customization-groups',
            method: 'PUT',
            body: { group_ids: groupIds }
        });
    }

    return <div className="full">
        <h3>適用客製化群組</h3>
        <form className="form-grid" onSubmit={submit}>
            <div className="full">
                {groups?.length ? groups.map(group => <label key={group.id} className="field check-option">
                    <input type="checkbox" checked={groupIds.includes(String(group.id))}
                        onChange={event => setGroupIds(current => event.target.checked
                            ? [...current, String(group.id)]
                            : current.filter(id => id !== String(group.id)))} />
                    {group.name}
                </label>) : <p className="empty">尚無客製化群組，或目前沒有可選的群組。</p>}
            </div>
            <div className="form-actions">
                <button disabled={action.isPending}>儲存群組綁定</button>
            </div>
        </form>
    </div>;
}

function MaterialField({ label, name, value, onChange, materials, required = false }) {
    return materials
        ? <Field label={label}>
            <select name={name} value={value} onChange={onChange} required={required}>
                <option value="">{required ? '請選擇原物料' : '不綁定原物料'}</option>
                {materials.map(material => <option key={material.id} value={material.id}>
                    {material.name} · #{material.id}{material.unit ? '（' + material.unit + '）' : ''}
                </option>)}
            </select>
        </Field>
        : <Field label={label + ' ID'}>
            <input name={name} type="number" min="1" step="1" value={value} onChange={onChange}
                required={required} placeholder="正整數 ID" />
        </Field>;
}

function RecipeEditor({ item, materials, action, onClose }) {
    const recipesQuery = useResource('/menu-items/' + item.id + '/recipes');
    return <section className="panel">
        <div className="panel-heading">
            <h2>設定 BOM 配方 · {item.name}</h2>
            <button type="button" onClick={onClose}>關閉</button>
        </div>
        <p className="hint">配方儲存時會完整取代餐點既有配方；留空送出會清除配方。</p>
        <QueryContent query={recipesQuery}>{response =>
            <RecipeEditorForm item={item} materials={materials} action={action}
                initialRecipes={response.data.recipes} onClose={onClose} />
        }</QueryContent>
        <Notice error={action.error}>{action.data?.message}</Notice>
    </section>;
}

function RecipeEditorForm({ item, materials, action, initialRecipes, onClose }) {
    const nextKey = useRef(1);
    const [recipes, setRecipes] = useState(() => initialRecipes.length
        ? initialRecipes.map((recipe, key) => ({ key, ...recipe }))
        : [{ key: 0, material_id: '', quantity: '' }]);
    nextKey.current = Math.max(-1, ...recipes.map(recipe => recipe.key)) + 1;

    function change(key, event) {
        const { name, value } = event.target;
        setRecipes(current => current.map(recipe => recipe.key === key ? { ...recipe, [name]: value } : recipe));
    }

    function submit(event) {
        event.preventDefault();
        const entries = recipes.filter(recipe => recipe.material_id || recipe.quantity);
        if (entries.some(recipe => !recipe.material_id || !recipe.quantity || Number(recipe.quantity) <= 0)) return;
        action.mutate({
            path: '/menu-items/' + item.id + '/recipes',
            method: 'PUT',
            body: { recipes: entries.map(({ material_id, quantity }) => ({ material_id, quantity })) }
        }, { onSuccess: onClose });
    }

    return <>
        <form className="form-stack" onSubmit={submit}>
            {recipes.map(recipe => {
                const rowRequired = !!(recipe.material_id || recipe.quantity);
                return <div className="batch-row" key={recipe.key}>
                    <MaterialField label="原物料" name="material_id" value={recipe.material_id}
                        onChange={event => change(recipe.key, event)} materials={materials} required={rowRequired} />
                    <Field label="消耗數量（最多三位小數）">
                        <input name="quantity" type="number" min="0.001" step="0.001" value={recipe.quantity}
                            required={rowRequired}
                            onChange={event => change(recipe.key, event)} />
                    </Field>
                    <button type="button" disabled={recipes.length === 1}
                        onClick={() => setRecipes(current => current.filter(row => row.key !== recipe.key))}>
                        移除此原料
                    </button>
                </div>;
            })}
            <div className="button-row">
                <button type="button" onClick={() => setRecipes(current => [
                    ...current, { key: nextKey.current++, material_id: '', quantity: '' }
                ])}>＋ 加入原物料</button>
                <button className="primary" disabled={action.isPending}>儲存配方</button>
            </div>
        </form>
    </>;
}

function CustomizationGroupForm({ materials, action, onClose }) {
    const nextKey = useRef(1);
    const [options, setOptions] = useState([{ key: 0, ...emptyOption() }]);

    function change(key, event) {
        const { name, value } = event.target;
        setOptions(current => current.map(option => option.key === key ? { ...option, [name]: value } : option));
    }

    function submit(event) {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        const body = {
            name: formData.get('name'),
            is_required: formData.get('is_required') === 'true',
            max_selections: Number(formData.get('max_selections')),
            options: options.map(({ name, material_id, extra_price, consume_qty }) => ({
                name, material_id: material_id || null, extra_price, consume_qty
            }))
        };
        action.mutate({ path: '/customization-groups', body }, { onSuccess: onClose });
    }

    return <section className="panel">
        <h2>新增客製化群組</h2>
        <form className="form-grid" onSubmit={submit}>
            <Field label="群組名稱">
                <input name="name" maxLength={50} required />
            </Field>
            <Field label="最多可選數量">
                <input name="max_selections" type="number" min="1" step="1" defaultValue="1" required />
            </Field>
            <Field label="選擇規則">
                <select name="is_required">
                    <option value="false">非必選</option>
                    <option value="true">必選</option>
                </select>
            </Field>
            <div className="full">
                <h3>群組選項</h3>
                {options.map(option => <div className="form-grid" key={option.key}>
                    <Field label="選項名稱">
                        <input name="name" maxLength={50} value={option.name}
                            onChange={event => change(option.key, event)} required />
                    </Field>
                    <MaterialField label="加料扣庫原物料（可略）" name="material_id"
                        value={option.material_id} onChange={event => change(option.key, event)}
                        materials={materials} />
                    <Field label="加價">
                        <input name="extra_price" type="number" min="0" step="0.01"
                            value={option.extra_price} onChange={event => change(option.key, event)} required />
                    </Field>
                    <Field label="原物料消耗數量">
                        <input name="consume_qty" type="number" min="0" step="0.001"
                            value={option.consume_qty} onChange={event => change(option.key, event)} required />
                    </Field>
                    <button type="button" disabled={options.length === 1}
                        onClick={() => setOptions(current => current.filter(row => row.key !== option.key))}>
                        移除此選項
                    </button>
                </div>)}
                <button type="button" onClick={() => setOptions(current => [
                    ...current, { key: nextKey.current++, ...emptyOption() }
                ])}>＋ 加入選項</button>
            </div>
            <div className="form-actions">
                <button className="primary" disabled={action.isPending}>建立群組</button>
                <button type="button" onClick={onClose}>取消</button>
            </div>
        </form>
        <Notice error={action.error}>{action.data?.message}</Notice>
    </section>;
}

function ResponseList({ query, columns, setPage }) {
    return <QueryContent query={query}>{response => <>
        <Table rows={response.data} columns={columns} />
        <Pager meta={response.meta} setPage={setPage} />
    </>}</QueryContent>;
}

export function MenuManagement({ can }) {
    const [categoryDraft, setCategoryDraft] = useState(null);
    const [itemDraft, setItemDraft] = useState(null);
    const [recipeItem, setRecipeItem] = useState(null);
    const [groupFormOpen, setGroupFormOpen] = useState(false);
    const [itemPage, setItemPage] = useState(1);
    const [groupPage, setGroupPage] = useState(1);
    const categories = useResource('/categories', {}, can('menu:read'));
    const items = useResource('/menu-items', { page: itemPage, page_size: 20 }, can('menu:read'));
    const groups = useResource('/customization-groups', {
        page: groupPage, page_size: 20
    }, can('menu:read'));
    const menuChoices = useChoices('/menu-items', can('menu:read'));
    const groupChoices = useChoices('/customization-groups', can('menu:read') && !!itemDraft);
    const materials = useChoices('/materials', can('inventory:read')
        && (groupFormOpen || !!recipeItem));
    const categoryAction = useAction(['/categories', '/menu-items']);
    const itemAction = useAction(['/menu-items', ...(recipeItem
        ? ['/menu-items/' + recipeItem.id + '/recipes'] : [])]);
    const groupAction = useAction(['/customization-groups', '/menu-items']);

    const categoryColumns = [
        ['name', '分類名稱'], ['sort_order', '排序']
    ];
    if (can('menu:write')) categoryColumns.push(['actions', '操作', row => <div className="button-row">
        <button onClick={() => { categoryAction.reset(); setCategoryDraft(row); }}>編輯</button>
        <button className="danger" disabled={categoryAction.isPending} onClick={() => {
            if (window.confirm('確定刪除分類「' + row.name + '」？若仍有餐點將無法刪除。')) {
                categoryAction.mutate({ path: '/categories/' + row.id, method: 'DELETE' });
            }
        }}>刪除</button>
    </div>]);

    const itemColumns = [
        ['name', '餐點名稱'],
        ['category_name', '分類'],
        ['price', '價格'],
        ['kind', '類型', row => row.is_combo ? '套餐' : '單點'],
        ['combo_items', '套餐內容', row => row.is_combo
            ? (row.combo_items ?? []).map(combo => {
                const included = (menuChoices ?? []).find(choice =>
                    String(choice.id) === String(combo.included_item_id));
                return (included?.name ?? ('餐點 #' + combo.included_item_id)) + ' × ' + combo.quantity;
            }).join('、') || '—'
            : '—'],
        ['customization_groups', '客製化群組', row =>
            (row.customization_groups ?? []).map(group => group.name).join('、') || '—'],
        ['status', '狀態', row => <Status value={row.status} />]
    ];
    if (can('menu:write')) itemColumns.push(['actions', '操作', row => <div className="button-row">
        <button onClick={() => { itemAction.reset(); setItemDraft(row); }}>編輯</button>
        <label className="field">
            <span>販售狀態</span>
            <select aria-label={'變更 ' + row.name + ' 狀態'} value={row.status}
                disabled={itemAction.isPending} onChange={event => itemAction.mutate({
                    path: '/menu-items/' + row.id + '/status',
                    method: 'PATCH',
                    body: { status: event.target.value }
                })}>
                {saleStatuses.map(status => <option key={status}>{status}</option>)}
            </select>
        </label>
        <button onClick={() => { itemAction.reset(); setRecipeItem(row); }}>設定配方</button>
    </div>]);

    return <div className="stack">
        {categoryDraft && <CategoryEditor key={categoryDraft.id ?? 'new'}
            draft={categoryDraft} action={categoryAction}
            onCancel={() => { setCategoryDraft(null); categoryAction.reset(); }} />}
        {itemDraft && <MenuItemEditor key={itemDraft.id ?? 'new'}
            draft={itemDraft} categories={categories.data} menuChoices={menuChoices}
            groups={groupChoices} action={itemAction}
            onCancel={() => { setItemDraft(null); itemAction.reset(); setItemPage(1); }} />}
        {recipeItem && <RecipeEditor key={recipeItem.id} item={recipeItem} materials={materials}
            action={itemAction} onClose={() => { setRecipeItem(null); itemAction.reset(); }} />}
        {groupFormOpen && <CustomizationGroupForm materials={materials} action={groupAction}
            onClose={() => { setGroupFormOpen(false); groupAction.reset(); }} />}

        {can('menu:read') && <section className="panel">
            <div className="panel-heading">
                <h2>菜單分類</h2>
                {can('menu:write') && <button className="primary" onClick={() => {
                    categoryAction.reset(); setCategoryDraft({});
                }}>新增分類</button>}
            </div>
            <Notice error={categoryAction.error}>{categoryAction.data?.message}</Notice>
            <QueryContent query={categories}>{data =>
                <Table rows={data} columns={categoryColumns} />
            }</QueryContent>
        </section>}

        {can('menu:read') && <section className="panel">
            <div className="panel-heading">
                <h2>餐點與套餐</h2>
                {can('menu:write') && <button className="primary" onClick={() => {
                    itemAction.reset(); setItemDraft({});
                }}>新增餐點</button>}
            </div>
            <Notice error={itemAction.error}>{itemAction.data?.message}</Notice>
            <ResponseList query={items} columns={itemColumns} setPage={setItemPage} />
        </section>}

        {can('menu:read') && <section className="panel">
            <div className="panel-heading">
                <h2>客製化群組</h2>
                {can('menu:write') && <button className="primary" onClick={() => {
                    groupAction.reset(); setGroupFormOpen(true);
                }}>新增群組</button>}
            </div>
            <Notice error={groupAction.error}>{groupAction.data?.message}</Notice>
            <ResponseList query={groups} columns={[
                ['name', '群組名稱'],
                ['is_required', '選擇規則', row => row.is_required ? '必選' : '非必選'],
                ['max_selections', '最多可選'],
                ['options', '選項', row => (row.options ?? []).map(option =>
                    option.name + (Number(option.extra_price) > 0 ? '（+' + option.extra_price + '）' : '')
                ).join('、') || '—']
            ]} setPage={setGroupPage} />
        </section>}

        {!can('menu:read') && <p className="empty">此角色沒有菜單管理的查看權限。</p>}
    </div>;
}
