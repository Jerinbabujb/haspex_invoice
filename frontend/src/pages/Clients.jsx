import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { getClients, createClient, updateClient, deleteClient } from '../api';

const empty = { name:'', email:'', phone:'', address:'', tax_number:'' };

export default function Clients() {
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal]     = useState(false);
  const [form, setForm]       = useState(empty);
  const [editing, setEditing] = useState(null);
  const [search, setSearch]   = useState('');

  const load = () => getClients().then(r => { setClients(r.data); setLoading(false); });
  useEffect(() => { load(); }, []);

  const openNew  = () => { setForm(empty); setEditing(null); setModal(true); };
  const openEdit = (c) => { setForm(c); setEditing(c.id); setModal(true); };

  const save = async () => {
    if (!form.name) return toast.error('Name is required');
    try {
      if (editing) { await updateClient(editing, form); toast.success('Client updated'); }
      else         { await createClient(form);          toast.success('Client created'); }
      setModal(false); load();
    } catch { toast.error('Save failed'); }
  };

  const remove = async (id) => {
    if (!confirm('Delete this client?')) return;
    try { await deleteClient(id); toast.success('Deleted'); load(); }
    catch { toast.error('Delete failed'); }
  };

  const filtered = clients.filter(c =>
    c.name.toLowerCase().includes(search.toLowerCase()) ||
    (c.email || '').toLowerCase().includes(search.toLowerCase())
  );

  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-header-title">Clients</div>
          <div className="page-header-sub">{clients.length} total clients</div>
        </div>
        <div className="flex gap-8">
          <div className="search-bar">
            <span>🔍</span>
            <input placeholder="Search clients..." value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <button className="btn btn-primary" onClick={openNew}>+ Add Client</button>
        </div>
      </div>

      <div className="card">
        <div className="table-wrapper">
          {loading ? <div className="loading-page"><div className="spinner"/></div> : (
            <table>
              <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Tax #</th><th>Actions</th></tr></thead>
              <tbody>
                {filtered.length === 0 && (
                  <tr><td colSpan={5}><div className="empty-state"><div className="empty-icon">👥</div><p>No clients found</p></div></td></tr>
                )}
                {filtered.map(c => (
                  <tr key={c.id}>
                    <td className="fw-600">{c.name}</td>
                    <td className="text-muted">{c.email || '—'}</td>
                    <td className="text-muted">{c.phone || '—'}</td>
                    <td className="text-muted">{c.tax_number || '—'}</td>
                    <td><div className="actions">
                      <button className="btn btn-secondary btn-sm" onClick={() => openEdit(c)}>Edit</button>
                      <button className="btn btn-ghost btn-sm text-danger" onClick={() => remove(c.id)}>Delete</button>
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {modal && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModal(false)}>
          <div className="modal">
            <div className="modal-header">
              <span className="modal-title">{editing ? 'Edit Client' : 'New Client'}</span>
              <button className="btn btn-ghost btn-sm" onClick={() => setModal(false)}>✕</button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label className="form-label">Name <span className="req">*</span></label>
                <input className="form-input" value={form.name} onChange={e => setForm({...form, name: e.target.value})} />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Email</label>
                  <input className="form-input" type="email" value={form.email||''} onChange={e => setForm({...form, email: e.target.value})} />
                </div>
                <div className="form-group">
                  <label className="form-label">Phone</label>
                  <input className="form-input" value={form.phone||''} onChange={e => setForm({...form, phone: e.target.value})} />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Address</label>
                <textarea className="form-textarea" rows={2} value={form.address||''} onChange={e => setForm({...form, address: e.target.value})} />
              </div>
              <div className="form-group">
                <label className="form-label">Tax Number</label>
                <input className="form-input" value={form.tax_number||''} onChange={e => setForm({...form, tax_number: e.target.value})} />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setModal(false)}>Cancel</button>
              <button className="btn btn-primary" onClick={save}>Save</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
