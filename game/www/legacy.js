// Old browsers (smart TVs): small polyfills + show script errors on screen instead of a blank page.
(function(){
  if (typeof globalThis === 'undefined') window.globalThis = window;
  if (!Object.fromEntries) Object.fromEntries = function(it){ var o = {}; Array.from(it).forEach(function(p){ o[p[0]] = p[1]; }); return o; };
  if (!Array.prototype.flat) Array.prototype.flat = function(d){ d = d === undefined ? 1 : d; return d < 1 ? this.slice() : this.reduce(function(a, v){ return a.concat(Array.isArray(v) ? v.flat(d - 1) : v); }, []); };
  // tiny fetch for the one file the game fetches (sprite.svg.html)
  if (!window.fetch) window.fetch = function(u){ return new Promise(function(ok, no){ var x = new XMLHttpRequest(); x.open('GET', u); x.onload = function(){ var t = x.responseText; ok({ ok: x.status >= 200 && x.status < 300, status: x.status, text: function(){ return Promise.resolve(t); }, json: function(){ return Promise.resolve(JSON.parse(t)); } }); }; x.onerror = function(){ no(new TypeError('fetch failed')); }; x.send(); }); };
  if (!String.prototype.replaceAll) String.prototype.replaceAll = function(a, b){ return this.split(a).join(b); };
  function show(msg){
    var d = document.getElementById('tn-err');
    if (!d) { d = document.createElement('pre'); d.id = 'tn-err'; d.style.cssText = 'position:fixed;left:8px;right:8px;bottom:8px;z-index:99999;margin:0;padding:10px;background:#300;color:#fdd;font:14px monospace;white-space:pre-wrap;direction:ltr;text-align:left;max-height:40vh;overflow:auto'; (document.body || document.documentElement).appendChild(d); }
    d.textContent += msg + '\n';
  }
  window.addEventListener('error', function(e){ show('Error: ' + e.message + ' (' + (e.filename || '').split('/').pop() + ':' + e.lineno + ')'); });
  window.addEventListener('unhandledrejection', function(e){ show('Error: ' + (e.reason && (e.reason.message || e.reason))); });
  if (!(window.crypto && crypto.subtle)) setTimeout(function(){ show('This browser has no Web Crypto (crypto.subtle). UA: ' + navigator.userAgent); }, 0);
})();
