const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { MongoMemoryReplSet } = require('mongodb-memory-server-core');
const snapshot = require('../data/initial-data.json');
const { mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { openDatabase } = require('../database');
let mongo;
before(async () => { mongo = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger', args: process.platform === 'win32' ? [] : ['--nounixsocket'] } }); });
after(async () => { if (mongo) await mongo.stop(); });
const { createApp } = require('../app');

async function fixture(t) {
  const databaseName = `crophub_test_${randomUUID().replaceAll('-', '')}`;
  const initialData = { users: snapshot.users.filter(r => r.id <= 4), crops: snapshot.crops.filter(r => r.id <= 6), orders: [], deliveries: [], sequences: { users: 4, crops: 6, orders: 0, deliveries: 0 } };
  let app;
  let server;
  let address;
  async function start() {
    app = await createApp({ mongoUri: mongo.getUri(), databaseName, initialData, seedDemo: true });
    await new Promise(resolve => { server = app.listen(0, '127.0.0.1', resolve); });
    address = `http://127.0.0.1:${server.address().port}`;
  }
  async function stop() {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    await app.locals.close();
  }
  await start();
  t.after(async () => { await app.locals.db.dropDatabase(); await stop(); });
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
  assert.equal(await system.getDb().collection('users').countDocuments(), 4);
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
  const stored = await system.getDb().collection('users').findOne({ email: account.email });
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

test('MongoDB validators and indexes reject negative stock, invalid totals and duplicate delivery jobs', async t => {
  const system = await fixture(t);
  const db = system.getDb();
  await assert.rejects(db.collection('crops').updateOne({ _id: 1 }, { $set: { quantity_kg: -1 } }), { code: 121 });
  const now = '2026-10-29 00:00:00';
  const order = { _id: 50, buyer_id: 2, crop_id: 1, quantity_kg: 1, unit_price_cents: 18000,
    total_cents: 18000, status: 'Accepted', delivery_address: '12 Market Road', delivery_district: 'Colombo', created_at: now, updated_at: now };
  await assert.rejects(db.collection('orders').insertOne({ ...order, total_cents: 123 }), { code: 121 });
  await db.collection('orders').insertOne(order);
  const job = { _id: 50, order_id: 50, transporter_id: null, status: 'Available', created_at: now, updated_at: now };
  await db.collection('deliveries').insertOne(job);
  await assert.rejects(db.collection('deliveries').insertOne({ ...job, _id: 51 }), { code: 11000 });
  await assert.rejects(db.collection('deliveries').updateOne({ _id: 50 }, { $set: { status: 'Assigned' } }), { code: 121 });
  const buyer = system.client(); await buyer.login('buyer');
  const result = await buyer.request('/orders', 'POST', { crop_id: 999, quantity_kg: 1, delivery_address: '12 Market Road', delivery_district: 'Colombo' });
  assert.equal(result.status, 404);
});

test('simultaneous orders cannot reserve the same remaining stock', async t => {
  const system = await fixture(t);
  const farmer = system.client(); const buyer = system.client();
  await farmer.login('farmer'); await buyer.login('buyer');
  const created = await farmer.request('/crops', 'POST', { ...cropData, quantity_kg: 5 });
  const input = { crop_id: created.data.id, quantity_kg: 5, delivery_address: '12 Market Road', delivery_district: 'Colombo' };
  const results = await Promise.all([buyer.request('/orders', 'POST', input), buyer.request('/orders', 'POST', input)]);
  assert.deepEqual(results.map(r => r.status).sort(), [201, 409]);
  assert.equal((await buyer.request(`/crops/${created.data.id}`)).data.crop.quantity_kg, 0);
  assert.equal(await system.getDb().collection('orders').countDocuments({ crop_id: created.data.id }), 1);
});

test('saved project data imports once with the original IDs and survives reconnecting', async t => {
  const name = `crophub_import_${randomUUID().replaceAll('-', '')}`;
  let app = await createApp({ mongoUri: mongo.getUri(), databaseName: name });
  t.after(async () => { await app.locals.db.dropDatabase(); await app.locals.close(); });
  for (const collection of ['users', 'crops', 'orders', 'deliveries']) {
    const records = await app.locals.db.collection(collection).find().sort({ _id: 1 }).toArray();
    const expected = snapshot[collection].map(({ id, ...fields }) => ({ _id: id, ...fields }));
    assert.deepEqual(records, expected);
  }
  await app.locals.db.collection('crops').updateOne({ _id: 12 }, { $set: { quantity_kg: 44 } });
  await app.locals.close();
  app = await createApp({ mongoUri: mongo.getUri(), databaseName: name });
  assert.equal((await app.locals.db.collection('crops').findOne({ _id: 12 })).quantity_kg, 44);
  assert.equal(await app.locals.db.collection('users').countDocuments(), snapshot.users.length);
});

test('managed MongoDB preserves edits and deletions after its database process restarts', async t => {
  const directory = await mkdtemp(path.join(tmpdir(), 'crophub-disk-test-'));
  const probe = require('node:net').createServer();
  await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
  const mongoPort = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const options = { dataPath: directory, databaseName: 'crophub_disk_test', local: true, mongoPort };
  let connection;
  t.after(async () => {
    if (connection) await connection.close();
    await rm(directory, { recursive: true, force: true });
  });
  connection = await openDatabase(options);
  await connection.db.collection('crops').updateOne({ _id: 12 }, { $set: { quantity_kg: 44 } });
  await connection.db.collection('crops').deleteOne({ _id: 1 });
  await connection.close(); connection = null;
  connection = await openDatabase(options);
  assert.equal((await connection.db.collection('crops').findOne({ _id: 12 })).quantity_kg, 44);
  assert.equal(await connection.db.collection('crops').countDocuments({ _id: 1 }), 0);
  assert.equal(await connection.db.collection('users').countDocuments(), snapshot.users.length);
  assert.equal((await connection.db.collection('orders').findOne({ _id: 5 })).status, 'Delivered');
});
