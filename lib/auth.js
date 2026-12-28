// Email + password auth with scrypt hashing and bearer-token sessions.
const crypto = require('crypto');
const { db, save, id } = require('./db');
const { clean, missing, isEmail } = require('./util');

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function checkPassword(password, stored) {
  const [salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const test = crypto.scryptSync(password, salt, 64);
  const real = Buffer.from(hash, 'hex');
  return real.length === test.length && crypto.timingSafeEqual(test, real);
}

function publicUser(u) {
  return { id: u.id, name: u.name, email: u.email, createdAt: u.createdAt };
}

function newSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  db().sessions.push({ token, userId, createdAt: new Date().toISOString() });
  save();
  return token;
}

function requireAuth(req, res, next) {
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const data = db();
  const session = token && data.sessions.find((s) => s.token === token);
  const user = session && data.users.find((u) => u.id === session.userId);
  if (!user) return res.status(401).json({ error: 'Please log in first' });
  req.user = user;
  req.token = token;
  next();
}

function mountAuth(app) {
  app.post('/api/auth/register', (req, res) => {
    const b = req.body || {};
    const err = missing(b, ['name', 'email', 'password']);
    if (err) return res.status(400).json({ error: err });
    const email = clean(b.email, 120).toLowerCase();
    if (!isEmail(email)) return res.status(400).json({ error: 'Please enter a valid email' });
    if (String(b.password).length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
    const data = db();
    if (data.users.some((u) => u.email === email)) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }
    const user = {
      id: id('USR'),
      name: clean(b.name, 60),
      email,
      password: hashPassword(String(b.password)),
      createdAt: new Date().toISOString(),
    };
    data.users.push(user);
    const token = newSession(user.id);
    res.status(201).json({ token, user: publicUser(user) });
  });

  app.post('/api/auth/login', (req, res) => {
    const b = req.body || {};
    const err = missing(b, ['email', 'password']);
    if (err) return res.status(400).json({ error: err });
    const user = db().users.find((u) => u.email === clean(b.email, 120).toLowerCase());
    if (!user || !checkPassword(String(b.password), user.password)) {
      return res.status(401).json({ error: 'Wrong email or password' });
    }
    const token = newSession(user.id);
    res.json({ token, user: publicUser(user) });
  });

  app.post('/api/auth/logout', requireAuth, (req, res) => {
    const data = db();
    data.sessions = data.sessions.filter((s) => s.token !== req.token);
    save();
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req, res) => res.json(publicUser(req.user)));

  app.patch('/api/auth/me', requireAuth, (req, res) => {
    const b = req.body || {};
    if (b.name !== undefined) {
      const name = clean(b.name, 60);
      if (!name) return res.status(400).json({ error: 'Name cannot be empty' });
      req.user.name = name;
    }
    if (b.newPassword !== undefined) {
      if (!checkPassword(String(b.currentPassword || ''), req.user.password)) {
        return res.status(400).json({ error: 'Current password is wrong' });
      }
      if (String(b.newPassword).length < 6) {
        return res.status(400).json({ error: 'New password must be at least 6 characters' });
      }
      req.user.password = hashPassword(String(b.newPassword));
    }
    save();
    res.json(publicUser(req.user));
  });
}

module.exports = { mountAuth, requireAuth, publicUser };
