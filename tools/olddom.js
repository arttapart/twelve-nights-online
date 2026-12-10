/* DOM polyfills for the old-browser copy (Chromium 38 / old WebKit). Plain ES5, not transpiled. */
(function () {
  var E = Element.prototype;
  if (!E.matches) E.matches = E.webkitMatchesSelector || E.msMatchesSelector || function (s) { var m = (this.ownerDocument || document).querySelectorAll(s), i = m.length; while (--i >= 0 && m[i] !== this); return i > -1; };
  if (!E.closest) E.closest = function (s) { for (var n = this; n && n.nodeType === 1; n = n.parentNode) if (n.matches(s)) return n; return null; };
  function mixin(proto) {
    if (!proto) return;
    function nodes(a) { var f = document.createDocumentFragment(); for (var i = 0; i < a.length; i++) f.appendChild(a[i] instanceof Node ? a[i] : document.createTextNode(String(a[i]))); return f; }
    if (!proto.append) proto.append = function () { this.appendChild(nodes(arguments)); };
    if (!proto.prepend) proto.prepend = function () { this.insertBefore(nodes(arguments), this.firstChild); };
    if (!proto.remove) proto.remove = function () { if (this.parentNode) this.parentNode.removeChild(this); };
    if (!proto.before) proto.before = function () { if (this.parentNode) this.parentNode.insertBefore(nodes(arguments), this); };
    if (!proto.after) proto.after = function () { if (this.parentNode) this.parentNode.insertBefore(nodes(arguments), this.nextSibling); };
    if (!proto.replaceWith) proto.replaceWith = function () { if (this.parentNode) this.parentNode.replaceChild(nodes(arguments), this); };
  }
  mixin(E); mixin(window.DocumentFragment && DocumentFragment.prototype); mixin(window.CharacterData && CharacterData.prototype);
  if (!E.toggleAttribute) E.toggleAttribute = function (n, f) { if (f === undefined) f = !this.hasAttribute(n); if (f) this.setAttribute(n, ''); else this.removeAttribute(n); return f; };
  if (!('isConnected' in Node.prototype)) Object.defineProperty(Node.prototype, 'isConnected', { get: function () { return (this.ownerDocument || document).documentElement.contains(this.nodeType === 1 ? this : this.parentNode); } });
  if (window.NodeList && !NodeList.prototype.forEach) NodeList.prototype.forEach = Array.prototype.forEach;
  if (window.HTMLCollection && !HTMLCollection.prototype.forEach) HTMLCollection.prototype.forEach = Array.prototype.forEach;
  if (!window.requestAnimationFrame) window.requestAnimationFrame = window.webkitRequestAnimationFrame || function (f) { return setTimeout(function () { f(Date.now()); }, 16); };
  if (!window.cancelAnimationFrame) window.cancelAnimationFrame = window.webkitCancelAnimationFrame || clearTimeout;
  if (!window.performance) window.performance = {}; if (!performance.now) performance.now = function () { return Date.now(); };
  try { new window.CustomEvent('x'); } catch (e) { window.CustomEvent = function (t, p) { p = p || {}; var ev = document.createEvent('CustomEvent'); ev.initCustomEvent(t, !!p.bubbles, !!p.cancelable, p.detail); return ev; }; window.CustomEvent.prototype = window.Event.prototype; }
  // media: play() returns a promise; currentTime before the metadata arrives is kept until it does
  var M = window.HTMLMediaElement && HTMLMediaElement.prototype;
  if (M) {
    var play = M.play;
    M.play = function () {
      var el = this, r;
      try { r = play.apply(el, arguments); } catch (e) { return Promise.reject(e); }
      if (r && r.then) return r;
      return new Promise(function (ok, no) {
        if (!el.paused && el.readyState > 2) return ok();
        function on() { off(); ok(); } function er() { off(); no(new Error('media play failed')); }
        function off() { el.removeEventListener('playing', on); el.removeEventListener('error', er); }
        el.addEventListener('playing', on); el.addEventListener('error', er);
      });
    };
    var d = Object.getOwnPropertyDescriptor(M, 'currentTime');
    if (d && d.set && d.configurable) Object.defineProperty(M, 'currentTime', { configurable: true, enumerable: d.enumerable, get: d.get, set: function (v) {
      var el = this; try { d.set.call(el, v); } catch (e) { el.addEventListener('loadedmetadata', function f() { el.removeEventListener('loadedmetadata', f); try { d.set.call(el, v); } catch (x) {} }); }
    } });
  }
  // the old Web Animations (Chromium 36-38) has no Animation.finished / .ready promises
  if (E.animate) { var an = E.animate; E.animate = function () { var a = an.apply(this, arguments); try { if (a && !('finished' in a)) { var res; a.finished = new Promise(function (ok) { res = ok; }); var of = a.onfinish; a.onfinish = function (e) { res(a); if (of) of.call(a, e); }; } } catch (e) {} return a; }; }
})();
