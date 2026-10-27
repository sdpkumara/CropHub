const { DatabaseSync } = require('node:sqlite');
const { mkdirSync } = require('node:fs');
const path = require('node:path');
const { hashPassword } = require('./utils/passwords');
const { transaction } = require('./utils/validation');

function openDatabase(filename, seedDemo = false) {
  if (filename !== ':memory:') mkdirSync(path.dirname(filename), { recursive: true });
  const db = new DatabaseSync(filename);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('farmer', 'buyer', 'transporter')),
      phone TEXT NOT NULL,
      district TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS crops (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      farmer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      name TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('Vegetables', 'Fruits', 'Grains', 'Pulses', 'Other')),
      district TEXT NOT NULL,
      quantity_kg INTEGER NOT NULL CHECK(quantity_kg >= 0),
      price_cents INTEGER NOT NULL CHECK(price_cents > 0),
      description TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      buyer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      crop_id INTEGER NOT NULL REFERENCES crops(id) ON DELETE RESTRICT,
      quantity_kg INTEGER NOT NULL CHECK(quantity_kg > 0),
      unit_price_cents INTEGER NOT NULL CHECK(unit_price_cents > 0),
      total_cents INTEGER NOT NULL CHECK(total_cents = quantity_kg * unit_price_cents),
      status TEXT NOT NULL DEFAULT 'Pending'
        CHECK(status IN ('Pending', 'Accepted', 'Rejected', 'Delivered')),
      delivery_address TEXT NOT NULL,
      delivery_district TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS deliveries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL UNIQUE REFERENCES orders(id) ON DELETE RESTRICT,
      transporter_id INTEGER REFERENCES users(id) ON DELETE RESTRICT,
      status TEXT NOT NULL DEFAULT 'Available'
        CHECK(status IN ('Available', 'Assigned', 'Picked up', 'Delivered')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CHECK((status = 'Available' AND transporter_id IS NULL)
        OR (status != 'Available' AND transporter_id IS NOT NULL))
    );
    CREATE INDEX IF NOT EXISTS idx_crops_farmer ON crops(farmer_id);
    CREATE INDEX IF NOT EXISTS idx_orders_buyer ON orders(buyer_id);
    CREATE INDEX IF NOT EXISTS idx_orders_crop ON orders(crop_id);
    CREATE INDEX IF NOT EXISTS idx_deliveries_transporter ON deliveries(transporter_id);
  `);
  if (seedDemo && db.prepare('SELECT COUNT(*) AS count FROM users').get().count === 0) {
    addDemoData(db);
  }
  return db;
}

function addDemoData(db) {
  transaction(db, () => {
    const password = hashPassword('CropHub123!');
    const insertUser = db.prepare(`
      INSERT INTO users(name, email, password_hash, role, phone, district)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const farmer = insertUser.run('Sunil Gunathilaka', 'farmer@crophub.test', password,
      'farmer', '0778231872', 'Badulla').lastInsertRowid;
    insertUser.run('Nimal Stores', 'buyer@crophub.test', password,
      'buyer', '0773013311', 'Badulla');
    insertUser.run('Lanka Fresh Transport', 'transporter@crophub.test', password,
      'transporter', '0703314451', 'Nuwara Eliya');
    const farmerTwo = insertUser.run('Green Valley Farm', 'farmer2@crophub.test', password,
      'farmer', '0774141209', 'Nuwara Eliya').lastInsertRowid;
    const insertCrop = db.prepare(`
      INSERT INTO crops(farmer_id, name, category, district, quantity_kg, price_cents, description)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    insertCrop.run(farmer, 'Fresh Tomatoes', 'Vegetables', 'Matale', 150, 18000,
      'Freshly harvested tomatoes. Packed in crates and ready for collection.');
    insertCrop.run(farmer, 'Green Chillies', 'Vegetables', 'Matale', 65, 42000,
      'Fresh green chillies available for shops and wholesale buyers.');
    insertCrop.run(farmer, 'Sweet Corn', 'Grains', 'Matale', 200, 16000,
      'Fresh sweet corn from our farm. Orders are measured in whole kilograms.');
    insertCrop.run(farmerTwo, 'Fresh Carrots', 'Vegetables', 'Nuwara Eliya', 120, 24000,
      'Clean, fresh carrots harvested in Nuwara Eliya. Available for direct orders.');
    insertCrop.run(farmerTwo, 'Green Cabbage', 'Vegetables', 'Nuwara Eliya', 180, 13000,
      'Firm green cabbages, suitable for retail shops and local markets.');
    insertCrop.run(farmerTwo, 'Farm Potatoes', 'Vegetables', 'Nuwara Eliya', 250, 29000,
      'Locally grown potatoes. Please arrange collection after order acceptance.');
  });
}

module.exports = { openDatabase };
