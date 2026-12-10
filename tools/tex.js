// Dungeon and piece textures (Farshad 2026-12-10: every graphic must be replaceable in the editor).
// game/www/dtex.js holds them inline (data URLs); data/art/tex/<key>.<ext> are the same pictures as files.
// extract(): writes the files once. overrides(dir): JS lines for every file that differs from the inline picture,
// appended to dtex.js at build time, so a picture replaced in the editor reaches the game.
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
function inline() {
  const s = fs.readFileSync(path.join(ROOT, 'game/www/dtex.js'), 'utf8'), o = {};
  const re = /(?:['"]([a-zA-Z0-9_]+)['"]\s*:\s*|TEX\.([a-zA-Z0-9_]+)\s*=\s*|TEX\[['"]([a-zA-Z0-9_]+)['"]\]\s*=\s*)['"]data:image\/(\w+);base64,([A-Za-z0-9+/=]+)['"]/g;
  let m; while ((m = re.exec(s))) o[m[1] || m[2] || m[3]] = { ext: m[4] === 'jpeg' ? 'jpg' : m[4], buf: Buffer.from(m[5], 'base64') };
  return o;
}
function extract(dir) { fs.mkdirSync(dir, { recursive: true }); const o = inline(); for (const k in o) fs.writeFileSync(path.join(dir, k + '.' + o[k].ext), o[k].buf); return Object.keys(o); }
function overrides(dir) {
  if (!fs.existsSync(dir)) return '';
  const o = inline(), mime = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg' }; let js = '';
  for (const f of fs.readdirSync(dir)) { const k = f.replace(/\.[^.]+$/, ''), ext = f.split('.').pop().toLowerCase(); const b = fs.readFileSync(path.join(dir, f));
    if (!mime[ext] || (o[k] && o[k].buf.equals(b))) continue; js += `TEX[${JSON.stringify(k)}]="data:${mime[ext]};base64,${b.toString('base64')}";\n`; }
  return js;
}
module.exports = { inline, extract, overrides };
if (require.main === module) console.log(extract(path.join(ROOT, 'data/art/tex')).join(' '));
