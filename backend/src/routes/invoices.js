const router  = require('express').Router();
const pool    = require('../db/pool');
const PDFDocument = require('pdfkit');

// GET all invoices
router.get('/', async (req, res, next) => {
  try {
    const { status, client_id } = req.query;
    let query = `
      SELECT i.*, c.name AS client_name
      FROM invoices i
      LEFT JOIN clients c ON c.id = i.client_id
    `;
    const params = [];
    const conds  = [];
    if (status)    { params.push(status);    conds.push(`i.status=$${params.length}`); }
    if (client_id) { params.push(client_id); conds.push(`i.client_id=$${params.length}`); }
    if (conds.length) query += ' WHERE ' + conds.join(' AND ');
    query += ' ORDER BY i.created_at DESC';
    const { rows } = await pool.query(query, params);
    res.json(rows);
  } catch (e) { next(e); }
});

// GET single invoice with items
router.get('/:id', async (req, res, next) => {
  try {
    const inv = await pool.query(
      `SELECT i.*, c.name AS client_name, c.email AS client_email,
              c.address AS client_address, c.tax_number AS client_tax
       FROM invoices i LEFT JOIN clients c ON c.id=i.client_id
       WHERE i.id=$1`, [req.params.id]
    );
    if (!inv.rows[0]) return res.status(404).json({ error: 'Invoice not found' });

    const items = await pool.query(
      `SELECT ii.*, p.code AS product_code, p.unit
       FROM invoice_items ii LEFT JOIN products p ON p.id=ii.product_id
       WHERE ii.invoice_id=$1 ORDER BY ii.id`, [req.params.id]
    );
    res.json({ ...inv.rows[0], items: items.rows });
  } catch (e) { next(e); }
});

// POST create invoice
router.post('/', async (req, res, next) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { client_id, issue_date, due_date, tax_rate, discount, notes, items } = req.body;
    const invNum = `INV-${Date.now()}`;

    const inv = await client.query(
      `INSERT INTO invoices (invoice_number,client_id,issue_date,due_date,tax_rate,discount,notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [invNum, client_id, issue_date, due_date, tax_rate || 0, discount || 0, notes]
    );
    const invoiceId = inv.rows[0].id;

    if (items && items.length > 0) {
      for (const item of items) {
        await client.query(
          `INSERT INTO invoice_items (invoice_id,product_id,description,qty,unit_price)
           VALUES ($1,$2,$3,$4,$5)`,
          [invoiceId, item.product_id || null, item.description, item.qty, item.unit_price]
        );
      }
    }

    await client.query('SELECT recalc_invoice($1)', [invoiceId]);
    await client.query('COMMIT');

    const result = await pool.query('SELECT * FROM invoices WHERE id=$1', [invoiceId]);
    res.status(201).json(result.rows[0]);
  } catch (e) {
    await client.query('ROLLBACK');
    next(e);
  } finally { client.release(); }
});

// PUT update invoice
router.put('/:id', async (req, res, next) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { client_id, status, issue_date, due_date, tax_rate, discount, notes, items } = req.body;
    const id = req.params.id;

    await client.query(
      `UPDATE invoices SET client_id=$1,status=$2,issue_date=$3,due_date=$4,
       tax_rate=$5,discount=$6,notes=$7,updated_at=NOW() WHERE id=$8`,
      [client_id, status, issue_date, due_date, tax_rate, discount, notes, id]
    );

    if (items) {
      await client.query('DELETE FROM invoice_items WHERE invoice_id=$1', [id]);
      for (const item of items) {
        await client.query(
          `INSERT INTO invoice_items (invoice_id,product_id,description,qty,unit_price)
           VALUES ($1,$2,$3,$4,$5)`,
          [id, item.product_id || null, item.description, item.qty, item.unit_price]
        );
      }
    }

    await client.query('SELECT recalc_invoice($1)', [id]);
    await client.query('COMMIT');

    const result = await pool.query('SELECT * FROM invoices WHERE id=$1', [id]);
    res.json(result.rows[0]);
  } catch (e) {
    await client.query('ROLLBACK');
    next(e);
  } finally { client.release(); }
});

// PATCH update status
router.patch('/:id/status', async (req, res, next) => {
  try {
    const { status } = req.body;
    const { rows } = await pool.query(
      'UPDATE invoices SET status=$1,updated_at=NOW() WHERE id=$2 RETURNING *',
      [status, req.params.id]
    );
    res.json(rows[0]);
  } catch (e) { next(e); }
});

// DELETE invoice
router.delete('/:id', async (req, res, next) => {
  try {
    await pool.query('DELETE FROM invoices WHERE id=$1', [req.params.id]);
    res.json({ success: true });
  } catch (e) { next(e); }
});

// GET invoice PDF
router.get('/:id/pdf', async (req, res, next) => {
  try {
    const inv = await pool.query(
      `SELECT i.*, c.name AS client_name, c.email AS client_email,
              c.address AS client_address, c.tax_number AS client_tax
       FROM invoices i LEFT JOIN clients c ON c.id=i.client_id WHERE i.id=$1`,
      [req.params.id]
    );
    if (!inv.rows[0]) return res.status(404).json({ error: 'Not found' });

    const items = await pool.query(
      'SELECT * FROM invoice_items WHERE invoice_id=$1 ORDER BY id',
      [req.params.id]
    );

    const invoice = inv.rows[0];
    const doc = new PDFDocument({ margin: 50 });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${invoice.invoice_number}.pdf"`);
    doc.pipe(res);

    // Header
    doc.fontSize(26).font('Helvetica-Bold').text('INVOICE', 50, 50);
    doc.fontSize(10).font('Helvetica').fillColor('#666')
       .text(`Invoice #: ${invoice.invoice_number}`, 50, 90)
       .text(`Date: ${new Date(invoice.issue_date).toLocaleDateString()}`, 50, 105)
       .text(`Due: ${invoice.due_date ? new Date(invoice.due_date).toLocaleDateString() : 'N/A'}`, 50, 120)
       .text(`Status: ${invoice.status.toUpperCase()}`, 50, 135);

    // Client info
    doc.fillColor('#000').fontSize(12).font('Helvetica-Bold').text('Bill To:', 300, 90);
    doc.fontSize(10).font('Helvetica')
       .text(invoice.client_name || 'N/A', 300, 108)
       .text(invoice.client_email || '', 300, 123)
       .text(invoice.client_address || '', 300, 138, { width: 200 });

    // Table header
    const tableTop = 200;
    doc.moveTo(50, tableTop - 5).lineTo(550, tableTop - 5).stroke();
    doc.fontSize(10).font('Helvetica-Bold').fillColor('#333')
       .text('Description', 50, tableTop)
       .text('Qty', 300, tableTop, { width: 60, align: 'right' })
       .text('Unit Price', 370, tableTop, { width: 80, align: 'right' })
       .text('Total', 460, tableTop, { width: 90, align: 'right' });
    doc.moveTo(50, tableTop + 15).lineTo(550, tableTop + 15).stroke();

    // Items
    let y = tableTop + 25;
    doc.font('Helvetica').fillColor('#000');
    for (const item of items.rows) {
      doc.text(item.description, 50, y, { width: 240 })
         .text(parseFloat(item.qty).toFixed(2), 300, y, { width: 60, align: 'right' })
         .text(`$${parseFloat(item.unit_price).toFixed(2)}`, 370, y, { width: 80, align: 'right' })
         .text(`$${parseFloat(item.line_total).toFixed(2)}`, 460, y, { width: 90, align: 'right' });
      y += 20;
    }

    // Totals
    doc.moveTo(50, y + 5).lineTo(550, y + 5).stroke();
    y += 15;
    doc.text('Subtotal:', 370, y, { width: 80, align: 'right' })
       .text(`$${parseFloat(invoice.subtotal).toFixed(2)}`, 460, y, { width: 90, align: 'right' });
    y += 16;
    if (parseFloat(invoice.discount) > 0) {
      doc.text('Discount:', 370, y, { width: 80, align: 'right' })
         .text(`-$${parseFloat(invoice.discount).toFixed(2)}`, 460, y, { width: 90, align: 'right' });
      y += 16;
    }
    doc.text(`Tax (${invoice.tax_rate}%):`, 370, y, { width: 80, align: 'right' })
       .text(`$${parseFloat(invoice.tax_amount).toFixed(2)}`, 460, y, { width: 90, align: 'right' });
    y += 16;
    doc.font('Helvetica-Bold').fontSize(12)
       .text('TOTAL:', 370, y, { width: 80, align: 'right' })
       .text(`$${parseFloat(invoice.total).toFixed(2)}`, 460, y, { width: 90, align: 'right' });

    if (invoice.notes) {
      y += 40;
      doc.font('Helvetica').fontSize(10).fillColor('#666')
         .text('Notes:', 50, y)
         .text(invoice.notes, 50, y + 14, { width: 500 });
    }

    doc.end();
  } catch (e) { next(e); }
});

module.exports = router;
