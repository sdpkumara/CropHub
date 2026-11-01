const express = require('express');
const { requireLogin } = require('../middleware/auth');
const { check, text, integer, price, district, categories } = require('../utils/validation');
const { transaction, nextId, timestamp, publicRecord } = require('../database');

function cropRoutes(db) {
  const router = express.Router();
  const crops = db.collection('crops');
  function cropInput(body) {
    check(categories.includes(body.category), 'Select a valid category.');
    return { name: text(body.name, 'Crop name', 2, 70), category: body.category,
      district: district(body.district), quantity_kg: integer(body.quantity_kg, 'Available quantity', 0),
      price_cents: price(body.price), description: text(body.description, 'Description', 5, 1000) };
  }
  async function ownCrop(req, session) {
    const crop = await crops.findOne({ _id: integer(req.params.id, 'Crop ID') }, { session });
    check(crop, 'Crop listing was not found.', 404);
    check(crop.farmer_id === req.user.id, 'You can only change your own crop listings.', 403);
    return crop;
  }
  async function withFarmer(crop) {
    const farmer = await db.collection('users').findOne({ _id: crop.farmer_id }, { projection: { name: 1, phone: 1 } });
    return { ...publicRecord(crop), farmer_name: farmer?.name || '', farmer_phone: farmer?.phone || '' };
  }
  router.get('/', async (req, res) => {
    const filter = {};
    const search = String(req.query.search || '').trim().slice(0, 100);
    if (req.query.district) filter.district = district(req.query.district);
    if (req.query.category) {
      check(categories.includes(req.query.category), 'Select a valid category.');
      filter.category = req.query.category;
    }
    if (req.query.farmer) filter.farmer_id = integer(req.query.farmer, 'Farmer ID');
    if (req.query.mine === 'true') {
      check(req.user?.role === 'farmer', 'Please log in as a farmer.', 403);
      filter.farmer_id = req.user.id;
    }
    const sorting = { newest: { _id: -1 }, price_asc: { price_cents: 1, _id: -1 }, price_desc: { price_cents: -1, _id: -1 }, name: { name: 1, _id: -1 } };
    const sort = req.query.sort || 'newest';
    check(Object.hasOwn(sorting, sort), 'Select a valid sort order.');
    const records = await crops.find(filter).collation({ locale: 'en', strength: 2 }).sort(sorting[sort]).toArray();
    let result = await Promise.all(records.map(withFarmer));
    if (search) {
      const needle = search.toLocaleLowerCase();
      result = result.filter(c => c.name.toLocaleLowerCase().includes(needle) || c.farmer_name.toLocaleLowerCase().includes(needle));
    }
    res.json({ crops: result });
  });
  router.get('/:id', async (req, res) => {
    const crop = await crops.findOne({ _id: integer(req.params.id, 'Crop ID') });
    check(crop, 'Crop listing was not found.', 404);
    res.json({ crop: await withFarmer(crop) });
  });
  router.post('/', requireLogin('farmer'), async (req, res) => {
    const input = cropInput(req.body);
    const _id = await nextId(db, 'crops');
    const now = timestamp();
    await crops.insertOne({ _id, farmer_id: req.user.id, ...input, created_at: now, updated_at: now });
    res.status(201).json({ id: _id, message: 'Crop listing added.' });
  });
  router.put('/:id', requireLogin('farmer'), async (req, res) => {
    const input = cropInput(req.body);
    const existing = await ownCrop(req);
    const result = await crops.updateOne({ _id: existing._id, farmer_id: req.user.id }, { $set: { ...input, updated_at: timestamp() } });
    check(result.matchedCount === 1, 'Crop listing was not found.', 404);
    res.json({ message: 'Crop listing updated.' });
  });
  router.delete('/:id', requireLogin('farmer'), async (req, res) => {
    await transaction(db, async session => {
      const crop = await ownCrop(req, session);
      const linked = await db.collection('orders').findOne({ crop_id: crop._id }, { session, projection: { _id: 1 } });
      check(!linked, 'This crop has order history and cannot be deleted. Set its available quantity to zero to stop new orders.', 409);
      await crops.deleteOne({ _id: crop._id }, { session });
    });
    res.json({ message: 'Crop listing deleted.' });
  });
  return router;
}
module.exports = { cropRoutes };
