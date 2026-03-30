import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
});

// Clients
export const getClients    = ()        => api.get('/clients');
export const getClient     = (id)      => api.get(`/clients/${id}`);
export const createClient  = (data)    => api.post('/clients', data);
export const updateClient  = (id,data) => api.put(`/clients/${id}`, data);
export const deleteClient  = (id)      => api.delete(`/clients/${id}`);

// Products
export const getProducts   = ()          => api.get('/products');
export const getProduct    = (id)        => api.get(`/products/${id}`);
export const createProduct = (data)      => api.post('/products', data);
export const updateProduct = (id,data)   => api.put(`/products/${id}`, data);
export const deleteProduct = (id)        => api.delete(`/products/${id}`);
export const adjustStock   = (id,adj)    => api.patch(`/products/${id}/stock`, { adjustment: adj });

// Invoices
export const getInvoices   = (params)    => api.get('/invoices', { params });
export const getInvoice    = (id)        => api.get(`/invoices/${id}`);
export const createInvoice = (data)      => api.post('/invoices', data);
export const updateInvoice = (id,data)   => api.put(`/invoices/${id}`, data);
export const updateInvoiceStatus = (id,status) => api.patch(`/invoices/${id}/status`, { status });
export const deleteInvoice = (id)        => api.delete(`/invoices/${id}`);
export const downloadInvoicePdf = (id)   =>
  api.get(`/invoices/${id}/pdf`, { responseType: 'blob' });

// Delivery Notes
export const getDeliveryNotes  = ()        => api.get('/delivery-notes');
export const getDeliveryNote   = (id)      => api.get(`/delivery-notes/${id}`);
export const createDeliveryNote= (data)    => api.post('/delivery-notes', data);
export const updateDeliveryNote= (id,data) => api.put(`/delivery-notes/${id}`, data);
export const updateDNStatus    = (id,status) => api.patch(`/delivery-notes/${id}/status`, { status });
export const reduceDNStock     = (id)      => api.patch(`/delivery-notes/${id}/reduce-stock`);
export const deleteDeliveryNote= (id)      => api.delete(`/delivery-notes/${id}`);

// Reports
export const getSummary = () => api.get('/reports/summary');

export default api;
