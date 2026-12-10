import {pool} from '../../config/database.js';

export async function findAllCategoriesOrderBySortOrder () {
  const result = await pool.query(`
    SELECT id, name, sort_order
    FROM categories
    ORDER BY sort_order ASC, id ASC
  `);
  return result.rows;
};



