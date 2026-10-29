const app = document.getElementById('app');
const nav = document.getElementById('nav-links');
const notice = document.getElementById('notice');
let session = { user: null, csrfToken: '', districts: [], categories: [] };
let currentRender = 0;
let jobTab = 'Available';

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[character]));
}

function money(cents) {
  return `Rs. ${(cents / 100).toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function date(value) {
  return new Date(`${value.replace(' ', 'T')}Z`).toLocaleDateString('en-LK', {
    day: 'numeric', month: 'short', year: 'numeric'
  });
}

async function api(url, method = 'GET', body) {
  const options = { method, headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin' };
  if (method !== 'GET') options.headers['X-CSRF-Token'] = session.csrfToken;
  if (body !== undefined) options.body = JSON.stringify(body);
  const response = await fetch(`/api${url}`, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || 'The request could not be completed.');
  return data;
}

function notify(message, error = false) {
  notice.textContent = message;
  notice.classList.toggle('error', error);
  notice.hidden = false;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function go(hash) {
  if (location.hash === hash) render();
  else location.hash = hash;
}

function options(items, selected = '', firstLabel = 'Select a district') {
  return `<option value="">${escapeHtml(firstLabel)}</option>${items.map(item =>
    `<option value="${escapeHtml(item)}" ${item === selected ? 'selected' : ''}>${escapeHtml(item)}</option>`).join('')}`;
}

function statusBadge(status) {
  return `<span class="badge-status status-${escapeHtml(status.toLowerCase().replaceAll(' ', '-'))}">${escapeHtml(status)}</span>`;
}

function empty(title, message, link = '#market', label = 'Browse produce') {
  return `<div class="empty-state"><div class="empty-icon" aria-hidden="true">🌱</div>
    <h2>${escapeHtml(title)}</h2><p>${escapeHtml(message)}</p>
    <a class="btn btn-outline-primary" href="${link}">${escapeHtml(label)}</a></div>`;
}

const cropIcons = {
  "Vegetables": [
    ["tomato", ["tomato", "tomatoes"]],
    ["carrot", ["carrot", "carrots"]],
    ["beetroot", ["beetroot", "beet", "beets"]],
    ["beans", ["beans", "bean", "green beans", "french beans"]],
    ["brinjal", ["brinjal", "eggplant", "aubergine"]],
    ["cabbage", ["cabbage"]],
    ["potato", ["potato", "potatoes"]],
    ["pumpkin", ["pumpkin"]],
    ["cucumber", ["cucumber"]],
    ["okra", ["okra", "ladies finger", "lady finger", "lady's finger", "bandakka"]],
    ["bitter-gourd", ["bitter gourd", "bitter melon", "karawila"]],
    ["leeks", ["leek", "leeks"]],
    ["radish", ["radish", "raddish", "daikon"]],
    ["green-chilli", ["green chilli", "green chili", "chilli", "chili", "chillies", "chilies"]],
    ["onion", ["onion", "onions", "shallot"]],
    ["luffa", ["luffa", "ridge gourd", "ridged gourd", "wetakolu"]]
  ],
  "Fruits": [
    ["banana", ["banana", "bananas"]],
    ["mango", ["mango", "mangoes"]],
    ["papaya", ["papaya", "papaw", "pawpaw"]],
    ["pineapple", ["pineapple", "pine apple"]],
    ["watermelon", ["watermelon", "water melon"]],
    ["avocado", ["avocado", "avacado"]],
    ["guava", ["guava"]],
    ["rambutan", ["rambutan"]],
    ["passion-fruit", ["passion fruit", "passionfruit"]],
    ["jackfruit", ["jackfruit", "jack fruit", "jak fruit"]]
  ],
  "Grains": [
    ["rice", ["rice", "paddy"]],
    ["corn", ["sweet corn", "corn", "maize"]],
    ["kurakkan", ["kurakkan", "finger millet", "ragi"]]
  ],
  "Pulses": [
    ["green-gram", ["green gram", "mung bean", "mung beans", "mung", "moong"]],
    ["cowpea", ["cowpea", "cow pea", "black eyed pea", "black-eyed pea"]],
    ["black-gram", ["black gram", "urad", "ulundu"]]
  ],
  "Other": [
    ["coconut", ["coconut", "coconuts"]]
  ]
};

function cropIcon(crop) {
  const categories = ['Vegetables', 'Fruits', 'Grains', 'Pulses', 'Other'];
  const category = categories.includes(crop.category) ? crop.category : 'Other';
  const normalize = value => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const name = ' ' + normalize(crop.name) + ' ';
  const match = (cropIcons[category] || []).find(([, aliases]) =>
    aliases.some(alias => name.includes(' ' + normalize(alias) + ' ')));
  const filename = match ? match[0] : category.toLowerCase() + '-default';
  return '/images/crops/' + filename + '.png';
}

function visual(crop, detail = false) {
  const categories = ['Vegetables', 'Fruits', 'Grains', 'Pulses', 'Other'];
  const category = categories.includes(crop.category) ? crop.category.toLowerCase() : 'other';
  return `<div class="crop-visual category-background category-${category} ${detail ? 'detail-visual' : ''}">
    <span class="category-tag">${escapeHtml(crop.category)}</span>
    <img class="produce-icon" src="${cropIcon(crop)}" alt="${escapeHtml(crop.name)} illustration" width="256" height="256" loading="lazy" decoding="async">
  </div>`;
}


function cropCard(crop) {
  return `<article class="crop-card">${visual(crop)}<div class="crop-body">
    <div class="crop-location">${escapeHtml(crop.district)} district</div>
    <h3><a href="#crops/${crop.id}">${escapeHtml(crop.name)}</a></h3>
    <a class="farmer-link" href="#farmers/${crop.farmer_id}">By ${escapeHtml(crop.farmer_name)}</a>
    <div class="crop-meta"><span class="crop-price">${money(crop.price_cents)} <small>/ kg</small></span>
    <span class="stock ${crop.quantity_kg ? '' : 'empty-stock'}">${crop.quantity_kg ? `${crop.quantity_kg} kg available` : 'Out of stock'}</span></div>
    <a class="btn btn-outline-primary" href="#crops/${crop.id}">View produce <span aria-hidden="true">↗</span></a>
    </div></article>`;
}

function renderNav() {
  const user = session.user;
  const page = location.hash.slice(1).split('?')[0] || 'market';
  const link = (route, label) => `<a href="#${route}" ${page === route ? 'class="active" aria-current="page"' : ''}>${label}</a>`;
  nav.innerHTML = `${link('market', 'Marketplace')}${user ? `${link('dashboard', 'Dashboard')}
    ${user.role === 'transporter' ? link('deliveries', 'Delivery jobs') : link('orders', 'Orders')}
    <div class="nav-account"><a href="#profile">${escapeHtml(user.name)}<small>${user.role}</small></a>
    <button type="button" class="text-button" data-action="logout">Log out</button></div>`
    : `${link('login', 'Log in')}<a class="nav-signup" href="#register">Join CropHub</a>`}`;
  nav.classList.remove('show');
  document.querySelector('[data-toggle-menu]').setAttribute('aria-expanded', 'false');
}

async function marketplace(params) {
  const allowed = ['search', 'district', 'category', 'sort'];
  const query = new URLSearchParams();
  allowed.forEach(key => { if (params.get(key)) query.set(key, params.get(key)); });
  const { crops } = await api(`/crops?${query}`);
  return `<section class="hero" aria-labelledby="hero-title"><div>
    <span class="eyebrow">Grown locally. Connected directly.</span>
    <h1 id="hero-title">Fresh harvests.<br><span>Direct connections.</span></h1>
    <p>Find farm produce, connect with the people who grow it, and arrange transport to your doorstep.</p>
    <div class="hero-actions"><a class="btn btn-primary" href="${session.user?.role === 'farmer' ? '#crops/new' : session.user ? '#dashboard' : '#register'}">${session.user?.role === 'farmer' ? 'List your harvest' : session.user ? 'Open dashboard' : 'Join the community'} <span aria-hidden="true">↗</span></a>
    <small>Connecting Sri Lanka's farming community.</small></div></div>
    <aside class="hero-note"><span class="eyebrow">A simpler way to trade</span><h2>Good produce.<br>Better connections.</h2>
    <div class="connection-step"><b>01</b><span>Farmers list their harvest<small>Set a price. Share what's ready.</small></span></div>
    <div class="connection-step"><b>02</b><span>Buyers order directly<small>Choose produce from a farmer.</small></span></div>
    <div class="connection-step"><b>03</b><span>Transporters take it further<small>Accept a job. Complete the delivery.</small></span></div></aside></section>
    <section aria-labelledby="market-heading"><div class="section-heading"><div><h2 id="market-heading">Explore the harvest</h2><p>Fresh produce from farms across Sri Lanka.</p></div>
    <span class="record-count">${crops.length} listing${crops.length === 1 ? '' : 's'}</span></div>
    <form id="filter-form" class="filter-bar">
    <div class="search-field"><label for="search">Find your produce</label><input class="form-control" id="search" name="search" maxlength="100" placeholder="Search crops or farmers…" value="${escapeHtml(params.get('search') || '')}"></div>
    <div><label for="district">District</label><select class="form-select" id="district" name="district">${options(session.districts, params.get('district'), 'All districts')}</select></div>
    <div><label for="category">Category</label><select class="form-select" id="category" name="category">${options(session.categories, params.get('category'), 'All categories')}</select></div>
    <div><label for="sort">Sort by</label><select class="form-select" id="sort" name="sort">
    ${[['newest', 'Newest first'], ['price_asc', 'Price: low to high'], ['price_desc', 'Price: high to low'], ['name', 'Name: A to Z']].map(([value, label]) => `<option value="${value}" ${(params.get('sort') || 'newest') === value ? 'selected' : ''}>${label}</option>`).join('')}</select></div>
    <button class="btn btn-primary" type="submit">Search</button><a href="#market" class="clear-link">Clear</a></form>
    <div class="crop-grid">${crops.length ? crops.map(cropCard).join('') : empty('No matching crops', 'Try another crop name, district or category.', '#market', 'Clear filters')}</div></section>`;
}

function authPage(register = false) {
  return `<div class="auth-layout"><aside class="auth-intro"><span class="eyebrow">Welcome to CropHub</span>
    <h2>A fresh start for<br>farm-to-market trade.</h2><div class="auth-produce" aria-hidden="true">🥬 🍅 🥕</div>
    <p>One place for farmers, buyers and transporters to connect and grow together.</p></aside>
    <section class="auth-form"><h1>${register ? 'Join the community' : 'Welcome back'}</h1>
    <p>${register ? 'Create your account and choose how you want to connect.' : 'Log in to manage your harvest, orders or deliveries.'}</p>
    <form id="${register ? 'register-form' : 'login-form'}"><div class="form-error" role="alert" hidden></div>
    ${register ? `<div class="field"><label class="form-label" for="name">Full name or business name</label><input class="form-control" id="name" name="name" required minlength="2" maxlength="80" autocomplete="name"></div>
    <div class="field-row"><div class="field"><label class="form-label" for="role">Account type</label><select class="form-select" id="role" name="role" required><option value="buyer">Buyer</option><option value="farmer">Farmer</option><option value="transporter">Transporter</option></select></div>
    <div class="field"><label class="form-label" for="district">District</label><select class="form-select" id="district" name="district" required>${options(session.districts)}</select></div></div>
    <div class="field"><label class="form-label" for="phone">Phone number</label><input class="form-control" id="phone" name="phone" type="tel" pattern="0[0-9]{9}" maxlength="10" required placeholder="0771234567" autocomplete="tel"><div class="form-text">10 digits, starting with 0.</div></div>` : ''}
    <div class="field"><label class="form-label" for="email">Email address</label><input class="form-control" id="email" name="email" type="email" maxlength="120" required autocomplete="email" placeholder="you@example.com"></div>
    <div class="field"><label class="form-label" for="password">Password</label><input class="form-control" id="password" name="password" type="password" ${register ? 'minlength="8"' : ''} maxlength="128" required autocomplete="${register ? 'new-password' : 'current-password'}">${register ? '<div class="form-text">At least 8 characters.</div>' : ''}</div>
    ${register ? '<div class="field"><label class="form-label" for="confirm">Confirm password</label><input class="form-control" id="confirm" name="confirm" type="password" minlength="8" maxlength="128" required autocomplete="new-password"></div>' : ''}
    <button class="btn btn-primary w-100" type="submit">${register ? 'Create account' : 'Log in'}</button></form>
    <p class="auth-switch">${register ? 'Already have an account? <a href="#login">Log in</a>' : 'New to CropHub? <a href="#register">Create an account</a>'}</p>
    ${register ? '' : `<div class="demo-box"><strong>Try a demo account</strong><p>Fictional sample accounts. Password: CropHub123!</p><div class="demo-buttons">
    ${['farmer', 'buyer', 'transporter'].map(role => `<button type="button" data-action="demo-login" data-role="${role}">${role[0].toUpperCase() + role.slice(1)}</button>`).join('')}</div></div>`}</section></div>`;
}

function stats(items) {
  return `<div class="stats-grid">${items.map(([label, value], index) => `<div class="stat ${index === 0 ? 'stat-featured' : ''}"><small>${label}</small><strong>${value}</strong></div>`).join('')}</div>`;
}

function ownCropsTable(crops) {
  if (!crops.length) return empty('Your first harvest starts here', 'Add a crop listing so buyers can find your produce.', '#crops/new', 'Add a crop');
  return `<div class="table-wrap"><table class="data-table"><thead><tr><th>Crop</th><th>Price / kg</th><th>Available</th><th>District</th><th>Manage</th></tr></thead><tbody>
    ${crops.map(crop => `<tr><td><a class="crop-name" href="#crops/${crop.id}">${escapeHtml(crop.name)}</a><br><span class="small-copy">${escapeHtml(crop.category)}</span></td>
    <td>${money(crop.price_cents)}</td><td>${crop.quantity_kg} kg</td><td>${escapeHtml(crop.district)}</td><td><div class="button-row"><a class="btn btn-light btn-sm" href="#crops/${crop.id}/edit">Edit</a><button class="btn btn-outline-danger btn-sm" type="button" data-action="delete-crop" data-id="${crop.id}">Delete</button></div></td></tr>`).join('')}
    </tbody></table></div>`;
}

async function dashboard() {
  const user = session.user;
  let content;
  if (user.role === 'farmer') {
    const [{ crops }, { orders }] = await Promise.all([api('/crops?mine=true'), api('/orders')]);
    content = `${stats([['My crop listings', crops.length], ['Available stock', `${crops.reduce((sum, crop) => sum + crop.quantity_kg, 0)} kg`], ['Pending orders', orders.filter(order => order.status === 'Pending').length], ['Delivered orders', orders.filter(order => order.status === 'Delivered').length]])}
      <div class="section-heading"><div><h2>Your crop listings</h2><p>Keep prices and available quantities up to date.</p></div><a href="#crops/new" class="btn btn-primary">+ Add crop</a></div>${ownCropsTable(crops)}`;
  } else if (user.role === 'buyer') {
    const { orders } = await api('/orders');
    content = `${stats([['Total orders', orders.length], ['Awaiting farmer', orders.filter(order => order.status === 'Pending').length], ['In progress', orders.filter(order => order.status === 'Accepted').length], ['Delivered', orders.filter(order => order.status === 'Delivered').length]])}
      <div class="section-heading"><div><h2>Recent orders</h2><p>Follow your orders from the farm to your door.</p></div><a href="#market" class="btn btn-primary">Browse produce</a></div>
      <div class="order-list">${orders.length ? orders.slice(0, 3).map(orderCard).join('') : empty('Ready for your first order?', 'Browse the marketplace and order directly from a farmer.')}</div>`;
  } else {
    const { jobs } = await api('/deliveries');
    content = `${stats([['Available jobs', jobs.filter(job => job.status === 'Available').length], ['My active jobs', jobs.filter(job => ['Assigned', 'Picked up'].includes(job.status)).length], ['Picked up', jobs.filter(job => job.status === 'Picked up').length], ['Delivered', jobs.filter(job => job.status === 'Delivered').length]])}
      <div class="panel"><span class="eyebrow">Keep the harvest moving</span><h2>Your next delivery is a connection away.</h2><p class="muted">Find available jobs, check the pickup and delivery districts, and update each delivery as you go.</p><a href="#deliveries" class="btn btn-primary mt-3">Open delivery jobs</a></div>`;
  }
  return `<div class="page-heading"><div><span class="eyebrow">Your ${user.role} dashboard</span><h1>Hello, ${escapeHtml(user.name)}.</h1><p>Here's what's happening with your ${user.role === 'farmer' ? 'harvest' : user.role === 'buyer' ? 'orders' : 'deliveries'}.</p></div><a href="#profile" class="btn btn-outline-primary">Edit profile</a></div>${content}`;
}

async function cropForm(id) {
  const crop = id ? (await api(`/crops/${id}`)).crop : null;
  if (crop && crop.farmer_id !== session.user.id) throw new Error('You can only edit your own listings.');
  return `<div class="form-shell"><a href="#dashboard" class="breadcrumb-link">← Back to dashboard</a>
    <div class="page-heading"><div><span class="eyebrow">Your harvest</span><h1>${crop ? 'Edit crop listing' : 'Add a crop listing'}</h1><p>Let buyers know what you have ready to sell.</p></div></div>
    <form class="panel" id="crop-form" data-id="${crop?.id || ''}"><div class="form-error" role="alert" hidden></div>
    <div class="field"><label for="crop-name" class="form-label">Crop name</label><input id="crop-name" class="form-control" name="name" required minlength="2" maxlength="70" value="${escapeHtml(crop?.name || '')}" placeholder="e.g. Fresh Tomatoes"></div>
    <div class="field-row"><div class="field"><label for="crop-category" class="form-label">Category</label><select id="crop-category" class="form-select" name="category" required>${options(session.categories, crop?.category, 'Select a category')}</select></div>
    <div class="field"><label for="crop-district" class="form-label">Pickup district</label><select id="crop-district" class="form-select" name="district" required>${options(session.districts, crop?.district || session.user.district)}</select></div></div>
    <div class="field-row"><div class="field"><label for="crop-price" class="form-label">Price per kg (Rs.)</label><input id="crop-price" class="form-control" name="price" type="number" min="0.01" max="1000000" step="0.01" required value="${crop ? (crop.price_cents / 100).toFixed(2) : ''}" placeholder="180.00"></div>
    <div class="field"><label for="crop-quantity" class="form-label">Available quantity (kg)</label><input id="crop-quantity" class="form-control" name="quantity_kg" type="number" min="0" max="1000000" step="1" required value="${crop?.quantity_kg ?? ''}" placeholder="100"><div class="form-text">Whole kilograms. Excludes stock already reserved for orders.</div></div></div>
    <div class="field"><label for="description" class="form-label">Description</label><textarea id="description" class="form-control" name="description" rows="4" required minlength="5" maxlength="1000" placeholder="Describe your produce and collection arrangements.">${escapeHtml(crop?.description || '')}</textarea></div>
    <div class="button-row"><button class="btn btn-primary" type="submit">${crop ? 'Save changes' : 'Publish listing'}</button><a class="btn btn-light" href="#dashboard">Cancel</a></div></form></div>`;
}

async function cropDetails(id) {
  const { crop } = await api(`/crops/${id}`);
  const owner = session.user?.id === crop.farmer_id;
  let action;
  if (owner) {
    action = `<div class="button-row"><a class="btn btn-primary" href="#crops/${id}/edit">Edit listing</a><button type="button" class="btn btn-outline-danger" data-action="delete-crop" data-id="${id}">Delete listing</button></div>`;
  } else if (session.user?.role === 'buyer' && crop.quantity_kg > 0) {
    action = `<h2>Order from this farmer</h2><form id="order-form" data-crop="${id}" data-price="${crop.price_cents}"><div class="form-error" role="alert" hidden></div>
      <div class="field"><label class="form-label" for="order-quantity">Quantity (kg)</label><input class="form-control" id="order-quantity" name="quantity_kg" type="number" min="1" max="${crop.quantity_kg}" step="1" value="1" required></div>
      <div class="field"><label class="form-label" for="delivery-address">Delivery address</label><textarea class="form-control" id="delivery-address" name="delivery_address" rows="2" minlength="8" maxlength="250" autocomplete="street-address" required></textarea></div>
      <div class="field"><label class="form-label" for="delivery-district">Delivery district</label><select class="form-select" id="delivery-district" name="delivery_district" required>${options(session.districts, session.user.district)}</select></div>
      <div class="order-total"><span>Produce total</span><strong id="order-total">${money(crop.price_cents)}</strong></div><button class="btn btn-primary w-100" type="submit">Place order</button>
      <p class="small-copy mt-3">The farmer confirms your order. Payment and any transport fee are agreed directly with the parties involved.</p></form>`;
  } else if (crop.quantity_kg === 0) {
    action = '<p class="small-copy">This crop is currently out of stock. Check back for the next harvest.</p>';
  } else if (!session.user) {
    action = '<a class="btn btn-primary w-100" href="#login">Log in to order</a><p class="small-copy mt-3">Use a buyer account to place an order.</p>';
  } else {
    action = '<p class="small-copy">Buyer accounts can place orders. You can browse this farmer’s other produce below.</p>';
  }
  return `<a href="#market" class="breadcrumb-link">← Back to marketplace</a><div class="details-layout"><section>${visual(crop, true)}
    <div class="panel"><h2>About this harvest</h2><p class="detail-copy">${escapeHtml(crop.description)}</p></div></section>
    <section class="panel"><span class="eyebrow">${escapeHtml(crop.category)} · ${escapeHtml(crop.district)}</span>
    <div class="page-heading"><h1>${escapeHtml(crop.name)}</h1></div><div class="detail-price">${money(crop.price_cents)} <small>/ kg</small></div>
    <a href="#farmers/${crop.farmer_id}" class="farmer-link">Grown by ${escapeHtml(crop.farmer_name)} ↗</a>
    <dl class="detail-facts"><div><dt>Available quantity</dt><dd>${crop.quantity_kg} kg</dd></div><div><dt>Pickup district</dt><dd>${escapeHtml(crop.district)}</dd></div><div><dt>Farmer contact</dt><dd>${escapeHtml(crop.farmer_phone)}</dd></div><div><dt>Listed on</dt><dd>${date(crop.created_at)}</dd></div></dl>${action}</section></div>`;
}

async function farmerPage(id) {
  const [{ farmer }, { crops }] = await Promise.all([api(`/auth/farmers/${id}`), api(`/crops?farmer=${id}`)]);
  return `<a href="#market" class="breadcrumb-link">← Back to marketplace</a><section class="panel farmer-profile"><div class="avatar" aria-hidden="true">${escapeHtml(farmer.name[0])}</div>
    <div><span class="eyebrow mb-1">Meet the farmer</span><h1>${escapeHtml(farmer.name)}</h1><p>${escapeHtml(farmer.district)} district · ${escapeHtml(farmer.phone)}</p></div></section>
    <div class="section-heading"><div><h2>Order directly from this farmer</h2><p>Choose a crop below to see details and place your order.</p></div><span class="record-count">${crops.length} listings</span></div>
    <div class="crop-grid">${crops.length ? crops.map(cropCard).join('') : empty('No crops listed yet', 'This farmer has not published any crops.')}</div>`;
}

function orderCard(order) {
  const farmerView = session.user.role === 'farmer';
  return `<article class="order-card"><div class="card-heading"><div><small>ORDER #${order.id} · ${date(order.created_at)}</small><h2>${escapeHtml(order.crop_name)}</h2></div>${statusBadge(order.status)}</div>
    <div class="order-info"><div><small>${farmerView ? 'Buyer' : 'Farmer'}</small>${escapeHtml(farmerView ? order.buyer_name : order.farmer_name)}<br>${escapeHtml(farmerView ? order.buyer_phone : order.farmer_phone)}</div>
    <div><small>Quantity & agreed price</small>${order.quantity_kg} kg × ${money(order.unit_price_cents)}<br><strong>${money(order.total_cents)}</strong></div>
    <div><small>Delivery address</small><span class="address">${escapeHtml(order.delivery_address)}</span><br>${escapeHtml(order.delivery_district)}</div></div>
    <div class="card-actions"><p>${order.status === 'Rejected' ? 'Reserved stock has been returned to the listing.' : order.delivery_status ? `Delivery: ${escapeHtml(order.delivery_status)}${order.transporter_name ? ` · ${escapeHtml(order.transporter_name)}` : ' · Awaiting a transporter'}` : 'Awaiting farmer confirmation.'}</p>
    ${farmerView && order.status === 'Pending' ? `<div class="button-row"><button class="btn btn-primary btn-sm" data-action="order-status" data-id="${order.id}" data-status="Accepted" type="button">Accept order</button><button class="btn btn-outline-danger btn-sm" data-action="order-status" data-id="${order.id}" data-status="Rejected" type="button">Reject order</button></div>` : ''}</div></article>`;
}

async function ordersPage() {
  const { orders } = await api('/orders');
  return `<div class="page-heading"><div><span class="eyebrow">From order to delivery</span><h1>${session.user.role === 'farmer' ? 'Orders received' : 'My orders'}</h1><p>${session.user.role === 'farmer' ? 'Confirm buyer requests and make accepted orders available for transport.' : 'Track your direct orders with farmers.'}</p></div><a href="#market" class="btn btn-outline-primary">Marketplace</a></div>
    <div class="order-list">${orders.length ? orders.map(orderCard).join('') : empty('No orders yet', session.user.role === 'farmer' ? 'Orders will appear here when a buyer orders your produce.' : 'Find a crop in the marketplace to place your first order.')}</div>`;
}

function jobCard(job) {
  let action = '';
  if (job.status === 'Available') action = `<button class="btn btn-primary btn-sm" type="button" data-action="accept-job" data-id="${job.id}">Accept delivery</button>`;
  if (job.status === 'Assigned') action = `<button class="btn btn-primary btn-sm" type="button" data-action="delivery-status" data-id="${job.id}" data-status="Picked up">Mark as picked up</button>`;
  if (job.status === 'Picked up') action = `<button class="btn btn-primary btn-sm" type="button" data-action="delivery-status" data-id="${job.id}" data-status="Delivered">Mark as delivered</button>`;
  return `<article class="job-card"><div class="card-heading"><div><small>DELIVERY #${job.id} · ORDER #${job.order_id}</small><h2>${escapeHtml(job.crop_name)} · ${job.quantity_kg} kg</h2></div>${statusBadge(job.status)}</div>
    <div class="job-route"><div><small>Pickup district</small><strong>${escapeHtml(job.pickup_district)}</strong></div><span class="route-arrow" aria-hidden="true">→</span><div><small>Delivery district</small><strong>${escapeHtml(job.delivery_district)}</strong></div></div>
    <div class="order-info"><div><small>Farmer</small>${escapeHtml(job.farmer_name)}<br>${escapeHtml(job.farmer_phone)}</div><div><small>Buyer</small>${escapeHtml(job.buyer_name)}<br>${escapeHtml(job.buyer_phone)}</div><div><small>Delivery address</small><span class="address">${escapeHtml(job.delivery_address)}</span></div></div>
    <div class="card-actions"><p>${job.status === 'Delivered' ? 'Delivery completed.' : 'Contact the farmer for the exact pickup address. Agree the transport fee directly.'}</p>${action}</div></article>`;
}

async function deliveriesPage() {
  const { jobs } = await api('/deliveries');
  const selected = jobs.filter(job => jobTab === 'Available' ? job.status === 'Available' : jobTab === 'Active' ? ['Assigned', 'Picked up'].includes(job.status) : job.status === 'Delivered');
  return `<div class="page-heading"><div><span class="eyebrow">Keep the harvest moving</span><h1>Delivery jobs</h1><p>Connect farms to buyers, one delivery at a time.</p></div></div>
    <div class="job-tabs" role="group" aria-label="Filter delivery jobs">${['Available', 'Active', 'Delivered'].map(tab => `<button type="button" data-action="job-tab" data-tab="${tab}" class="${jobTab === tab ? 'selected' : ''}" aria-pressed="${jobTab === tab}">${tab === 'Active' ? 'My active jobs' : tab}</button>`).join('')}</div>
    <div class="job-list">${selected.length ? selected.map(jobCard).join('') : empty(`No ${jobTab.toLowerCase()} jobs`, jobTab === 'Available' ? 'Accepted farmer orders will appear here as delivery jobs.' : 'Your delivery jobs will appear here as you complete each step.', '#dashboard', 'Back to dashboard')}</div>`;
}

function profilePage() {
  const user = session.user;
  return `<div class="form-shell"><a href="#dashboard" class="breadcrumb-link">← Back to dashboard</a><div class="page-heading"><div><span class="eyebrow">Your account</span><h1>Edit profile</h1><p>${escapeHtml(user.email)} · ${user.role} account</p></div></div>
    <form id="profile-form" class="panel"><div class="form-error" role="alert" hidden></div>
    <div class="field"><label for="name" class="form-label">Name</label><input class="form-control" id="name" name="name" value="${escapeHtml(user.name)}" required minlength="2" maxlength="80" autocomplete="name"></div>
    <div class="field"><label for="phone" class="form-label">Phone number</label><input class="form-control" id="phone" name="phone" type="tel" value="${escapeHtml(user.phone)}" pattern="0[0-9]{9}" maxlength="10" required autocomplete="tel"></div>
    <div class="field"><label for="district" class="form-label">District</label><select class="form-select" id="district" name="district" required>${options(session.districts, user.district)}</select></div>
    <button class="btn btn-primary" type="submit">Save profile</button></form></div>`;
}

async function render() {
  const renderId = ++currentRender;
  const [path = 'market', query = ''] = (location.hash.slice(1) || 'market').split('?');
  const parts = path.split('/');
  const marketPage = path === 'market' ||
  (parts[0] === 'crops' && /^\d+$/.test(parts[1]) && parts.length === 2);
  document.body.classList.toggle('market-page', marketPage);
  document.body.classList.toggle('auth-page', path === 'login' || path === 'register');
  const protectedPage = ['dashboard', 'orders', 'deliveries', 'profile'].includes(parts[0]) || (parts[0] === 'crops' && (parts[1] === 'new' || parts[2] === 'edit'));
  ['farmer', 'buyer', 'transporter'].forEach(role => {
  document.body.classList.toggle(
    `${role}-page`,
    protectedPage && session.user?.role === role
  );
});
  if (protectedPage && !session.user) {
    notify('Please log in to continue.');
    go('#login');
    return;
  }
  renderNav();
  app.innerHTML = '<p class="loading">Loading…</p>';
  try {
    let html;
    if (path === 'market') html = await marketplace(new URLSearchParams(query));
    else if (path === 'login' || path === 'register') {
      if (session.user) { go('#dashboard'); return; }
      html = authPage(path === 'register');
    } else if (path === 'dashboard') html = await dashboard();
    else if (path === 'profile') html = profilePage();
    else if (path === 'orders' && session.user.role !== 'transporter') html = await ordersPage();
    else if (path === 'deliveries' && session.user.role === 'transporter') html = await deliveriesPage();
    else if (parts[0] === 'farmers' && /^\d+$/.test(parts[1])) html = await farmerPage(parts[1]);
    else if (parts[0] === 'crops' && parts[1] === 'new' && session.user?.role === 'farmer') html = await cropForm();
    else if (parts[0] === 'crops' && /^\d+$/.test(parts[1])) {
      if (parts[2] === 'edit' && session.user?.role === 'farmer') html = await cropForm(parts[1]);
      else if (!parts[2]) html = await cropDetails(parts[1]);
    }
    if (!html) html = empty('This page is not available', 'Check the link or return to the marketplace.');
    if (renderId === currentRender) app.innerHTML = html;
  } catch (error) {
    if (renderId === currentRender) app.innerHTML = empty('We could not open this page', error.message);
  }
}

document.addEventListener('submit', async event => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) return;
  event.preventDefault();
  const values = Object.fromEntries(new FormData(form));
  if (form.id === 'filter-form') {
    const query = new URLSearchParams();
    Object.entries(values).forEach(([key, value]) => { if (value) query.set(key, value); });
    go(`#market?${query}`);
    return;
  }
  const submit = form.querySelector('[type="submit"]');
  const errorBox = form.querySelector('.form-error');
  if (!submit || !errorBox) return;
  const originalText = submit.textContent;
  submit.disabled = true;
  submit.textContent = 'Please wait…';
  errorBox.hidden = true;
  try {
    if (form.id === 'login-form' || form.id === 'register-form') {
      if (form.id === 'register-form' && values.password !== values.confirm) throw new Error('The two passwords do not match.');
      const data = await api(form.id === 'login-form' ? '/auth/login' : '/auth/register', 'POST', values);
      session.user = data.user;
      session.csrfToken = data.csrfToken;
      notice.hidden = true;
      jobTab = 'Available';
      go('#dashboard');
    } else if (form.id === 'crop-form') {
      values.quantity_kg = Number(values.quantity_kg);
      const id = form.dataset.id;
      const data = await api(id ? `/crops/${id}` : '/crops', id ? 'PUT' : 'POST', values);
      notify(data.message);
      go(`#crops/${id || data.id}`);
    } else if (form.id === 'order-form') {
      values.crop_id = Number(form.dataset.crop);
      values.quantity_kg = Number(values.quantity_kg);
      const data = await api('/orders', 'POST', values);
      notify(data.message);
      go('#orders');
    } else if (form.id === 'profile-form') {
      const data = await api('/auth/profile', 'PUT', values);
      session.user = data.user;
      notify(data.message);
      renderNav();
    }
  } catch (error) {
    errorBox.textContent = error.message;
    errorBox.hidden = false;
    errorBox.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  } finally {
    submit.disabled = false;
    submit.textContent = originalText;
  }
});

document.addEventListener('click', async event => {
  if (event.target.closest('.skip-link')) {
    event.preventDefault();
    document.getElementById('main-content').focus();
    return;
  }
  const menuButton = event.target.closest('[data-toggle-menu]');
  if (menuButton) {
    const expanded = nav.classList.toggle('show');
    menuButton.setAttribute('aria-expanded', String(expanded));
    return;
  }
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const { action, id, status } = button.dataset;
  if (action === 'demo-login') {
    document.getElementById('email').value = `${button.dataset.role}@crophub.test`;
    document.getElementById('password').value = 'CropHub123!';
    return;
  }
  if (action === 'job-tab') { jobTab = button.dataset.tab; render(); return; }
  if (action === 'delete-crop' && !window.confirm('Delete this crop listing? This cannot be undone. Listings with order history are protected.')) return;
  if (action === 'order-status' && status === 'Rejected' && !window.confirm('Reject this order and return the reserved quantity to stock?')) return;
  button.disabled = true;
  try {
    let data;
    if (action === 'logout') {
      await api('/auth/logout', 'POST', {});
      session = await api('/session');
      notice.hidden = true;
      go('#market');
      return;
    }
    if (action === 'delete-crop') data = await api(`/crops/${id}`, 'DELETE', {});
    else if (action === 'order-status') data = await api(`/orders/${id}/status`, 'PATCH', { status });
    else if (action === 'accept-job') data = await api(`/deliveries/${id}/accept`, 'POST', {});
    else if (action === 'delivery-status') data = await api(`/deliveries/${id}/status`, 'PATCH', { status });
    if (data) {
      notify(data.message);
      if (action === 'delete-crop') go('#dashboard');
      else {
        if (action === 'accept-job') jobTab = 'Active';
        if (action === 'delivery-status' && status === 'Delivered') jobTab = 'Delivered';
        render();
      }
    }
  } catch (error) {
    notify(error.message, true);
  } finally {
    button.disabled = false;
  }
});

document.addEventListener('input', event => {
  if (event.target.id === 'order-quantity') {
    const quantity = Number(event.target.value);
    const price = Number(event.target.form.dataset.price);
    document.getElementById('order-total').textContent = money(Math.max(0, quantity || 0) * price);
  }
});

window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });

async function start() {
  try {
    session = await api('/session');
    render();
  } catch (error) {
    app.innerHTML = empty('CropHub could not connect', 'Check that the server is running, then refresh this page.');
  }
}
start();
