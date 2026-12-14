'use strict';
// Minimal smoke test using only Node built-ins: node test/smoke.js
process.env.DATA_FILE = require('path').join(require('os').tmpdir(), `offsite-test-${Date.now()}.json`);
const assert = require('assert');
const server = require('../server');

server.listen(0, async () => {
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (p, m = 'GET', b) => {
    const r = await fetch(base + p, { method: m, headers: { 'Content-Type': 'application/json' }, body: b ? JSON.stringify(b) : undefined });
    return { status: r.status, body: await r.json() };
  };
  try {
    assert.strictEqual((await call('/healthz')).status, 200);
    const a = await call('/api/events', 'POST', { type: 'meeting', title: 'Kickoff', date: '2026-12-20', time: '10:00', duration: 60 });
    assert.strictEqual(a.status, 201);
    const b = await call('/api/events', 'POST', { type: 'outing', title: 'Hike', date: '2026-12-20', time: '10:30', duration: 120 });
    assert.strictEqual(b.body.conflicts.length, 1, 'overlap detected');
    assert.strictEqual((await call('/api/events', 'POST', { title: '' })).status, 400);
    const p = await call(`/api/events/${a.body.id}/plan`, 'POST', { text: 'Book room' });
    assert.strictEqual(p.body.plan.length, 1);
    const t = await call(`/api/events/${a.body.id}/plan/${p.body.plan[0].id}`, 'PATCH');
    assert.strictEqual(t.body.plan[0].done, true);
    const k = await call(`/api/events/${a.body.id}/book`, 'POST', { name: 'Fran' });
    assert.deepStrictEqual(k.body.attendees, ['Fran']);
    assert.strictEqual((await call(`/api/events/${b.body.id}`, 'DELETE')).status, 200);
    assert.strictEqual((await call('/api/events')).body.length, 1);
    console.log('smoke tests passed');
    server.close(() => process.exit(0));
  } catch (e) { console.error(e); process.exit(1); }
});
