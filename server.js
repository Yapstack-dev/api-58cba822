const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const { Pool } = require('pg');

const app = express();
app.use(cors());
app.use(express.json());

let ready = false;
let pool = null;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function connectDb() {
  const deadline = Date.now() + 120000;
  while (Date.now() < deadline) {
    let p = null;
    try {
      p = new Pool({ connectionString: process.env.DATABASE_URL });
      p.on('error', () => {});
      await p.query('CREATE TABLE IF NOT EXISTS links (code TEXT PRIMARY KEY, url TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now())');
      pool = p;
      ready = true;
      return;
    } catch (e) {
      if (p) p.end().catch(() => {});
      await sleep(2000);
    }
  }
  console.error('Could not connect to database');
}
connectDb();

const ALPHABET = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function makeCode(len = 7) {
  const bytes = crypto.randomBytes(len);
  let s = '';
  for (let i = 0; i < len; i++) s += ALPHABET[bytes[i] % ALPHABET.length];
  return s;
}

function validUrl(u) {
  if (typeof u !== 'string' || u.length === 0 || u.length > 2048) return false;
  try {
    const parsed = new URL(u);
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.hostname.length > 0;
  } catch (e) {
    return false;
  }
}

function requireDb(req, res, next) {
  if (!ready) return res.status(503).json({ error: 'Database not ready' });
  next();
}

app.get('/health', (req, res) => {
  if (ready) return res.status(200).json({ ok: true });
  res.status(503).json({ ok: false });
});

app.get('/', (req, res) => {
  res.json({
    service: 'api',
    description: 'URL shortener',
    endpoints: [
      { method: 'GET', path: '/', description: 'Service info' },
      { method: 'GET', path: '/health', description: 'Readiness check' },
      { method: 'POST', path: '/links', description: 'Create a short link from {url}' },
      { method: 'GET', path: '/:code', description: 'Redirect (302) to the original URL' }
    ]
  });
});

app.post('/links', requireDb, async (req, res) => {
  const body = req.body;
  if (!body || typeof body !== 'object' || !validUrl(body.url)) {
    return res.status(400).json({ error: 'url must be an absolute http or https URL with a host' });
  }
  try {
    for (let i = 0; i < 10; i++) {
      const code = makeCode();
      const r = await pool.query('INSERT INTO links (code, url) VALUES ($1, $2) ON CONFLICT (code) DO NOTHING RETURNING code', [code, body.url]);
      if (r.rowCount === 1) {
        const base = process.env.BASE_URL ? process.env.BASE_URL.replace(/\/+$/, '') : req.protocol + '://' + req.get('host');
        return res.status(201).json({ code, shortUrl: base + '/' + code });
      }
    }
    res.status(500).json({ error: 'Could not generate unique code' });
  } catch (e) {
    res.status(500).json({ error: 'Internal error' });
  }
});

app.get('/:code', requireDb, async (req, res) => {
  try {
    const r = await pool.query('SELECT url FROM links WHERE code = $1', [req.params.code]);
    if (r.rowCount === 0) return res.status(404).json({ error: 'Not found' });
    res.status(302).set('Location', r.rows[0].url).end();
  } catch (e) {
    res.status(500).json({ error: 'Internal error' });
  }
});

app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
  res.status(500).json({ error: 'Internal error' });
});

const port = process.env.PORT || 3000;
app.listen(port, '0.0.0.0', () => console.log('listening on ' + port));
