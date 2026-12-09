/* Old-browser fallback for the Web Crypto calls net.js makes (ECDH P-256 + AES-GCM 256), used only by the old/ copy
   when the browser's own crypto.subtle cannot do ECDH (e.g. Chromium 38 on LG webOS 3). Pure JS: elliptic + asmcrypto.
   The derived AES key is the 32-byte ECDH x coordinate, exactly what WebCrypto's deriveKey gives, so it talks to
   modern phones that use the native API. */
(function () {
  var EC = require('elliptic').ec, ec = new EC('p256'), asm = window.asmCrypto;
  function u8(b) { return b instanceof Uint8Array ? b : new Uint8Array(b.buffer ? b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) : b); }
  function buf(a) { a = new Uint8Array(a); return a.buffer; }
  var tag = function (o, t) { o.__js = t; return o; };
  var subtle = {
    generateKey: function (alg) { return new Promise(function (ok) { var kp = ec.genKeyPair({ entropy: crypto.getRandomValues(new Uint8Array(32)) }); ok({ publicKey: tag({ p: kp.getPublic(false, 'array') }, 'pub'), privateKey: tag({ kp: kp }, 'priv') }); }); },
    exportKey: function (fmt, k) { return Promise.resolve(buf(k.p)); },
    importKey: function (fmt, data) { return Promise.resolve(tag({ p: Array.prototype.slice.call(u8(data)) }, 'pub')); },
    deriveKey: function (alg, priv) { return new Promise(function (ok) { var x = priv.kp.derive(ec.keyFromPublic(alg.public.p).getPublic()); ok(tag({ raw: new Uint8Array(x.toArray('be', 32)) }, 'aes')); }); },
    encrypt: function (alg, key, data) { return new Promise(function (ok) { ok(buf(asm.AES_GCM.encrypt(u8(data), key.raw, u8(alg.iv)))); }); },
    decrypt: function (alg, key, data) { return new Promise(function (ok) { ok(buf(asm.AES_GCM.decrypt(u8(data), key.raw, u8(alg.iv)))); }); }
  };
  function use() { window.TN_SUBTLE = subtle; try { Object.defineProperty(window.crypto, 'subtle', { value: subtle, configurable: true }); } catch (e) {} if (window.crypto.subtle !== subtle) window.crypto = { getRandomValues: crypto.getRandomValues.bind(crypto), subtle: subtle }; }
  // the old copy always uses this JS version (old native Web Crypto has no ECDH or only parts of it)
  use();
})();
