const express = require('express');
const { requireLogin } = require('../middleware/auth');
const { check, integer } = require('../utils/validation');
const { transaction, timestamp, publicRecord } = require('../database');

function deliveryRoutes(db) {
  const router = express.Router();
  const deliveries = db.collection('deliveries');
  router.use(requireLogin('transporter'));
  router.get('/', async (req, res) => {
    const records = await deliveries.find({ $or: [{ transporter_id: null }, { transporter_id: req.user.id }] }).sort({ _id: -1 }).toArray();
    const jobs = await Promise.all(records.map(async job => {
      const order = await db.collection('orders').findOne({ _id: job.order_id });
      const crop = await db.collection('crops').findOne({ _id: order.crop_id });
      const [farmer, buyer] = await Promise.all([
        db.collection('users').findOne({ _id: crop.farmer_id }), db.collection('users').findOne({ _id: order.buyer_id })
      ]);
      return { ...publicRecord(job), quantity_kg: order.quantity_kg, delivery_address: order.delivery_address,
        delivery_district: order.delivery_district, crop_name: crop.name, pickup_district: crop.district,
        farmer_name: farmer.name, farmer_phone: farmer.phone, buyer_name: buyer.name, buyer_phone: buyer.phone };
    }));
    res.json({ jobs });
  });
  router.post('/:id/accept', async (req, res) => {
    const id = integer(req.params.id, 'Delivery ID');
    check(await deliveries.findOne({ _id: id }), 'Delivery job was not found.', 404);
    const result = await deliveries.updateOne({ _id: id, transporter_id: null, status: 'Available' },
      { $set: { transporter_id: req.user.id, status: 'Assigned', updated_at: timestamp() } });
    check(result.modifiedCount === 1, 'This job has already been accepted.', 409);
    res.json({ message: 'Delivery job accepted.' });
  });
  router.patch('/:id/status', async (req, res) => {
    const id = integer(req.params.id, 'Delivery ID');
    const status = req.body.status;
    check(['Picked up', 'Delivered'].includes(status), 'Select a valid delivery status.');
    await transaction(db, async session => {
      const job = await deliveries.findOne({ _id: id }, { session });
      check(job, 'Delivery job was not found.', 404);
      check(job.transporter_id === req.user.id, 'You can only update your own delivery jobs.', 403);
      const expected = status === 'Picked up' ? 'Assigned' : 'Picked up';
      check(job.status === expected, 'Follow the delivery steps in order: assigned, picked up, delivered.', 409);
      const now = timestamp();
      await deliveries.updateOne({ _id: id }, { $set: { status, updated_at: now } }, { session });
      if (status === 'Delivered') {
        await db.collection('orders').updateOne({ _id: job.order_id, status: 'Accepted' }, { $set: { status: 'Delivered', updated_at: now } }, { session });
      }
    });
    res.json({ message: `Delivery marked as ${status.toLowerCase()}.` });
  });
  return router;
}
module.exports = { deliveryRoutes };
