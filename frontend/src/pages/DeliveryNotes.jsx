import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { getDeliveryNotes, updateDNStatus, deleteDeliveryNote } from '../api';

export default function DeliveryNotes() {
  const [notes,    setNotes]   = useState([]);
  const [loading,  setLoading] = useState(true);
  const [search,   setSearch]  = useState('');

  const load = () => getDeliveryNotes().then(r => { setNotes(r.data); setLoading(false); });
  useEffect(() => { load(); }, []);

  const changeStatus = async (dn, status) => {
    try {
      const r = await updateDNStatus(dn.id, status);
      toast.success(
        status === 'delivered'
          ? `Delivered! Stock updated for ${r.data.items?.length || 0} product(s).`
          : `Status updated to ${status}`
      );
      load();
    } catch (e) {
      const err = e.response?.data;
      if (err?.details) {
        toast.error(
          `Insufficient stock:\n${err.details.map(d => `${d.product}: need ${d.requested}, have ${d.available}`).join('\n')}`
        );
      } else {
        toast.error(err?.error || 'Status update failed');
      }
    }
  };

  const remove = async (id) => {
    if (!confirm('Delete this delivery note?')) return;
    try { await deleteDeliveryNote(id); toast.success('Deleted'); load(); }
    catch (e) { toast.error(e.response?.data?.error || 'Delete failed'); }
  };

  const filtered = notes.filter(n =>
    n.dn_number.toLowerCase().includes(search.toLowerCase()) ||
    (n.client_name || '').toLowerCase().includes(search.toLowerCase())
  );

  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-header-title">Delivery Notes</div>
          <div className="page-header-sub">Delivering a note marked as "delivered" auto-decreases product stock</div>
        </div>
        <div className="flex gap-8">
          <div className="search-bar">
            <span>🔍</span>
            <input placeholder="Search..." value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <Link to="/delivery-notes/new" className="btn btn-primary">+ New Delivery Note</Link>
        </div>
      </div>

      <div className="alert alert-warning" style={{marginBottom:16}}>
        <strong>📦 Stock Control:</strong> When a delivery note status is changed to <strong>Delivered</strong>, the system automatically decreases product stock quantities. Cancelling a delivered note restores the stock.
      </div>

      <div className="card">
        <div className="table-wrapper">
          {loading ? <div className="loading-page"><div className="spinner"/></div> : (
            <table>
              <thead>
                <tr>
                  <th>DN #</th><th>Client</th><th>Invoice</th>
                  <th>Delivery Date</th><th>Status</th><th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 && (
                  <tr><td colSpan={6}><div className="empty-state"><div className="empty-icon">📦</div><p>No delivery notes found</p></div></td></tr>
                )}
                {filtered.map(dn => (
                  <tr key={dn.id}>
                    <td>
                      <Link to={`/delivery-notes/${dn.id}`} style={{color:'var(--primary)',fontWeight:600}}>
                        {dn.dn_number}
                      </Link>
                    </td>
                    <td>{dn.client_name || <span className="text-muted">—</span>}</td>
                    <td className="text-muted">{dn.invoice_number || '—'}</td>
                    <td className="text-muted">{new Date(dn.delivery_date).toLocaleDateString()}</td>
                    <td>
                      <span className={`badge badge-${dn.status}`}>{dn.status}</span>
                    </td>
                    <td><div className="actions">
                      <Link to={`/delivery-notes/${dn.id}`} className="btn btn-secondary btn-sm">View</Link>
                      {dn.status === 'draft' && (
                        <button className="btn btn-success btn-sm" onClick={() => changeStatus(dn, 'delivered')}>
                          ✓ Mark Delivered
                        </button>
                      )}
                      {dn.status === 'delivered' && (
                        <button className="btn btn-ghost btn-sm text-danger" onClick={() => changeStatus(dn, 'cancelled')}>
                          Cancel
                        </button>
                      )}
                      {dn.status !== 'delivered' && (
                        <button className="btn btn-ghost btn-sm text-danger" onClick={() => remove(dn.id)}>Delete</button>
                      )}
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
