import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  getDeliveryNote, createDeliveryNote, updateDeliveryNote,
  updateDNStatus, getClients, getProducts, getInvoices,reduceDNStock
} from '../api';

const emptyItem = () => ({ product_id: '', description: '', qty: 1 });

export default function DeliveryNoteDetail() {
  const { id }    = useParams();
  const navigate  = useNavigate();
  const isNew     = !id;

  const [clients,  setClients]  = useState([]);
  const [products, setProducts] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [loading,  setLoading]  = useState(!isNew);
  const [saving,   setSaving]   = useState(false);
  const [dnStatus, setDnStatus] = useState('draft');
  const [stockInfo, setStockInfo] = useState({}); // product_id -> stock_qty

  const [form, setForm] = useState({
    client_id:     '',
    invoice_id:    '',
    delivery_date: new Date().toISOString().split('T')[0],
    notes:         '',
    items:         [emptyItem()]
  });

  useEffect(() => {
    getClients().then(r  => setClients(r.data));
    getProducts().then(r => {
      setProducts(r.data);
      const si = {};
      r.data.forEach(p => { si[p.id] = p; });
      setStockInfo(si);
    });
    getInvoices().then(r => setInvoices(r.data));

    if (!isNew) {
      getDeliveryNote(id).then(r => {
        const d = r.data;
        setDnStatus(d.status);
        setForm({
          client_id:     d.client_id    || '',
          invoice_id:    d.invoice_id   || '',
          delivery_date: d.delivery_date?.split('T')[0] || '',
          notes:         d.notes        || '',
          items: d.items?.length ? d.items.map(i => ({
            product_id:  i.product_id,
            description: i.description || '',
            qty:         i.qty,
          })) : [emptyItem()]
        });
        setLoading(false);
      });
    }
  }, [id]);

  const setItem = (idx, field, val) => {
    const items = [...form.items];
    items[idx] = { ...items[idx], [field]: val };
    if (field === 'product_id' && val) {
      const p = products.find(p => p.id === parseInt(val));
      if (p) items[idx].description = p.name;
    }
    setForm({ ...form, items });
  };

  const addItem    = () => setForm({ ...form, items: [...form.items, emptyItem()] });
  const removeItem = (idx) => setForm({ ...form, items: form.items.filter((_,i) => i !== idx) });

 const save = async () => {
  // 1. Basic Validation
  if (!form.client_id) return toast.error('Select a client');
  if (form.items.some(i => !i.product_id)) {
    return toast.error('All items need a product selected');
  }

  // 2. Pre-check stock locally for better UX
  const hasInsufficientStock = form.items.some(i => {
    const p = stockInfo[parseInt(i.product_id)];
    return p && parseFloat(i.qty) > parseFloat(p.stock_qty);
  });

  if (hasInsufficientStock) {
    return toast.error('Cannot save: Item quantity exceeds available stock.');
  }

  setSaving(true);
  const loadingToast = toast.loading(isNew ? 'Creating delivery note...' : 'Updating...');

  try {
    let dnId = id;

    // STEP A: Save the data (POST or PUT)
    if (isNew) {
      const res = await createDeliveryNote(form);
      dnId = res.data.id;
    } else {
      await updateDeliveryNote(id, form);
    }

    // STEP B: Trigger the stock decrease by updating status to 'delivered'
    // This hits your router.patch('/:id/status') which runs the DB trigger
    await reduceDNStock(dnId);

    toast.dismiss(loadingToast);
    toast.success('Saved and stock quantities updated!');
    
    // Redirect back to the list
    navigate('/delivery-notes');

  } catch (e) {
    toast.dismiss(loadingToast);
    const err = e.response?.data;
    
    // Handle the specific "Insufficient Stock" error from your backend PATCH route
    if (err?.details) {
      const details = err.details.map(d => `${d.product}: need ${d.requested}, have ${d.available}`).join('\n');
      toast.error(`Stock Error:\n${details}`, { duration: 5000 });
    } else {
      toast.error(err?.error || 'Save failed');
    }
  } finally {
    setSaving(false);
  }
};

  const markDelivered = async () => {
    if (!confirm('Mark as delivered? This will decrease product stock quantities.')) return;
    try {
      const r = await updateDNStatus(id, 'delivered');
      toast.success(`Delivered! ${r.data.items?.length || 0} product(s) stock updated.`);
      navigate('/delivery-notes');
    } catch (e) {
      const err = e.response?.data;
      if (err?.details) {
        toast.error(err.details.map(d => `${d.product}: need ${d.requested}, have ${d.available}`).join('\n'));
      } else {
        toast.error(err?.error || 'Failed');
      }
    }
  };

  const readOnly = dnStatus !== 'draft';

  if (loading) return <div className="loading-page"><div className="spinner"/></div>;

  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-header-title">
            {isNew ? 'New Delivery Note' : 'Delivery Note'}
            {!isNew && <span className={`badge badge-${dnStatus}`} style={{marginLeft:10}}>{dnStatus}</span>}
          </div>
          {readOnly && <div className="page-header-sub">This note is {dnStatus} — editing is locked</div>}
        </div>
        <div className="flex gap-8">
          <button className="btn btn-secondary" onClick={() => navigate('/delivery-notes')}>← Back</button>
          {!readOnly && (
            <button className="btn btn-primary" onClick={save} disabled={saving}>
              {saving ? <span className="spinner"/> : 'Save'}
            </button>
          )}
          {!isNew && dnStatus === 'draft' && (
            <button className="btn btn-success" onClick={markDelivered}>
              ✓ Mark as Delivered
            </button>
          )}
        </div>
      </div>

      {dnStatus === 'delivered' && (
        <div className="alert alert-success" style={{marginBottom:16}}>
          ✅ This delivery note has been delivered. Product stock quantities have been automatically decreased.
        </div>
      )}
      {dnStatus === 'cancelled' && (
        <div className="alert alert-danger" style={{marginBottom:16}}>
          ❌ This delivery note has been cancelled. If it was previously delivered, stock has been restored.
        </div>
      )}

      <div style={{display:'grid', gridTemplateColumns:'1fr 300px', gap:20, alignItems:'start'}}>
        <div>
          <div className="card" style={{marginBottom:20}}>
            <div className="card-header"><span className="card-title">Delivery Details</span></div>
            <div className="card-body">
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Client <span className="req">*</span></label>
                  <select className="form-select" disabled={readOnly} value={form.client_id} onChange={e => setForm({...form, client_id: e.target.value})}>
                    <option value="">Select client...</option>
                    {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Linked Invoice (optional)</label>
                  <select className="form-select" disabled={readOnly} value={form.invoice_id} onChange={e => setForm({...form, invoice_id: e.target.value})}>
                    <option value="">None</option>
                    {invoices.map(i => <option key={i.id} value={i.id}>{i.invoice_number} — {i.client_name}</option>)}
                  </select>
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Delivery Date</label>
                  <input className="form-input" type="date" disabled={readOnly} value={form.delivery_date} onChange={e => setForm({...form, delivery_date: e.target.value})} />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Notes</label>
                <textarea className="form-textarea" disabled={readOnly} rows={2} value={form.notes} onChange={e => setForm({...form, notes: e.target.value})} />
              </div>
            </div>
          </div>

          {/* Items */}
          <div className="card">
            <div className="card-header">
              <span className="card-title">Items to Deliver</span>
              {!readOnly && <button className="btn btn-secondary btn-sm" onClick={addItem}>+ Add Item</button>}
            </div>
            <div className="card-body" style={{padding:'12px 16px'}}>
              <table className="items-table">
                <thead>
                  <tr>
                    <th style={{width:200}}>Product</th>
                    <th>Description</th>
                    <th style={{width:90}}>Qty</th>
                    <th style={{width:120}}>Current Stock</th>
                    {!readOnly && <th style={{width:36}}></th>}
                  </tr>
                </thead>
                <tbody>
                  {form.items.map((item, idx) => {
                    const prod = stockInfo[parseInt(item.product_id)];
                    const stock = prod ? parseFloat(prod.stock_qty) : null;
                    const insufficient = stock !== null && parseFloat(item.qty) > stock;
                    return (
                      <tr key={idx}>
                        <td>
                          <select
                            className="form-input form-select"
                            style={{fontSize:12}}
                            disabled={readOnly}
                            value={item.product_id}
                            onChange={e => setItem(idx, 'product_id', e.target.value)}
                          >
                            <option value="">Select product...</option>
                            {products.map(p => (
                              <option key={p.id} value={p.id}>
                                {p.code} — {p.name} (stock: {parseFloat(p.stock_qty).toLocaleString()})
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <input className="form-input" style={{fontSize:13}} disabled={readOnly} value={item.description} onChange={e => setItem(idx,'description',e.target.value)} placeholder="Description" />
                        </td>
                        <td>
                          <input
                            className="form-input"
                            type="number" min="0.001" step="0.001"
                            disabled={readOnly}
                            value={item.qty}
                            onChange={e => setItem(idx,'qty',e.target.value)}
                            style={{borderColor: insufficient ? 'var(--danger)' : undefined}}
                          />
                        </td>
                        <td>
                          {prod ? (
                            <span className={insufficient ? 'stock-zero' : 'stock-ok'}>
                              {parseFloat(prod.stock_qty).toLocaleString()} {prod.unit}
                              {insufficient && ' ⚠'}
                            </span>
                          ) : <span className="text-muted">—</span>}
                        </td>
                        {!readOnly && (
                          <td>
                            {form.items.length > 1 && (
                              <button className="btn btn-ghost btn-sm text-danger" onClick={() => removeItem(idx)}>✕</button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {form.items.some(i => {
                const p = stockInfo[parseInt(i.product_id)];
                return p && parseFloat(i.qty) > parseFloat(p.stock_qty);
              }) && (
                <div className="alert alert-danger mt-8">
                  ⚠ Some items exceed available stock. Delivery will be blocked until stock is sufficient.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Side panel */}
        <div className="card">
          <div className="card-header"><span className="card-title">Stock Impact</span></div>
          <div className="card-body">
            <p style={{fontSize:13, color:'var(--gray-500)', marginBottom:12}}>
              When marked as <strong>Delivered</strong>, the following stock changes will occur:
            </p>
            {form.items.filter(i => i.product_id).map((item, idx) => {
              const prod = stockInfo[parseInt(item.product_id)];
              if (!prod) return null;
              const qty   = parseFloat(item.qty) || 0;
              const after = parseFloat(prod.stock_qty) - qty;
              return (
                <div key={idx} style={{padding:'8px 0', borderBottom:'1px solid var(--gray-100)'}}>
                  <div className="fw-600" style={{fontSize:13}}>{prod.name}</div>
                  <div style={{fontSize:12, color:'var(--gray-500)', marginTop:2}}>
                    {parseFloat(prod.stock_qty).toLocaleString()} → <span className={after < 0 ? 'text-danger' : after === 0 ? 'stock-zero' : 'text-success'}>{after.toLocaleString()}</span> {prod.unit}
                  </div>
                </div>
              );
            })}
            {form.items.every(i => !i.product_id) && (
              <p className="text-muted" style={{fontSize:12}}>Add products above to see impact.</p>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
