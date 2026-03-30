const router = require('express').Router();
const pool   = require('../db/pool');

// GET all clients
router.get('/', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM clients ORDER BY name'
    );
    res.json(rows);
  } catch (e) { next(e); }
});

// GET single client
router.get('/:id', async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM clients WHERE id=$1', [req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: 'Client not found' });
    res.json(rows[0]);
  } catch (e) { next(e); }
});

// POST create client
router.post('/', async (req, res, next) => {
  const { name, email, phone, address, tax_number } = req.body;
  try {
    const { rows } = await pool.query(
      `INSERT INTO clients (name,email,phone,address,tax_number)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [name, email, phone, address, tax_number]
    );
    res.status(201).json(rows[0]);
  } catch (e) { next(e); }
});

// PUT update client
router.put('/:id', async (req, res, next) => {
  const { name, email, phone, address, tax_number } = req.body;
  try {
    const { rows } = await pool.query(
      `UPDATE clients SET name=$1,email=$2,phone=$3,address=$4,tax_number=$5,updated_at=NOW()
       WHERE id=$6 RETURNING *`,
      [name, email, phone, address, tax_number, req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Client not found' });
    res.json(rows[0]);
  } catch (e) { next(e); }
});

// DELETE client
router.delete('/:id', async (req, res, next) => {
  try {
    await pool.query('DELETE FROM clients WHERE id=$1', [req.params.id]);
    res.json({ success: true });
  } catch (e) { next(e); }
});

module.exports = router;
