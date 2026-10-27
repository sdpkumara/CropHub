const express = require('express');
const { requireLogin } = require('../middleware/auth');
const { check, integer, transaction } = require('../utils/validation');

function deliveryRoutes(db) {
  const router = express.Router();
  router.use(requireLogin('transporter'));

  router.get('/', (req, res) => {
    const jobs = db.prepare(`
      SELECT d.*, o.quantity_kg, o.delivery_address, o.delivery_district,
        c.name AS crop_name, c.district AS pickup_district,
        f.name AS farmer_name, f.phone AS farmer_phone,
        b.name AS buyer_name, b.phone AS buyer_phone
      FROM deliveries d JOIN orders o ON o.id = d.order_id
      JOIN crops c ON c.id = o.crop_id JOIN users f ON f.id = c.farmer_id
      JOIN users b ON b.id = o.buyer_id
      WHERE d.transporter_id IS NULL OR d.transporter_id = ? ORDER BY d.id DESC
    `).all(req.user.id);
    res.json({ jobs });
  });

  router.post('/:id/accept', (req, res) => {
    const id = integer(req.params.id, 'Delivery ID');
    const job = db.prepare('SELECT * FROM deliveries WHERE id = ?').get(id);
    check(job, 'Delivery job was not found.', 404);
    const result = db.prepare(`UPDATE deliveries SET transporter_id = ?, status = 'Assigned',
      updated_at = CURRENT_TIMESTAMP WHERE id = ? AND transporter_id IS NULL AND status = 'Available'`)
      .run(req.user.id, id);
    check(result.changes === 1, 'This job has already been accepted.', 409);
    res.json({ message: 'Delivery job accepted.' });
  });

  router.patch('/:id/status', (req, res) => {
    const id = integer(req.params.id, 'Delivery ID');
    const status = req.body.status;
    check(['Picked up', 'Delivered'].includes(status), 'Select a valid delivery status.');
    transaction(db, () => {
      const job = db.prepare('SELECT * FROM deliveries WHERE id = ?').get(id);
      check(job, 'Delivery job was not found.', 404);
      check(job.transporter_id === req.user.id, 'You can only update your own delivery jobs.', 403);
      const expected = status === 'Picked up' ? 'Assigned' : 'Picked up';
      check(job.status === expected, 'Follow the delivery steps in order: assigned, picked up, delivered.', 409);
      db.prepare('UPDATE deliveries SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(status, id);
      if (status === 'Delivered') {
        db.prepare("UPDATE orders SET status = 'Delivered', updated_at = CURRENT_TIMESTAMP WHERE id = ?")
          .run(job.order_id);
      }
    });
    res.json({ message: `Delivery marked as ${status.toLowerCase()}.` });
  });

  return router;
}

module.exports = { deliveryRoutes };
