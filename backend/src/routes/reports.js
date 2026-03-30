const router = require('express').Router();
const pool   = require('../db/pool');

// Dashboard summary
router.get('/summary', async (req, res, next) => {
  try {
    const [invoices, products, clients, recent] = await Promise.all([
      pool.query(`
        SELECT
          COUNT(*) FILTER (WHERE status='draft')    AS draft_count,
          COUNT(*) FILTER (WHERE status='sent')     AS sent_count,
          COUNT(*) FILTER (WHERE status='paid')     AS paid_count,
          COUNT(*) FILTER (WHERE status='overdue')  AS overdue_count,
          COALESCE(SUM(total) FILTER (WHERE status='paid'), 0)    AS total_paid,
          COALESCE(SUM(total) FILTER (WHERE status IN ('sent','overdue')), 0) AS total_outstanding
        FROM invoices`),
      pool.query(`
        SELECT COUNT(*) AS total,
               COUNT(*) FILTER (WHERE stock_qty <= low_stock_threshold AND low_stock_threshold > 0) AS low_stock
        FROM products`),
      pool.query('SELECT COUNT(*) AS total FROM clients'),
      pool.query(`
        SELECT i.invoice_number, i.total, i.status, c.name AS client_name, i.created_at
        FROM invoices i LEFT JOIN clients c ON c.id=i.client_id
        ORDER BY i.created_at DESC LIMIT 5`)
    ]);

    res.json({
      invoices: invoices.rows[0],
      products: products.rows[0],
      clients:  clients.rows[0],
      recent_invoices: recent.rows
    });
  } catch (e) { next(e); }
});

module.exports = router;
