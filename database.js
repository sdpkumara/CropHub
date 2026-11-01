const { MongoClient } = require('mongodb');
const { mkdir } = require('node:fs/promises');
const path = require('node:path');
const initialData = require('./data/initial-data.json');
const { districts, categories } = require('./utils/validation');

const number = (minimum = 1) => ({ bsonType: ['int', 'long', 'double'], minimum, multipleOf: 1 });
const string = { bsonType: 'string' };
const schemas = {
  users: {
    required: ['_id', 'name', 'email', 'password_hash', 'role', 'phone', 'district', 'created_at'],
    properties: { _id: number(), name: string, email: string, password_hash: string,
      role: { enum: ['farmer', 'buyer', 'transporter'] }, phone: string,
      district: { enum: districts }, created_at: string }
  },
  crops: {
    required: ['_id', 'farmer_id', 'name', 'category', 'district', 'quantity_kg', 'price_cents', 'description', 'created_at', 'updated_at'],
    properties: { _id: number(), farmer_id: number(), name: string, category: { enum: categories },
      district: { enum: districts }, quantity_kg: number(0), price_cents: number(), description: string,
      created_at: string, updated_at: string }
  },
  orders: {
    required: ['_id', 'buyer_id', 'crop_id', 'quantity_kg', 'unit_price_cents', 'total_cents', 'status', 'delivery_address', 'delivery_district', 'created_at', 'updated_at'],
    properties: { _id: number(), buyer_id: number(), crop_id: number(), quantity_kg: number(),
      unit_price_cents: number(), total_cents: number(), status: { enum: ['Pending', 'Accepted', 'Rejected', 'Delivered'] },
      delivery_address: string, delivery_district: { enum: districts }, created_at: string, updated_at: string }
  },
  deliveries: {
    required: ['_id', 'order_id', 'transporter_id', 'status', 'created_at', 'updated_at'],
    properties: { _id: number(), order_id: number(), transporter_id: { bsonType: ['int', 'long', 'double', 'null'] },
      status: { enum: ['Available', 'Assigned', 'Picked up', 'Delivered'] }, created_at: string, updated_at: string }
  }
};

function publicRecord(record) {
  if (!record) return null;
  const { _id, ...fields } = record;
  return { id: _id, ...fields };
}
function timestamp() { return new Date().toISOString().replace('T', ' ').slice(0, 19); }

async function nextId(db, collection, session) {
  const counter = await db.collection('counters').findOneAndUpdate(
    { _id: collection }, { $inc: { value: 1 } }, { upsert: true, returnDocument: 'after', session });
  return counter.value;
}

async function transaction(db, operation) {
  const session = db.client.startSession();
  try {
    return await session.withTransaction(() => operation(session), {
      readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' }
    });
  } finally { await session.endSession(); }
}

async function prepareCollections(db) {
  const existing = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map(c => c.name));
  for (const [name, schema] of Object.entries(schemas)) {
    const rules = [{ $jsonSchema: { bsonType: 'object', ...schema } }];
    if (name === 'orders') rules.push({ $expr: { $eq: ['$total_cents', { $multiply: ['$quantity_kg', '$unit_price_cents'] }] } });
    if (name === 'deliveries') rules.push({ $or: [
      { status: 'Available', transporter_id: null },
      { status: { $in: ['Assigned', 'Picked up', 'Delivered'] }, transporter_id: { $type: 'number', $gte: 1 } }
    ] });
    const options = { validator: { $and: rules }, validationLevel: 'strict', validationAction: 'error' };
    if (existing.has(name)) await db.command({ collMod: name, ...options });
    else await db.createCollection(name, options);
  }
  for (const name of ['counters', 'settings']) if (!existing.has(name)) await db.createCollection(name);
  await db.collection('users').createIndex({ email: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });
  await db.collection('crops').createIndex({ farmer_id: 1 });
  await db.collection('orders').createIndex({ buyer_id: 1 });
  await db.collection('orders').createIndex({ crop_id: 1 });
  await db.collection('deliveries').createIndex({ order_id: 1 }, { unique: true });
  await db.collection('deliveries').createIndex({ transporter_id: 1 });
}

async function seedDatabase(db, data = initialData) {
  return transaction(db, async session => {
    if (await db.collection('settings').findOne({ _id: 'initial-data' }, { session })) return false;
    for (const name of Object.keys(schemas)) {
      if (await db.collection(name).countDocuments({}, { session })) return false;
    }
    for (const name of Object.keys(schemas)) {
      const rows = data[name].map(({ id, ...fields }) => ({ _id: id, ...fields }));
      if (rows.length) await db.collection(name).insertMany(rows, { session });
      const maximum = Math.max(0, ...rows.map(r => r._id), data.sequences?.[name] || 0);
      await db.collection('counters').updateOne({ _id: name }, { $set: { value: maximum } }, { upsert: true, session });
    }
    await db.collection('settings').insertOne({ _id: 'initial-data', imported_at: timestamp() }, { session });
    return true;
  });
}

async function openDatabase(options = {}) {
  let localServer;
  let client;
  try {
    let uri = options.mongoUri || (options.local === true ? '' : process.env.MONGODB_URI);
    if (!uri) {
      const { MongoMemoryServer } = require('mongodb-memory-server-core');
      const dbPath = options.dataPath || path.join(__dirname, 'data', 'mongodb');
      await mkdir(dbPath, { recursive: true });
      console.log('Starting local MongoDB. The first start downloads the MongoDB server binary.');
      const port = Number(options.mongoPort || process.env.MONGODB_PORT || 27018);
      if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Choose a MongoDB port between 1024 and 65535.');
      localServer = new MongoMemoryServer({
        instance: { dbPath, port, portGeneration: false, replSet: 'crophub', storageEngine: 'wiredTiger',
          args: ['--wiredTigerCacheSizeGB', '0.25', ...(process.platform === 'win32' ? [] : ['--nounixsocket'])] }
      });
      await localServer.start();
      const bootstrap = new MongoClient(localServer.getUri(), { directConnection: true });
      try {
        await bootstrap.connect();
        try {
          await bootstrap.db('admin').command({ replSetInitiate: {
            _id: 'crophub', members: [{ _id: 0, host: `127.0.0.1:${port}` }], settings: { electionTimeoutMillis: 5000 }
          } });
        } catch (error) { if (error.code !== 23) throw error; }
      } finally { await bootstrap.close(); }
      uri = `${localServer.getUri()}?replicaSet=crophub`;
    }
    client = new MongoClient(uri, { serverSelectionTimeoutMS: 15000 });
    await client.connect();
    const db = client.db(options.databaseName || process.env.MONGODB_DB || 'crophub');
    const hello = await db.admin().command({ hello: 1 });
    if (!hello.setName && hello.msg !== 'isdbgrid') {
      throw new Error('MongoDB must be a replica set for stock and order transactions. Use the built-in local database or a MongoDB Atlas connection string.');
    }
    await prepareCollections(db);
    if (options.seedDemo !== false) await seedDatabase(db, options.initialData || initialData);
    return { db, uri, async close() {
      await client.close();
      if (localServer) await localServer.stop({ doCleanup: false, force: false });
    } };
  } catch (error) {
    if (client) await client.close().catch(() => {});
    if (localServer) await localServer.stop({ doCleanup: false, force: false }).catch(() => {});
    throw error;
  }
}

module.exports = { openDatabase, transaction, nextId, timestamp, publicRecord };
