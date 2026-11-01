import { useApp, useLoad } from '../context.jsx';
import { Empty, Loading, OwnCropsTable, Stats } from '../components/Common.jsx';
import { OrderCard } from './Transactions.jsx';

export function Dashboard() {
  const { session } = useApp();
  const user = session.user;
  const paths = user.role === 'farmer' ? ['/crops?mine=true', '/orders'] : user.role === 'buyer' ? ['/orders'] : ['/deliveries'];
  const result = useLoad(paths);
  return <Loading result={result}>{data => {
    let content;
    if (user.role === 'farmer') {
      const [{ crops }, { orders }] = data;
      content = <><Stats items={[
        ['My crop listings', crops.length], ['Available stock', `${crops.reduce((sum, crop) => sum + crop.quantity_kg, 0)} kg`],
        ['Pending orders', orders.filter(order => order.status === 'Pending').length], ['Delivered orders', orders.filter(order => order.status === 'Delivered').length]
      ]} /><div className="section-heading"><div><h2>Your crop listings</h2><p>Keep prices and available quantities up to date.</p></div><a href="#crops/new" className="btn btn-primary">+ Add crop</a></div><OwnCropsTable crops={crops} /></>;
    } else if (user.role === 'buyer') {
      const [{ orders }] = data;
      content = <><Stats items={[
        ['Total orders', orders.length], ['Awaiting farmer', orders.filter(order => order.status === 'Pending').length],
        ['In progress', orders.filter(order => order.status === 'Accepted').length], ['Delivered', orders.filter(order => order.status === 'Delivered').length]
      ]} /><div className="section-heading"><div><h2>Recent orders</h2><p>Follow your orders from the farm to your door.</p></div><a href="#market" className="btn btn-primary">Browse produce</a></div>
        <div className="order-list">{orders.length ? orders.slice(0, 3).map(order => <OrderCard key={order.id} order={order} />) : <Empty title="Ready for your first order?" message="Browse the marketplace and order directly from a farmer." />}</div></>;
    } else {
      const [{ jobs }] = data;
      content = <><Stats items={[
        ['Available jobs', jobs.filter(job => job.status === 'Available').length], ['My active jobs', jobs.filter(job => ['Assigned', 'Picked up'].includes(job.status)).length],
        ['Picked up', jobs.filter(job => job.status === 'Picked up').length], ['Delivered', jobs.filter(job => job.status === 'Delivered').length]
      ]} /><div className="panel"><span className="eyebrow">Keep the harvest moving</span><h2>Your next delivery is a connection away.</h2><p className="muted">Find available jobs, check the pickup and delivery districts, and update each delivery as you go.</p><a href="#deliveries" className="btn btn-primary mt-3">Open delivery jobs</a></div></>;
    }
    return <><div className="page-heading"><div><span className="eyebrow">Your {user.role} dashboard</span><h1>Hello, {user.name}.</h1><p>Here's what's happening with your {user.role === 'farmer' ? 'harvest' : user.role === 'buyer' ? 'orders' : 'deliveries'}.</p></div><a href="#profile" className="btn btn-outline-primary">Edit profile</a></div>{content}</>;
  }}</Loading>;
}
