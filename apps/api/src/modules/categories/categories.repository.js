import {pool} from '../../config/database.js';

export async function findAllCategoriesOrderBySortOrder () {
  const result = await pool.query(`
    SELECT id, name, sort_order
    FROM categories
    ORDER BY sort_order ASC, id ASC
  `);
  return result.rows;
};

export async function createCategory(name, sortOrder) {
    const query = `
    INSERT INTO categories (name, sort_order)
    VALUES ($1, $2)
    RETURNING id, name, sort_order
    `;
    const values = [name, sortOrder];
    const result = await pool.query(query, values);
        
    return result.rows[0];

}

export async function updateCategory(id,{name, sort_order}) {
    const values = [id];
    const assignments = [];

    if (name !== undefined) {
      values.push(name);
      assignments.push(`name = $${values.length}`);
    }

    if (sort_order !== undefined) {
      values.push(sort_order);
      assignments.push(`sort_order = $${values.length}`);
    }

    if (assignments.length === 0) {
      throw new Error('至少需要提供一個欄位進行更新');
    }

    const query = `
      WITH updated_category AS (
        UPDATE categories
        SET ${assignments.join(', ')}
        WHERE id = $1
        RETURNING id, name, sort_order
      )
      SELECT id, name, sort_order
      FROM updated_category
    `;

    const result = await pool.query(query, values);
    return result.rows[0] ?? null;
}

export async function deleteCategoryById(id) {
    const query = `
      DELETE FROM categories
      WHERE id = $1
      RETURNING id
    `;
    const result = await pool.query(query, [id]);
    return result.rows[0] ?? null;
}
