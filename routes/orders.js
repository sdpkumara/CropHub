const express = require('express');
const { requireLogin } = require('../middleware/auth');
const { check, text, integer, district, transaction } = require('../utils/validation');

function orderRoutes(db) {
  const router = express.Router();
  router.use(requireLogin());

  router.get('/', (req, res) => {
    check(['farmer', 'buyer'].includes(req.user.role), 'Open delivery jobs to view your work.', 403);
    const condition = req.user.role === 'farmer' ? 'c.farmer_id = ?' : 'o.buyer_id = ?';
    const orders = db.prepare(`
      SELECT o.*, c.name AS crop_name, c.district AS pickup_district,
        f.name AS farmer_name, f.phone AS farmer_phone,
        b.name AS buyer_name, b.phone AS buyer_phone,
        d.status AS delivery_status, t.name AS transporter_name
      FROM orders o JOIN crops c ON c.id = o.crop_id
      JOIN users f ON f.id = c.farmer_id JOIN users b ON b.id = o.buyer_id
      LEFT JOIN deliveries d ON d.order_id = o.id
      LEFT JOIN users t ON t.id = d.transporter_id
      WHERE ${condition} ORDER BY o.id DESC
    `).all(req.user.id);
    res.json({ orders });
  });

  router.post('/', requireLogin('buyer'), (req, res) => {
    const cropId = integer(req.body.crop_id, 'Crop ID');
    const quantity = integer(req.body.quantity_kg, 'Order quantity');
    const address = text(req.body.delivery_address, 'Delivery address', 8, 250);
    const location = district(req.body.delivery_district);
    const id = transaction(db, () => {
      const crop = db.prepare('SELECT * FROM crops WHERE id = ?').get(cropId);
      check(crop, 'Crop listing was not found.', 404);
      check(crop.quantity_kg >= quantity, 'The requested quantity is no longer available.', 409);

       db.prepare('UPDATE crops SET quantity_kg = quantity_kg - ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
        .run(quantity, cropId);
      return db.prepare(`
        INSERT INTO orders(buyer_id, crop_id, quantity_kg, unit_price_cents, total_cents,
          delivery_address, delivery_district) VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(req.user.id, cropId, quantity, crop.price_cents,
        quantity * crop.price_cents, address, location).lastInsertRowid;
    });
    res.status(201).json({ id: Number(id), message: 'Order sent to the farmer. Your quantity has been reserved.' });
  });

  router.patch('/:id/status', requireLogin('farmer'), (req, res) => {
    const id = integer(req.params.id, 'Order ID');
    const status = req.body.status;
    check(['Accepted', 'Rejected'].includes(status), 'Select Accepted or Rejected.');
    transaction(db, () => {
      const order = db.prepare(`SELECT o.*, c.farmer_id FROM orders o
        JOIN crops c ON c.id = o.crop_id WHERE o.id = ?`).get(id);
      check(order, 'Order was not found.', 404);
      check(order.farmer_id === req.user.id, 'This order belongs to another farmer.', 403);
      check(order.status === 'Pending', 'This order has already been processed.', 409);
      db.prepare('UPDATE orders SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(status, id);
      if (status === 'Rejected') {
        db.prepare('UPDATE crops SET quantity_kg = quantity_kg + ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
          .run(order.quantity_kg, order.crop_id);
      } else {
        db.prepare('INSERT INTO deliveries(order_id) VALUES (?)').run(id);
      }
    });
    res.json({ message: status === 'Accepted' ? 'Order accepted. A delivery job is now available.' : 'Order rejected and stock restored.' });
  });

  return router;
}

module.exports = { orderRoutes };
