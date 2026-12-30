const { db, save, id } = require('./db');

const ADMIN_KEY = process.env.ADMIN_KEY || 'admin123';

function clean(value, max = 500) {
  return String(value ?? '').trim().slice(0, max);
}

function missing(body, fields) {
  const empty = fields.filter((f) => clean(body[f]) === '');
  return empty.length ? 'Please fill in: ' + empty.join(', ') : null;
}

function isEmail(v) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || ''));
}

function isPhone(v) {
  return /^[0-9+\-\s]{7,16}$/.test(String(v || ''));
}

function adminOnly(req, res, next) {
  if (req.headers['x-admin-key'] !== ADMIN_KEY) {
    return res.status(401).json({ error: 'Wrong admin key' });
  }
  next();
}

function mountContact(app) {
  app.post('/api/contact', (req, res) => {
    const b = req.body || {};
    const err = missing(b, ['name', 'email', 'message']);
    if (err) return res.status(400).json({ error: err });
    if (!isEmail(b.email)) return res.status(400).json({ error: 'Please enter a valid email' });
    const msg = {
      id: id('MSG'),
      name: clean(b.name, 80),
      email: clean(b.email, 120),
      message: clean(b.message, 2000),
      createdAt: new Date().toISOString(),
    };
    const data = db();
    data.messages = data.messages || [];
    data.messages.unshift(msg);
    save();
    res.status(201).json({ ok: true, id: msg.id });
  });

  app.post('/api/newsletter', (req, res) => {
    const email = clean((req.body || {}).email, 120).toLowerCase();
    if (!isEmail(email)) return res.status(400).json({ error: 'Please enter a valid email' });
    const data = db();
    data.subscribers = data.subscribers || [];
    if (!data.subscribers.some((s) => s.email === email)) {
      data.subscribers.push({ email, createdAt: new Date().toISOString() });
      save();
    }
    res.status(201).json({ ok: true });
  });

  app.get('/api/admin/messages', adminOnly, (req, res) => {
    res.json(db().messages || []);
  });
}

module.exports = { clean, missing, isEmail, isPhone, adminOnly, mountContact, ADMIN_KEY };
