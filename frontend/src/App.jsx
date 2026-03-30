import { Routes, Route, NavLink, useLocation } from 'react-router-dom';
import Dashboard      from './pages/Dashboard';
import Clients        from './pages/Clients';
import Products       from './pages/Products';
import Invoices       from './pages/Invoices';
import InvoiceDetail  from './pages/InvoiceDetail';
import DeliveryNotes  from './pages/DeliveryNotes';
import DeliveryNoteDetail from './pages/DeliveryNoteDetail';

const navItems = [
  { to: '/',               icon: '📊', label: 'Dashboard' },
  { to: '/invoices',       icon: '🧾', label: 'Invoices' },
  { to: '/delivery-notes', icon: '📦', label: 'Delivery Notes' },
  { to: '/clients',        icon: '👥', label: 'Clients' },
  { to: '/products',       icon: '📋', label: 'Products' },
];

export default function App() {
  const location = useLocation();

  const pageTitle = () => {
    const p = location.pathname;
    if (p === '/')               return 'Dashboard';
    if (p.startsWith('/invoices'))       return 'Invoices';
    if (p.startsWith('/delivery-notes')) return 'Delivery Notes';
    if (p.startsWith('/clients'))        return 'Clients';
    if (p.startsWith('/products'))       return 'Products';
    return 'Invoice App';
  };

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="sidebar-logo">
          <span>🧾</span> InvoiceApp
        </div>
        <nav className="sidebar-nav">
          <div className="nav-section">Menu</div>
          {navItems.map(item => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
            >
              <span className="icon">{item.icon}</span>
              {item.label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="main-content">
        <header className="topbar">
          <span className="topbar-title">{pageTitle()}</span>
        </header>

        <main className="page">
          <Routes>
            <Route path="/"                          element={<Dashboard />} />
            <Route path="/invoices"                  element={<Invoices />} />
            <Route path="/invoices/new"              element={<InvoiceDetail />} />
            <Route path="/invoices/:id"              element={<InvoiceDetail />} />
            <Route path="/delivery-notes"            element={<DeliveryNotes />} />
            <Route path="/delivery-notes/new"        element={<DeliveryNoteDetail />} />
            <Route path="/delivery-notes/:id"        element={<DeliveryNoteDetail />} />
            <Route path="/clients"                   element={<Clients />} />
            <Route path="/products"                  element={<Products />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}
