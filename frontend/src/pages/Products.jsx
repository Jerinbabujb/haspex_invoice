import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { getProducts, createProduct, updateProduct, deleteProduct, adjustStock } from '../api';

const empty = { code:'', name:'', description:'', unit_price:'', unit:'pcs', stock_qty:'0', low_stock_threshold:'0' };

export default function Products() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading]   = useState(true);
  const [modal, setModal]       = useState(false);
  const [adjModal, setAdjModal] = useState(null); // product being adjusted
  const [adjQty, setAdjQty]     = useState('');
  const [form, setForm]         = useState(empty);
  const [editing, setEditing]   = useState(null);
  const [search, setSearch]     = useState('');

  const load = () => getProducts().then(r => { setProducts(r.data); setLoading(false); });
  useEffect(() => { load(); }, []);

  const openNew  = () => { setForm(empty); setEditing(null); setModal(true); };
  const openEdit = (p) => { setForm(p); setEditing(p.id); setModal(true); };

  const save = async () => {
    if (!form.code || !form.name) return toast.error('Code and name are required');
    try {
      if (editing) { await updateProduct(editing, form); toast.success('Product updated'); }
      else         { await createProduct(form);          toast.success('Product created'); }
      setModal(false); load();
    } catch (e) { toast.error(e.response?.data?.error || 'Save failed'); }
  };

  const remove = async (id) => {
    if (!confirm('Delete this product?')) return;
    try { await deleteProduct(id); toast.success('Deleted'); load(); }
    catch { toast.error('Delete failed'); }
  };

  const doAdjust = async () => {
    const val = parseFloat(adjQty);
    if (isNaN(val) || val === 0) return toast.error('Enter a valid quantity');
    try {
      await adjustStock(adjModal.id, val);
      toast.success(`Stock ${val > 0 ? 'added' : 'removed'}`);
      setAdjModal(null); setAdjQty(''); load();
    } catch { toast.error('Adjustment failed'); }
  };

  const stockClass = (p) => {
    if (parseFloat(p.stock_qty) <= 0) return 'stock-zero';
    if (parseFloat(p.low_stock_threshold) > 0 && parseFloat(p.stock_qty) <= parseFloat(p.low_stock_threshold)) return 'stock-low';
    return 'stock-ok';
  };

  const filtered = products.filter(p =>
    p.name.toLowerCase().includes(search.toLowerCase()) ||
    p.code.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-header-title">Products</div>
          <div className="page-header-sub">{products.length} products in inventory</div>
        </div>
        <div className="flex gap-8">
          <div className="search-bar">
            <span>🔍</span>
            <input placeholder="Search products..." value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <button className="btn btn-primary" onClick={openNew}>+ Add Product</button>
        </div>
      </div>

      <div className="card">
        <div className="table-wrapper">
          {loading ? <div className="loading-page"><div className="spinner"/></div> : (
            <table>
              <thead>
                <tr>
                  <th>Code</th><th>Name</th><th>Unit Price</th>
                  <th>Stock</th><th>Unit</th><th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 && (
                  <tr><td colSpan={6}><div className="empty-state"><div className="empty-icon">📋</div><p>No products found</p></div></td></tr>
                )}
                {filtered.map(p => (
                  <tr key={p.id}>
                    <td><code style={{background:'var(--gray-100)',padding:'2px 6px',borderRadius:4,fontSize:12}}>{p.code}</code></td>
                    <td className="fw-600">{p.name}<br/><span className="text-muted" style={{fontWeight:400,fontSize:12}}>{p.description}</span></td>
                    <td>${parseFloat(p.unit_price).toFixed(2)}</td>
                    <td>
                      <span className={stockClass(p)}>{parseFloat(p.stock_qty).toLocaleString()}</span>
                      {parseFloat(p.low_stock_threshold) > 0 && parseFloat(p.stock_qty) <= parseFloat(p.low_stock_threshold) && (
                        <span className="badge badge-warning" style={{marginLeft:6}}>Low</span>
                      )}
                    </td>
                    <td className="text-muted">{p.unit}</td>
                    <td><div className="actions">
                      <button className="btn btn-secondary btn-sm" onClick={() => { setAdjModal(p); setAdjQty(''); }}>± Stock</button>
                      <button className="btn btn-secondary btn-sm" onClick={() => openEdit(p)}>Edit</button>
                      <button className="btn btn-ghost btn-sm text-danger" onClick={() => remove(p.id)}>Delete</button>
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Product modal */}
      {modal && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModal(false)}>
          <div className="modal">
            <div className="modal-header">
              <span className="modal-title">{editing ? 'Edit Product' : 'New Product'}</span>
              <button className="btn btn-ghost btn-sm" onClick={() => setModal(false)}>✕</button>
            </div>
            <div className="modal-body">
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Code <span className="req">*</span></label>
                  <input className="form-input" value={form.code||''} onChange={e => setForm({...form, code: e.target.value})} />
                </div>
                <div className="form-group">
                  <label className="form-label">Name <span className="req">*</span></label>
                  <input className="form-input" value={form.name||''} onChange={e => setForm({...form, name: e.target.value})} />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Description</label>
                <input className="form-input" value={form.description||''} onChange={e => setForm({...form, description: e.target.value})} />
              </div>
              <div className="form-row-3">
                <div className="form-group">
                  <label className="form-label">Unit Price</label>
                  <input className="form-input" type="number" step="0.01" value={form.unit_price||''} onChange={e => setForm({...form, unit_price: e.target.value})} />
                </div>
                <div className="form-group">
                  <label className="form-label">Unit</label>
                  <input className="form-input" value={form.unit||'pcs'} onChange={e => setForm({...form, unit: e.target.value})} />
                </div>
                <div className="form-group">
                  <label className="form-label">Stock Qty</label>
                  <input className="form-input" type="number" value={form.stock_qty||0} onChange={e => setForm({...form, stock_qty: e.target.value})} />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Low Stock Alert Threshold</label>
                <input className="form-input" type="number" value={form.low_stock_threshold||0} onChange={e => setForm({...form, low_stock_threshold: e.target.value})} />
                <div className="form-hint">Alert when stock falls at or below this number (0 = disabled)</div>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setModal(false)}>Cancel</button>
              <button className="btn btn-primary" onClick={save}>Save</button>
            </div>
          </div>
        </div>
      )}

      {/* Stock adjustment modal */}
      {adjModal && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setAdjModal(null)}>
          <div className="modal">
            <div className="modal-header">
              <span className="modal-title">Adjust Stock — {adjModal.name}</span>
              <button className="btn btn-ghost btn-sm" onClick={() => setAdjModal(null)}>✕</button>
            </div>
            <div className="modal-body">
              <p style={{marginBottom:12, color:'var(--gray-600)'}}>
                Current stock: <strong>{parseFloat(adjModal.stock_qty).toLocaleString()} {adjModal.unit}</strong>
              </p>
              <div className="form-group">
                <label className="form-label">Adjustment Quantity</label>
                <input
                  className="form-input"
                  type="number"
                  placeholder="e.g. +50 to add, -10 to remove"
                  value={adjQty}
                  onChange={e => setAdjQty(e.target.value)}
                />
                <div className="form-hint">Positive = add stock, Negative = remove stock</div>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setAdjModal(null)}>Cancel</button>
              <button className="btn btn-primary" onClick={doAdjust}>Apply</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
