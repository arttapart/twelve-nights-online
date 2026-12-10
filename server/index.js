// game-table: one Node app on Liara that serves several online board games.
//   /             list of games
//   /12nights/    12 Nights online (static site built by tools/build_site.js into dist/site) + its relay at /12nights/relay
//   /avalon/      Avalon Quest: game server (server/avalon/api.mjs) + its pages, downloaded from GitHub at build time
// Later games get their own folder and relay path the same way.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const { attach } = require('./relay.js');
const ROOT = path.join(__dirname, '..');
const GAMES = [{ id: '12nights', title: '۱۲ شب', dir: path.join(ROOT, 'dist', 'site'), relay: true },
  { id: 'avalon', title: 'آوالون کوئست', dir: path.join(ROOT, 'dist', 'avalon') }];   // pages fetched from GitHub at build (tools/fetch_avalon.js)
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.webm': 'video/webm', '.txt': 'text/plain; charset=utf-8' };
// Avalon Quest game server (engine runs here, each phone gets its own view)
let avalon = null; const avalonReady = import('./avalon/api.mjs').then(m => { avalon = m; });
const home = () => `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>میز بازی</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#14112e;color:#efe9d6;font-family:Tahoma,sans-serif}a{display:block;margin:12px;padding:18px 40px;border:1px solid #f3cf72;border-radius:14px;color:#ffe7a6;text-decoration:none;font-size:24px;text-align:center}</style></head><body><main>${GAMES.map(g => `<a href="/${g.id}/">${g.title}</a>`).join('')}</main></body></html>`;
function serve(req, res) {
  let u; try { u = decodeURIComponent(req.url.split('?')[0]); } catch (e) { res.writeHead(400); return res.end(); }
  if (/^\/avalon\/(api|events|health)$/.test(u) || (u.startsWith('/avalon/') && req.method === 'OPTIONS')) { if (avalon) avalon.serve(req, res, u); else { res.writeHead(503, { 'Access-Control-Allow-Origin': '*', 'Retry-After': '1' }); res.end(); } return; }
  if (u === '/' || u === '') { res.writeHead(200, { 'Content-Type': MIME['.html'] }); return res.end(home()); }
  if (u === '/health') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(Object.fromEntries(relays.map(r => [r.id, r.stats()])))); }
  const g = GAMES.find(x => u === '/' + x.id || u.startsWith('/' + x.id + '/'));
  if (!g) { res.writeHead(404); return res.end('not found'); }
  if (g.id === 'avalon' && !fs.existsSync(path.join(g.dir, 'index.html'))) { res.writeHead(302, { Location: 'https://arttapart.github.io/avalon-quest/' }); return res.end(); }
  if (u === '/' + g.id) { res.writeHead(301, { Location: '/' + g.id + '/' }); return res.end(); }
  let rel = u.slice(g.id.length + 2); if (!rel || rel.endsWith('/')) rel += 'index.html';
  if (rel === 'editor') { res.writeHead(301, { Location: '/' + g.id + '/editor/' }); return res.end(); }
  const f = path.normalize(path.join(g.dir, rel));
  if (!f.startsWith(g.dir + path.sep)) { res.writeHead(404); return res.end(); }
  const ext = path.extname(f).toLowerCase();
  const code = ext === '.html' || ext === '.js' || ext === '.css' || ext === '.webmanifest';
  const gz = /\bgzip\b/.test(req.headers['accept-encoding'] || '') && (code || ext === '.svg' || ext === '.json' || ext === '.txt');
  getFile(f, gz, (e, o) => {
    if (e) { res.writeHead(404); return res.end('not found'); }
    if (req.headers['if-none-match'] === o.etag) { res.writeHead(304, { ETag: o.etag }); return res.end(); }
    // pages and code are always checked again (a new deploy reaches players at once); art and fonts are cached for a day
    const h = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Content-Length': o.body.length, ETag: o.etag, 'Cache-Control': code ? 'no-cache' : 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff', Vary: 'Accept-Encoding' };
    if (gz) h['Content-Encoding'] = 'gzip';
    h['Accept-Ranges'] = 'bytes';
    // byte ranges (Safari/iPhone and smart-TV players ask for video in parts)
    const rg = !gz && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (rg) {
      const n = o.body.length; let a = rg[1] === '' ? n - +rg[2] : +rg[1], z = rg[1] === '' || rg[2] === '' ? n - 1 : Math.min(+rg[2], n - 1);
      if (a < 0) a = 0;
      if (a > z || a >= n) { res.writeHead(416, { 'Content-Range': 'bytes */' + n }); return res.end(); }
      h['Content-Range'] = 'bytes ' + a + '-' + z + '/' + n; h['Content-Length'] = z - a + 1;
      res.writeHead(206, h); return res.end(req.method === 'HEAD' ? undefined : o.body.subarray(a, z + 1));
    }
    res.writeHead(200, h); res.end(req.method === 'HEAD' ? undefined : o.body);
  });
}
// files are read once and kept in memory (gzipped copies for text); the site is small and does not change while running
const CACHE = new Map();
function getFile(f, gz, cb) {
  const k = f + (gz ? '|gz' : ''), hit = CACHE.get(k); if (hit) return cb(null, hit);
  fs.readFile(f, (e, b) => {
    if (e) return cb(e);
    const body = gz ? zlib.gzipSync(b, { level: 9 }) : b;
    const o = { body, etag: '"' + crypto.createHash('sha1').update(b).digest('base64').slice(0, 20) + (gz ? 'g' : '') + '"' };
    if (body.length < 4e6) CACHE.set(k, o);
    cb(null, o);
  });
}
const server = http.createServer(serve);
const relays = GAMES.filter(g => g.relay).map(g => Object.assign({ id: g.id }, attach(server, '/' + g.id + '/relay')));
function start(port) { return new Promise(r => server.listen(port, () => { console.log('game-table on port', port); r(server); })); }
if (require.main === module) start(+process.env.PORT || 3000);
module.exports = { start, avalonReady, server, __sockets: () => relays.flatMap(r => [...r.wss.clients]) };
