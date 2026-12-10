// woff2 -> woff for the old-browser copy: Chromium 38 rejects some woff2 files (Lalezar) and old WebKit has no woff2.
//   node tools/oldfonts.js <fonts dir> <out dir>
'use strict';
const fs = require('fs'), path = require('path'), w2 = require('wawoff2'), t2w = require('ttf2woff');
const [src, out] = process.argv.slice(2);
(async () => {
  fs.mkdirSync(out, { recursive: true });
  for (const f of fs.readdirSync(src)) {
    if (!/\.woff2$/.test(f)) continue;
    const ttf = await w2.decompress(fs.readFileSync(path.join(src, f)));
    const wf = t2w(new Uint8Array(ttf));
    fs.writeFileSync(path.join(out, f.replace(/\.woff2$/, '.woff')), Buffer.from(wf.buffer || wf));
  }
})().catch(e => { console.error(e); process.exit(1); });
