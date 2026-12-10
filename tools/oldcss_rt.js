/* Old-browser CSS runtime (only in dist/site/old, data from tools/oldcss.js in window.__OC).
   Does at run time what Chromium 38 / old WebKit cannot do in CSS: :has() classes, element-level var(), color-mix(),
   min()/max()/clamp(), container units, aspect-ratio, flex gap, grid layout and transform-box:fill-box.
   Plain ES5: this file is not transpiled. */
(function () {
  var D = window.__OC; if (!D || !document.documentElement) return;
  var P = Element.prototype, MS = P.matches || P.webkitMatchesSelector || P.msMatchesSelector;
  function mt(el, s) { try { return MS.call(el, s); } catch (e) { return false; } }
  function qsa(s) { try { return document.querySelectorAll(s); } catch (e) { return []; } }
  function each(l, f) { for (var i = 0; i < l.length; i++) f(l[i], i); }
  var RUN = 0, MQ = {};
  function mq(m) { if (!m) return true; if (!(m in MQ)) MQ[m] = !window.matchMedia || window.matchMedia(m).matches; return MQ[m]; }

  // rule buckets by key (rightmost class / id / tag)
  function bucket(list) { var b = {}; each(list || [], function (r) { (b[r.k] = b[r.k] || []).push(r); }); return b; }
  var PB = {}, VB = {};
  for (var p in D.props) PB[p] = bucket(D.props[p]);
  for (var v in D.vars) VB[v] = bucket(D.vars[v]);
  function beats(a, b) { if (!b) return true; if ((a.i || 0) !== (b.i || 0)) return (a.i || 0) > (b.i || 0); if (a.p !== b.p) return a.p > b.p; return a.o > b.o; }
  function best(B, el, pe) {
    if (!B) return null;
    var keys = ['*', el.tagName.toLowerCase()], r = null, cl = el.classList;
    if (el.id) keys.push('#' + el.id);
    if (cl) for (var i = 0; i < cl.length; i++) keys.push('.' + cl[i]);
    for (var k = 0; k < keys.length; k++) {
      var L = B[keys[k]]; if (!L) continue;
      for (var j = 0; j < L.length; j++) { var x = L[j]; if ((x.e || '') !== (pe || '')) continue; if (!beats(x, r)) continue; if (!mq(x.m) || !mt(el, x.s)) continue; r = x; }
    }
    return r;
  }
  // the style attribute as the game wrote it (the browser drops what it does not know, like --pc, when we change el.style)
  function attr(el) { if (el.__ocA === undefined) el.__ocA = el.getAttribute('style') || ''; return el.__ocA; }
  function inl(el, prop) {
    var a = attr(el); if (!a || a.indexOf(prop) < 0) return null;
    var m = new RegExp('(?:^|;)\\s*' + prop.replace(/[-]/g, '\\-') + '\\s*:\\s*([^;]+)').exec(a);
    return m ? m[1].replace(/!important/, '').trim() : null;
  }
  function val(el, prop) { var x = inl(el, prop); if (x !== null) return x; var r = best(PB[prop], el); return r ? r.v : null; }

  // ---- values -------------------------------------------------------------------------------------------------
  function lookVar(el, name) {
    for (var n = el; n && n.nodeType === 1; n = n.parentNode) {
      var x = inl(n, name); if (x !== null) return x;
      var r = best(VB[name], n); if (r) return r.v;
    }
    return null;
  }
  function subVars(v, el, depth) {
    var i, guard = 0;
    while ((i = v.indexOf('var(')) >= 0 && guard++ < 30) {
      var d = 0, j = i + 3; for (; j < v.length; j++) { if (v[j] === '(') d++; else if (v[j] === ')') { d--; if (!d) break; } }
      var body = v.slice(i + 4, j), c = body.indexOf(','), name = (c < 0 ? body : body.slice(0, c)).trim(), fb = c < 0 ? null : body.slice(c + 1).trim();
      var r = lookVar(el, name); if (r === null) r = fb; if (r === null) return null;
      if ((depth || 0) < 5 && r.indexOf('var(') >= 0) r = subVars(r, el, (depth || 0) + 1); if (r === null) return null;
      v = v.slice(0, i) + r + v.slice(j + 1);
    }
    return v;
  }
  var NAMED = { transparent: [0, 0, 0, 0], white: [255, 255, 255, 1], black: [0, 0, 0, 1] };
  function color(s) {
    s = s.trim(); if (NAMED[s]) return NAMED[s].slice();
    var m = /^#([0-9a-f]{3,8})$/i.exec(s);
    if (m) { var h = m[1]; if (h.length <= 4) h = h.replace(/./g, '$&$&'); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1]; }
    m = /^rgba?\(([^)]*)\)$/.exec(s);
    if (m) { var q = m[1].split(/[\s,\/]+/).filter(Boolean).map(parseFloat); return [q[0], q[1], q[2], q.length > 3 ? q[3] : 1]; }
    return null;
  }
  function split(s) { var out = [], d = 0, st = 0; for (var i = 0; i < s.length; i++) { var ch = s[i]; if (ch === '(') d++; else if (ch === ')') d--; else if (ch === ',' && !d) { out.push(s.slice(st, i).trim()); st = i + 1; } } out.push(s.slice(st).trim()); return out; }
  function fnArgs(v, name, f) {
    var i, guard = 0;
    while ((i = v.indexOf(name + '(')) >= 0 && guard++ < 30) {
      var d = 0, j = i + name.length; for (; j < v.length; j++) { if (v[j] === '(') d++; else if (v[j] === ')') { d--; if (!d) break; } }
      var r = f(split(v.slice(i + name.length + 1, j))); if (r === null) return null;
      v = v.slice(0, i) + r + v.slice(j + 1);
    }
    return v;
  }
  function mix(a) {
    // color-mix(in srgb, A [p%], B [q%])
    function part(s) { var m = /^(.*?)\s+([\d.]+)%$/.exec(s); return m ? [m[1], +m[2]] : [s, null]; }
    var x = part(a[1]), y = part(a[2]), c1 = color(x[0]), c2 = color(y[0]); if (!c1 || !c2) return null;
    var p1 = x[1], p2 = y[1]; if (p1 === null && p2 === null) p1 = p2 = 50; else if (p1 === null) p1 = 100 - p2; else if (p2 === null) p2 = 100 - p1;
    var t = p1 + p2; p1 /= t; p2 /= t;
    var al = c1[3] * p1 + c2[3] * p2, o = [0, 0, 0];
    for (var k = 0; k < 3; k++) o[k] = al ? Math.round((c1[k] * c1[3] * p1 + c2[k] * c2[3] * p2) / al) : 0;
    return 'rgba(' + o.join(',') + ',' + (+al.toFixed(3)) + ')';
  }
  var WPROP = /^(width|min-width|max-width|left|right|margin|padding|text-indent)/;
  function container(el) {
    for (var n = el.parentNode; n && n.nodeType === 1; n = n.parentNode) { var t = val(n, 'container-type'); if (t && t !== 'normal') return n; }
    return null;
  }
  function px(s, el, prop) {
    s = s.trim();
    var m = /^(-?[\d.]+)(px|vh|vw|vmin|vmax|%|em|rem|cqw|cqh|cqi|cqb|cqmin|cqmax)?$/.exec(s);
    if (!m) { if (/^calc\(/.test(s)) { var e = s.slice(5, -1).replace(/(-?[\d.]+)(px|vh|vw|%|em|rem|cqw|cqh)/g, function (z) { return px(z, el, prop); }); try { return +Function('return (' + e + ')')(); } catch (x) { return NaN; } } return NaN; }
    var n = +m[1], u = m[2] || 'px', par = el.parentNode && el.parentNode.nodeType === 1 ? el.parentNode : document.documentElement;
    switch (u) {
      case 'px': return n;
      case 'vh': return n * window.innerHeight / 100;
      case 'vw': return n * window.innerWidth / 100;
      case 'vmin': return n * Math.min(innerWidth, innerHeight) / 100;
      case 'vmax': return n * Math.max(innerWidth, innerHeight) / 100;
      case '%': if (prop === 'font-size') return n * parseFloat(getComputedStyle(par).fontSize) / 100; return n * (WPROP.test(prop) ? cw(par) : ch(par)) / 100;
      case 'em': return n * parseFloat(getComputedStyle(prop === 'font-size' ? par : el).fontSize);
      case 'rem': return n * parseFloat(getComputedStyle(document.documentElement).fontSize);
      default: var c = container(el); if (!c) return NaN; var W = cw(c), H = ch(c);
        return n * ({ cqw: W, cqi: W, cqh: H, cqb: H, cqmin: Math.min(W, H), cqmax: Math.max(W, H) })[u] / 100;
    }
  }
  function cs(el) { return getComputedStyle(el); }
  function cw(el) { var s = cs(el); return el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight); }
  function ch(el) { var s = cs(el); return el.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom); }
  function compute(v, el, prop) {
    if (v.indexOf('var(') >= 0) { v = subVars(v, el); if (v === null) return null; }
    if (v.indexOf('color-mix(') >= 0) { v = fnArgs(v, 'color-mix', mix); if (v === null) return null; }
    var f = function (name, op) { return function (a) { var n = a.map(function (x) { return px(x, el, prop); }); if (n.some(isNaN)) return null; return op(n) + 'px'; }; };
    if (/\b(min|max|clamp)\(/.test(v)) {
      v = fnArgs(v, 'clamp', f('clamp', function (n) { return Math.max(n[0], Math.min(n[1], n[2])); })); if (v === null) return null;
      v = fnArgs(v, 'min', f('min', function (n) { return Math.min.apply(Math, n); })); if (v === null) return null;
      v = fnArgs(v, 'max', f('max', function (n) { return Math.max.apply(Math, n); })); if (v === null) return null;
    }
    if (/\dcq[a-z]+\b/.test(v)) v = v.replace(/(-?[\d.]+)(cqw|cqh|cqi|cqb|cqmin|cqmax)\b/g, function (z) { var n = px(z, el, prop); return isNaN(n) ? '0px' : (+n.toFixed(2)) + 'px'; });
    return v;
  }

  // ---- inline styles set by this runtime (remembered so they can be taken back) --------------------------------
  var touched = [];
  function setS(el, prop, value, imp) {
    if (!el.__ocS) { el.__ocS = {}; touched.push(el); }
    if (!(prop in el.__ocS)) { attr(el); el.__ocS[prop] = [el.style.getPropertyValue(prop) || '', el.style.getPropertyPriority(prop) || '']; }
    el.__ocU = RUN;
    if (el.style.getPropertyValue(prop) !== value || (el.style.getPropertyPriority(prop) || '') !== (imp ? 'important' : '')) el.style.setProperty(prop, value, imp ? 'important' : '');
  }
  function unsetS(el, prop) {
    var o = el.__ocS && el.__ocS[prop]; if (!o) return;
    if (o[0]) el.style.setProperty(prop, o[0], o[1]); else el.style.removeProperty(prop);
    delete el.__ocS[prop];
  }
  var mark = {}; // prop -> list of [el, runId] applied this run
  function keep(el, prop) { (el.__ocK = el.__ocK || {})[prop] = RUN; }

  // ---- :has() ---------------------------------------------------------------------------------------------------
  function hasPass() {
    each(D.has, function (h, n) {
      var c = '_h' + n, on = [];
      each(qsa(h.b), function (el) {
        var ok;
        if (/^[>+~]/.test(h.i)) { el.setAttribute('data-ochq', ''); try { ok = !!el.querySelector('[data-ochq]' + h.i) || (h.i[0] !== '>' && !!el.parentNode && !!el.parentNode.querySelector('[data-ochq]' + h.i)); } catch (e) { ok = false; } el.removeAttribute('data-ochq'); }
        else { try { ok = !!el.querySelector(h.i); } catch (e) { ok = false; } }
        if (ok) on.push(el);
      });
      each(qsa('.' + c), function (el) { if (on.indexOf(el) < 0) el.classList.remove(c); });
      each(on, function (el) { if (!el.classList.contains(c)) el.classList.add(c); });
    });
  }

  // ---- dynamic values -------------------------------------------------------------------------------------------
  var pseudo = [], styleEl = null, PSEQ = 0;
  function dynPass() {
    for (var prop in D.props) {
      if (prop === 'aspect-ratio' || prop === 'transform-box') continue;
      var L = D.props[prop], any = false;
      for (var i = 0; i < L.length; i++) if (L[i].d) { any = true; break; }
      if (!any) continue;
      (function (prop, L) {
        var seen = [];
        each(L, function (r) {
          if (!r.d || !mq(r.m)) return;
          each(qsa(r.s), function (el) {
            var id = r.e + '|' + prop; if (el['__ocV' + id] === RUN) return; el['__ocV' + id] = RUN;
            var w = inl(el, prop) !== null && !r.e ? null : best(PB[prop], el, r.e);
            if (!w || !w.d) return;
            var v = compute(w.v, el, prop); if (v === null) return;
            if (r.e) { if (!el.getAttribute('data-ocp')) el.setAttribute('data-ocp', ++PSEQ); pseudo.push('[data-ocp="' + el.getAttribute('data-ocp') + '"]::' + r.e + '{' + prop + ':' + v + ' !important}'); return; }
            setS(el, prop, v, w.i); keep(el, prop);
          });
        });
      })(prop, L);
    }
  }
  function aspectPass() {
    if (window.CSS && CSS.supports && CSS.supports('aspect-ratio', '1/1')) return;
    each(D.props['aspect-ratio'] || [], function (r) {
      if (!mq(r.m)) return;
      each(qsa(r.s), function (el) {
        if (el.__ocAR === RUN) return; el.__ocAR = RUN;
        var w = best(PB['aspect-ratio'], el); if (!w || w.v === 'auto') return;
        var q = w.v.split('/'), ratio = parseFloat(q[0]) / (q.length > 1 ? parseFloat(q[1]) : 1); if (!(ratio > 0)) return;
        var hv = val(el, 'height'), wv = val(el, 'width');
        var hSet = hv && hv !== 'auto' && !(el.__ocS && el.__ocS.height), wSet = wv && wv !== 'auto';
        if (hSet && !wSet) { setS(el, 'width', (el.offsetHeight * ratio).toFixed(2) + 'px'); keep(el, 'width'); }
        else if (el.offsetWidth) { setS(el, 'height', (el.offsetWidth / ratio).toFixed(2) + 'px'); keep(el, 'height'); }
      });
    });
  }
  // SVG elements with clip-path="circle(Rpx)" (CSS shapes on SVG are newer than Chromium 38): an SVG <clipPath>
  // with the same circle around the element's centre, in the element's own coordinates
  var NS = 'http://www.w3.org/2000/svg', cpN = 0;
  function circlePass() {
    each(qsa('svg [clip-path^="circle("]'), function (el) {
      var m = /^circle\(\s*([\d.]+)px\s*\)$/.exec(el.getAttribute('clip-path')); if (!m) return;
      var n = function (a) { return parseFloat(el.getAttribute(a)) || 0; };
      var svg = el.ownerSVGElement; if (!svg) return;
      var cx = n('x') + n('width') / 2, cy = n('y') + n('height') / 2, key = cx + ',' + cy + ',' + m[1];
      var C = svg.__occp || (svg.__occp = {}), cp = C[key];
      if (!cp || !svg.contains(cp)) {
        var c = document.createElementNS(NS, 'circle'); cp = document.createElementNS(NS, 'clipPath');
        cp.setAttribute('id', 'occp' + (++cpN)); cp.setAttribute('clipPathUnits', 'userSpaceOnUse');
        c.setAttribute('cx', cx); c.setAttribute('cy', cy); c.setAttribute('r', m[1]); cp.appendChild(c);
        var defs = svg.querySelector('defs.occp'); if (!defs) { defs = document.createElementNS(NS, 'defs'); defs.setAttribute('class', 'occp'); svg.insertBefore(defs, svg.firstChild); }
        defs.appendChild(cp); C[key] = cp;
      }
      el.setAttribute('clip-path', 'url(#' + cp.getAttribute('id') + ')');
    });
  }
  function tboxPass() {
    each(D.props['transform-box'] || [], function (r) {
      if (!mq(r.m) || !/fill-box|view-box/.test(r.v)) return;
      each(qsa(r.s), function (el) {
        if (!el.getBBox) return; var b; try { b = el.getBBox(); } catch (e) { return; }
        var o = val(el, 'transform-origin') || 'center', fx = 0.5, fy = 0.5;
        if (/left/.test(o)) fx = 0; if (/right/.test(o)) fx = 1; if (/top/.test(o)) fy = 0; if (/bottom/.test(o)) fy = 1;
        var v = (b.x + b.width * fx).toFixed(1) + 'px ' + (b.y + b.height * fy).toFixed(1) + 'px';
        setS(el, '-webkit-transform-origin', v); setS(el, 'transform-origin', v); keep(el, 'transform-origin'); keep(el, '-webkit-transform-origin');
      });
    });
  }

  // ---- flex gap and grid ----------------------------------------------------------------------------------------
  function gaps(el) {
    var g = val(el, 'gap') || val(el, 'grid-gap'), rg = val(el, 'row-gap'), cg = val(el, 'column-gap');
    var parts = g ? g.split(/\s+/) : [];
    var r = rg !== null ? rg : parts[0], c = cg !== null ? cg : (parts[1] || parts[0]);
    var R = r ? px(compute(r, el, 'height') || '0', el, 'height') : 0, C = c ? px(compute(c, el, 'width') || '0', el, 'width') : 0;
    return [isNaN(R) ? 0 : R, isNaN(C) ? 0 : C];
  }
  function kidsOf(el) {
    var out = [];
    each(el.children, function (k) {
      if (k.tagName === 'SCRIPT' || k.tagName === 'STYLE' || k.tagName === 'TEMPLATE') return;
      var s = cs(k); if (s.display === 'none') return;
      if ((s.position === 'absolute' || s.position === 'fixed') && !k.__ocG) return;
      out.push(k);
    });
    return out;
  }
  var SIDES = { top: 'Top', right: 'Right', bottom: 'Bottom', left: 'Left' };
  function addMargin(k, side, g) {
    if (!g) return;
    var spec = val(k, 'margin-' + side); if (spec === 'auto') return;
    var base = parseFloat(cs(k)['margin' + SIDES[side]]) || 0;
    setS(k, 'margin-' + side, (base + g) + 'px', true); keep(k, 'margin-' + side);
  }
  function flexGap(el, g) {
    var s = cs(el); if (s.display.indexOf('flex') < 0) return;
    var dir = s.flexDirection || s.webkitFlexDirection || 'row', wrap = (s.flexWrap || s.webkitFlexWrap || 'nowrap') !== 'nowrap', rtl = s.direction === 'rtl';
    var col = dir.indexOf('column') === 0, rev = dir.indexOf('reverse') > 0;
    var kids = kidsOf(el); if (kids.length < 2) return;
    each(kids, function (k) { each(['top', 'right', 'bottom', 'left'], function (sd) { unsetS(k, 'margin-' + sd); }); });
    var main = col ? g[0] : g[1], cross = col ? g[1] : g[0];
    var side = col ? (rev ? 'bottom' : 'top') : ((rtl !== rev) ? 'right' : 'left');
    for (var i = 1; i < kids.length; i++) addMargin(kids[i], side, main);
    if (wrap && !col) {
      var top0 = kids[0].offsetTop, line = 0;
      for (var j = 1; j < kids.length; j++) {
        if (kids[j].offsetTop > kids[j - 1].offsetTop + 2) {
          // first item of a new line: no main-axis gap before it, row gap above its line
          if (kids[j].__ocS && kids[j].__ocS['margin-' + side]) { unsetS(kids[j], 'margin-' + side); }
          line++;
        }
        if (line && cross) { addMargin(kids[j], 'top', cross); }
      }
      void top0;
    }
  }
  function tokens(v) { var out = [], d = 0, st = 0; v = v.trim(); for (var i = 0; i <= v.length; i++) { var ch = v[i]; if (ch === '(') d++; else if (ch === ')') d--; if ((i === v.length || /\s/.test(ch)) && !d) { if (i > st) out.push(v.slice(st, i)); st = i + 1; } } return out; }
  function tracks(v, el, axis, nItems) {
    var out = []; if (!v || v === 'none') return out;
    each(tokens(v), function (t) {
      var m = /^repeat\(\s*([^,]+),(.*)\)$/.exec(t);
      if (m) { var cnt = m[1].trim(), inner = tracks(m[2], el, axis), n = /auto/.test(cnt) ? Math.max(1, nItems || 1) : parseInt(cnt, 10); for (var i = 0; i < n; i++) out.push.apply(out, inner); return; }
      out.push(track(t, el, axis));
    });
    return out;
  }
  function track(t, el, axis) {
    var m = /^minmax\(([^,]+),(.*)\)$/.exec(t);
    if (m) { var a = track(m[1].trim(), el, axis), b = track(m[2].trim(), el, axis); if (b.t === 'fr') return { t: 'fr', v: b.v, min: a.t === 'px' ? a.v : 0 }; if (b.t === 'px') return { t: 'px', v: b.v, shrink: a.t === 'px' ? a.v : 0 }; return a.t === 'px' ? { t: 'auto', min: a.v } : b; }
    if (/fr$/.test(t)) return { t: 'fr', v: parseFloat(t) };
    if (t === 'auto' || t === 'min-content' || t === 'max-content') return { t: 'auto' };
    var n = px(t, el, axis === 'c' ? 'width' : 'height'); return isNaN(n) ? { t: 'auto' } : { t: 'px', v: n };
  }
  function line(v, n) {
    // "2", "1/3", "1/-1", "2/span 2", "span 2", "auto" -> [start(0-based or null), span]
    if (!v || v === 'auto') return [null, 1];
    var q = v.split('/').map(function (x) { return x.trim(); }), a = q[0], b = q[1];
    var sp = function (x) { var m = /^span\s+(\d+)$/.exec(x || ''); return m ? +m[1] : null; };
    var num = function (x) { var k = parseInt(x, 10); if (isNaN(k)) return null; return k < 0 ? n + 2 + k : k; };
    var s = sp(a) === null ? num(a) : null, span = sp(a) || 1;
    if (b !== undefined) { if (sp(b)) span = sp(b); else { var e = num(b); if (e !== null && s !== null) span = Math.max(1, e - s); } }
    return [s === null ? null : s - 1, span];
  }
  function grid(el) {
    var s = cs(el);
    if (s.display === 'none') return;
    // (what this runtime set in an earlier run counts as not set: otherwise it would be taken back every other run)
    var ours = function (p) { return el.__ocS && (p in el.__ocS) ? el.__ocS[p][0] : null; };
    var disp = ours('display') !== null ? (ours('display') || 'block') : s.display, pos = ours('position') !== null ? (ours('position') || 'static') : s.position;
    if (disp === 'inline' || (ours('display') !== null && /inline/.test(el.style.display))) setS(el, 'display', 'inline-block'); else if (disp.indexOf('flex') >= 0 || disp === 'table' || ours('display') !== null) setS(el, 'display', 'block');
    keep(el, 'display');
    if (pos === 'static') { setS(el, 'position', 'relative'); keep(el, 'position'); }
    var kids = kidsOf(el), n = kids.length;
    // (a kid that is a grid itself keeps the height its own layout gave it)
    each(kids, function (k) { each(['position', 'left', 'top', 'width', 'height', 'right', 'bottom'], function (p) { if ((p === 'height' && k.__ocOwnH) || (p === 'width' && k.__ocOwnW)) return; unsetS(k, p); }); });
    var g = gaps(el), RG = g[0], CG = g[1];
    var flow = val(el, 'grid-auto-flow') || 'row', colFlow = /column/.test(flow);
    var C = tracks(val(el, 'grid-template-columns'), el, 'c', n), R = tracks(val(el, 'grid-template-rows'), el, 'r', n);
    var autoC = tracks(val(el, 'grid-auto-columns') || 'auto', el, 'c')[0] || { t: 'auto' }, autoR = tracks(val(el, 'grid-auto-rows') || 'auto', el, 'r')[0] || { t: 'auto' };
    if (!C.length && !colFlow) C.push(autoC);
    // placement
    var items = [], occ = {};
    var nc = function () { return C.length; }, nr = function () { return R.length; };
    function free(r, c, rs, cs2) { for (var i = r; i < r + rs; i++) for (var j = c; j < c + cs2; j++) if (occ[i + ',' + j]) return false; return true; }
    function take(it) { for (var i = it.r; i < it.r + it.rs; i++) for (var j = it.c; j < it.c + it.cs; j++) occ[i + ',' + j] = 1; while (R.length < it.r + it.rs) R.push(autoR); while (C.length < it.c + it.cs) C.push(autoC); }
    each(kids, function (k) {
      var area = val(k, 'grid-area'), gc = val(k, 'grid-column'), gr = val(k, 'grid-row');
      if (area) { var q = area.split('/').map(function (x) { return x.trim(); }); gr = q[0] + (q[2] ? '/' + q[2] : ''); gc = (q[1] || 'auto') + (q[3] ? '/' + q[3] : ''); }
      if (!gc) { var a1 = val(k, 'grid-column-start'), a2 = val(k, 'grid-column-end'); if (a1 || a2) gc = (a1 || 'auto') + (a2 ? '/' + a2 : ''); }
      if (!gr) { var b1 = val(k, 'grid-row-start'), b2 = val(k, 'grid-row-end'); if (b1 || b2) gr = (b1 || 'auto') + (b2 ? '/' + b2 : ''); }
      var lc = line(gc, Math.max(1, C.length)), lr = line(gr, Math.max(1, R.length));
      items.push({ k: k, c: lc[0], cs: lc[1], r: lr[0], rs: lr[1] });
    });
    each(items, function (it) { if (it.c !== null && it.r !== null) take(it); });
    each(items, function (it) { if (it.r !== null && it.c === null) { var c = 0; while (!free(it.r, c, it.rs, it.cs)) c++; it.c = c; take(it); } });
    var cr = 0, cc = 0;
    each(items, function (it) {
      if (it.r !== null && it.c !== null && occ[it.r + ',' + it.c] && it.__p) return;
      if (it.r !== null) { it.__p = 1; return; }
      if (!colFlow) {
        var W = Math.max(1, nc());
        if (it.c !== null) { if (it.c < cc) cr++; cc = it.c; while (!free(cr, cc, it.rs, it.cs)) cr++; }
        else { for (;;) { if (cc + it.cs > W) { cc = 0; cr++; } if (free(cr, cc, it.rs, it.cs)) break; cc++; } }
        it.r = cr; it.c = cc; take(it); cc += it.cs;
      } else {
        var H = Math.max(1, nr());
        for (;;) { if (cr + it.rs > H) { cr = 0; cc++; } if (free(cr, cc, it.rs, it.cs)) break; cr++; }
        it.r = cr; it.c = cc; take(it); cr += it.rs;
      }
      it.__p = 1;
    });
    if (!R.length) R.push(autoR);
    var rtl = s.direction === 'rtl', pl = parseFloat(s.paddingLeft), pr = parseFloat(s.paddingRight), pt = parseFloat(s.paddingTop), pb = parseFloat(s.paddingBottom);
    var bl = parseFloat(s.borderLeftWidth) || 0, bt = parseFloat(s.borderTopWidth) || 0;
    void bl; void bt;
    // natural sizes of items
    each(items, function (it) {
      var k = it.k; k.__ocG = 1;
      setS(k, 'position', 'absolute'); setS(k, 'left', '0px'); setS(k, 'top', '0px');
      var ks = cs(k);
      it.ml = parseFloat(ks.marginLeft) || 0; it.mr = parseFloat(ks.marginRight) || 0; it.mt = parseFloat(ks.marginTop) || 0; it.mb = parseFloat(ks.marginBottom) || 0;
      it.bb = ks.boxSizing === 'border-box';
      it.padW = parseFloat(ks.paddingLeft) + parseFloat(ks.paddingRight) + parseFloat(ks.borderLeftWidth) + parseFloat(ks.borderRightWidth);
      it.padH = parseFloat(ks.paddingTop) + parseFloat(ks.paddingBottom) + parseFloat(ks.borderTopWidth) + parseFloat(ks.borderBottomWidth);
      it.nw = k.offsetWidth + it.ml + it.mr;
      // auto width? (stretches between left:0 and right:0)
      setS(k, 'right', '0px'); it.autoW = Math.abs(k.offsetWidth + it.ml + it.mr - el.clientWidth) < 1.5; unsetS(k, 'right');
    });
    function size(T, avail, isCol, jc) {
      var sizes = T.map(function (t) { return t.t === 'px' ? t.v : (t.min || 0); });
      // auto tracks: largest item that spans only that track
      each(items, function (it) {
        var a = isCol ? it.c : it.r, sp = isCol ? it.cs : it.rs; if (sp !== 1) return;
        var t = T[a]; if (!t || t.t !== 'auto') return;
        var need = isCol ? it.nw : it.nh; if (need > sizes[a]) sizes[a] = need;
      });
      var gap = isCol ? CG : RG, used = gap * Math.max(0, T.length - 1), fr = 0;
      each(T, function (t, i) { if (t.t === 'fr') fr += t.v; else used += sizes[i]; });
      if (avail !== null) {
        var left = avail - used;
        if (fr) each(T, function (t, i) { if (t.t === 'fr') sizes[i] = Math.max(t.min || 0, left > 0 ? left * t.v / fr : 0); });
        else if (left > 0 && (!jc || jc === 'normal' || jc === 'stretch')) { var au = T.filter(function (t) { return t.t === 'auto'; }).length; if (au) each(T, function (t, i) { if (t.t === 'auto') sizes[i] += left / au; }); }
        else if (left < 0) each(T, function (t, i) { if (t.t === 'px' && t.shrink !== undefined) sizes[i] = Math.max(t.shrink, sizes[i] + left / T.length); });
      } else if (fr) {
        // no definite size: fr tracks size to their content
        each(items, function (it) { var a = isCol ? it.c : it.r; if (T[a] && T[a].t === 'fr' && (isCol ? it.cs : it.rs) === 1) sizes[a] = Math.max(sizes[a], isCol ? it.nw : it.nh); });
      }
      return sizes;
    }
    if (el.__ocOwnW) { unsetS(el, 'width'); el.__ocOwnW = false; }
    var availW = el.clientWidth - pl - pr;
    var jc = val(el, 'justify-content'), ac = val(el, 'align-content');
    var CW = size(C, availW, true, jc);
    // a grid in a shrink-to-fit box (inline-block, flex item, absolute) collapses once its items are absolute:
    // give it the width of its tracks
    if (!C.some(function (t) { return t.t === 'fr'; })) {
      var need = 0; each(CW, function (w) { need += w; }); need += CG * Math.max(0, CW.length - 1);
      var wv = val(el, 'width');
      if (need > availW + 0.5 && (!wv || wv === 'auto' || /content/.test(wv))) {
        el.__ocOwnW = true; setS(el, 'width', (need + (s.boxSizing === 'border-box' ? pl + pr + parseFloat(s.borderLeftWidth) + parseFloat(s.borderRightWidth) : 0)) + 'px'); keep(el, 'width');
        availW = el.clientWidth - pl - pr; CW = size(C, availW, true, jc);
      }
    }
    var colX = [], x = 0; each(CW, function (w, i) { colX.push(x); x += w + CG; }); var totalW = x - CG;
    var offX = 0; if (jc === 'center') offX = (availW - totalW) / 2; else if (jc === 'end' || jc === 'flex-end') offX = availW - totalW;
    // item heights at their column width
    each(items, function (it) {
      var w = 0; for (var i = it.c; i < it.c + it.cs; i++) w += CW[i]; w += CG * (it.cs - 1); it.aw = w;
      var js = val(it.k, 'justify-self') || val(el, 'justify-items') || 'normal';
      it.js = js;
      if (it.autoW && (js === 'normal' || js === 'stretch')) setS(it.k, 'width', Math.max(0, w - it.ml - it.mr - (it.bb ? 0 : it.padW)) + 'px');
      // a kid that is a grid itself is laid out now, at this width, so its height is known
      if (/grid/.test(val(it.k, 'display') || '') && it.k.__ocGridRun !== RUN) { it.k.__ocGridRun = RUN; try { grid(it.k); } catch (e) {} }
      it.nw2 = it.k.offsetWidth + it.ml + it.mr;
      it.nh = it.k.offsetHeight + it.mt + it.mb;
    });
    // definite height? (our own inline height from the previous run is taken away first)
    var outerH = el.__ocS && el.__ocS.height && !el.__ocOwnH;   // stretched by the grid it sits in
    if (el.__ocOwnH) { unsetS(el, 'height'); el.__ocOwnH = false; }
    var hv = val(el, 'height'), availH = null;
    if (outerH) hv = el.style.height;
    var defH = (hv && hv !== 'auto' && !/%$/.test(hv)) || (/%$/.test(hv || '') && el.parentNode && el.parentNode.clientHeight);
    if (!defH && (s.position === 'absolute' || s.position === 'fixed') && val(el, 'top') !== null && val(el, 'bottom') !== null) defH = true;
    if (!defH && el.__ocS && el.parentNode && (cs(el.parentNode).display.indexOf('flex') >= 0)) defH = el.clientHeight - pt - pb > 1;
    if (!defH) { var fl = el.parentNode && el.parentNode.nodeType === 1 ? cs(el.parentNode) : null; if (fl && fl.display.indexOf('flex') >= 0 && /column/.test(fl.flexDirection || fl.webkitFlexDirection) && parseFloat(s.flexGrow || s.webkitFlexGrow) > 0) defH = true; }
    if (defH || outerH) availH = el.clientHeight - pt - pb;
    if (availH !== null && availH <= 1 && R.some(function (t) { return t.t === 'fr'; })) availH = null;
    var RH = size(R, availH, false, ac);
    var rowY = [], y = 0; each(RH, function (h) { rowY.push(y); y += h + RG; }); var totalH = y - RG;
    if (availH === null) { el.__ocOwnH = true; setS(el, 'height', (totalH + pt + pb + (s.boxSizing === 'border-box' ? parseFloat(s.borderTopWidth) + parseFloat(s.borderBottomWidth) : -pt - pb)) + 'px'); keep(el, 'height'); }
    var offY = 0, H2 = availH === null ? totalH : availH; if (ac === 'center') offY = (H2 - totalH) / 2; else if (ac === 'end' || ac === 'flex-end') offY = H2 - totalH;
    each(items, function (it) {
      var k = it.k, h = 0; for (var i = it.r; i < it.r + it.rs; i++) h += RH[i]; h += RG * (it.rs - 1);
      var as = val(k, 'align-self') || val(el, 'align-items') || 'normal';
      // auto height? (stretches between top:0 and bottom:0)
      setS(k, 'bottom', '0px'); var autoH = el.clientHeight > 1 && Math.abs(k.offsetHeight + it.mt + it.mb - el.clientHeight) < 1.5; unsetS(k, 'bottom');
      if (autoH && (as === 'normal' || as === 'stretch')) setS(k, 'height', Math.max(0, h - it.mt - it.mb - (it.bb ? 0 : it.padH)) + 'px');
      var iw = k.offsetWidth + it.ml + it.mr, ih = k.offsetHeight + it.mt + it.mb;
      var dx = 0, js = it.js;
      if (js === 'center') dx = (it.aw - iw) / 2; else if (js === 'end' || js === 'flex-end' || js === 'right') dx = it.aw - iw;
      var dy = 0; if (as === 'center') dy = (h - ih) / 2; else if (as === 'end' || as === 'flex-end') dy = h - ih;
      var left = rtl ? pl + availW - offX - (colX[it.c] + it.aw) + (it.aw - iw - dx) : pl + offX + colX[it.c] + dx;
      setS(k, 'left', (left + 0) + 'px'); setS(k, 'top', (pt + offY + rowY[it.r] + dy) + 'px');
      each(['position', 'left', 'top', 'width', 'height'], function (p) { keep(k, p); });
    });
  }
  // what this browser already does by itself is left to it (smart TVs from about 2018 on have grid and flex gap)
  var NATIVE_GRID = !!(window.CSS && CSS.supports && CSS.supports('display', 'grid')), NATIVE_FGAP = null;
  function fgap() {
    if (NATIVE_FGAP !== null) return NATIVE_FGAP;
    var d = document.createElement('div'); d.style.cssText = 'display:flex;flex-direction:column;row-gap:1px;position:absolute;visibility:hidden';
    d.appendChild(document.createElement('div')); d.appendChild(document.createElement('div')); document.body.appendChild(d);
    NATIVE_FGAP = d.scrollHeight === 1; document.body.removeChild(d); return NATIVE_FGAP;
  }
  function layoutPass() {
    if (NATIVE_GRID && fgap()) return;
    var gl = [], fl = [];
    function collect(list, test, out) {
      each(list || [], function (r) {
        if (!mq(r.m) || (test && !test(r.v))) return;
        each(qsa(r.s), function (el) { if (out.indexOf(el) < 0) out.push(el); });
      });
    }
    collect(D.props.display, function (v) { return /grid/.test(v); }, gl);
    each(qsa('[style*="grid"]'), function (el) { if (gl.indexOf(el) < 0) gl.push(el); });
    collect(D.props.gap, null, fl); collect(D.props['row-gap'], null, fl); collect(D.props['column-gap'], null, fl);
    each(qsa('[style*="gap"]'), function (el) { if (fl.indexOf(el) < 0) fl.push(el); });
    var all = [];
    if (!NATIVE_GRID) each(gl, function (el) { if (/grid/.test(val(el, 'display') || '')) all.push([el, 1]); });
    if (!fgap()) each(fl, function (el) { if (gl.indexOf(el) >= 0 && /grid/.test(val(el, 'display') || '')) return; all.push([el, 0]); });
    all.sort(function (a, b) { return a[0] === b[0] ? 0 : (a[0].compareDocumentPosition(b[0]) & 4 ? -1 : 1); });
    for (var pass = 0; pass < 2; pass++) each(all, function (x) { if (!x[0].offsetParent && cs(x[0]).position !== 'fixed') return; try { if (x[1]) grid(x[0]); else flexGap(x[0], gaps(x[0])); } catch (e) { if (window.console) console.log('oldcss', e && e.message); } });
  }

  // ---- height:N% inside a flex item ----------------------------------------------------------------------------
  // Chromium before ~50 does not resolve a percentage height against the height a flex container gave its item
  function pctPass() {
    var seen = [];
    each(D.props.height || [], function (r) {
      if (!mq(r.m) || !/%$/.test(r.v) || r.e) return;
      each(qsa(r.s), function (el) {
        if (seen.indexOf(el) >= 0) return; seen.push(el);
        var p = el.parentNode; if (!p || p.nodeType !== 1 || !p.parentNode || p.parentNode.nodeType !== 1) return;
        var w = best(PB.height, el); if (!w || w !== r && w.v !== r.v) return;
        var es = cs(el); if (es.position === 'absolute' || es.position === 'fixed') return;
        var gs = cs(p.parentNode); if (gs.display.indexOf('flex') < 0 && !p.__ocG) return;
        var t = parseFloat(w.v) * ch(p) / 100; if (!(t >= 0)) return;
        if (es.boxSizing !== 'border-box') t -= parseFloat(es.paddingTop) + parseFloat(es.paddingBottom) + parseFloat(es.borderTopWidth) + parseFloat(es.borderBottomWidth);
        if (el.offsetHeight === undefined || Math.abs(el.offsetHeight - t) > 1 || (el.__ocS && el.__ocS.height)) { setS(el, 'height', Math.max(0, t) + 'px'); keep(el, 'height'); }
      });
    });
  }

  // ---- run --------------------------------------------------------------------------------------------------------
  var mo = window.MutationObserver || window.WebKitMutationObserver, obs = null, busy = false;
  function run() {
    if (busy || !document.body) return; busy = true; RUN++; MQ = {}; pseudo = [];
    if (obs) obs.disconnect();
    try {
      hasPass(); dynPass(); aspectPass(); layoutPass(); pctPass(); tboxPass(); circlePass();
      // take back what no rule asks for any more
      touched = touched.filter(function (el) {
        if (!el.__ocS) return false;
        for (var p in el.__ocS) if (!(el.__ocK && el.__ocK[p] === RUN)) unsetS(el, p);
        if (!Object.keys(el.__ocS).length) { el.__ocS = null; if (!el.parentNode) return false; return false; }
        return true;
      });
      each(touched, function (el) { if (!el.__ocK) return; });
      var css = pseudo.join('\n');
      if (!styleEl) { styleEl = document.createElement('style'); document.head.appendChild(styleEl); }
      if (styleEl.textContent !== css) styleEl.textContent = css;
    } catch (e) { if (window.console) console.log('oldcss run', e && e.message); }
    if (obs) { obs.takeRecords && obs.takeRecords(); watch(); }
    busy = false;
  }
  function watch() { obs.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden', 'open'] }); }
  var t2 = 0;
  if (mo) {
    obs = new mo(function (recs) {
      // the game changed a style attribute: read it again (it may hold --variables)
      for (var i = 0; i < recs.length; i++) if (recs[i].type === 'attributes' && recs[i].attributeName === 'style') recs[i].target.__ocA = undefined;
      run();
      // once more a moment later (images, fonts and transitions that change sizes)
      clearTimeout(t2); t2 = setTimeout(run, 200);
    });
    watch();
  }
  // the game measures elements right after it renders (card moves): lay out first when changes are still waiting
  var gbr = P.getBoundingClientRect;
  if (gbr && obs) P.getBoundingClientRect = function () {
    if (!busy) { var recs = obs.takeRecords(); if (recs.length) { for (var i = 0; i < recs.length; i++) if (recs[i].type === 'attributes' && recs[i].attributeName === 'style') recs[i].target.__ocA = undefined; run(); } }
    return gbr.apply(this, arguments);
  };
  var t = 0; function later() { clearTimeout(t); t = setTimeout(run, 30); }
  window.addEventListener('resize', later);
  window.addEventListener('load', later);
  document.addEventListener('DOMContentLoaded', run);
  document.addEventListener('load', function (e) { if (e.target && e.target.tagName === 'IMG') later(); }, true);
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', later);
  window.__ocRun = run;
})();
