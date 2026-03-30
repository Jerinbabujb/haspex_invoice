import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { getInvoices, updateInvoiceStatus, deleteInvoice, downloadInvoicePdf } from '../api';

const fmt = n => `$${parseFloat(n||0).toLocaleString('en-US',{minimumFractionDigits:2})}`;
const STATUSES = ['draft','sent','paid','overdue','cancelled'];

export default function Invoices() {
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading]   = useState(true);
  const [statusFilter, setStatus] = useState('');
  const [search, setSearch]     = useState('');

  const load = (st = statusFilter) =>
    getInvoices(st ? { status: st } : {}).then(r => { setInvoices(r.data); setLoading(false); });

  useEffect(() => { load(); }, [statusFilter]);

  const changeStatus = async (inv, status) => {
    try {
      await updateInvoiceStatus(inv.id, status);
      toast.success(`Marked as ${status}`);
      load();
    } catch { toast.error('Status update failed'); }
  };

  const remove = async (id) => {
    if (!confirm('Delete this invoice?')) return;
    try { await deleteInvoice(id); toast.success('Deleted'); load(); }
    catch { toast.error('Delete failed'); }
  };

  const downloadPdf = async (inv) => {
    try {
      const r = await downloadInvoicePdf(inv.id);
      const url = URL.createObjectURL(r.data);
      const a   = document.createElement('a');
      a.href = url; a.download = `${inv.invoice_number}.pdf`; a.click();
      URL.revokeObjectURL(url);
    } catch { toast.error('PDF generation failed'); }
  };

  const filtered = invoices.filter(i =>
    i.invoice_number.toLowerCase().includes(search.toLowerCase()) ||
    (i.client_name||'').toLowerCase().includes(search.toLowerCase())
  );

  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-header-title">Invoices</div>
          <div className="page-header-sub">{invoices.length} invoices</div>
        </div>
        <div className="flex gap-8">
          <div className="search-bar">
            <span>🔍</span>
            <input placeholder="Search..." value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <select className="form-select" style={{width:130}} value={statusFilter} onChange={e => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
          <Link to="/invoices/new" className="btn btn-primary">+ New Invoice</Link>
        </div>
      </div>

      <div className="card">
        <div className="table-wrapper">
          {loading ? <div className="loading-page"><div className="spinner"/></div> : (
            <table>
              <thead>
                <tr>
                  <th>Invoice #</th><th>Client</th><th>Issue Date</th>
                  <th>Due Date</th><th>Total</th><th>Status</th><th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 && (
                  <tr><td colSpan={7}><div className="empty-state"><div className="empty-icon">🧾</div><p>No invoices found</p></div></td></tr>
                )}
                {filtered.map(inv => (
                  <tr key={inv.id}>
                    <td>
                      <Link to={`/invoices/${inv.id}`} style={{color:'var(--primary)',fontWeight:600}}>
                        {inv.invoice_number}
                      </Link>
                    </td>
                    <td>{inv.client_name || <span className="text-muted">—</span>}</td>
                    <td className="text-muted">{new Date(inv.issue_date).toLocaleDateString()}</td>
                    <td className="text-muted">{inv.due_date ? new Date(inv.due_date).toLocaleDateString() : '—'}</td>
                    <td className="fw-600">{fmt(inv.total)}</td>
                    <td>
                      <select
                        className="form-select"
                        style={{width:'auto',padding:'3px 8px',fontSize:12}}
                        value={inv.status}
                        onChange={e => changeStatus(inv, e.target.value)}
                      >
                        {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </td>
                    <td><div className="actions">
                      <Link to={`/invoices/${inv.id}`} className="btn btn-secondary btn-sm">Edit</Link>
                      <button className="btn btn-secondary btn-sm" onClick={() => downloadPdf(inv)} title="Download PDF">📄</button>
                      <button className="btn btn-ghost btn-sm text-danger" onClick={() => remove(inv.id)}>Delete</button>
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </>
  );
}
