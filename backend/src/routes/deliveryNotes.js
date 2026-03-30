const router = require('express').Router();
const pool   = require('../db/pool');

// GET all delivery notes
router.get('/', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT dn.*, c.name AS client_name, i.invoice_number
       FROM delivery_notes dn
       LEFT JOIN clients c ON c.id = dn.client_id
       LEFT JOIN invoices i ON i.id = dn.invoice_id
       ORDER BY dn.created_at DESC`
    );
    res.json(rows);
  } catch (e) { next(e); }
});

// GET single delivery note with items + product info
router.get('/:id', async (req, res, next) => {
  try {
    const dn = await pool.query(
      `SELECT dn.*, c.name AS client_name, c.address AS client_address,
              i.invoice_number
       FROM delivery_notes dn
       LEFT JOIN clients c ON c.id=dn.client_id
       LEFT JOIN invoices i ON i.id=dn.invoice_id
       WHERE dn.id=$1`, [req.params.id]
    );
    if (!dn.rows[0]) return res.status(404).json({ error: 'Delivery note not found' });

    const items = await pool.query(
      `SELECT dni.*, p.name AS product_name, p.code AS product_code,
              p.unit, p.stock_qty AS current_stock
       FROM delivery_note_items dni
       JOIN products p ON p.id=dni.product_id
       WHERE dni.delivery_note_id=$1 ORDER BY dni.id`, [req.params.id]
    );
    res.json({ ...dn.rows[0], items: items.rows });
  } catch (e) { next(e); }
});

// POST create delivery note
router.post('/', async (req, res, next) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { invoice_id, client_id, delivery_date, notes, items } = req.body;
    const dnNum = `DN-${Date.now()}`;

    const dn = await client.query(
      `INSERT INTO delivery_notes (dn_number,invoice_id,client_id,delivery_date,notes)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [dnNum, invoice_id || null, client_id, delivery_date, notes]
    );
    const dnId = dn.rows[0].id;

    if (items && items.length > 0) {
      for (const item of items) {
        await client.query(
          `INSERT INTO delivery_note_items (delivery_note_id,product_id,description,qty)
           VALUES ($1,$2,$3,$4)`,
          [dnId, item.product_id, item.description || '', item.qty]
        );
      }
    }

    await client.query('COMMIT');
    const result = await pool.query('SELECT * FROM delivery_notes WHERE id=$1', [dnId]);
    res.status(201).json(result.rows[0]);
  } catch (e) {
    await client.query('ROLLBACK');
    next(e);
  } finally { client.release(); }
});

// PATCH update status — THIS triggers the stock decrease via DB trigger
// When status changes to 'delivered', the PostgreSQL trigger automatically
// decreases stock_qty for each item in the delivery note
router.patch('/:id/status', async (req, res, next) => {
  try {
    const { status } = req.body;
    const allowed = ['draft', 'delivered', 'cancelled'];
    if (!allowed.includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }

    // Fetch current DN
    const current = await pool.query('SELECT status FROM delivery_notes WHERE id=$1', [req.params.id]);
    if (!current.rows[0]) return res.status(404).json({ error: 'Not found' });
    const oldStatus = current.rows[0].status;

    // If marking as delivered, check we have enough stock
    if (status === 'delivered' && oldStatus !== 'delivered') {
      const items = await pool.query(
        `SELECT dni.qty, p.name, p.stock_qty
         FROM delivery_note_items dni
         JOIN products p ON p.id=dni.product_id
         WHERE dni.delivery_note_id=$1`, [req.params.id]
      );
      const insufficient = items.rows.filter(r => parseFloat(r.stock_qty) < parseFloat(r.qty));
      if (insufficient.length > 0) {
        return res.status(400).json({
          error: 'Insufficient stock',
          details: insufficient.map(r => ({
            product: r.name,
            requested: r.qty,
            available: r.stock_qty
          }))
        });
      }
    }

    // The DB trigger (trg_delivery_note_status) handles the actual stock update
    const { rows } = await pool.query(
      'UPDATE delivery_notes SET status=$1 WHERE id=$2 RETURNING *',
      [status, req.params.id]
    );

    // Return updated note with affected product stocks
    const updatedItems = await pool.query(
      `SELECT dni.*, p.name AS product_name, p.stock_qty AS updated_stock
       FROM delivery_note_items dni
       JOIN products p ON p.id=dni.product_id
       WHERE dni.delivery_note_id=$1`, [req.params.id]
    );

    res.json({ ...rows[0], items: updatedItems.rows });
  } catch (e) { next(e); }
});

// PUT update delivery note (only when in draft)
router.put('/:id', async (req, res, next) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { invoice_id, client_id, delivery_date, notes, items } = req.body;
    const id = req.params.id;

    // Only allow editing drafts
    const check = await client.query('SELECT status FROM delivery_notes WHERE id=$1', [id]);
    if (!check.rows[0]) return res.status(404).json({ error: 'Not found' });
    if (check.rows[0].status !== 'draft') {
      return res.status(400).json({ error: 'Can only edit draft delivery notes' });
    }

    await client.query(
      `UPDATE delivery_notes SET invoice_id=$1,client_id=$2,delivery_date=$3,notes=$4
       WHERE id=$5`,
      [invoice_id || null, client_id, delivery_date, notes, id]
    );

    if (items) {
      await client.query('DELETE FROM delivery_note_items WHERE delivery_note_id=$1', [id]);
      for (const item of items) {
        await client.query(
          `INSERT INTO delivery_note_items (delivery_note_id,product_id,description,qty)
           VALUES ($1,$2,$3,$4)`,
          [id, item.product_id, item.description || '', item.qty]
        );
      }
    }

    await client.query('COMMIT');
    const result = await pool.query('SELECT * FROM delivery_notes WHERE id=$1', [id]);
    res.json(result.rows[0]);
  } catch (e) {
    await client.query('ROLLBACK');
    next(e);
  } finally { client.release(); }
});

// DELETE delivery note (only drafts)
router.delete('/:id', async (req, res, next) => {
  try {
    const check = await pool.query('SELECT status FROM delivery_notes WHERE id=$1', [req.params.id]);
    if (!check.rows[0]) return res.status(404).json({ error: 'Not found' });
    if (check.rows[0].status === 'delivered') {
      return res.status(400).json({ error: 'Cannot delete delivered notes' });
    }
    await pool.query('DELETE FROM delivery_notes WHERE id=$1', [req.params.id]);
    res.json({ success: true });
  } catch (e) { next(e); }
});
router.patch('/:id/reduce-stock', async (req, res, next) => {

  const client = await pool.connect();

  try {

    await client.query('BEGIN');

    const { id } = req.params;

    // Get delivery note items + stock
    const items = await client.query(
      `
      SELECT dni.product_id, dni.qty, p.stock_qty, p.name
      FROM delivery_note_items dni
      JOIN products p ON p.id = dni.product_id
      WHERE dni.delivery_note_id = $1
      `,
      [id]
    );

    if (!items.rows.length) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'No items found' });
    }

    const insufficient = [];

    // Validate stock first
    for (const row of items.rows) {

      if (parseFloat(row.qty) > parseFloat(row.stock_qty)) {

        insufficient.push({
          product: row.name,
          requested: row.qty,
          available: row.stock_qty
        });

      }

    }

    if (insufficient.length > 0) {

      await client.query('ROLLBACK');

      return res.status(400).json({
        error: 'Insufficient stock',
        details: insufficient
      });

    }

    // Reduce stock
    for (const row of items.rows) {

      await client.query(
        `
        UPDATE products
        SET stock_qty = stock_qty - $1
        WHERE id = $2
        `,
        [row.qty, row.product_id]
      );

    }

    await client.query('COMMIT');

    res.json({
      success: true,
      updated: items.rows.length
    });

  }
  catch (e) {

    await client.query('ROLLBACK');

    next(e);

  }
  finally {

    client.release();

  }

});
  
module.exports = router;
