# Invoice Application

A full-featured invoice management system with delivery notes and automatic stock control.

## Tech Stack
- **Frontend**: Vite + React 18, React Router, Axios
- **Backend**: Node.js + Express
- **Database**: PostgreSQL 16
- **Containerization**: Docker + Docker Compose

## Features
- 📊 Dashboard with financial summary
- 🧾 Invoice management (CRUD, status tracking, PDF export)
- 📦 Delivery notes — **auto-decreases product stock on delivery**
- 👥 Client management
- 📋 Product/inventory management with low-stock alerts
- 💰 Tax calculation & discounts
- 📄 PDF invoice export

## Stock Control Logic
When a delivery note status changes to **"delivered"**:
1. The backend verifies sufficient stock for each item
2. If stock is sufficient, a PostgreSQL trigger (`trg_delivery_note_status`) automatically
   decreases `products.stock_qty` for each delivery note item
3. If a delivered note is **cancelled**, the stock is automatically restored

## Quick Start

### Prerequisites
- Docker & Docker Compose installed

### Run
```bash
git clone <repo>
cd invoice-app
docker-compose up --build
```

- **Frontend**: http://localhost:5173
- **Backend API**: http://localhost:3000
- **Database**: localhost:5432

### First time setup
The database is automatically initialized with schema and sample data on first run.

## API Endpoints

### Clients
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/clients | List all clients |
| POST | /api/clients | Create client |
| PUT | /api/clients/:id | Update client |
| DELETE | /api/clients/:id | Delete client |

### Products
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/products | List all products |
| POST | /api/products | Create product |
| PUT | /api/products/:id | Update product |
| PATCH | /api/products/:id/stock | Adjust stock manually |

### Invoices
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/invoices | List invoices (filter: ?status=paid) |
| POST | /api/invoices | Create invoice with line items |
| PUT | /api/invoices/:id | Update invoice |
| PATCH | /api/invoices/:id/status | Update status |
| GET | /api/invoices/:id/pdf | Download PDF |
| DELETE | /api/invoices/:id | Delete invoice |

### Delivery Notes
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/delivery-notes | List all |
| POST | /api/delivery-notes | Create |
| PUT | /api/delivery-notes/:id | Update (draft only) |
| PATCH | /api/delivery-notes/:id/status | Change status (triggers stock decrease) |
| DELETE | /api/delivery-notes/:id | Delete (draft/cancelled only) |

### Reports
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/reports/summary | Dashboard summary stats |

## Project Structure
```
invoice-app/
├── docker-compose.yml
├── backend/
│   ├── Dockerfile
│   ├── package.json
│   ├── migrations/
│   │   └── init.sql          # DB schema + triggers + sample data
│   └── src/
│       ├── index.js           # Express app
│       ├── db/pool.js         # PostgreSQL connection
│       └── routes/
│           ├── clients.js
│           ├── products.js
│           ├── invoices.js    # Includes PDF generation
│           ├── deliveryNotes.js  # Stock decrease logic
│           └── reports.js
└── frontend/
    ├── Dockerfile
    ├── vite.config.js
    └── src/
        ├── App.jsx
        ├── index.css
        ├── api/index.js       # Axios API client
        └── pages/
            ├── Dashboard.jsx
            ├── Clients.jsx
            ├── Products.jsx
            ├── Invoices.jsx
            ├── InvoiceDetail.jsx
            ├── DeliveryNotes.jsx
            └── DeliveryNoteDetail.jsx
```
