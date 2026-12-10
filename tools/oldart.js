// Lighter art for the old-browser copy (smart TVs have little memory): node tools/oldart.js <art dir> <old art dir>
// Images wider or taller than MAX are scaled down to MAX (same file name and format); big PNGs are re-saved
// losslessly with stronger compression. Every other file, and any image that would not get smaller, is a link
// to the original. Without the sharp package the whole folder is one link to the original (as before).
'use strict';
const fs = require('fs'), path = require('path');
const [SRC, DST] = process.argv.slice(2), MAX = 1280, BIG_PNG = 150 * 1024;
let sharp;
try { sharp = require('sharp'); } catch (e) {
  console.log('oldart: sharp not installed, old/art links to the full-size art');
  fs.symlinkSync(path.relative(path.dirname(DST), SRC), DST);
  process.exit(0);
}
const walk = d => fs.readdirSync(d).flatMap(n => { const p = path.join(d, n); return fs.statSync(p).isDirectory() ? walk(p) : [p]; });
(async () => {
  let before = 0, after = 0, n = 0;
  for (const s of walk(SRC)) {
    const r = path.relative(SRC, s), t = path.join(DST, r), ext = path.extname(s).toLowerCase(), size = fs.statSync(s).size;
    fs.mkdirSync(path.dirname(t), { recursive: true });
    let out = null;
    if (['.png', '.webp', '.jpg', '.jpeg'].includes(ext)) {
      const img = sharp(s), m = await img.metadata();
      const big = Math.max(m.width, m.height) > MAX;
      if (big || (ext === '.png' && size > BIG_PNG)) {
        let p = sharp(s);
        if (big) p = p.resize({ width: MAX, height: MAX, fit: 'inside' });
        if (ext === '.png') p = p.png({ compressionLevel: 9, adaptiveFiltering: true });
        else if (ext === '.webp') p = p.webp({ quality: 82, alphaQuality: 90 });
        else p = p.jpeg({ quality: 85 });
        const buf = await p.toBuffer();
        if (buf.length < size) out = buf;
      }
    }
    if (out) { fs.writeFileSync(t, out); before += size; after += out.length; n++; }
    else fs.symlinkSync(path.relative(path.dirname(t), s), t);
  }
  console.log('oldart: ' + n + ' images lighter, ' + (before / 1048576).toFixed(1) + ' MB -> ' + (after / 1048576).toFixed(1) + ' MB');
})().catch(e => {
  console.log('oldart: failed (' + e.message + '), old/art links to the full-size art');
  fs.rmSync(DST, { recursive: true, force: true }); fs.symlinkSync(path.relative(path.dirname(DST), SRC), DST);
});
