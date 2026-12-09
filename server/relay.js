// Realtime relay for game-table: channels with broadcast and presence over one WebSocket per page.
// Game logic never runs here: each game's shared screen (or host phone) runs the game, and the relay only forwards
// messages (12 Nights encrypts them end to end). attach(httpServer, '/12nights/relay') adds a relay at that path.
'use strict';
const { WebSocketServer } = require('ws');
const LIMITS = { maxPayload: 512 * 1024, topicsPerConn: 24, msgsPer10s: 400, topicLen: 80, metaLen: 2048 };
function attach(server, wsPath) {
  const topics = new Map();   // topic -> Map(ws -> {pkey, meta})
  const pres = t => { const st = {}; for (const [, v] of topics.get(t) || []) if (v.meta) (st[v.pkey] = st[v.pkey] || []).push(v.meta); return st; };
  const out = (t, m, skip) => { const s = JSON.stringify(Object.assign({ topic: t }, m)); for (const [w] of topics.get(t) || []) if (w !== skip && w.readyState === 1) w.send(s); };
  const syncP = t => out(t, { op: 'pres', state: pres(t) });
  function leave(ws, t) {
    const T = topics.get(t); if (!T || !T.has(ws)) return;
    const v = T.get(ws); T.delete(ws); if (!T.size) topics.delete(t);
    if (v.meta) { out(t, { op: 'pleave', key: v.pkey }); syncP(t); }
  }
  const wss = new WebSocketServer({ noServer: true, maxPayload: LIMITS.maxPayload });
  server.on('upgrade', (req, sock, head) => {
    if (req.url.split('?')[0] !== wsPath) return;
    wss.handleUpgrade(req, sock, head, ws => wss.emit('connection', ws, req));
  });
  wss.on('connection', ws => {
    const mine = new Set(); let n = 0, win = Date.now();
    ws.alive = true; ws.on('pong', () => { ws.alive = true; });
    ws.on('message', b => {
      const now = Date.now(); if (now - win > 10000) { win = now; n = 0; } if (++n > LIMITS.msgsPer10s) return;
      let m; try { m = JSON.parse(b); } catch (e) { return; }
      const t = typeof m.topic === 'string' ? m.topic.slice(0, LIMITS.topicLen) : null; if (!t) return;
      if (m.op === 'join') {
        if (!mine.has(t) && mine.size >= LIMITS.topicsPerConn) return;
        let T = topics.get(t); if (!T) topics.set(t, T = new Map());
        const old = T.get(ws); T.set(ws, { pkey: String(m.pkey || '').slice(0, 40), meta: old ? old.meta : null }); mine.add(t);
        ws.send(JSON.stringify({ topic: t, op: 'pres', state: pres(t) }));
      } else if (m.op === 'leave') { leave(ws, t); mine.delete(t); }
      else if (m.op === 'track') {
        const T = topics.get(t), v = T && T.get(ws); if (!v) return;
        if (JSON.stringify(m.meta || null).length > LIMITS.metaLen) return;
        // only one connection may be a room's host: a second page cannot take over a running room
        if (v.pkey === 'host') for (const [w, o] of T) if (w !== ws && o.pkey === 'host' && o.meta) return;
        v.meta = m.meta || {}; syncP(t);
      } else if (m.op === 'bcast') { if (topics.has(t) && mine.has(t)) out(t, { op: 'bcast', event: String(m.event || ''), payload: m.payload }, ws); }
    });
    ws.on('close', () => { for (const t of mine) leave(ws, t); });
  });
  // drop dead connections (phone went to sleep, network gone) so presence shows who really left
  const hb = setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; try { ws.ping(); } catch (e) {} } }, 25000);
  wss.on('close', () => clearInterval(hb));
  return { wss, stats: () => ({ conns: wss.clients.size, topics: topics.size }) };
}
module.exports = { attach };
