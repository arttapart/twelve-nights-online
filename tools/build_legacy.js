// Old-browser copy of the site (dist/site/old): for smart TVs such as LG webOS 3 (Chromium 38).
// The game code is not changed: its JS is turned into ES5 with Babel (+ core-js and regenerator polyfills) and the
// CSS custom properties are replaced by their values. Pages in dist/site send old browsers here (see OLD_SNIPPET).
'use strict';
const fs = require('fs'), path = require('path');
module.exports = function buildLegacy(SITE) {
  const babel = require('@babel/core'), postcss = require('postcss'), cprops = require('postcss-custom-properties');
  const OLD = path.join(SITE, 'old');
  fs.rmSync(OLD, { recursive: true, force: true }); fs.mkdirSync(OLD);
  const LINK = ['art', 'fonts', 'icon.png', 'manifest.webmanifest'];
  for (const n of LINK) if (fs.existsSync(path.join(SITE, n))) fs.symlinkSync(path.join('..', n), path.join(OLD, n));
  const walk = (d, rel) => fs.readdirSync(d).flatMap(n => { const p = path.join(d, n), r = path.join(rel, n); if (n === 'old' || LINK.includes(r)) return []; return fs.statSync(p).isDirectory() ? walk(p, r) : [r]; });
  const opts = { babelrc: false, configFile: false, compact: true, comments: false, sourceType: 'script', presets: [[require.resolve('@babel/preset-env'), { targets: { chrome: '38' }, modules: false }]] };
  for (const r of walk(SITE, '')) {
    const s = path.join(SITE, r), t = path.join(OLD, r); fs.mkdirSync(path.dirname(t), { recursive: true });
    const ext = path.extname(r);
    if (ext === '.js' && r !== 'sw.js') fs.writeFileSync(t, babel.transformSync(fs.readFileSync(s, 'utf8'), opts).code);
    else if (ext === '.css') fs.writeFileSync(t, postcss([cprops({ preserve: false })]).process(fs.readFileSync(s, 'utf8'), { from: s }).css);
    else if (ext === '.html') fs.writeFileSync(t, fs.readFileSync(s, 'utf8').replace(/<script/, '<script src="polyfill.js"></script><script'));
    else fs.copyFileSync(s, t);
  }
  // the relay lives next to the main pages: a relative address goes one folder up
  const cf = path.join(OLD, 'config.js'), C = (() => { const w = {}; new Function('window', fs.readFileSync(path.join(SITE, 'config.js'), 'utf8'))(w); return w.TN_CONFIG; })();
  if (C.RELAY && !/^(wss?:|https?:|\/)/.test(C.RELAY)) C.RELAY = '../' + C.RELAY;
  fs.writeFileSync(cf, 'window.TN_CONFIG = ' + JSON.stringify(C) + ';\n');
  const rd = m => fs.readFileSync(require.resolve(m), 'utf8');
  // crypto fallback (elliptic bundled to a browser script) after asmcrypto
  const ecb = require('esbuild').buildSync({ entryPoints: [path.join(__dirname, 'oldcrypto.js')], bundle: true, write: false, format: 'iife', platform: 'browser', minify: true, define: { global: 'window' } }).outputFiles[0].text;
  const ec5 = babel.transformSync(ecb, opts).code;
  fs.writeFileSync(path.join(OLD, 'polyfill.js'), [rd('core-js-bundle/minified.js'), rd('regenerator-runtime/runtime.js'), rd('asmcrypto.js/asmcrypto.all.es5.min.js'), ec5].join('\n;\n'));
  // script errors that the game only logs are shown in the red box too
  fs.appendFileSync(path.join(OLD, 'legacy.js'), '\n;(function(){var e=console.error;console.error=function(){try{var d=document.getElementById("tn-err")||document.createElement("pre");if(!d.id){d.id="tn-err";d.style.cssText="position:fixed;left:8px;right:8px;bottom:8px;z-index:99999;margin:0;padding:10px;background:#300;color:#fdd;font:14px monospace;white-space:pre-wrap;direction:ltr;text-align:left";document.body.appendChild(d)}d.textContent+="console: "+[].map.call(arguments,function(a){return a&&a.message||String(a)}).join(" ")+"\\n"}catch(x){}return e.apply(console,arguments)}})();\n');
  console.log('old-browser copy:', OLD);
};
// first script of every page: an old browser (no async arrow functions) goes to the old/ copy of the same page
module.exports.OLD_SNIPPET = `<script>(function(){try{new Function('async()=>{}')}catch(e){var p=location.pathname;if(p.indexOf('/old/')<0)location.replace(p.replace(/\\/([^\\/]*)$/,'/old/$1')+location.search+location.hash)}})()</script>`;
