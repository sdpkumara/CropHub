import { useState } from 'react';
import { useApp } from '../context.jsx';
import { cropIcon } from '../crop-icons.js';

export const money = cents => `Rs. ${(cents / 100).toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const date = value => new Date(`${value.replace(' ', 'T')}Z`).toLocaleDateString('en-LK', { day: 'numeric', month: 'short', year: 'numeric' });
export function Options({ items, first = 'Select a district' }) {
  return <><option value="">{first}</option>{items.map(item => <option key={item} value={item}>{item}</option>)}</>;
}
export function Field({ label, id, children }) { return <div className="field"><label htmlFor={id} className="form-label">{label}</label>{children}</div>; }
export function FormError({ message }) { return message ? <div className="form-error" role="alert">{message}</div> : null; }
export function Submit({ busy, children, className = 'btn btn-primary' }) { return <button className={className} type="submit" disabled={busy}>{busy ? 'Please wait…' : children}</button>; }
export function Badge({ status }) { return <span className={`badge-status status-${status.toLowerCase().replaceAll(' ', '-')}`}>{status}</span>; }
export function Empty({ title, message, link = '#market', label = 'Browse produce' }) {
  return <div className="empty-state"><h2>{title}</h2><p>{message}</p><a className="btn btn-outline-primary" href={link}>{label}</a></div>;
}
export function Loading({ result, children }) {
  if (result.error) return <Empty title="We could not open this page" message={result.error} />;
  if (!result.data) return <p className="loading">Loading…</p>;
  return children(result.data);
}
export function Visual({ crop, detail = false }) {
  const category = ['Vegetables', 'Fruits', 'Grains', 'Pulses', 'Other'].includes(crop.category) ? crop.category.toLowerCase() : 'other';
  return <div className={`crop-visual category-background category-${category} ${detail ? 'detail-visual' : ''}`}>
    <span className="category-tag">{crop.category}</span>
    <img className="produce-icon" src={cropIcon(crop)} alt={`${crop.name} illustration`} width="256" height="256" loading="lazy" decoding="async" />
  </div>;
}
export function CropCard({ crop }) {
  return <article className="crop-card"><Visual crop={crop} /><div className="crop-body">
    <div className="crop-location">{crop.district} district</div><h3><a href={`#crops/${crop.id}`}>{crop.name}</a></h3>
    <a className="farmer-link" href={`#farmers/${crop.farmer_id}`}>By {crop.farmer_name}</a>
    <div className="crop-meta"><span className="crop-price">{money(crop.price_cents)} <small>/ kg</small></span>
      <span className={`stock ${crop.quantity_kg ? '' : 'empty-stock'}`}>{crop.quantity_kg ? `${crop.quantity_kg} kg available` : 'Out of stock'}</span></div>
    <a className="btn btn-outline-primary" href={`#crops/${crop.id}`}>View produce <span aria-hidden="true">↗</span></a>
  </div></article>;
}
export function Stats({ items }) {
  return <div className="stats-grid">{items.map(([label, value], index) => <div className={`stat ${index === 0 ? 'stat-featured' : ''}`} key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>;
}
export function ActionButton({ children, onAction, confirm, className = 'btn btn-primary btn-sm' }) {
  const [busy, setBusy] = useState(false);
  const { notify } = useApp();
  async function click() {
    if (busy || (confirm && !window.confirm(confirm))) return;
    setBusy(true);
    try { await onAction(); } catch (error) { notify(error.message, true); }
    finally { setBusy(false); }
  }
  return <button type="button" className={className} disabled={busy} onClick={click}>{children}</button>;
}
export function DeleteCrop({ id, label = 'Delete', className = 'btn btn-outline-danger btn-sm' }) {
  const { api, notify, navigate } = useApp();
  return <ActionButton className={className} confirm="Delete this crop listing? This cannot be undone. Listings with order history are protected."
    onAction={async () => { const data = await api(`/crops/${id}`, 'DELETE', {}); notify(data.message); navigate('#dashboard'); }}>{label}</ActionButton>;
}
export function OwnCropsTable({ crops }) {
  if (!crops.length) return <Empty title="Your first harvest starts here" message="Add a crop listing so buyers can find your produce." link="#crops/new" label="Add a crop" />;
  return <div className="table-wrap"><table className="data-table"><thead><tr>{['Crop', 'Price / kg', 'Available', 'District', 'Manage'].map(label => <th key={label}>{label}</th>)}</tr></thead>
    <tbody>{crops.map(crop => <tr key={crop.id}><td><a className="crop-name" href={`#crops/${crop.id}`}>{crop.name}</a><br /><span className="small-copy">{crop.category}</span></td>
      <td>{money(crop.price_cents)}</td><td>{crop.quantity_kg} kg</td><td>{crop.district}</td><td><div className="button-row"><a className="btn btn-light btn-sm" href={`#crops/${crop.id}/edit`}>Edit</a><DeleteCrop id={crop.id} /></div></td></tr>)}</tbody></table></div>;
}
