const express = require('express');
const path = require('path');

const PUBLIC = path.join(__dirname, '..', 'public');

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));
  app.get('/api/health', (req, res) => res.json({ ok: true, time: new Date().toISOString() }));
  return app;
}

function start(app, name) {
  app.use(express.static(PUBLIC, { extensions: ['html'] }));
  app.use('/api', (req, res) => res.status(404).json({ error: 'API route not found' }));
  app.use((req, res) => res.status(404).sendFile(path.join(PUBLIC, '404.html')));
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Invalid JSON body' });
    }
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on the server' });
  });

  const PORT = process.env.PORT || 3000;
  return app.listen(PORT, () => {
    console.log(`${name} running at http://localhost:${PORT}`);
  });
}

module.exports = { createApp, start };
