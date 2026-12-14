'use strict';
// Offsite Planner: zero-dependency Node server. Book, plan and schedule meetings and outings.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 8080;
const DATA_FILE = process.env.DATA_FILE || path.join(process.env.DATA_DIR || '/tmp', 'events.json');
const INDEX = fs.readFileSync(path.join(__dirname, 'public', 'index.html'));

let events = [];
try { events = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); } catch (_) { /* start empty */ }
const save = () => { try { fs.writeFileSync(DATA_FILE, JSON.stringify(events)); } catch (_) { /* in-memory fallback */ } };

const id = () => crypto.randomBytes(4).toString('hex');
const clip = (v, n = 200) => String(v == null ? '' : v).trim().slice(0, n);
const toMin = (t) => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m; };
const TYPES = ['meeting', 'outing'];

function conflictsFor(ev) {
  const s = toMin(ev.time), e = s + ev.duration;
  return events.filter((o) => o.id !== ev.id && o.date === ev.date &&
    toMin(o.time) < e && s < toMin(o.time) + o.duration).map((o) => o.id);
}

function send(res, code, body) {
  const json = JSON.stringify(body);
  res.writeHead(code, { 'Content-Type': 'application/json' });
  res.end(json);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (c) => { raw += c; if (raw.length > 20000) { reject(new Error('too large')); req.destroy(); } });
    req.on('end', () => { try { resolve(raw ? JSON.parse(raw) : {}); } catch (e) { reject(e); } });
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const parts = url.pathname.split('/').filter(Boolean); // e.g. ['api','events',':id','plan']
  try {
    if (req.method === 'GET' && url.pathname === '/healthz') return send(res, 200, { ok: true });
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(INDEX);
    }
    if (parts[0] !== 'api' || parts[1] !== 'events') return send(res, 404, { error: 'not found' });

    // GET /api/events
    if (parts.length === 2 && req.method === 'GET') {
      const sorted = [...events].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
      return send(res, 200, sorted.map((e) => ({ ...e, conflicts: conflictsFor(e) })));
    }
    // POST /api/events  (schedule a meeting or outing)
    if (parts.length === 2 && req.method === 'POST') {
      const b = await readBody(req);
      const ev = {
        id: id(), type: TYPES.includes(b.type) ? b.type : 'meeting', title: clip(b.title, 100),
        date: clip(b.date, 10), time: clip(b.time, 5) || '09:00', duration: Math.min(Math.max(parseInt(b.duration, 10) || 60, 5), 1440),
        location: clip(b.location, 100), notes: clip(b.notes, 500), plan: [], attendees: [],
      };
      if (!ev.title || !/^\d{4}-\d{2}-\d{2}$/.test(ev.date) || !/^\d{2}:\d{2}$/.test(ev.time)) {
        return send(res, 400, { error: 'title, date (YYYY-MM-DD) and time (HH:MM) are required' });
      }
      events.push(ev); save();
      return send(res, 201, { ...ev, conflicts: conflictsFor(ev) });
    }

    const ev = events.find((e) => e.id === parts[2]);
    if (!ev) return send(res, 404, { error: 'event not found' });

    // DELETE /api/events/:id
    if (parts.length === 3 && req.method === 'DELETE') {
      events = events.filter((e) => e.id !== ev.id); save();
      return send(res, 200, { deleted: ev.id });
    }
    // POST /api/events/:id/book  (book a spot)
    if (parts[3] === 'book' && req.method === 'POST') {
      const name = clip((await readBody(req)).name, 60);
      if (!name) return send(res, 400, { error: 'name required' });
      if (!ev.attendees.includes(name)) ev.attendees.push(name);
      save(); return send(res, 200, ev);
    }
    // POST /api/events/:id/plan  (add plan item)
    if (parts[3] === 'plan' && parts.length === 4 && req.method === 'POST') {
      const text = clip((await readBody(req)).text, 120);
      if (!text) return send(res, 400, { error: 'text required' });
      ev.plan.push({ id: id(), text, done: false });
      save(); return send(res, 201, ev);
    }
    // PATCH /api/events/:id/plan/:pid  (toggle done)
    if (parts[3] === 'plan' && parts[4] && req.method === 'PATCH') {
      const item = ev.plan.find((p) => p.id === parts[4]);
      if (!item) return send(res, 404, { error: 'plan item not found' });
      item.done = !item.done; save(); return send(res, 200, ev);
    }
    return send(res, 405, { error: 'method not allowed' });
  } catch (e) {
    return send(res, 400, { error: 'bad request' });
  }
});

if (require.main === module) {
  server.listen(PORT, () => console.log(`offsite planner listening on :${PORT}`));
}
module.exports = server;
