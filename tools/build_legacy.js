// Old-browser copy of the site (dist/site/old): for smart TVs such as LG webOS 3 (Chromium 38).
// The game code is not changed: its JS is turned into ES5 with Babel (+ core-js and regenerator polyfills) and the
// CSS custom properties are replaced by their values. Pages in dist/site send old browsers here (see OLD_SNIPPET).
'use strict';
const fs = require('fs'), path = require('path');
module.exports = function buildLegacy(SITE) {
  const babel = require('@babel/core'), OC = require('./oldcss.js'), ocData = OC.newData();
  const OLD = path.join(SITE, 'old');
  fs.rmSync(OLD, { recursive: true, force: true }); fs.mkdirSync(OLD);
  const LINK = ['art', 'icon.png', 'manifest.webmanifest'];
  // fonts as woff (see tools/oldfonts.js); the CSS asks for .woff instead of .woff2
  require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'oldfonts.js'), path.join(SITE, 'fonts'), path.join(OLD, 'fonts')], { stdio: 'inherit' });
  // art scaled down for TVs (see tools/oldart.js)
  if (fs.existsSync(path.join(SITE, 'art'))) require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'oldart.js'), path.join(SITE, 'art'), path.join(OLD, 'art')], { stdio: 'inherit' });
  for (const n of LINK) if (n !== 'art' && fs.existsSync(path.join(SITE, n))) fs.symlinkSync(path.join('..', n), path.join(OLD, n));
  const walk = (d, rel) => fs.readdirSync(d).flatMap(n => { const p = path.join(d, n), r = path.join(rel, n); if (n === 'old' || n === 'editor' || n === 'fonts' || n === 'audit.json' || LINK.includes(r)) return []; return fs.statSync(p).isDirectory() ? walk(p, r) : [r]; });
  const opts = { babelrc: false, configFile: false, compact: true, comments: false, sourceType: 'script', presets: [[require.resolve('@babel/preset-env'), { targets: { chrome: '38' }, modules: false }]] };
  // CSS in the order the pages load it (the runtime needs the cascade order), then the rest
  const ORDER = ['fonts.css', 'ui.css', 'app.css', 'skin.css', 'custom.css'];
  const files = walk(SITE, '').sort((a, b) => { const x = ORDER.indexOf(a), y = ORDER.indexOf(b); return (x < 0 ? 99 : x) - (y < 0 ? 99 : y) || (a < b ? -1 : 1); });
  for (const r of files) {
    const s = path.join(SITE, r), t = path.join(OLD, r); fs.mkdirSync(path.dirname(t), { recursive: true });
    const ext = path.extname(r);
    // SVG 1.1 browsers know only xlink:href; media currentTime before the metadata arrives throws on old browsers
    const xl = x => x.replace(/<(use|image) href=/g, '<$1 xlink:href=').replace(/(^|[;{}])([\w$]+)\.currentTime=([\w$.]+);/g, '$1try{$2.currentTime=$3}catch(e){};');
    if (ext === '.js' && r !== 'sw.js') fs.writeFileSync(t, xl(babel.transformSync(fs.readFileSync(s, 'utf8'), opts).code));
    else if (ext === '.css') fs.writeFileSync(t, OC.oldCss(fs.readFileSync(s, 'utf8'), s, ocData));
    else if (ext === '.html') {
      let h = fs.readFileSync(s, 'utf8');
      // inline <style> and <script> blocks get the same treatment as the files
      h = h.replace(/(<style[^>]*>)([^]*?)(<\/style>)/g, (m, a, css, z) => a + OC.oldCss(css, s, ocData) + z);
      h = h.replace(/(<script(?![^>]*\bsrc=)[^>]*>)([^]*?)(<\/script>)/g, (m, a, js, z) => (/new Function\('async/.test(js) || !js.trim()) ? m : a + babel.transformSync(js, opts).code + z);
      h = xl(h);
      fs.writeFileSync(t, h.replace(/<script/, '<script src="polyfill.js"></script><script src="oldcss.js"></script><script'));
    }
    else fs.copyFileSync(s, t);
  }
  // CSS runtime + its data (see tools/oldcss.js)
  delete ocData.hasIx; delete ocData.order;
  fs.writeFileSync(path.join(OLD, 'oldcss.js'), 'window.__OC=' + JSON.stringify(ocData) + ';\n' + fs.readFileSync(path.join(__dirname, 'oldcss_rt.js'), 'utf8'));
  // the relay lives next to the main pages: a relative address goes one folder up
  const cf = path.join(OLD, 'config.js'), C = (() => { const w = {}; new Function('window', fs.readFileSync(path.join(SITE, 'config.js'), 'utf8'))(w); return w.TN_CONFIG; })();
  if (C.RELAY && !/^(wss?:|https?:|\/)/.test(C.RELAY)) C.RELAY = '../' + C.RELAY;
  fs.writeFileSync(cf, 'window.TN_CONFIG = ' + JSON.stringify(C) + ';\n');
  const rd = m => fs.readFileSync(require.resolve(m), 'utf8');
  // crypto fallback (elliptic bundled to a browser script) after asmcrypto
  const ecb = require('esbuild').buildSync({ entryPoints: [path.join(__dirname, 'oldcrypto.js')], bundle: true, write: false, format: 'iife', platform: 'browser', minify: true, define: { global: 'window' } }).outputFiles[0].text;
  const ec5 = babel.transformSync(ecb, opts).code;
  fs.writeFileSync(path.join(OLD, 'polyfill.js'), [rd('core-js-bundle/minified.js'), rd('regenerator-runtime/runtime.js'), rd('asmcrypto.js/asmcrypto.all.es5.min.js'), ec5, fs.readFileSync(path.join(__dirname, 'olddom.js'), 'utf8')].join('\n;\n'));
  // script errors that the game only logs are shown in the red box too
  fs.appendFileSync(path.join(OLD, 'legacy.js'), '\n;(function(){var e=console.error;console.error=function(){try{var d=document.getElementById("tn-err")||document.createElement("pre");if(!d.id){d.id="tn-err";d.style.cssText="position:fixed;left:8px;right:8px;bottom:8px;z-index:99999;margin:0;padding:10px;background:#300;color:#fdd;font:14px monospace;white-space:pre-wrap;direction:ltr;text-align:left";document.body.appendChild(d)}d.textContent+="console: "+[].map.call(arguments,function(a){return a&&a.message||String(a)}).join(" ")+"\\n"}catch(x){}return e.apply(console,arguments)}})();\n');
  console.log('old-browser copy:', OLD);
};
// first script of every page: an old browser (no async arrow functions) goes to the old/ copy of the same page
// first script of every page: a browser that lacks what the main site needs goes to the old/ copy of the same page.
// The main site needs async functions (Chrome 55) and, in its CSS, :has() (Chrome 105) and color-mix() (Chrome 111);
// those two also mean grid, flex gap, aspect-ratio, min()/max() and logical properties are there. The rest of the
// page is not parsed (no scripts or pictures load for nothing).
module.exports.OLD_SNIPPET = `<script>(function(){var ok=true;try{new Function('async()=>{}')}catch(e){ok=false}if(ok)try{ok=!!(window.CSS&&CSS.supports&&CSS.supports('selector(:has(a))')&&CSS.supports('color','color-mix(in srgb,red,red)'))}catch(e){ok=false}if(!ok){var p=location.pathname;if(p.indexOf('/old/')<0){location.replace(p.replace(/\\/([^\\/]*)$/,'/old/$1')+location.search+location.hash);document.write('<plaintext style="display:none">')}}})()</script>`;
