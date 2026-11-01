const express = require('express');
const { randomBytes } = require('node:crypto');
const { hashPassword, verifyPassword } = require('../utils/passwords');
const { check, text, district, integer } = require('../utils/validation');
const { nextId, timestamp, publicRecord } = require('../database');
const { requireLogin } = require('../middleware/auth');

const userProjection = { name: 1, email: 1, role: 1, phone: 1, district: 1, created_at: 1 };
function authRoutes(db) {
  const router = express.Router();
  const users = db.collection('users');
  function startSession(req, res, next, user) {
    req.session.regenerate(error => {
      if (error) return next(error);
      req.session.userId = user.id;
      req.session.csrfToken = randomBytes(24).toString('hex');
      res.json({ user, csrfToken: req.session.csrfToken });
    });
  }
  router.post('/register', async (req, res, next) => {
    const name = text(req.body.name, 'Name', 2, 80);
    const email = text(req.body.email, 'Email', 5, 120).toLowerCase();
    check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'Enter a valid email address.');
    const password = req.body.password;
    check(typeof password === 'string' && password.length >= 8 && password.length <= 128, 'Password must contain 8 to 128 characters.');
    const role = req.body.role;
    check(['farmer', 'buyer', 'transporter'].includes(role), 'Select a valid account type.');
    const phone = text(req.body.phone, 'Phone number', 10, 10);
    check(/^0\d{9}$/.test(phone), 'Enter a 10-digit Sri Lankan phone number starting with 0.');
    const location = district(req.body.district);
    const _id = await nextId(db, 'users');
    try {
      await users.insertOne({ _id, name, email, password_hash: hashPassword(password), role, phone, district: location, created_at: timestamp() });
    } catch (error) {
      if (error.code === 11000) return next(Object.assign(new Error('An account already uses that email address.'), { status: 409 }));
      throw error;
    }
    startSession(req, res, next, publicRecord(await users.findOne({ _id }, { projection: userProjection })));
  });
  router.post('/login', async (req, res, next) => {
    const email = text(req.body.email, 'Email', 5, 120).toLowerCase();
    const password = req.body.password;
    check(typeof password === 'string' && password.length <= 128, 'Enter a valid password.');
    const user = await users.findOne({ email }, { collation: { locale: 'en', strength: 2 } });
    check(user && verifyPassword(password, user.password_hash), 'Email or password is incorrect.', 401);
    startSession(req, res, next, publicRecord(await users.findOne({ _id: user._id }, { projection: userProjection })));
  });
  router.post('/logout', requireLogin(), (req, res, next) => {
    req.session.destroy(error => {
      if (error) return next(error);
      res.clearCookie('crophub.sid');
      res.json({ message: 'You have logged out.' });
    });
  });
  router.put('/profile', requireLogin(), async (req, res) => {
    const name = text(req.body.name, 'Name', 2, 80);
    const phone = text(req.body.phone, 'Phone number', 10, 10);
    check(/^0\d{9}$/.test(phone), 'Enter a 10-digit phone number starting with 0.');
    const location = district(req.body.district);
    const user = await users.findOneAndUpdate({ _id: req.user.id }, { $set: { name, phone, district: location } }, { returnDocument: 'after', projection: userProjection });
    res.json({ user: publicRecord(user), message: 'Your profile has been updated.' });
  });
  router.get('/farmers/:id', async (req, res) => {
    const id = integer(req.params.id, 'Farmer ID');
    const farmer = await users.findOne({ _id: id, role: 'farmer' }, { projection: { name: 1, phone: 1, district: 1, created_at: 1 } });
    check(farmer, 'Farmer was not found.', 404);
    res.json({ farmer: publicRecord(farmer) });
  });
  return router;
}
module.exports = { authRoutes, userProjection };
