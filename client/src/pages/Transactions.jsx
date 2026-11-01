import { useApp, useLoad } from '../context.jsx';
import { ActionButton, Badge, date, Empty, Loading, money } from '../components/Common.jsx';

export function OrderCard({ order }) {
  const { session, api, notify, refresh } = useApp();
  const farmerView = session.user.role === 'farmer';
  async function update(status) { const data = await api(`/orders/${order.id}/status`, 'PATCH', { status }); notify(data.message); refresh(); }
  return <article className="order-card"><div className="card-heading"><div><small>ORDER #{order.id} · {date(order.created_at)}</small><h2>{order.crop_name}</h2></div><Badge status={order.status} /></div>
    <div className="order-info"><div><small>{farmerView ? 'Buyer' : 'Farmer'}</small>{farmerView ? order.buyer_name : order.farmer_name}<br />{farmerView ? order.buyer_phone : order.farmer_phone}</div>
      <div><small>Quantity &amp; agreed price</small>{order.quantity_kg} kg × {money(order.unit_price_cents)}<br /><strong>{money(order.total_cents)}</strong></div>
      <div><small>Delivery address</small><span className="address">{order.delivery_address}</span><br />{order.delivery_district}</div></div>
    <div className="card-actions"><p>{order.status === 'Rejected' ? 'Reserved stock has been returned to the listing.' : order.delivery_status ? `Delivery: ${order.delivery_status}${order.transporter_name ? ` · ${order.transporter_name}` : ' · Awaiting a transporter'}` : 'Awaiting farmer confirmation.'}</p>
      {farmerView && order.status === 'Pending' && <div className="button-row"><ActionButton onAction={() => update('Accepted')}>Accept order</ActionButton><ActionButton className="btn btn-outline-danger btn-sm" confirm="Reject this order and return the reserved quantity to stock?" onAction={() => update('Rejected')}>Reject order</ActionButton></div>}</div>
  </article>;
}
export function OrdersPage() {
  const { session } = useApp();
  const result = useLoad(['/orders']);
  const farmer = session.user.role === 'farmer';
  return <Loading result={result}>{([{ orders }]) => <>
    <div className="page-heading"><div><span className="eyebrow">From order to delivery</span><h1>{farmer ? 'Orders received' : 'My orders'}</h1><p>{farmer ? 'Confirm buyer requests and make accepted orders available for transport.' : 'Track your direct orders with farmers.'}</p></div><a href="#market" className="btn btn-outline-primary">Marketplace</a></div>
    <div className="order-list">{orders.length ? orders.map(order => <OrderCard key={order.id} order={order} />) : <Empty title="No orders yet" message={farmer ? 'Orders will appear here when a buyer orders your produce.' : 'Find a crop in the marketplace to place your first order.'} />}</div>
  </>}</Loading>;
}
function JobCard({ job }) {
  const { api, notify, refresh, setJobTab } = useApp();
  async function update(status) {
    const data = status === 'Assigned' ? await api(`/deliveries/${job.id}/accept`, 'POST', {}) : await api(`/deliveries/${job.id}/status`, 'PATCH', { status });
    setJobTab(status === 'Delivered' ? 'Delivered' : 'Active'); notify(data.message); refresh();
  }
  return <article className="job-card"><div className="card-heading"><div><small>DELIVERY #{job.id} · ORDER #{job.order_id}</small><h2>{job.crop_name} · {job.quantity_kg} kg</h2></div><Badge status={job.status} /></div>
    <div className="job-route"><div><small>Pickup district</small><strong>{job.pickup_district}</strong></div><span className="route-arrow" aria-hidden="true">→</span><div><small>Delivery district</small><strong>{job.delivery_district}</strong></div></div>
    <div className="order-info"><div><small>Farmer</small>{job.farmer_name}<br />{job.farmer_phone}</div><div><small>Buyer</small>{job.buyer_name}<br />{job.buyer_phone}</div><div><small>Delivery address</small><span className="address">{job.delivery_address}</span></div></div>
    <div className="card-actions"><p>{job.status === 'Delivered' ? 'Delivery completed.' : 'Contact the farmer for the exact pickup address. Agree the transport fee directly.'}</p>
      {job.status === 'Available' && <ActionButton onAction={() => update('Assigned')}>Accept delivery</ActionButton>}
      {job.status === 'Assigned' && <ActionButton onAction={() => update('Picked up')}>Mark as picked up</ActionButton>}
      {job.status === 'Picked up' && <ActionButton onAction={() => update('Delivered')}>Mark as delivered</ActionButton>}</div>
  </article>;
}
export function DeliveriesPage() {
  const { jobTab, setJobTab } = useApp();
  const result = useLoad(['/deliveries']);
  return <Loading result={result}>{([{ jobs }]) => {
    const selected = jobs.filter(job => jobTab === 'Available' ? job.status === 'Available' : jobTab === 'Active' ? ['Assigned', 'Picked up'].includes(job.status) : job.status === 'Delivered');
    return <><div className="page-heading"><div><span className="eyebrow">Keep the harvest moving</span><h1>Delivery jobs</h1><p>Connect farms to buyers, one delivery at a time.</p></div></div>
      <div className="job-tabs" role="group" aria-label="Filter delivery jobs">{['Available', 'Active', 'Delivered'].map(tab => <button type="button" key={tab} onClick={() => setJobTab(tab)} className={jobTab === tab ? 'selected' : undefined} aria-pressed={jobTab === tab}>{tab === 'Active' ? 'My active jobs' : tab}</button>)}</div>
      <div className="job-list">{selected.length ? selected.map(job => <JobCard key={job.id} job={job} />) : <Empty title={`No ${jobTab.toLowerCase()} jobs`} message={jobTab === 'Available' ? 'Accepted farmer orders will appear here as delivery jobs.' : 'Your delivery jobs will appear here as you complete each step.'} link="#dashboard" label="Back to dashboard" />}</div>
    </>;
  }}</Loading>;
}
