import { useMemo, useRef, useState } from 'react';
import { Download, FileUp, Filter, MapPin, PackagePlus, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { api, jsonBody, type Order } from '../lib/api';
import { useCancelOrder, useImportOrders, useOrders, useSaveOrder, useUpdateOrder } from '../lib/queries';
import { ErrorNotice, Field, Loading, Modal, StatusBadge, Toast } from '../components/Ui';

const initial = {
  reference: '', customer_name: '', customer_phone: '', customer_email: '', address: '', lat: '', lon: '',
  demand: '1', service_minutes: '10', window_start: '', window_end: '', status: 'pending', notes: '',
};
type FormValue = typeof initial;

export function OrdersPage() {
  const query = useOrders();
  const create = useSaveOrder();
  const update = useUpdateOrder();
  const cancel = useCancelOrder();
  const upload = useImportOrders();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Order | null>(null);
  const [form, setForm] = useState<FormValue>(initial);
  const [toast, setToast] = useState('');
  const [formError, setFormError] = useState('');
  const [importSummary, setImportSummary] = useState('');
  const [geocoding, setGeocoding] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const orders = query.data ?? [];
  const filtered = useMemo(() => orders.filter(order =>
    `${order.reference} ${order.customer_name} ${order.address?.line1 ?? ''}`.toLowerCase().includes(search.toLowerCase()) &&
    (status === 'all' || order.status === status)), [orders, search, status]);

  function open(order?: Order) {
    setEditing(order ?? null);
    setForm(order ? {
      reference: order.reference,
      customer_name: order.customer_name,
      customer_phone: order.customer_phone ?? '',
      customer_email: order.customer_email ?? '',
      address: order.address?.line1 ?? '',
      lat: String(order.lat ?? order.address?.lat ?? ''),
      lon: String(order.lon ?? order.address?.lng ?? ''),
      demand: String(order.demand ?? 1),
      service_minutes: String(order.service_minutes ?? 10),
      window_start: order.time_window_start?.slice(0, 16) ?? '',
      window_end: order.time_window_end?.slice(0, 16) ?? '',
      status: order.status,
      notes: order.notes ?? '',
    } : { ...initial });
    setFormError('');
    setModal(true);
  }

  async function locateAddress() {
    if (!form.address.trim()) {
      setFormError('Enter a delivery address before looking up coordinates.');
      return;
    }
    setGeocoding(true);
    setFormError('');
    try {
      const result = await api<{ lat: number; lon: number; display_name: string }>('/geocode', {
        method: 'POST', body: jsonBody({ address: form.address.trim() }),
      });
      setForm(current => ({ ...current, lat: String(result.lat), lon: String(result.lon) }));
      setToast('Address coordinates found');
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Unable to find address coordinates');
    } finally {
      setGeocoding(false);
    }
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setFormError('');
    const lat = Number(form.lat), lon = Number(form.lon), demand = Number(form.demand), service = Number(form.service_minutes);
    if (form.lat.trim() === '' || form.lon.trim() === '' || !Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
      setFormError('Enter a valid address location or use Find coordinates.');
      return;
    }
    if (!Number.isInteger(demand) || demand < 1 || !Number.isInteger(service) || service < 0) {
      setFormError('Demand must be at least 1 and service minutes must be 0 or more.');
      return;
    }
    if (form.window_start && form.window_end && new Date(form.window_start) >= new Date(form.window_end)) {
      setFormError('Delivery window start must be before its end.');
      return;
    }
    const payload = {
      reference: form.reference.trim(), customer_name: form.customer_name.trim(),
      customer_phone: form.customer_phone || undefined, customer_email: form.customer_email || undefined,
      address: form.address.trim(), lat, lon, demand, service_minutes: service,
      window_start: form.window_start ? new Date(form.window_start).toISOString() : null,
      window_end: form.window_end ? new Date(form.window_end).toISOString() : null,
      notes: form.notes || undefined, ...(editing ? { status: form.status } : {}),
    };
    try {
      if (editing) await update.mutateAsync({ id: editing.id, data: payload });
      else await create.mutateAsync({ data: payload });
      setModal(false);
      setToast(editing ? 'Order updated' : 'Order created');
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Unable to save order');
    }
  }

  async function cancelOrder(order: Order) {
    if (!window.confirm(`Cancel order ${order.reference}? This cannot be undone.`)) return;
    try {
      await cancel.mutateAsync({ id: order.id });
      setToast(`Order ${order.reference} cancelled`);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Unable to cancel order');
    }
  }

  async function importFile(file?: File) {
    if (!file) return;
    setImportSummary('');
    try {
      const result = await upload.mutateAsync(file) as { created_count?: number; errors?: { line: number; error: string }[] };
      const failures = result.errors?.length ?? 0;
      setImportSummary(`Imported ${result.created_count ?? 0} orders${failures ? `; ${failures} row${failures === 1 ? '' : 's'} need correction` : ''}.`);
      setToast('CSV import processed');
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Unable to import CSV');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  function exportCsv() {
    const rows = [
      ['reference', 'customer_name', 'address', 'lat', 'lon', 'customer_phone', 'customer_email', 'demand', 'service_minutes', 'window_start', 'window_end', 'notes'],
      ...filtered.map(order => [order.reference, order.customer_name, order.address?.line1 ?? '', order.lat ?? order.address?.lat ?? '', order.lon ?? order.address?.lng ?? '', order.customer_phone ?? '', order.customer_email ?? '', order.demand ?? 1, order.service_minutes ?? 10, order.time_window_start ?? '', order.time_window_end ?? '', order.notes ?? '']),
    ];
    const csv = rows.map(row => row.map(value => `"${String(value).replaceAll('"', '""')}"`).join(',')).join('\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    link.download = 'routely-orders.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  }

  const change = (key: keyof FormValue, value: string) => setForm(current => ({ ...current, [key]: value }));

  return <div className="page-stack">
    <div className="page-heading"><div><div className="eyebrow">FULFILMENT</div><h2>Order management</h2><p>Keep every shipment moving from intake to doorstep.</p></div>
      <div className="heading-actions"><button className="button secondary" onClick={exportCsv}><Download size={16}/> Export</button><button className="button secondary" onClick={() => fileRef.current?.click()} disabled={upload.isPending}><FileUp size={16}/> Import CSV</button><input type="file" accept=".csv,text/csv" ref={fileRef} hidden onChange={event => void importFile(event.target.files?.[0])}/><button className="button primary" onClick={() => open()}><Plus size={16}/> Create order</button></div>
    </div>
    {importSummary && <div role="status" className="success-inline">{importSummary}</div>}
    {formError && <ErrorNotice message={formError} onDismiss={() => setFormError('')}/>}
    <div className="metric-row"><div className="metric-chip"><PackagePlus size={16}/><strong>{orders.length}</strong><span>Total orders</span></div><div className="metric-chip"><span className="metric-dot orange"/><strong>{orders.filter(order => ['pending', 'assigned'].includes(order.status)).length}</strong><span>Needs dispatch</span></div><div className="metric-chip"><span className="metric-dot green"/><strong>{orders.filter(order => order.status === 'delivered').length}</strong><span>Delivered</span></div></div>
    <section className="panel table-panel"><div className="table-tools"><label className="search-box"><Search size={16}/><input placeholder="Search orders, customers, addresses…" value={search} onChange={event => setSearch(event.target.value)} aria-label="Search orders"/><kbd>/</kbd></label><label className="select-filter"><Filter size={15}/><select value={status} onChange={event => setStatus(event.target.value)} aria-label="Filter orders by status"><option value="all">All statuses</option>{['pending', 'assigned', 'in_progress', 'delivered', 'failed', 'cancelled'].map(value => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}</select></label><span className="table-count">{filtered.length} orders</span></div>
      {query.isLoading ? <Loading label="Loading orders"/> : query.isError ? <ErrorNotice message={query.error.message} onRetry={() => void query.refetch()}/> : filtered.length === 0 ? <div className="empty-state"><div className="empty-icon"><PackagePlus size={19}/></div><h3>{orders.length ? 'No matching orders' : 'No orders yet'}</h3><p>{orders.length ? 'Try a different search or status filter.' : 'Create an order to begin dispatching.'}</p>{!orders.length && <button className="button primary" onClick={() => open()}><Plus size={15}/> Create first order</button>}</div> : <div className="table-wrap"><table><thead><tr><th>Order</th><th>Customer</th><th>Destination</th><th>Delivery window</th><th>Status</th><th aria-label="Actions"/></tr></thead><tbody>{filtered.map(order => <tr key={order.id}><td><strong>{order.reference}</strong></td><td><div>{order.customer_name}</div><small>{order.customer_phone}</small></td><td><div>{order.address?.line1 || '—'}</div><small>{order.lat != null && order.lon != null ? `${order.lat}, ${order.lon}` : 'Coordinates unavailable'}</small></td><td>{order.time_window_start ? new Date(order.time_window_start).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'}</td><td><StatusBadge status={order.status}/></td><td><div className="row-actions"><button className="icon-btn" aria-label={`Edit ${order.reference}`} title="Edit order" onClick={() => open(order)}><Pencil size={15}/></button><button className="icon-btn danger-hover" aria-label={`Cancel ${order.reference}`} title="Cancel order" onClick={() => void cancelOrder(order)} disabled={['cancelled', 'delivered'].includes(order.status) || cancel.isPending}><Trash2 size={15}/></button></div></td></tr>)}</tbody></table></div>}
    </section>
    <Modal open={modal} onClose={() => setModal(false)} title={editing ? 'Edit order' : 'Create an order'} wide>
      <form onSubmit={event => void save(event)}><div className="form-grid">
        <Field label="Order reference"><input required value={form.reference} onChange={event => change('reference', event.target.value)}/></Field>
        <Field label="Customer name"><input required value={form.customer_name} onChange={event => change('customer_name', event.target.value)}/></Field>
        <Field label="Phone"><input type="tel" value={form.customer_phone} onChange={event => change('customer_phone', event.target.value)}/></Field>
        <Field label="Email"><input type="email" value={form.customer_email} onChange={event => change('customer_email', event.target.value)}/></Field>
        <Field label="Street address"><div className="address-geocode-row"><input required value={form.address} onChange={event => change('address', event.target.value)}/><button type="button" className="button secondary mini" disabled={geocoding || !form.address.trim()} onClick={() => void locateAddress()}><MapPin size={14}/>{geocoding ? 'Finding…' : 'Find coordinates'}</button></div></Field>
        <Field label="Latitude"><input type="number" required min={-90} max={90} step="any" value={form.lat} onChange={event => change('lat', event.target.value)}/></Field>
        <Field label="Longitude"><input type="number" required min={-180} max={180} step="any" value={form.lon} onChange={event => change('lon', event.target.value)}/></Field>
        <Field label="Demand (units)"><input type="number" required min={1} value={form.demand} onChange={event => change('demand', event.target.value)}/></Field>
        <Field label="Service time (minutes)"><input type="number" required min={0} value={form.service_minutes} onChange={event => change('service_minutes', event.target.value)}/></Field>
        <Field label="Delivery window start"><input type="datetime-local" value={form.window_start} onChange={event => change('window_start', event.target.value)}/></Field>
        <Field label="Delivery window end"><input type="datetime-local" value={form.window_end} onChange={event => change('window_end', event.target.value)}/></Field>
        {editing && <Field label="Status"><select value={form.status} onChange={event => change('status', event.target.value)}>{['pending', 'assigned', 'delivered', 'failed', 'cancelled'].map(value => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}</select></Field>}
        <Field label="Delivery notes"><textarea className="span-2" value={form.notes} onChange={event => change('notes', event.target.value)} rows={2}/></Field>
      </div><p className="muted">Use Find coordinates to look up the address, or enter verified latitude and longitude.</p>{formError && <ErrorNotice message={formError}/>}<div className="modal-actions"><button type="button" className="button secondary" onClick={() => setModal(false)}>Close</button><button className="button primary" disabled={create.isPending || update.isPending}>{create.isPending || update.isPending ? 'Saving…' : editing ? 'Save changes' : 'Create order'}</button></div></form>
    </Modal>
    {toast && <Toast message={toast} onClose={() => setToast('')}/>}
  </div>;
}
