const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { createApp } = require('../app');

async function fixture(t) {
  const directory = mkdtempSync(path.join(tmpdir(), 'crophub-test-'));
  const databasePath = path.join(directory, 'test.db');
  let app;
  let server;
  let address;
  async function start() {
    app = createApp({ databasePath, seedDemo: true });
    await new Promise(resolve => { server = app.listen(0, '127.0.0.1', resolve); });
    address = `http://127.0.0.1:${server.address().port}`;
  }
  async function stop() {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    app.locals.db.close();
  }
  await start();
  t.after(async () => { await stop(); rmSync(directory, { recursive: true, force: true }); });
  function client() {
    let cookie = '';
    let csrf = '';
    return {
      async request(route, method = 'GET', body, noCsrf = false) {
        const headers = { 'Content-Type': 'application/json' };
        if (cookie) headers.Cookie = cookie;
        if (method !== 'GET' && !noCsrf) headers['X-CSRF-Token'] = csrf;
        const response = await fetch(`${address}/api${route}`, {
          method, headers, body: body === undefined ? undefined : JSON.stringify(body)
        });
        const setCookie = response.headers.get('set-cookie');
        if (setCookie) cookie = setCookie.split(';')[0];
        const data = await response.json();
        if (data.csrfToken) csrf = data.csrfToken;
        return { status: response.status, data };
      },
      async login(role) {
        await this.request('/session');
        const result = await this.request('/auth/login', 'POST', {
          email: `${role}@crophub.test`, password: 'CropHub123!'
        });
        assert.equal(result.status, 200);
        return result.data.user;
      }
    };
  }
  return { client, getDb: () => app.locals.db, restart: async () => { await stop(); await start(); } };
}

const cropData = {
  name: 'Test Beans', category: 'Vegetables', district: 'Kandy',
  quantity_kg: 50, price: '220.50', description: 'Fresh beans for local buyers.'
};

test('crop CRUD persists across restarts and supports search, filter and sort', async t => {
  const system = await fixture(t);
  const farmer = system.client();
  await farmer.login('farmer');
  const created = await farmer.request('/crops', 'POST', cropData);
  assert.equal(created.status, 201);
  const id = created.data.id;
  const detail = await farmer.request(`/crops/${id}`);
  assert.equal(detail.data.crop.price_cents, 22050);
  const updated = await farmer.request(`/crops/${id}`, 'PUT', { ...cropData, price: '250', quantity_kg: 75 });
  assert.equal(updated.status, 200);
  const filtered = await farmer.request('/crops?search=beans&district=Kandy&category=Vegetables&sort=price_asc');
  assert.equal(filtered.data.crops.length, 1);
  assert.equal(filtered.data.crops[0].quantity_kg, 75);
  const sorted = await farmer.request('/crops?sort=price_desc');
  const prices = sorted.data.crops.map(crop => crop.price_cents);
  assert.deepEqual(prices, [...prices].sort((a, b) => b - a));
  await system.restart();
  const afterRestart = system.client();
  const saved = await afterRestart.request(`/crops/${id}`);
  assert.equal(saved.data.crop.quantity_kg, 75);
  await afterRestart.login('farmer');
  assert.equal((await afterRestart.request(`/crops/${id}`, 'DELETE', {})).status, 200);
  assert.equal((await afterRestart.request(`/crops/${id}`)).status, 404);
});

test('server rejects invalid prices, quantities, categories and districts', async t => {
  const system = await fixture(t);
  const farmer = system.client();
  await farmer.login('farmer');
  for (const change of [
    { price: '-1' }, { price: '1.999' }, { quantity_kg: -1 }, { quantity_kg: 1.5 },
    { quantity_kg: '' }, { district: 'Unknown' }, { category: 'Unknown' }, { description: '' }
  ]) {
    assert.equal((await farmer.request('/crops', 'POST', { ...cropData, ...change })).status, 400);
  }
  assert.equal((await farmer.request('/crops?sort=price_cents;DROP TABLE users')).status, 400);
  assert.equal(system.getDb().prepare('SELECT COUNT(*) AS total FROM users').get().total, 4);
});

test('registration validates identity, hashes passwords and handles duplicate emails', async t => {
  const system = await fixture(t);
  const newUser = system.client();
  await newUser.request('/session');
  const account = { name: 'Test Buyer', email: 'new@example.test', password: 'MyPassword123', role: 'buyer', phone: '0712345678', district: 'Galle' };
  assert.equal((await newUser.request('/auth/register', 'POST', { ...account, phone: '123' })).status, 400);
  assert.equal((await newUser.request('/auth/register', 'POST', { ...account, role: 'admin' })).status, 400);
  const result = await newUser.request('/auth/register', 'POST', account);
  assert.equal(result.status, 200);
  assert.equal(result.data.user.role, 'buyer');
  assert.equal(result.data.user.password_hash, undefined);
  const stored = system.getDb().prepare('SELECT password_hash FROM users WHERE email = ?').get(account.email);
  assert.notEqual(stored.password_hash, account.password);
  assert.match(stored.password_hash, /^[0-9a-f]+:[0-9a-f]+$/);
  assert.equal((await newUser.request('/auth/register', 'POST', { ...account, email: 'NEW@example.test' })).status, 409);
  assert.equal((await newUser.request('/auth/login', 'POST', { email: account.email, password: 'wrong' })).status, 401);
  assert.equal((await newUser.request('/auth/profile', 'PUT', { name: 'Updated Buyer', phone: '0712345678', district: 'Matara' })).status, 200);
  await newUser.request('/auth/logout', 'POST', {});
  await newUser.request('/session');
  assert.equal((await newUser.request('/orders')).status, 401);
});

test('roles, ownership and CSRF are checked on the server', async t => {
  const system = await fixture(t);
  const farmer = system.client();
  const farmerTwo = system.client();
  const buyer = system.client();
  const guest = system.client();
  await farmer.login('farmer');
  await farmerTwo.login('farmer2');
  await buyer.login('buyer');
  await guest.request('/session');
  assert.equal((await guest.request('/crops', 'POST', cropData)).status, 401);
  assert.equal((await buyer.request('/crops', 'POST', cropData)).status, 403);
  assert.equal((await farmer.request('/crops', 'POST', cropData, true)).status, 403);
  const created = await farmer.request('/crops', 'POST', cropData);
  assert.equal((await farmerTwo.request(`/crops/${created.data.id}`, 'PUT', cropData)).status, 403);
  assert.equal((await farmerTwo.request(`/crops/${created.data.id}`, 'DELETE', {})).status, 403);
  assert.equal((await buyer.request('/deliveries')).status, 403);
});

test('orders reserve stock, preserve the agreed price and protect crop history', async t => {
  const system = await fixture(t);
  const farmer = system.client();
  const buyer = system.client();
  await farmer.login('farmer');
  await buyer.login('buyer');
  const created = await farmer.request('/crops', 'POST', cropData);
  const cropId = created.data.id;
  const orderData = { crop_id: cropId, quantity_kg: 10, delivery_address: '12 Market Road', delivery_district: 'Colombo' };
  const order = await buyer.request('/orders', 'POST', orderData);
  assert.equal(order.status, 201);
  assert.equal((await buyer.request(`/crops/${cropId}`)).data.crop.quantity_kg, 40);
  assert.equal((await buyer.request('/orders', 'POST', { ...orderData, quantity_kg: 41 })).status, 409);
  assert.equal((await buyer.request('/orders', 'POST', { ...orderData, quantity_kg: 0 })).status, 400);
  assert.equal((await buyer.request('/orders', 'POST', { ...orderData, quantity_kg: 1.5 })).status, 400);
  await farmer.request(`/crops/${cropId}`, 'PUT', { ...cropData, quantity_kg: 40, price: '999' });
  const history = (await buyer.request('/orders')).data.orders[0];
  assert.equal(history.unit_price_cents, 22050);
  assert.equal(history.total_cents, 220500);
  assert.equal((await farmer.request(`/crops/${cropId}`, 'DELETE', {})).status, 409);
  assert.equal((await farmer.request(`/orders/${order.data.id}/status`, 'PATCH', { status: 'Rejected' })).status, 200);
  assert.equal((await buyer.request(`/crops/${cropId}`)).data.crop.quantity_kg, 50);
  assert.equal((await farmer.request(`/orders/${order.data.id}/status`, 'PATCH', { status: 'Rejected' })).status, 409);
  assert.equal((await buyer.request(`/crops/${cropId}`)).data.crop.quantity_kg, 50);
});

test('farmer acceptance and transporter updates complete the delivery workflow', async t => {
  const system = await fixture(t);
  const farmer = system.client();
  const farmerTwo = system.client();
  const buyer = system.client();
  const transporter = system.client();
  const otherTransporter = system.client();
  await farmer.login('farmer');
  await farmerTwo.login('farmer2');
  await buyer.login('buyer');
  await transporter.login('transporter');
  await otherTransporter.request('/session');
  await otherTransporter.request('/auth/register', 'POST', { name: 'Other Driver', email: 'driver@example.test', password: 'DriverPass123', role: 'transporter', phone: '0712345678', district: 'Kandy' });
  const created = await farmer.request('/crops', 'POST', cropData);
  const order = await buyer.request('/orders', 'POST', { crop_id: created.data.id, quantity_kg: 10, delivery_address: '12 Market Road', delivery_district: 'Colombo' });
  assert.equal((await farmerTwo.request(`/orders/${order.data.id}/status`, 'PATCH', { status: 'Accepted' })).status, 403);
  assert.equal((await farmer.request(`/orders/${order.data.id}/status`, 'PATCH', { status: 'Accepted' })).status, 200);
  const job = (await transporter.request('/deliveries')).data.jobs[0];
  assert.equal((await transporter.request(`/deliveries/${job.id}/accept`, 'POST', {})).status, 200);
  assert.equal((await otherTransporter.request(`/deliveries/${job.id}/accept`, 'POST', {})).status, 409);
  assert.equal((await otherTransporter.request(`/deliveries/${job.id}/status`, 'PATCH', { status: 'Picked up' })).status, 403);
  assert.equal((await transporter.request(`/deliveries/${job.id}/status`, 'PATCH', { status: 'Delivered' })).status, 409);
  assert.equal((await transporter.request(`/deliveries/${job.id}/status`, 'PATCH', { status: 'Picked up' })).status, 200);
  assert.equal((await transporter.request(`/deliveries/${job.id}/status`, 'PATCH', { status: 'Delivered' })).status, 200);
  assert.equal((await buyer.request('/orders')).data.orders[0].status, 'Delivered');
  assert.equal((await transporter.request(`/deliveries/${job.id}/status`, 'PATCH', { status: 'Picked up' })).status, 409);
});

test('direct farmer pages expose public details without exposing credentials', async t => {
  const system = await fixture(t);
  const guest = system.client();
  const farmer = (await guest.request('/auth/farmers/1')).data.farmer;
  assert.equal(farmer.name, 'Sunil Gunathilaka');
  assert.equal(farmer.password_hash, undefined);
  assert.equal(farmer.email, undefined);
  const crops = (await guest.request('/crops?farmer=1')).data.crops;
  assert.ok(crops.length > 0);
  assert.ok(crops.every(crop => crop.farmer_id === 1));
  assert.equal((await guest.request('/auth/farmers/2')).status, 404);
});

test('database relationships reject orphan rows, negative stock and duplicate delivery jobs', async t => {
  const system = await fixture(t);
  const db = system.getDb();
  assert.equal(db.prepare('PRAGMA foreign_keys').get().foreign_keys, 1);
  assert.throws(() => db.prepare(`INSERT INTO crops(farmer_id, name, category, district, quantity_kg, price_cents, description)
    VALUES (999, 'Beans', 'Vegetables', 'Kandy', 10, 10000, 'Fresh beans')`).run(), /FOREIGN KEY/);
  assert.throws(() => db.prepare("UPDATE crops SET quantity_kg = -1 WHERE id = 1").run(), /CHECK constraint/);
  const orderId = db.prepare(`INSERT INTO orders(buyer_id, crop_id, quantity_kg,
    unit_price_cents, total_cents, delivery_address, delivery_district)
    VALUES (2, 1, 1, 18000, 18000, '12 Market Road', 'Colombo')`).run().lastInsertRowid;
  db.prepare('INSERT INTO deliveries(order_id) VALUES (?)').run(orderId);
  assert.throws(() => db.prepare('INSERT INTO deliveries(order_id) VALUES (?)').run(orderId), /UNIQUE constraint/);
});
