// 12 Nights online: builds the static web site (dist/site) from data/ and game/.
//   node tools/build_site.js            -> dist/site (upload anywhere that serves static files over https)
// Served by server/index.js at /12nights/ (Liara app «gametable»).
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), DIST = path.join(ROOT, 'dist'), SITE = path.join(DIST, 'site');
execFileSync(process.execPath, [path.join(__dirname, 'build.js'), 'dist'], { stdio: 'inherit' });
fs.rmSync(SITE, { recursive: true, force: true });
const copy = (a, b, skip) => { fs.mkdirSync(b, { recursive: true }); for (const n of fs.readdirSync(a)) { if (skip && skip.includes(n)) continue; const s = path.join(a, n), t = path.join(b, n); if (fs.statSync(s).isDirectory()) copy(s, t); else fs.copyFileSync(s, t); } };
copy(path.join(DIST, 'game', 'www'), SITE);
copy(path.join(DIST, 'game', 'shared'), path.join(SITE, 'shared'), ['index.js']);
// textures replaced in the editor (data/art/tex) override the inline ones in dtex.js
{ const ov = require('./tex.js').overrides(path.join(ROOT, 'data', 'art', 'tex')); if (ov) fs.appendFileSync(path.join(SITE, 'dtex.js'), '\n' + ov); }
// transport: the game-table relay (server/relay.js, default; RELAY=<url> overrides the relative address 'relay')
// or Supabase Realtime when data/online.json / env gives a Supabase project and RELAY=supabase
let cfg = {}; try { cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'online.json'), 'utf8')); } catch (e) {}
const relay = process.env.RELAY || cfg.relay || 'relay';
const useSb = relay === 'supabase';
const url = process.env.SUPABASE_URL || cfg.supabaseUrl || '', key = process.env.SUPABASE_KEY || cfg.supabaseKey || '';
fs.writeFileSync(path.join(SITE, 'config.js'), `window.TN_CONFIG = ${JSON.stringify(useSb ? { SUPABASE_URL: url, SUPABASE_KEY: key } : { RELAY: relay })};\n`);
for (const f of ['monitor.html', 'phone.html']) { const p = path.join(SITE, f); fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace('<script data-online src="vendor/supabase.js"></script>', useSb ? '<script data-online src="vendor/supabase.js"></script>' : '<script data-online src="vendor/relayclient.js"></script>')); }
if (!useSb) fs.rmSync(path.join(SITE, 'vendor', 'supabase.js'), { force: true });
// a new service-worker cache name per build
const sw = path.join(SITE, 'sw.js'); fs.writeFileSync(sw, fs.readFileSync(sw, 'utf8').replace("'tn-v1'", `'tn-${Date.now().toString(36)}'`));
// old browsers (smart-TV Chromium 56+): lower modern JS/CSS syntax
try {
  const esb = require('esbuild'), T = ['chrome56', 'safari11', 'firefox60'];
  const walk = d => fs.readdirSync(d).flatMap(n => { const p = path.join(d, n); return fs.statSync(p).isDirectory() ? (n === 'art' || n === 'fonts' ? [] : walk(p)) : [p]; });
  for (const p of walk(SITE)) {
    const ext = path.extname(p); if (!['.js', '.css'].includes(ext) || /dtex\.js$/.test(p)) continue;
    const r = esb.transformSync(fs.readFileSync(p, 'utf8'), { loader: ext.slice(1), target: T, charset: 'utf8', legalComments: 'none' });
    fs.writeFileSync(p, r.code);
  }
} catch (e) { if (e.code === 'MODULE_NOT_FOUND') console.warn('esbuild missing: site not lowered for old browsers'); else throw e; }
// pages send old browsers (smart TVs) to the old/ copy built below
const BL = require('./build_legacy');
for (const f of ['index.html', 'monitor.html', 'phone.html']) { const p = path.join(SITE, f); fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace(/<head>/, '<head>' + BL.OLD_SNIPPET)); }
if (process.env.NO_OLD !== '1') BL(SITE);
fs.writeFileSync(path.join(SITE, '.nojekyll'), '');
// the editor (Farshad 2026-12-10): built from the same data and game code, served at /12nights/editor/
execFileSync(process.execPath, [path.join(__dirname, 'build_editor.js')], { stdio: 'inherit' });
fs.mkdirSync(path.join(SITE, 'editor'), { recursive: true });
for (const f of ['index.html', 'preview.html']) fs.copyFileSync(path.join(ROOT, 'editor', f), path.join(SITE, 'editor', f));
console.log('site built:', SITE, useSb ? '(Supabase ' + url + ')' : '(relay ' + relay + ')');
