import { useState } from 'react';
import { useApp, useLoad, useSubmit } from '../context.jsx';
import { date, money, DeleteCrop, Empty, Field, FormError, Loading, Options, Submit, Visual } from '../components/Common.jsx';

export function CropForm({ id }) {
  const result = useLoad(id ? [`/crops/${id}`] : []);
  return <Loading result={result}>{data => <CropEditor crop={data[0]?.crop} />}</Loading>;
}
function CropEditor({ crop }) {
  const { session, api, notify, navigate } = useApp();
  const { busy, error, submit } = useSubmit(async values => {
    values.quantity_kg = Number(values.quantity_kg);
    const data = await api(crop ? `/crops/${crop.id}` : '/crops', crop ? 'PUT' : 'POST', values);
    notify(data.message); navigate(`#crops/${crop?.id || data.id}`);
  });
  if (crop && crop.farmer_id !== session.user.id) return <Empty title="This listing belongs to another farmer" message="You can only edit your own listings." />;
  return <div className="form-shell"><a href="#dashboard" className="breadcrumb-link">← Back to dashboard</a>
    <div className="page-heading"><div><span className="eyebrow">Your harvest</span><h1>{crop ? 'Edit crop listing' : 'Add a crop listing'}</h1><p>Let buyers know what you have ready to sell.</p></div></div>
    <form className="panel" id="crop-form" onSubmit={submit}><FormError message={error} />
      <Field label="Crop name" id="crop-name"><input id="crop-name" className="form-control" name="name" required minLength="2" maxLength="70" defaultValue={crop?.name || ''} placeholder="e.g. Fresh Tomatoes" /></Field>
      <div className="field-row"><Field label="Category" id="crop-category"><select id="crop-category" className="form-select" name="category" required defaultValue={crop?.category || ''}><Options items={session.categories} first="Select a category" /></select></Field>
        <Field label="Pickup district" id="crop-district"><select id="crop-district" className="form-select" name="district" required defaultValue={crop?.district || session.user.district}><Options items={session.districts} /></select></Field></div>
      <div className="field-row"><Field label="Price per kg (Rs.)" id="crop-price"><input id="crop-price" className="form-control" name="price" type="number" min="0.01" max="1000000" step="0.01" required defaultValue={crop ? (crop.price_cents / 100).toFixed(2) : ''} placeholder="180.00" /></Field>
        <Field label="Available quantity (kg)" id="crop-quantity"><input id="crop-quantity" className="form-control" name="quantity_kg" type="number" min="0" max="1000000" step="1" required defaultValue={crop?.quantity_kg ?? ''} placeholder="100" /><div className="form-text">Whole kilograms. Excludes stock already reserved for orders.</div></Field></div>
      <Field label="Description" id="description"><textarea id="description" className="form-control" name="description" rows="4" required minLength="5" maxLength="1000" placeholder="Describe your produce and collection arrangements." defaultValue={crop?.description || ''} /></Field>
      <div className="button-row"><Submit busy={busy}>{crop ? 'Save changes' : 'Publish listing'}</Submit><a className="btn btn-light" href="#dashboard">Cancel</a></div>
    </form></div>;
}
function OrderForm({ crop }) {
  const { session, api, notify, navigate } = useApp();
  const [quantity, setQuantity] = useState('1');
  const { busy, error, submit } = useSubmit(async values => {
    const data = await api('/orders', 'POST', { ...values, crop_id: crop.id, quantity_kg: Number(values.quantity_kg) });
    notify(data.message); navigate('#orders');
  });
  return <><h2>Order from this farmer</h2><form id="order-form" onSubmit={submit}><FormError message={error} />
    <Field label="Quantity (kg)" id="order-quantity"><input className="form-control" id="order-quantity" name="quantity_kg" type="number" min="1" max={crop.quantity_kg} step="1" value={quantity} onChange={event => setQuantity(event.target.value)} required /></Field>
    <Field label="Delivery address" id="delivery-address"><textarea className="form-control" id="delivery-address" name="delivery_address" rows="2" minLength="8" maxLength="250" autoComplete="street-address" required /></Field>
    <Field label="Delivery district" id="delivery-district"><select className="form-select" id="delivery-district" name="delivery_district" required defaultValue={session.user.district}><Options items={session.districts} /></select></Field>
    <div className="order-total"><span>Produce total</span><strong id="order-total">{money(Math.max(0, Number(quantity) || 0) * crop.price_cents)}</strong></div>
    <Submit busy={busy} className="btn btn-primary w-100">Place order</Submit><p className="small-copy mt-3">The farmer confirms your order. Payment and any transport fee are agreed directly with the parties involved.</p>
  </form></>;
}
export function CropDetails({ id }) {
  const result = useLoad([`/crops/${id}`]);
  const { session } = useApp();
  const user = session.user;
  return <Loading result={result}>{([{ crop }]) => {
    let action;
    if (user?.id === crop.farmer_id) action = <div className="button-row"><a className="btn btn-primary" href={`#crops/${crop.id}/edit`}>Edit listing</a><DeleteCrop id={crop.id} label="Delete listing" className="btn btn-outline-danger" /></div>;
    else if (user?.role === 'buyer' && crop.quantity_kg > 0) action = <OrderForm crop={crop} />;
    else if (crop.quantity_kg === 0) action = <p className="small-copy">This crop is currently out of stock. Check back for the next harvest.</p>;
    else if (!user) action = <><a className="btn btn-primary w-100" href="#login">Log in to order</a><p className="small-copy mt-3">Use a buyer account to place an order.</p></>;
    else action = <p className="small-copy">Buyer accounts can place orders. You can browse this farmer’s other produce below.</p>;
    return <><a href="#market" className="breadcrumb-link">← Back to marketplace</a><div className="details-layout"><section><Visual crop={crop} detail />
      <div className="panel"><h2>About this harvest</h2><p className="detail-copy">{crop.description}</p></div></section>
      <section className="panel"><span className="eyebrow">{crop.category} · {crop.district}</span><div className="page-heading"><h1>{crop.name}</h1></div>
        <div className="detail-price">{money(crop.price_cents)} <small>/ kg</small></div><a href={`#farmers/${crop.farmer_id}`} className="farmer-link">Grown by {crop.farmer_name} ↗</a>
        <dl className="detail-facts"><div><dt>Available quantity</dt><dd>{crop.quantity_kg} kg</dd></div><div><dt>Pickup district</dt><dd>{crop.district}</dd></div><div><dt>Farmer contact</dt><dd>{crop.farmer_phone}</dd></div><div><dt>Listed on</dt><dd>{date(crop.created_at)}</dd></div></dl>{action}</section>
    </div></>;
  }}</Loading>;
}
