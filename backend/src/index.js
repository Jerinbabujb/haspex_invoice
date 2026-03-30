require('dotenv').config();
const express = require('express');
const cors = require('cors');

const clientsRouter        = require('./routes/clients');
const productsRouter       = require('./routes/products');
const invoicesRouter       = require('./routes/invoices');
const deliveryNotesRouter  = require('./routes/deliveryNotes');
const reportsRouter        = require('./routes/reports');

const app  = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Routes
app.use('/api/clients',        clientsRouter);
app.use('/api/products',       productsRouter);
app.use('/api/invoices',       invoicesRouter);
app.use('/api/delivery-notes', deliveryNotesRouter);
app.use('/api/reports',        reportsRouter);

// Health check
app.get('/health', (_req, res) => res.json({ status: 'ok' }));

// Global error handler
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
});

app.listen(PORT, () => console.log(`Invoice API running on port ${PORT}`));
