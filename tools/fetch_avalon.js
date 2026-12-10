// Avalon Quest pages for the Liara app: downloaded at build time from the public GitHub repo arttapart/avalon-quest
// (the game files stay on GitHub, Farshad 2026-12-10) into dist/avalon, served at /avalon/ with the game server.
// Version: avalon.json "ref" (an avalon-quest commit). Bumping it and pushing redeploys Liara with that version.
'use strict';
const fs = require('fs'), path = require('path'), https = require('https'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'dist', 'avalon'), TMP = path.join(ROOT, 'dist', 'avalon-src');
let REF = process.env.AVALON_REF; try { REF = REF || JSON.parse(fs.readFileSync(path.join(ROOT, 'avalon.json'), 'utf8')).ref; } catch (e) {} REF = REF || 'main';
const URL0 = `https://codeload.github.com/arttapart/avalon-quest/tar.gz/${REF}`;
const KEEP = ['index.html', 'config.js', 'sw.js', 'manifest.json', 'icon-192.png', 'icon-512.png', 'img'];
function get(url, n = 0) {
  return new Promise((ok, no) => https.get(url, { headers: { 'user-agent': 'gametable-build' }, timeout: 120000 }, r => {
    if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location && n < 5) { r.resume(); return ok(get(r.headers.location, n + 1)); }
    if (r.statusCode !== 200) { r.resume(); return no(new Error('HTTP ' + r.statusCode)); }
    const b = []; r.on('data', c => b.push(c)); r.on('end', () => ok(Buffer.concat(b))); r.on('error', no);
  }).on('error', no).on('timeout', function () { this.destroy(new Error('timeout')); }));
}
(async () => {
  let buf; for (let k = 0; k < 3 && !buf; k++) try { buf = await get(URL0); } catch (e) { console.warn('avalon download', k + 1, e.message); }
  if (!buf) { console.warn('avalon: download failed; /avalon/ will send players to GitHub Pages'); return; }
  fs.rmSync(TMP, { recursive: true, force: true }); fs.mkdirSync(TMP, { recursive: true });
  fs.writeFileSync(TMP + '.tgz', buf);
  execFileSync('tar', ['-xzf', TMP + '.tgz', '-C', TMP, '--strip-components=1']);
  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
  for (const f of KEEP) if (fs.existsSync(path.join(TMP, f))) fs.cpSync(path.join(TMP, f), path.join(OUT, f), { recursive: true });
  // same-origin server on Liara
  fs.writeFileSync(path.join(OUT, 'config.js'), "// Liara copy: the game server is this same app\nwindow.AQ_NET={kind:'node',base:'/avalon'};\n");
  fs.rmSync(TMP, { recursive: true, force: true }); fs.rmSync(TMP + '.tgz', { force: true });
  console.log('avalon pages:', OUT, '(' + REF + ')');
})().catch(e => console.warn('avalon pages skipped:', e.message));
