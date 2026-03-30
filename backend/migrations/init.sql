-- Invoice Application Database Schema

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Clients table
CREATE TABLE clients (
  id          SERIAL PRIMARY KEY,
  name        VARCHAR(200) NOT NULL,
  email       VARCHAR(200),
  phone       VARCHAR(50),
  address     TEXT,
  tax_number  VARCHAR(100),
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);

-- Products / inventory table
CREATE TABLE products (
  id            SERIAL PRIMARY KEY,
  code          VARCHAR(100) UNIQUE NOT NULL,
  name          VARCHAR(200) NOT NULL,
  description   TEXT,
  unit_price    NUMERIC(12,2) NOT NULL DEFAULT 0,
  unit          VARCHAR(50) DEFAULT 'pcs',
  stock_qty     NUMERIC(12,3) NOT NULL DEFAULT 0,
  low_stock_threshold NUMERIC(12,3) DEFAULT 0,
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

-- Invoices table
CREATE TABLE invoices (
  id            SERIAL PRIMARY KEY,
  invoice_number VARCHAR(100) UNIQUE NOT NULL,
  client_id     INT REFERENCES clients(id) ON DELETE SET NULL,
  status        VARCHAR(30) NOT NULL DEFAULT 'draft'
                  CHECK (status IN ('draft','sent','paid','overdue','cancelled')),
  issue_date    DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date      DATE,
  tax_rate      NUMERIC(5,2) DEFAULT 0,
  discount      NUMERIC(12,2) DEFAULT 0,
  notes         TEXT,
  subtotal      NUMERIC(12,2) GENERATED ALWAYS AS (0) STORED,
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

-- Drop generated column and recreate properly via view/function
ALTER TABLE invoices DROP COLUMN subtotal;
ALTER TABLE invoices ADD COLUMN subtotal NUMERIC(12,2) DEFAULT 0;
ALTER TABLE invoices ADD COLUMN tax_amount NUMERIC(12,2) DEFAULT 0;
ALTER TABLE invoices ADD COLUMN total NUMERIC(12,2) DEFAULT 0;

-- Invoice line items
CREATE TABLE invoice_items (
  id          SERIAL PRIMARY KEY,
  invoice_id  INT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  product_id  INT REFERENCES products(id) ON DELETE SET NULL,
  description VARCHAR(300) NOT NULL,
  qty         NUMERIC(12,3) NOT NULL DEFAULT 1,
  unit_price  NUMERIC(12,2) NOT NULL DEFAULT 0,
  line_total  NUMERIC(12,2) GENERATED ALWAYS AS (qty * unit_price) STORED
);

-- Delivery notes table
CREATE TABLE delivery_notes (
  id              SERIAL PRIMARY KEY,
  dn_number       VARCHAR(100) UNIQUE NOT NULL,
  invoice_id      INT REFERENCES invoices(id) ON DELETE SET NULL,
  client_id       INT REFERENCES clients(id) ON DELETE SET NULL,
  delivery_date   DATE NOT NULL DEFAULT CURRENT_DATE,
  status          VARCHAR(30) NOT NULL DEFAULT 'draft'
                    CHECK (status IN ('draft','delivered','cancelled')),
  notes           TEXT,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- Delivery note items — each item decreases stock on delivery
CREATE TABLE delivery_note_items (
  id                SERIAL PRIMARY KEY,
  delivery_note_id  INT NOT NULL REFERENCES delivery_notes(id) ON DELETE CASCADE,
  product_id        INT NOT NULL REFERENCES products(id),
  description       VARCHAR(300),
  qty               NUMERIC(12,3) NOT NULL DEFAULT 1
);

-- Function: recalculate invoice totals
CREATE OR REPLACE FUNCTION recalc_invoice(inv_id INT)
RETURNS VOID AS $$
DECLARE
  sub   NUMERIC;
  rate  NUMERIC;
  disc  NUMERIC;
BEGIN
  SELECT COALESCE(SUM(line_total), 0) INTO sub
  FROM invoice_items WHERE invoice_id = inv_id;

  SELECT tax_rate, discount INTO rate, disc
  FROM invoices WHERE id = inv_id;

  UPDATE invoices SET
    subtotal   = sub,
    tax_amount = ROUND((sub - disc) * rate / 100, 2),
    total      = ROUND(sub - disc + (sub - disc) * rate / 100, 2),
    updated_at = NOW()
  WHERE id = inv_id;
END;
$$ LANGUAGE plpgsql;

-- Trigger: recalc invoice when items change
CREATE OR REPLACE FUNCTION trg_recalc_invoice()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM recalc_invoice(OLD.invoice_id);
  ELSE
    PERFORM recalc_invoice(NEW.invoice_id);
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_invoice_items_change
AFTER INSERT OR UPDATE OR DELETE ON invoice_items
FOR EACH ROW EXECUTE FUNCTION trg_recalc_invoice();

-- Function: decrease stock when delivery note is marked delivered
CREATE OR REPLACE FUNCTION trg_delivery_stock()
RETURNS TRIGGER AS $$
BEGIN
  -- When status changes TO 'delivered'
  IF NEW.status = 'delivered' AND (OLD.status IS DISTINCT FROM 'delivered') THEN
    UPDATE products p
    SET stock_qty  = p.stock_qty - dni.qty,
        updated_at = NOW()
    FROM delivery_note_items dni
    WHERE dni.delivery_note_id = NEW.id
      AND dni.product_id = p.id;
  END IF;

  -- If delivery is cancelled after being delivered, restore stock
  IF NEW.status = 'cancelled' AND OLD.status = 'delivered' THEN
    UPDATE products p
    SET stock_qty  = p.stock_qty + dni.qty,
        updated_at = NOW()
    FROM delivery_note_items dni
    WHERE dni.delivery_note_id = NEW.id
      AND dni.product_id = p.id;
  END IF;

  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_delivery_note_status
BEFORE UPDATE ON delivery_notes
FOR EACH ROW EXECUTE FUNCTION trg_delivery_stock();

-- updated_at auto-update helpers
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_clients_updated_at    BEFORE UPDATE ON clients    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER set_products_updated_at   BEFORE UPDATE ON products   FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Sequence helpers for invoice/dn numbers
CREATE SEQUENCE invoice_seq START 1001;
CREATE SEQUENCE dn_seq      START 1001;

-- Sample data
INSERT INTO clients (name, email, phone, address, tax_number) VALUES
  ('Acme Corp',       'billing@acme.com',   '+1-555-0101', '123 Main St, New York, NY 10001', 'TAX-001'),
  ('Beta Solutions',  'accounts@beta.io',   '+1-555-0202', '456 Oak Ave, Los Angeles, CA 90001', 'TAX-002'),
  ('Gamma Industries','finance@gamma.com',  '+1-555-0303', '789 Pine Rd, Chicago, IL 60601', 'TAX-003');

INSERT INTO products (code, name, description, unit_price, unit, stock_qty, low_stock_threshold) VALUES
  ('PRD-001', 'Widget A',        'Standard widget type A', 25.00,  'pcs', 500, 50),
  ('PRD-002', 'Widget B',        'Premium widget type B',  45.00,  'pcs', 200, 20),
  ('PRD-003', 'Gadget Pro',      'Professional gadget',    120.00, 'pcs', 80,  10),
  ('PRD-004', 'Service Pack',    'Monthly service bundle', 299.00, 'mo',  999, 0),
  ('PRD-005', 'Raw Material X',  'Industrial raw material',8.50,   'kg',  1200, 100);
