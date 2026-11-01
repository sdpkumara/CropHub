const express = require('express');
const { requireLogin } = require('../middleware/auth');
const { check, text, integer, district } = require('../utils/validation');
const { transaction, nextId, timestamp, publicRecord } = require('../database');

function orderRoutes(db) {
  const router = express.Router();
  const orders = db.collection('orders');
  router.use(requireLogin());
  router.get('/', async (req, res) => {
    check(['farmer', 'buyer'].includes(req.user.role), 'Open delivery jobs to view your work.', 403);
    let filter = { buyer_id: req.user.id };
    if (req.user.role === 'farmer') {
      const crops = await db.collection('crops').find({ farmer_id: req.user.id }, { projection: { _id: 1 } }).toArray();
      filter = { crop_id: { $in: crops.map(c => c._id) } };
    }
    const records = await orders.find(filter).sort({ _id: -1 }).toArray();
    const result = await Promise.all(records.map(async order => {
      const crop = await db.collection('crops').findOne({ _id: order.crop_id });
      const [farmer, buyer, delivery] = await Promise.all([
        db.collection('users').findOne({ _id: crop.farmer_id }),
        db.collection('users').findOne({ _id: order.buyer_id }),
        db.collection('deliveries').findOne({ order_id: order._id })
      ]);
      const transporter = delivery?.transporter_id ? await db.collection('users').findOne({ _id: delivery.transporter_id }) : null;
      return { ...publicRecord(order), crop_name: crop.name, pickup_district: crop.district,
        farmer_name: farmer.name, farmer_phone: farmer.phone, buyer_name: buyer.name, buyer_phone: buyer.phone,
        delivery_status: delivery?.status || null, transporter_name: transporter?.name || null };
    }));
    res.json({ orders: result });
  });
  router.post('/', requireLogin('buyer'), async (req, res) => {
    const cropId = integer(req.body.crop_id, 'Crop ID');
    const quantity = integer(req.body.quantity_kg, 'Order quantity');
    const address = text(req.body.delivery_address, 'Delivery address', 8, 250);
    const location = district(req.body.delivery_district);
    const id = await transaction(db, async session => {
      const crop = await db.collection('crops').findOne({ _id: cropId }, { session });
      check(crop, 'Crop listing was not found.', 404);
      check(crop.quantity_kg >= quantity, 'The requested quantity is no longer available.', 409);
      const now = timestamp();
      const reserved = await db.collection('crops').updateOne({ _id: cropId, quantity_kg: { $gte: quantity } },
        { $inc: { quantity_kg: -quantity }, $set: { updated_at: now } }, { session });
      check(reserved.modifiedCount === 1, 'The requested quantity is no longer available.', 409);
      const _id = await nextId(db, 'orders', session);
      await orders.insertOne({ _id, buyer_id: req.user.id, crop_id: cropId, quantity_kg: quantity,
        unit_price_cents: crop.price_cents, total_cents: quantity * crop.price_cents, status: 'Pending',
        delivery_address: address, delivery_district: location, created_at: now, updated_at: now }, { session });
      return _id;
    });
    res.status(201).json({ id, message: 'Order sent to the farmer. Your quantity has been reserved.' });
  });
  router.patch('/:id/status', requireLogin('farmer'), async (req, res) => {
    const id = integer(req.params.id, 'Order ID');
    const status = req.body.status;
    check(['Accepted', 'Rejected'].includes(status), 'Select Accepted or Rejected.');
    await transaction(db, async session => {
      const order = await orders.findOne({ _id: id }, { session });
      check(order, 'Order was not found.', 404);
      const crop = await db.collection('crops').findOne({ _id: order.crop_id }, { session });
      check(crop?.farmer_id === req.user.id, 'This order belongs to another farmer.', 403);
      check(order.status === 'Pending', 'This order has already been processed.', 409);
      const now = timestamp();
      await orders.updateOne({ _id: id }, { $set: { status, updated_at: now } }, { session });
      if (status === 'Rejected') {
        await db.collection('crops').updateOne({ _id: order.crop_id }, { $inc: { quantity_kg: order.quantity_kg }, $set: { updated_at: now } }, { session });
      } else {
        await db.collection('deliveries').insertOne({ _id: await nextId(db, 'deliveries', session), order_id: id,
          transporter_id: null, status: 'Available', created_at: now, updated_at: now }, { session });
      }
    });
    res.json({ message: status === 'Accepted' ? 'Order accepted. A delivery job is now available.' : 'Order rejected and stock restored.' });
  });
  return router;
}
module.exports = { orderRoutes };
