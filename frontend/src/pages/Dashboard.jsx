import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getSummary } from '../api';

const fmt = (n) => `$${parseFloat(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;

export default function Dashboard() {
  const [data, setData]   = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getSummary().then(r => setData(r.data)).catch(() => setError('Failed to load dashboard'));
  }, []);

  if (error) return <div className="alert alert-danger">{error}</div>;
  if (!data)  return <div className="loading-page"><div className="spinner"/></div>;

  const inv = data.invoices;

  return (
    <>
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Total Paid</div>
          <div className="stat-value text-success">{fmt(inv.total_paid)}</div>
          <div className="stat-sub">{inv.paid_count} invoices</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Outstanding</div>
          <div className="stat-value" style={{color:'var(--warning)'}}>{fmt(inv.total_outstanding)}</div>
          <div className="stat-sub">{inv.sent_count} sent</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Overdue</div>
          <div className="stat-value text-danger">{inv.overdue_count}</div>
          <div className="stat-sub">invoices overdue</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Drafts</div>
          <div className="stat-value">{inv.draft_count}</div>
          <div className="stat-sub">pending draft</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Clients</div>
          <div className="stat-value">{data.clients.total}</div>
          <div className="stat-sub">total clients</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Low Stock</div>
          <div className="stat-value" style={{color: data.products.low_stock > 0 ? 'var(--danger)' : 'var(--success)'}}>
            {data.products.low_stock}
          </div>
          <div className="stat-sub">of {data.products.total} products</div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <span className="card-title">Recent Invoices</span>
          <Link to="/invoices/new" className="btn btn-primary btn-sm">+ New Invoice</Link>
        </div>
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Invoice #</th>
                <th>Client</th>
                <th>Total</th>
                <th>Status</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {data.recent_invoices.length === 0 && (
                <tr><td colSpan={5}><div className="empty-state"><div className="empty-icon">🧾</div><p>No invoices yet</p></div></td></tr>
              )}
              {data.recent_invoices.map(inv => (
                <tr key={inv.invoice_number}>
                  <td><Link to={`/invoices/${inv.id || 0}`} style={{color:'var(--primary)', fontWeight:600}}>{inv.invoice_number}</Link></td>
                  <td>{inv.client_name || '—'}</td>
                  <td className="fw-600">{fmt(inv.total)}</td>
                  <td><span className={`badge badge-${inv.status}`}>{inv.status}</span></td>
                  <td className="text-muted">{new Date(inv.created_at).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
