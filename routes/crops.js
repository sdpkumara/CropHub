const express = require('express');
const { requireLogin } = require('../middleware/auth');
const { check, text, integer, price, district, categories } = require('../utils/validation');

function cropRoutes(db) {
  const router = express.Router();
  const selectCrop = `SELECT c.*, u.name AS farmer_name, u.phone AS farmer_phone
    FROM crops c JOIN users u ON u.id = c.farmer_id`;

  function cropInput(body) {
    const category = body.category;
    check(categories.includes(category), 'Select a valid category.');
    return {
      name: text(body.name, 'Crop name', 2, 70), category,
      district: district(body.district),
      quantity: integer(body.quantity_kg, 'Available quantity', 0),
      price: price(body.price),
      description: text(body.description, 'Description', 5, 1000)
    };
  }

  function ownCrop(req) {
    const id = integer(req.params.id, 'Crop ID');
    const crop = db.prepare('SELECT * FROM crops WHERE id = ?').get(id);
    check(crop, 'Crop listing was not found.', 404);
    check(crop.farmer_id === req.user.id, 'You can only change your own crop listings.', 403);
    return crop;
  }

  router.get('/', (req, res) => {
    const conditions = [];
    const values = [];
    const search = String(req.query.search || '').trim().slice(0, 100);
    if (search) {
      conditions.push('(c.name LIKE ? OR u.name LIKE ?)');
      values.push(`%${search}%`, `%${search}%`);
    }
    if (req.query.district) {
      conditions.push('c.district = ?');
      values.push(district(req.query.district));
    }
    if (req.query.category) {
      check(categories.includes(req.query.category), 'Select a valid category.');
      conditions.push('c.category = ?');
      values.push(req.query.category);
    }
    if (req.query.farmer) {
      conditions.push('c.farmer_id = ?');
      values.push(integer(req.query.farmer, 'Farmer ID'));
    }
    if (req.query.mine === 'true') {
      check(req.user && req.user.role === 'farmer', 'Please log in as a farmer.', 403);
      conditions.push('c.farmer_id = ?');
      values.push(req.user.id);
    }
    const sorting = {
      newest: 'c.id DESC', price_asc: 'c.price_cents ASC, c.id DESC',
      price_desc: 'c.price_cents DESC, c.id DESC', name: 'c.name COLLATE NOCASE ASC'
    };
    const sort = req.query.sort || 'newest';
    check(Object.hasOwn(sorting, sort), 'Select a valid sort order.');
    const where = conditions.length ? ` WHERE ${conditions.join(' AND ')}` : '';
    const crops = db.prepare(`${selectCrop}${where} ORDER BY ${sorting[sort]}`).all(...values);
    res.json({ crops });
  });

  router.get('/:id', (req, res) => {
    const crop = db.prepare(`${selectCrop} WHERE c.id = ?`).get(integer(req.params.id, 'Crop ID'));
    check(crop, 'Crop listing was not found.', 404);
    res.json({ crop });
  });

  router.post('/', requireLogin('farmer'), (req, res) => {
    const crop = cropInput(req.body);
    const result = db.prepare(`
      INSERT INTO crops(farmer_id, name, category, district, quantity_kg, price_cents, description)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(req.user.id, crop.name, crop.category, crop.district, crop.quantity, crop.price, crop.description);
    res.status(201).json({ id: Number(result.lastInsertRowid), message: 'Crop listing added.' });
  });

  router.put('/:id', requireLogin('farmer'), (req, res) => {
    const existing = ownCrop(req);
    const crop = cropInput(req.body);
    db.prepare(`UPDATE crops SET name = ?, category = ?, district = ?, quantity_kg = ?,
      price_cents = ?, description = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`)
      .run(crop.name, crop.category, crop.district, crop.quantity, crop.price, crop.description, existing.id);
    res.json({ message: 'Crop listing updated.' });
  });

  router.delete('/:id', requireLogin('farmer'), (req, res) => {
    const crop = ownCrop(req);
    const linked = db.prepare('SELECT id FROM orders WHERE crop_id = ? LIMIT 1').get(crop.id);
    check(!linked, 'This crop has order history and cannot be deleted. Set its available quantity to zero to stop new orders.', 409);
    db.prepare('DELETE FROM crops WHERE id = ?').run(crop.id);
    res.json({ message: 'Crop listing deleted.' });
  });

  return router;
}

module.exports = { cropRoutes };
