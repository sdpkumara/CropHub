const express = require('express');
const { randomBytes } = require('node:crypto');
const { hashPassword, verifyPassword } = require('../utils/passwords');
const { check, text, district, integer } = require('../utils/validation');
const { requireLogin } = require('../middleware/auth');

const userFields = 'id, name, email, role, phone, district, created_at';

function authRoutes(db) {
  const router = express.Router();

  function startSession(req, res, next, user) {
    req.session.regenerate(error => {
      if (error) return next(error);
      req.session.userId = user.id;
      req.session.csrfToken = randomBytes(24).toString('hex');
      res.json({ user, csrfToken: req.session.csrfToken });
    });
  }

  router.post('/register', (req, res, next) => {
    const name = text(req.body.name, 'Name', 2, 80);
    const email = text(req.body.email, 'Email', 5, 120).toLowerCase();
    check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'Enter a valid email address.');
    const password = req.body.password;
    check(typeof password === 'string' && password.length >= 8 && password.length <= 128,
      'Password must contain 8 to 128 characters.');
    const role = req.body.role;
    check(['farmer', 'buyer', 'transporter'].includes(role), 'Select a valid account type.');
    const phone = text(req.body.phone, 'Phone number', 10, 10);
    check(/^0\d{9}$/.test(phone), 'Enter a 10-digit Sri Lankan phone number starting with 0.');
    const location = district(req.body.district);
    check(!db.prepare('SELECT id FROM users WHERE email = ?').get(email),
      'An account already uses that email address.', 409);
    const result = db.prepare(`
      INSERT INTO users(name, email, password_hash, role, phone, district)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(name, email, hashPassword(password), role, phone, location);
    const user = db.prepare(`SELECT ${userFields} FROM users WHERE id = ?`).get(Number(result.lastInsertRowid));
    startSession(req, res, next, user);
  });

  router.post('/login', (req, res, next) => {
    const email = text(req.body.email, 'Email', 5, 120).toLowerCase();
    const password = req.body.password;
    check(typeof password === 'string' && password.length <= 128, 'Enter a valid password.');
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    check(user && verifyPassword(password, user.password_hash), 'Email or password is incorrect.', 401);
    const publicUser = db.prepare(`SELECT ${userFields} FROM users WHERE id = ?`).get(user.id);
    startSession(req, res, next, publicUser);
  });

  router.post('/logout', requireLogin(), (req, res, next) => {
    req.session.destroy(error => {
      if (error) return next(error);
      res.clearCookie('crophub.sid');
      res.json({ message: 'You have logged out.' });
    });
  });

  router.put('/profile', requireLogin(), (req, res) => {
    const name = text(req.body.name, 'Name', 2, 80);
    const phone = text(req.body.phone, 'Phone number', 10, 10);
    check(/^0\d{9}$/.test(phone), 'Enter a 10-digit phone number starting with 0.');
    const location = district(req.body.district);
    db.prepare('UPDATE users SET name = ?, phone = ?, district = ? WHERE id = ?')
      .run(name, phone, location, req.user.id);
    const user = db.prepare(`SELECT ${userFields} FROM users WHERE id = ?`).get(req.user.id);
    res.json({ user, message: 'Your profile has been updated.' });
  });

  router.get('/farmers/:id', (req, res) => {
    const id = integer(req.params.id, 'Farmer ID');
    const farmer = db.prepare(`
      SELECT id, name, phone, district, created_at FROM users WHERE id = ? AND role = 'farmer'
    `).get(id);
    check(farmer, 'Farmer was not found.', 404);
    res.json({ farmer });
  });

  return router;
}

module.exports = { authRoutes, userFields };
