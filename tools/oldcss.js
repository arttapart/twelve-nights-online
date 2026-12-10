// CSS for the old-browser copy (dist/site/old): makes the game's CSS work on smart-TV browsers from Chromium 38
// (LG webOS 3, 2016) and old WebKit (Samsung Tizen 2.x, LG webOS 1-2) without changing the main CSS.
//  - static fixes at build time: vendor prefixes (autoprefixer), logical properties -> right/left (the site is RTL),
//    #rrggbbaa -> rgba(), max(Npx, env(...)) -> Npx, :focus-visible -> :focus, start/end -> flex-start/flex-end,
//    space-evenly -> space-around fallback, @font-face weight ranges -> one face per weight
//  - what CSS alone cannot do on those browsers is done at run time by tools/oldcss_rt.js from the data collected here:
//    :has() (selector rewritten to a class the runtime sets), grid layout, flex gap, aspect-ratio, element-level
//    custom properties (var(--pc) set by the game in style=""), color-mix(), min()/max()/clamp() with %, vh or cq units,
//    container units (cqw/cqh) and transform-box:fill-box
'use strict';
const postcss = require('postcss');

// properties whose cascade the runtime needs (all declarations of them are recorded, static ones too)
const LAYOUT = ['display', 'gap', 'row-gap', 'column-gap', 'grid-gap', 'grid-template-columns', 'grid-template-rows', 'grid-template',
  'grid-auto-flow', 'grid-auto-columns', 'grid-auto-rows', 'grid-column', 'grid-row', 'grid-area', 'grid-column-start', 'grid-column-end',
  'grid-row-start', 'grid-row-end', 'justify-items', 'align-items', 'justify-self', 'align-self', 'justify-content', 'align-content',
  'place-items', 'place-self', 'place-content', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left', 'container-type', 'transform-box', 'height', 'width'];
const dynValue = v => /var\(--|color-mix\(|\b(min|max|clamp)\(|\d(cqw|cqh|cqi|cqb|cqmin|cqmax)\b/.test(v);

// bucket key of a selector (its rightmost class, id or tag) so the runtime only tests rules that can match an element
function key(sel) {
  let d = 0, k = sel.length - 1; for (; k >= 0; k--) { const ch = sel[k]; if (ch === ')' || ch === ']') d++; else if (ch === '(' || ch === '[') d--; else if (d === 0 && /[\s>+~]/.test(ch)) break; }
  const c = sel.slice(k + 1).replace(/:not\([^)]*\)/g, '').replace(/\[[^\]]*\]/g, '');
  let m = /\.([\w-]+)/.exec(c); if (m) return '.' + m[1];
  m = /#([\w-]+)/.exec(c); if (m) return '#' + m[1];
  m = /^([a-zA-Z][\w-]*)/.exec(c); if (m) return m[1].toLowerCase();
  return '*';
}
function specificity(sel) {
  let a = 0, b = 0, c = 0;
  sel = sel.replace(/:not\(([^()]*)\)/g, ' $1 ');
  sel = sel.replace(/::?(before|after|first-line|first-letter|placeholder|selection|-webkit-[a-z-]+|-moz-[a-z-]+)\b/g, () => { c++; return ''; });
  sel.replace(/#[\w-]+/g, () => { a++; return ''; })
    .replace(/(\.[\w-]+|\[[^\]]*\]|:(?!not)[\w-]+(\([^)]*\))?)/g, () => { b++; return ''; })
    .replace(/(^|[\s>+~])([a-zA-Z][\w-]*)/g, () => { c++; return ''; });
  return a * 10000 + b * 100 + c;
}

// :has(X) -> ._hN (and :not(:has(X)) -> :not(._hN)); the runtime adds class _hN to elements matching `base` that contain X
function rewriteHas(sel, data) {
  let guard = 0;
  while (sel.includes(':has(') && guard++ < 20) {
    const i = sel.indexOf(':has(');
    let d = 0, j = i + 4; for (; j < sel.length; j++) { if (sel[j] === '(') d++; else if (sel[j] === ')') { d--; if (d === 0) break; } }
    const inner = sel.slice(i + 5, j).trim();
    let s = i, notWrap = false;
    if (sel.slice(i - 5, i) === ':not(' && sel[j + 1] === ')') { s = i - 5; notWrap = true; }
    // start of the compound selector that holds the :has
    let k = s - 1, depth = 0; for (; k >= 0; k--) { const ch = sel[k]; if (ch === ')') depth++; else if (ch === '(') depth--; else if (depth === 0 && /[\s>+~]/.test(ch)) break; }
    const pre = sel.slice(0, k + 1);
    let comp = sel.slice(k + 1, s) + sel.slice(notWrap ? j + 2 : j + 1).split(/[\s>+~]/)[0];
    comp = comp.replace(/:not\(:has\([^]*?\)\)\)?/g, '').replace(/:has\([^()]*(\([^()]*\))?[^()]*\)/g, '').replace(/::?(before|after)\b/g, '');
    const b = (pre + (comp || '*')).trim(), key = b + '\u0001' + inner;
    let n = data.hasIx[key]; if (n === undefined) { n = data.hasIx[key] = data.has.length; data.has.push({ b, i: inner }); }
    sel = sel.slice(0, s) + (notWrap ? ':not(._h' + n + ')' : '._h' + n) + sel.slice(notWrap ? j + 2 : j + 1);
  }
  return sel;
}

const hex8 = v => v.replace(/#([0-9a-f]{8}|[0-9a-f]{4})\b/gi, (m, h) => {
  if (h.length === 4) h = h.split('').map(x => x + x).join('');
  const n = i => parseInt(h.slice(i, i + 2), 16); return `rgba(${n(0)},${n(2)},${n(4)},${+(n(6) / 255).toFixed(3)})`;
});

function expandMargin(v) {
  const p = postcss.list.space(v); const [t, r = t, b = t, l = r] = p; return [t, r, b, l];
}

// plugin 1 (before prefixes): rewrite + record
const collect = data => ({
  postcssPlugin: 'tn-old-collect',
  Once(root) {
    root.walkAtRules('font-face', ff => {
      ff.walkDecls('src', d => { d.value = d.value.replace(/url\(([^)]*?)\.woff2\)\s*format\(["']?woff2["']?\)/g, 'url($1.woff) format("woff")'); });
      // weight ranges ("500 700") are new (Chrome 62): one face per weight
      const w = ff.nodes.find(n => n.prop === 'font-weight'); if (!w) return;
      const m = /^(\d+)\s+(\d+)$/.exec(w.value.trim()); if (!m) return;
      for (let x = +m[1]; x <= +m[2]; x += 100) { const c = ff.clone(); c.nodes.find(n => n.prop === 'font-weight').value = String(x); ff.before(c); }
      ff.remove();
    });
    root.walkRules(rule => {
      if (rule.parent.type === 'atrule' && /keyframes/.test(rule.parent.name)) { rule.walkDecls(d => { d.value = hex8(d.value); }); return; }
      let media = ''; for (let p = rule.parent; p && p.type !== 'root'; p = p.parent) if (p.type === 'atrule') { if (p.name === 'media') media = media ? media + ' and ' + p.params : p.params; else if (p.name === 'supports') media = '@supports ' + p.params; }
      if (media.startsWith('@supports')) return;   // @supports blocks are left to the browser
      rule.selectors = rule.selectors.map(s => rewriteHas(s.replace(/:focus-visible/g, ':focus'), data));
      rule.walkDecls(d => {
        d.value = hex8(d.value);
        // TVs have no notch: max(16px, env(safe-area-inset-x, 0px)) -> 16px
        d.value = d.value.replace(/max\(\s*([^,()]+),\s*env\([^()]*\)\s*\)/g, '$1').replace(/env\(\s*[\w-]+\s*,\s*([^()]+)\)/g, '$1').replace(/env\([\w-]+\)/g, '0px');
        if (d.prop === 'align-items' || d.prop === 'align-self' || d.prop === 'justify-content' || d.prop === 'align-content') {
          const v = d.value.trim(), fb = { start: 'flex-start', end: 'flex-end', 'space-evenly': 'space-around' }[v];
          if (fb) d.cloneBefore({ value: fb });
        }
      });
      // record the declarations the runtime needs, with cascade data
      const decls = []; rule.each(d => { if (d.type === 'decl') decls.push(d); });
      for (const d of decls) {
        const imp = d.important ? 1 : 0;
        const add = (prop, value, dyn) => {
          for (const sel of rule.selectors) {
            const pe = (/::?(before|after)\b/.exec(sel) || [])[1] || '';
            const s = sel.replace(/::?(before|after)\b/g, '');
            (data.props[prop] = data.props[prop] || []).push({ s: s || '*', k: key(s || '*'), p: specificity(sel), o: data.order, m: media, i: imp, v: value, d: dyn ? 1 : 0, e: pe });
          }
          data.order++;
        };
        if (d.prop.startsWith('--')) { for (const sel of rule.selectors) if (!/^:root$|^html$/.test(sel.trim())) (data.vars[d.prop] = data.vars[d.prop] || []).push({ s: sel, k: key(sel), p: specificity(sel), o: data.order++, m: media, v: d.value.trim() }); continue; }
        if (d.prop === 'margin') { expandMargin(d.value).forEach((v, k) => add(['margin-top', 'margin-right', 'margin-bottom', 'margin-left'][k], v, 0)); }
        const dyn = dynValue(d.value) || d.prop === 'aspect-ratio' || (d.prop === 'transform-box');
        if (LAYOUT.includes(d.prop) || dyn) add(d.prop, d.value.trim(), dyn);
      }
    });
  }
});
collect.postcss = true;

function oldCss(css, from, data) {
  // separate passes: root variables first, then logical -> physical, then record, then prefixes
  const run = (p, c) => postcss([p]).process(c, { from }).css;
  css = run(require('postcss-custom-properties')({ preserve: false }), css);
  css = run(require('postcss-logical')({ inlineDirection: 'right-to-left' }), css);
  css = run(collect(data), css);
  return run(require('autoprefixer')({ overrideBrowserslist: ['chrome 38', 'safari 7', 'android 4.4'], grid: false, flexbox: true }), css);
}
const newData = () => ({ has: [], hasIx: {}, props: {}, vars: {}, order: 0 });
module.exports = { oldCss, newData, specificity, rewriteHas, key };
