import { useApp, useLoad } from '../context.jsx';
import { CropCard, Empty, Loading, Options } from '../components/Common.jsx';

export function Marketplace({ query }) {
  const { session, navigate } = useApp();
  const params = new URLSearchParams(query);
  const allowed = new URLSearchParams();
  ['search', 'district', 'category', 'sort'].forEach(key => { if (params.get(key)) allowed.set(key, params.get(key)); });
  const result = useLoad([`/crops?${allowed}`]);
  const user = session.user;
  function search(event) {
    event.preventDefault();
    const query = new URLSearchParams();
    for (const [key, value] of new FormData(event.currentTarget)) if (value) query.set(key, value);
    navigate(`#market?${query}`);
  }
  return <Loading result={result}>{([{ crops }]) => <>
    <section className="hero" aria-labelledby="hero-title"><div><span className="eyebrow">Grown locally. Connected directly.</span>
      <h1 id="hero-title">Fresh harvests.<br /><span>Direct connections.</span></h1><p>Find farm produce, connect with the people who grow it, and arrange transport to your doorstep.</p>
      <div className="hero-actions"><a className="btn btn-primary" href={user?.role === 'farmer' ? '#crops/new' : user ? '#dashboard' : '#register'}>{user?.role === 'farmer' ? 'List your harvest' : user ? 'Open dashboard' : 'Join the community'} <span aria-hidden="true">↗</span></a><small>Connecting Sri Lanka's farming community.</small></div></div>
      <aside className="hero-note"><span className="eyebrow">A simpler way to trade</span><h2>Good produce.<br />Better connections.</h2>
        <div className="connection-step"><b>01</b><span>Farmers list their harvest<small>Set a price. Share what's ready.</small></span></div>
        <div className="connection-step"><b>02</b><span>Buyers order directly<small>Choose produce from a farmer.</small></span></div>
        <div className="connection-step"><b>03</b><span>Transporters take it further<small>Accept a job. Complete the delivery.</small></span></div></aside></section>
    <section aria-labelledby="market-heading"><div className="section-heading"><div><h2 id="market-heading">Explore the harvest</h2><p>Fresh produce from farms across Sri Lanka.</p></div><span className="record-count">{crops.length} listing{crops.length === 1 ? '' : 's'}</span></div>
      <form id="filter-form" className="filter-bar" key={query} onSubmit={search}>
        <div className="search-field"><label htmlFor="search">Find your produce</label><input className="form-control" id="search" name="search" maxLength="100" placeholder="Search crops or farmers…" defaultValue={params.get('search') || ''} /></div>
        <div><label htmlFor="district">District</label><select className="form-select" id="district" name="district" defaultValue={params.get('district') || ''}><Options items={session.districts} first="All districts" /></select></div>
        <div><label htmlFor="category">Category</label><select className="form-select" id="category" name="category" defaultValue={params.get('category') || ''}><Options items={session.categories} first="All categories" /></select></div>
        <div><label htmlFor="sort">Sort by</label><select className="form-select" id="sort" name="sort" defaultValue={params.get('sort') || 'newest'}>{[['newest', 'Newest first'], ['price_asc', 'Price: low to high'], ['price_desc', 'Price: high to low'], ['name', 'Name: A to Z']].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
        <button className="btn btn-primary" type="submit">Search</button><a href="#market" className="clear-link">Clear</a></form>
      <div className="crop-grid">{crops.length ? crops.map(crop => <CropCard key={crop.id} crop={crop} />) : <Empty title="No matching crops" message="Try another crop name, district or category." label="Clear filters" />}</div></section>
  </>}</Loading>;
}
export function FarmerPage({ id }) {
  const result = useLoad([`/auth/farmers/${id}`, `/crops?farmer=${id}`]);
  return <Loading result={result}>{([{ farmer }, { crops }]) => <>
    <a href="#market" className="breadcrumb-link">← Back to marketplace</a><section className="panel farmer-profile"><div className="avatar" aria-hidden="true">{farmer.name[0]}</div>
      <div><span className="eyebrow mb-1">Meet the farmer</span><h1>{farmer.name}</h1><p>{farmer.district} district · {farmer.phone}</p></div></section>
    <div className="section-heading"><div><h2>Order directly from this farmer</h2><p>Choose a crop below to see details and place your order.</p></div><span className="record-count">{crops.length} listings</span></div>
    <div className="crop-grid">{crops.length ? crops.map(crop => <CropCard key={crop.id} crop={crop} />) : <Empty title="No crops listed yet" message="This farmer has not published any crops." />}</div>
  </>}</Loading>;
}
