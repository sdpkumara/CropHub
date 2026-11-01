const express = require('express');
const session = require('express-session');
const path = require('node:path');
const { randomBytes, timingSafeEqual } = require('node:crypto');
const { openDatabase } = require('./database');
const { authRoutes, userProjection } = require('./routes/auth');
const { cropRoutes } = require('./routes/crops');
const { orderRoutes } = require('./routes/orders');
const { deliveryRoutes } = require('./routes/deliveries');
const { HttpError, districts, categories } = require('./utils/validation');

async function createApp(options = {}) {
  const database = await openDatabase(options);
  const db = database.db;
  const app = express();
  app.locals.db = db;
  app.locals.close = database.close;
  app.locals.mongoUri = database.uri;
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'same-origin',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
    });
    next();
  });
  app.use(express.json({ limit: '64kb' }));
  app.use('/api', session({
    name: 'crophub.sid',
    secret: options.sessionSecret || process.env.SESSION_SECRET || randomBytes(32).toString('hex'),
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax', secure: false, maxAge: 8 * 60 * 60 * 1000 }
  }));
  app.use('/api', async (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!req.session.csrfToken) req.session.csrfToken = randomBytes(24).toString('hex');
    req.user = req.session.userId
      ? require('./database').publicRecord(await db.collection('users').findOne({ _id: req.session.userId }, { projection: userProjection }))
      : null;
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      const supplied = Buffer.from(req.get('X-CSRF-Token') || '');
      const expected = Buffer.from(req.session.csrfToken);
      if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
        return next(new HttpError(403, 'Your session has changed. Refresh the page and try again.'));
      }
      if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
        return next(new HttpError(400, 'Submit a valid JSON object.'));
      }
    }
    next();
  });
  app.get('/api/session', (req, res) => res.json({
    user: req.user || null, csrfToken: req.session.csrfToken, districts, categories
  }));
  app.use('/api/auth', authRoutes(db));
  app.use('/api/crops', cropRoutes(db));
  app.use('/api/orders', orderRoutes(db));
  app.use('/api/deliveries', deliveryRoutes(db));
  app.use('/api', (req, res) => res.status(404).json({ message: 'This API route was not found.' }));
  app.use('/vendor', express.static(path.join(__dirname, 'node_modules', 'bootstrap', 'dist', 'css')));
  app.use(express.static(path.join(__dirname, 'public')));
  app.use((req, res) => res.status(404).type('text').send('Page not found. Open / to return to CropHub.'));
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.type === 'entity.parse.failed') return res.status(400).json({ message: 'The request contains invalid JSON.' });
    if (error.type === 'entity.too.large') return res.status(413).json({ message: 'The submitted information is too large.' });
    const status = error.status || 500;
    if (status >= 500) console.error(error);
    res.status(status).json({ message: status >= 500 ? 'Something went wrong. Please try again.' : error.message });
  });
  return app;
}

module.exports = { createApp };
