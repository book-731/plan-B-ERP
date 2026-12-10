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

