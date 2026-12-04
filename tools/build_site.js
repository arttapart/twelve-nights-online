// 12 Nights online: builds the static web site (dist/site) from data/ and game/.
//   node tools/build_site.js            -> dist/site (upload anywhere that serves static files over https)
// Supabase settings come from data/online.json {"supabaseUrl","supabaseKey"} (public values) or env SUPABASE_URL / SUPABASE_KEY.
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), DIST = path.join(ROOT, 'dist'), SITE = path.join(DIST, 'site');
execFileSync(process.execPath, [path.join(__dirname, 'build.js'), 'dist'], { stdio: 'inherit' });
fs.rmSync(SITE, { recursive: true, force: true });
const copy = (a, b, skip) => { fs.mkdirSync(b, { recursive: true }); for (const n of fs.readdirSync(a)) { if (skip && skip.includes(n)) continue; const s = path.join(a, n), t = path.join(b, n); if (fs.statSync(s).isDirectory()) copy(s, t); else fs.copyFileSync(s, t); } };
copy(path.join(DIST, 'game', 'www'), SITE);
copy(path.join(DIST, 'game', 'shared'), path.join(SITE, 'shared'), ['index.js']);
let cfg = {}; try { cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'online.json'), 'utf8')); } catch (e) {}
const url = process.env.SUPABASE_URL || cfg.supabaseUrl || '', key = process.env.SUPABASE_KEY || cfg.supabaseKey || '';
const dev = process.env.DEV_RELAY || '';
fs.writeFileSync(path.join(SITE, 'config.js'), `window.TN_CONFIG = ${JSON.stringify(dev ? { DEV_RELAY: dev } : { SUPABASE_URL: url, SUPABASE_KEY: key })};\n` + (dev ? '' : ''));
if (dev) { fs.copyFileSync(path.join(ROOT, 'game', 'dev', 'fakesb.js'), path.join(SITE, 'vendor', 'fakesb.js')); for (const f of ['monitor.html', 'phone.html']) { const p = path.join(SITE, f); fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace('<script data-online src="vendor/supabase.js"></script>', '<script data-online src="vendor/fakesb.js"></script>')); } }
// a new service-worker cache name per build
const sw = path.join(SITE, 'sw.js'); fs.writeFileSync(sw, fs.readFileSync(sw, 'utf8').replace("'tn-v1'", `'tn-${Date.now().toString(36)}'`));
fs.writeFileSync(path.join(SITE, '.nojekyll'), '');
console.log('site built:', SITE, url ? '(Supabase ' + url + ')' : dev ? '(dev relay ' + dev + ')' : '(no Supabase settings yet)');
