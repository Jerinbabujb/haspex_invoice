const router = require('express').Router();
const pool   = require('../db/pool');

// GET all products
router.get('/', async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM products ORDER BY name');
    res.json(rows);
  } catch (e) { next(e); }
});

// GET low-stock products
router.get('/low-stock', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM products WHERE stock_qty <= low_stock_threshold ORDER BY stock_qty'
    );
    res.json(rows);
  } catch (e) { next(e); }
});

// GET single product
router.get('/:id', async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM products WHERE id=$1', [req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: 'Product not found' });
    res.json(rows[0]);
  } catch (e) { next(e); }
});

// POST create product
router.post('/', async (req, res, next) => {
  const { code, name, description, unit_price, unit, stock_qty, low_stock_threshold } = req.body;
  try {
    const { rows } = await pool.query(
      `INSERT INTO products (code,name,description,unit_price,unit,stock_qty,low_stock_threshold)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [code, name, description, unit_price, unit || 'pcs', stock_qty || 0, low_stock_threshold || 0]
    );
    res.status(201).json(rows[0]);
  } catch (e) { next(e); }
});

// PUT update product
router.put('/:id', async (req, res, next) => {
  const { code, name, description, unit_price, unit, stock_qty, low_stock_threshold } = req.body;
  try {
    const { rows } = await pool.query(
      `UPDATE products SET code=$1,name=$2,description=$3,unit_price=$4,unit=$5,
       stock_qty=$6,low_stock_threshold=$7,updated_at=NOW()
       WHERE id=$8 RETURNING *`,
      [code, name, description, unit_price, unit, stock_qty, low_stock_threshold, req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Product not found' });
    res.json(rows[0]);
  } catch (e) { next(e); }
});

// PATCH adjust stock manually
router.patch('/:id/stock', async (req, res, next) => {
  const { adjustment } = req.body; // positive = restock, negative = remove
  try {
    const { rows } = await pool.query(
      `UPDATE products SET stock_qty = stock_qty + $1, updated_at=NOW()
       WHERE id=$2 RETURNING *`,
      [adjustment, req.params.id]
    );
    res.json(rows[0]);
  } catch (e) { next(e); }
});

// DELETE product
router.delete('/:id', async (req, res, next) => {
  try {
    await pool.query('DELETE FROM products WHERE id=$1', [req.params.id]);
    res.json({ success: true });
  } catch (e) { next(e); }
});

module.exports = router;
