// game-table: one Node app on Liara that serves several online board games.
//   /             list of games
//   /12nights/    12 Nights online (static site built by tools/build_site.js into dist/site) + its relay at /12nights/relay
// Later games get their own folder and relay path the same way.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { attach } = require('./relay.js');
const ROOT = path.join(__dirname, '..');
const GAMES = [{ id: '12nights', title: '۱۲ شب', dir: path.join(ROOT, 'dist', 'site') }];
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.webm': 'video/webm', '.txt': 'text/plain; charset=utf-8' };
const home = () => `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>میز بازی</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#14112e;color:#efe9d6;font-family:Tahoma,sans-serif}a{display:block;margin:12px;padding:18px 40px;border:1px solid #f3cf72;border-radius:14px;color:#ffe7a6;text-decoration:none;font-size:24px;text-align:center}</style></head><body><main>${GAMES.map(g => `<a href="/${g.id}/">${g.title}</a>`).join('')}</main></body></html>`;
function serve(req, res) {
  let u; try { u = decodeURIComponent(req.url.split('?')[0]); } catch (e) { res.writeHead(400); return res.end(); }
  if (u === '/' || u === '') { res.writeHead(200, { 'Content-Type': MIME['.html'] }); return res.end(home()); }
  if (u === '/health') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(Object.fromEntries(relays.map(r => [r.id, r.stats()])))); }
  const g = GAMES.find(x => u === '/' + x.id || u.startsWith('/' + x.id + '/'));
  if (!g) { res.writeHead(404); return res.end('not found'); }
  if (u === '/' + g.id) { res.writeHead(301, { Location: '/' + g.id + '/' }); return res.end(); }
  let rel = u.slice(g.id.length + 2); if (!rel || rel.endsWith('/')) rel += 'index.html';
  const f = path.normalize(path.join(g.dir, rel));
  if (!f.startsWith(g.dir + path.sep)) { res.writeHead(404); return res.end(); }
  fs.readFile(f, (e, b) => {
    if (e) { res.writeHead(404); return res.end('not found'); }
    const ext = path.extname(f).toLowerCase(), html = ext === '.html' || ext === '.js' || ext === '.css' || ext === '.webmanifest';
    // pages and code are always checked again, so a new deploy reaches players at once; art and fonts are cached for a day
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': html ? 'no-cache' : 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff' });
    res.end(b);
  });
}
const server = http.createServer(serve);
const relays = GAMES.map(g => Object.assign({ id: g.id }, attach(server, '/' + g.id + '/relay')));
function start(port) { return new Promise(r => server.listen(port, () => { console.log('game-table on port', port); r(server); })); }
if (require.main === module) start(+process.env.PORT || 3000);
module.exports = { start, server, __sockets: () => relays.flatMap(r => [...r.wss.clients]) };
