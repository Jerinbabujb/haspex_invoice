import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { getInvoice, createInvoice, updateInvoice, getClients, getProducts, downloadInvoicePdf } from '../api';

const emptyItem = () => ({ product_id: '', description: '', qty: 1, unit_price: '' });
const fmt = n => parseFloat(n || 0).toFixed(2);

export default function InvoiceDetail() {
  const { id }     = useParams();
  const navigate   = useNavigate();
  const isNew      = !id;

  const [clients,  setClients]  = useState([]);
  const [products, setProducts] = useState([]);
  const [loading,  setLoading]  = useState(!isNew);
  const [saving,   setSaving]   = useState(false);

  const [form, setForm] = useState({
    client_id: '', issue_date: new Date().toISOString().split('T')[0],
    due_date: '', tax_rate: 0, discount: 0, notes: '', status: 'draft', items: [emptyItem()]
  });

  useEffect(() => {
    getClients().then(r => setClients(r.data));
    getProducts().then(r => setProducts(r.data));
    if (!isNew) {
      getInvoice(id).then(r => {
        const d = r.data;
        setForm({
          client_id:  d.client_id || '',
          issue_date: d.issue_date?.split('T')[0] || '',
          due_date:   d.due_date?.split('T')[0]   || '',
          tax_rate:   d.tax_rate   || 0,
          discount:   d.discount   || 0,
          notes:      d.notes      || '',
          status:     d.status     || 'draft',
          items: d.items?.length ? d.items.map(i => ({
            product_id:  i.product_id || '',
            description: i.description,
            qty:         i.qty,
            unit_price:  i.unit_price,
          })) : [emptyItem()]
        });
        setLoading(false);
      });
    }
  }, [id]);

  const setItem = (idx, field, val) => {
    const items = [...form.items];
    items[idx] = { ...items[idx], [field]: val };
    // auto-fill price from product
    if (field === 'product_id' && val) {
      const p = products.find(p => p.id === parseInt(val));
      if (p) { items[idx].description = p.name; items[idx].unit_price = p.unit_price; }
    }
    setForm({ ...form, items });
  };

  const addItem    = () => setForm({ ...form, items: [...form.items, emptyItem()] });
  const removeItem = (idx) => setForm({ ...form, items: form.items.filter((_, i) => i !== idx) });

  // Calc totals
  const subtotal = form.items.reduce((s, i) => s + (parseFloat(i.qty)||0) * (parseFloat(i.unit_price)||0), 0);
  const discount = parseFloat(form.discount) || 0;
  const taxAmt   = (subtotal - discount) * (parseFloat(form.tax_rate) || 0) / 100;
  const total    = subtotal - discount + taxAmt;

  const save = async () => {
    if (!form.client_id) return toast.error('Select a client');
    if (form.items.some(i => !i.description)) return toast.error('All items need a description');
    setSaving(true);
    try {
      if (isNew) { await createInvoice(form); toast.success('Invoice created'); navigate('/invoices'); }
      else       { await updateInvoice(id, form); toast.success('Invoice saved'); }
    } catch (e) { toast.error(e.response?.data?.error || 'Save failed'); }
    finally { setSaving(false); }
  };

  const downloadPdf = async () => {
    try {
      const r = await downloadInvoicePdf(id);
      const url = URL.createObjectURL(r.data);
      const a   = document.createElement('a');
      a.href = url; a.download = `invoice-${id}.pdf`; a.click();
      URL.revokeObjectURL(url);
    } catch { toast.error('PDF failed'); }
  };

  if (loading) return <div className="loading-page"><div className="spinner"/></div>;

  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-header-title">{isNew ? 'New Invoice' : `Edit Invoice`}</div>
        </div>
        <div className="flex gap-8">
          {!isNew && <button className="btn btn-secondary" onClick={downloadPdf}>📄 Download PDF</button>}
          <button className="btn btn-secondary" onClick={() => navigate('/invoices')}>Cancel</button>
          <button className="btn btn-primary" onClick={save} disabled={saving}>
            {saving ? <span className="spinner"/> : 'Save Invoice'}
          </button>
        </div>
      </div>

      <div style={{display:'grid', gridTemplateColumns:'1fr 320px', gap:20, alignItems:'start'}}>
        <div>
          {/* Header info */}
          <div className="card mb-16" style={{marginBottom:20}}>
            <div className="card-header"><span className="card-title">Invoice Details</span></div>
            <div className="card-body">
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Client <span className="req">*</span></label>
                  <select className="form-select" value={form.client_id} onChange={e => setForm({...form, client_id: e.target.value})}>
                    <option value="">Select client...</option>
                    {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Status</label>
                  <select className="form-select" value={form.status} onChange={e => setForm({...form, status: e.target.value})}>
                    {['draft','sent','paid','overdue','cancelled'].map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Issue Date</label>
                  <input className="form-input" type="date" value={form.issue_date} onChange={e => setForm({...form, issue_date: e.target.value})} />
                </div>
                <div className="form-group">
                  <label className="form-label">Due Date</label>
                  <input className="form-input" type="date" value={form.due_date} onChange={e => setForm({...form, due_date: e.target.value})} />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Notes</label>
                <textarea className="form-textarea" rows={2} value={form.notes} onChange={e => setForm({...form, notes: e.target.value})} />
              </div>
            </div>
          </div>

          {/* Line items */}
          <div className="card">
            <div className="card-header">
              <span className="card-title">Line Items</span>
              <button className="btn btn-secondary btn-sm" onClick={addItem}>+ Add Line</button>
            </div>
            <div className="card-body" style={{padding:'12px 16px'}}>
              <table className="items-table">
                <thead>
                  <tr>
                    <th style={{width:160}}>Product</th>
                    <th>Description</th>
                    <th style={{width:80}}>Qty</th>
                    <th style={{width:110}}>Unit Price</th>
                    <th style={{width:100}}>Total</th>
                    <th style={{width:36}}></th>
                  </tr>
                </thead>
                <tbody>
                  {form.items.map((item, idx) => (
                    <tr key={idx}>
                      <td>
                        <select className="form-input form-select" style={{fontSize:12}} value={item.product_id} onChange={e => setItem(idx,'product_id',e.target.value)}>
                          <option value="">Custom</option>
                          {products.map(p => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
                        </select>
                      </td>
                      <td>
                        <input className="form-input" style={{fontSize:13}} value={item.description} onChange={e => setItem(idx,'description',e.target.value)} placeholder="Item description" />
                      </td>
                      <td>
                        <input className="form-input" type="number" min="0" step="0.001" value={item.qty} onChange={e => setItem(idx,'qty',e.target.value)} />
                      </td>
                      <td>
                        <input className="form-input" type="number" min="0" step="0.01" value={item.unit_price} onChange={e => setItem(idx,'unit_price',e.target.value)} />
                      </td>
                      <td className="fw-600 text-right" style={{paddingRight:8}}>
                        ${fmt((parseFloat(item.qty)||0)*(parseFloat(item.unit_price)||0))}
                      </td>
                      <td>
                        {form.items.length > 1 && (
                          <button className="btn btn-ghost btn-sm text-danger" onClick={() => removeItem(idx)}>✕</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Totals & tax */}
        <div>
          <div className="card">
            <div className="card-header"><span className="card-title">Summary</span></div>
            <div className="card-body">
              <div className="form-group">
                <label className="form-label">Tax Rate (%)</label>
                <input className="form-input" type="number" min="0" max="100" step="0.1" value={form.tax_rate} onChange={e => setForm({...form, tax_rate: e.target.value})} />
              </div>
              <div className="form-group">
                <label className="form-label">Discount ($)</label>
                <input className="form-input" type="number" min="0" step="0.01" value={form.discount} onChange={e => setForm({...form, discount: e.target.value})} />
              </div>

              <div className="totals-box mt-16">
                <div className="totals-row">
                  <span>Subtotal</span>
                  <span>${fmt(subtotal)}</span>
                </div>
                {discount > 0 && (
                  <div className="totals-row text-danger">
                    <span>Discount</span>
                    <span>-${fmt(discount)}</span>
                  </div>
                )}
                <div className="totals-row">
                  <span>Tax ({form.tax_rate || 0}%)</span>
                  <span>${fmt(taxAmt)}</span>
                </div>
                <div className="totals-row total-final">
                  <span>Total</span>
                  <span>${fmt(total)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
