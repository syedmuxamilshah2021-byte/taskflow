// Tiny JSON-file database. No native modules, works on any host.
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const FILE = path.join(DATA_DIR, 'db.json');
const SEED = path.join(DATA_DIR, 'seed.json');

let cache = null;

function load() {
  if (!fs.existsSync(FILE)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.copyFileSync(SEED, FILE);
  }
  try {
    return JSON.parse(fs.readFileSync(FILE, 'utf8'));
  } catch (e) {
    console.warn('db.json was unreadable, restoring from seed.json');
    fs.copyFileSync(SEED, FILE);
    return JSON.parse(fs.readFileSync(FILE, 'utf8'));
  }
}

function db() {
  if (!cache) cache = load();
  return cache;
}

function save() {
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(cache, null, 2));
  fs.renameSync(tmp, FILE);
}

function id(prefix) {
  return (
    prefix + '-' +
    Date.now().toString(36).slice(-5).toUpperCase() +
    Math.random().toString(36).slice(2, 5).toUpperCase()
  );
}

module.exports = { db, save, id };
