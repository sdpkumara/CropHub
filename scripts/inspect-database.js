const path = require('node:path');
try { process.loadEnvFile(path.join(__dirname, '..', '.env')); } catch (error) { if (error.code !== 'ENOENT') throw error; }

const { MongoClient } = require('mongodb');
async function inspect() {
  const uri = process.env.MONGODB_URI || `mongodb://127.0.0.1:${process.env.MONGODB_PORT || 27018}/?replicaSet=crophub`;
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  try {
    await client.connect();
    const db = client.db(process.env.MONGODB_DB || 'crophub');
    console.log(`MongoDB database: ${db.databaseName}`);
    for (const [name, fields] of [
      ['crops', { name: 1, quantity_kg: 1, price_cents: 1 }],
      ['orders', { crop_id: 1, quantity_kg: 1, total_cents: 1, status: 1 }],
      ['deliveries', { order_id: 1, transporter_id: 1, status: 1 }]
    ]) {
      console.log(name.toUpperCase());
      console.table(await db.collection(name).find({}, { projection: fields }).sort({ _id: -1 }).limit(5).toArray());
    }
  } finally { await client.close(); }
}
inspect().catch(error => {
  console.error(error.name === 'MongoServerSelectionError' ? 'Start CropHub first with npm start, then run npm run db:inspect in a second terminal.' : error.message);
  process.exitCode = 1;
});
