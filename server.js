process.env.TZ = process.env.TZ || 'Asia/Karachi';
const { createApp, start } = require('./lib/server-base');
const { db, save, id } = require('./lib/db');
const { clean, mountContact } = require('./lib/util');
const { mountAuth, requireAuth } = require('./lib/auth');

const app = createApp();
mountAuth(app);

const STATUSES = ['todo', 'doing', 'done'];
const PRIORITIES = ['low', 'medium', 'high'];
const pad = (n) => String(n).padStart(2, '0');
const dayStr = (offset = 0) => {
  const d = new Date(Date.now() + offset * 86400000);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

// New accounts get a few example tasks so the board is not empty
function seedFor(user) {
  const now = new Date().toISOString();
  const samples = [
    ['Welcome to TaskFlow 👋', 'Drag this card to "In Progress" or use the arrow buttons.', 'todo', 'medium', dayStr(2), 'Getting started'],
    ['Create your first real task', 'Click "+ New Task" at the top of the board.', 'todo', 'high', dayStr(1), 'Getting started'],
    ['Check your profile stats', 'Open the Profile page to see your completion rate.', 'doing', 'low', dayStr(5), 'Getting started'],
    ['Sign up for TaskFlow', 'Done! Nice work.', 'done', 'low', dayStr(0), 'Getting started'],
  ];
  samples.forEach(([title, description, status, priority, dueDate, tag], i) => {
    db().tasks.push({ id: id('TSK'), userId: user.id, title, description, status, priority, dueDate, tag, order: i, createdAt: now, updatedAt: now });
  });
  user.seeded = true;
  save();
}

function validate(b, partial) {
  const out = {};
  if (!partial || b.title !== undefined) {
    const title = clean(b.title, 120);
    if (!title) return { error: 'Task title is required' };
    out.title = title;
  }
  if (b.description !== undefined) out.description = clean(b.description, 1000);
  if (b.tag !== undefined) out.tag = clean(b.tag, 30);
  if (b.status !== undefined) {
    if (!STATUSES.includes(b.status)) return { error: 'Invalid status' };
    out.status = b.status;
  }
  if (b.priority !== undefined) {
    if (!PRIORITIES.includes(b.priority)) return { error: 'Invalid priority' };
    out.priority = b.priority;
  }
  if (b.dueDate !== undefined) {
    if (b.dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(b.dueDate)) return { error: 'Invalid due date' };
    out.dueDate = b.dueDate || '';
  }
  if (b.order !== undefined) out.order = Number(b.order) || 0;
  return { data: out };
}

const mine = (req) => db().tasks.filter((t) => t.userId === req.user.id);

app.get('/api/tasks', requireAuth, (req, res) => {
  if (!req.user.seeded && mine(req).length === 0) seedFor(req.user);
  let list = mine(req);
  const { q, priority } = req.query;
  if (priority) list = list.filter((t) => t.priority === priority);
  if (q) {
    const s = String(q).toLowerCase();
    list = list.filter((t) => `${t.title} ${t.description} ${t.tag}`.toLowerCase().includes(s));
  }
  res.json(list.sort((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt)));
});

app.post('/api/tasks', requireAuth, (req, res) => {
  const v = validate(req.body || {}, false);
  if (v.error) return res.status(400).json({ error: v.error });
  if (mine(req).length >= 500) return res.status(400).json({ error: 'Task limit reached (500)' });
  const now = new Date().toISOString();
  const task = {
    id: id('TSK'), userId: req.user.id, description: '', tag: '', status: 'todo', priority: 'medium', dueDate: '',
    ...v.data, order: Date.now(), createdAt: now, updatedAt: now,
  };
  db().tasks.push(task);
  save();
  res.status(201).json(task);
});

app.patch('/api/tasks/:id', requireAuth, (req, res) => {
  const task = mine(req).find((t) => t.id === req.params.id);
  if (!task) return res.status(404).json({ error: 'Task not found' });
  const v = validate(req.body || {}, true);
  if (v.error) return res.status(400).json({ error: v.error });
  if (v.data.status && v.data.status !== task.status && v.data.order === undefined) v.data.order = Date.now();
  Object.assign(task, v.data, { updatedAt: new Date().toISOString() });
  if (task.status === 'done' && !task.completedAt) task.completedAt = task.updatedAt;
  if (task.status !== 'done') delete task.completedAt;
  save();
  res.json(task);
});

app.delete('/api/tasks/:id', requireAuth, (req, res) => {
  const data = db();
  const task = mine(req).find((t) => t.id === req.params.id);
  if (!task) return res.status(404).json({ error: 'Task not found' });
  data.tasks = data.tasks.filter((t) => t.id !== task.id);
  save();
  res.json({ ok: true });
});

app.get('/api/stats', requireAuth, (req, res) => {
  const list = mine(req);
  const today = dayStr(0);
  const count = (fn) => list.filter(fn).length;
  const done = count((t) => t.status === 'done');
  res.json({
    total: list.length,
    todo: count((t) => t.status === 'todo'),
    doing: count((t) => t.status === 'doing'),
    done,
    overdue: count((t) => t.status !== 'done' && t.dueDate && t.dueDate < today),
    dueToday: count((t) => t.status !== 'done' && t.dueDate === today),
    completionRate: list.length ? Math.round((done / list.length) * 100) : 0,
    byPriority: Object.fromEntries(PRIORITIES.map((p) => [p, count((t) => t.priority === p && t.status !== 'done')])),
  });
});

mountContact(app);
start(app, 'TaskFlow');
