// Development relay + static server: imitates Supabase Realtime broadcast/presence for local tests (node dev/relay.js [port] [siteDir]).
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { WebSocketServer } = require('ws');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
function start(port, site) {
  const topics = {};   // topic -> Map(ws -> {pkey, meta})
  const pres = t => { const st = {}; for (const [, v] of topics[t] || []) if (v.meta) (st[v.pkey] = st[v.pkey] || []).push(v.meta); return st; };
  const out = (t, m, skip) => { for (const [w] of topics[t] || []) if (w !== skip && w.readyState === 1) w.send(JSON.stringify(Object.assign({ topic: t }, m))); };
  const syncP = t => out(t, { op: 'pres', state: pres(t) });
  const leave = (ws, t) => { const T = topics[t]; if (!T || !T.has(ws)) return; const v = T.get(ws); T.delete(ws); if (v.meta) { out(t, { op: 'pleave', key: v.pkey }); syncP(t); } };
  const srv = http.createServer((req, res) => {
    let u = decodeURIComponent(req.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html';
    const f = path.normalize(path.join(site, u)); if (!f.startsWith(site)) { res.writeHead(404); return res.end(); }
    fs.readFile(f, (e, b) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }); res.end(b); });
  });
  const wss = new WebSocketServer({ server: srv, path: '/relay' });
  wss.on('connection', ws => {
    const mine = new Set();
    ws.on('message', b => {
      const m = JSON.parse(b), t = m.topic;
      if (m.op === 'join') { (topics[t] = topics[t] || new Map()).set(ws, { pkey: m.pkey, meta: null }); mine.add(t); ws.send(JSON.stringify({ topic: t, op: 'pres', state: pres(t) })); }
      else if (m.op === 'leave') { leave(ws, t); mine.delete(t); }
      else if (m.op === 'track') { const v = topics[t] && topics[t].get(ws); if (v) { v.meta = m.meta; syncP(t); } }
      else if (m.op === 'bcast') out(t, { op: 'bcast', event: m.event, payload: m.payload }, ws);
    });
    ws.on('close', () => { for (const t of mine) leave(ws, t); });
  });
  return new Promise(r => srv.listen(port, '127.0.0.1', () => r(srv)));
}
if (require.main === module) { const port = +process.argv[2] || 8080, site = path.resolve(process.argv[3] || path.join(__dirname, '..', '..', 'dist', 'site')); start(port, site).then(() => console.log('dev relay + site on http://127.0.0.1:' + port, site)); }
module.exports = { start };
