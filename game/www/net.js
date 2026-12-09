/* 12 Nights online: network layer.
   The shared screen (monitor) is the host: it runs the whole game (shared/room.js + engine) in the browser.
   Phones talk to it through Supabase Realtime broadcast channels (free plan), so no game server is needed.

   Channels (room code = 6 digits):
     tn-<code>          presence: the host tracks {role:'host', pub}, each phone tracks {role:'phone'} under its own key
                        broadcast 'hi': a phone's handshake {cid, pub, iv, ct}
     tn-<code>-<cid>    one channel per phone connection: 'm' = phone -> host, 's' = host -> phone
   Every message after the handshake is end-to-end encrypted (ECDH P-256 + AES-GCM), so a phone's hand and token
   never travel in readable form, even though broadcast channels are public.
   Dice are never rolled here: a roll is a phone action like any other and the host's engine draws it with crypto. */
'use strict';
const NET = (() => {
  const C = window.TN_CONFIG || {};
  const enc = new TextEncoder(), dec = new TextDecoder();
  const b64 = buf => { const a = new Uint8Array(buf); let s = ''; for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s); };
  const unb64 = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
  const rid = n => { const a = crypto.getRandomValues(new Uint8Array(n)); return [...a].map(x => x.toString(16).padStart(2, '0')).join(''); };
  const EC = { name: 'ECDH', namedCurve: 'P-256' };
  // old browsers (smart TVs) get a pure-JS Web Crypto from the old copy's polyfill (window.TN_SUBTLE)
  const SUB = () => window.TN_SUBTLE || crypto.subtle;
  async function keyPair() { const k = await SUB().generateKey(EC, false, ['deriveKey']); return { k, pub: b64(await SUB().exportKey('raw', k.publicKey)) }; }
  async function shared(priv, pubB64) {
    const pub = await SUB().importKey('raw', unb64(pubB64), EC, false, []);
    return SUB().deriveKey({ name: 'ECDH', public: pub }, priv, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function seal(key, obj) { const iv = crypto.getRandomValues(new Uint8Array(12)); const ct = await SUB().encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj))); return { iv: b64(iv), ct: b64(ct) }; }
  async function open(key, p) { const pt = await SUB().decrypt({ name: 'AES-GCM', iv: unb64(p.iv) }, key, unb64(p.ct)); return JSON.parse(dec.decode(new Uint8Array(pt))); }

  let client = null;
  function sb() {
    if (client) return client;
    if (C.RELAY) client = window.RelayClient.createClient(C.RELAY);
    else if (C.SUPABASE_URL && window.supabase) client = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_KEY, { realtime: { params: { eventsPerSecond: 40 } } });
    else throw new Error('no-config');
    return client;
  }
  const ready = () => !!(C.RELAY || C.SUPABASE_URL);
  const qs = k => new URLSearchParams(location.search).get(k);
  const newCode = () => String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
  // links always point at the normal pages (an old browser that opens one is sent to the old copy by the page itself)
  const phoneUrl = code => new URL('phone.html?r=' + code, location.href).href.replace('/old/phone.html', '/phone.html');

  // ---------- host (the monitor page) ----------
  // makeRoom(env) -> Room; onLocal(msg) receives the monitor's own view
  async function host(code, makeRoom, onLocal, onUp) {
    const S = sb(), kp = await keyPair();
    const room = makeRoom();
    const conns = {};   // cid -> {key, ch, c, q, t}
    // the monitor's own client: a direct link to the room, no network
    const me = { send: m => setTimeout(() => onLocal(m), 0) };
    room.join(me); room.message(me, { t: 'hello', role: 'monitor', token: 'monitor' });
    // state messages are coalesced per phone: only the newest view is sent, at most every 120 ms (free plan: 100 msg/s)
    function sendTo(cid, m) {
      const k = conns[cid]; if (!k || !k.live) return;
      k.q = m; if (k.t) return;
      k.t = setTimeout(async () => { k.t = null; const msg = k.q; k.q = null; if (!msg || !conns[cid]) return; try { await k.ch.send({ type: 'broadcast', event: 's', payload: await seal(k.key, msg) }); } catch (e) { console.warn('send', e); } }, 120);
    }
    function drop(cid) { const k = conns[cid]; if (!k) return; delete conns[cid]; try { room.leave(k.c); } catch (e) {} try { S.removeChannel(k.ch); } catch (e) {} }
    const main = S.channel('tn-' + code, { config: { presence: { key: 'host' }, broadcast: { self: false } } });
    main.on('broadcast', { event: 'hi' }, async ({ payload: p }) => {
      try {
        if (!p || !/^[0-9a-f]{32}$/.test(p.cid) || conns[p.cid]) return;
        const key = await shared(kp.k.privateKey, p.pub), hello = await open(key, p);
        if (hello.t !== 'hello' || (hello.role !== 'phone' && hello.role !== 'monitor') || typeof hello.token !== 'string') return;
        if (hello.role === 'monitor') hello.token = 'viewer-' + p.cid;   // a second shared screen (players in another place)
        const k = conns[p.cid] = { key, live: false, q: null, t: null, pk: String(p.pk || '') };
        k.c = { send: m => sendTo(p.cid, m) };
        k.ch = S.channel('tn-' + code + '-' + p.cid, { config: { broadcast: { self: false } } });
        k.ch.on('broadcast', { event: 'm' }, async ({ payload }) => { try { const m = await open(key, payload); if (m.t === 'bye') return drop(p.cid); if (m.t === 'ping') return; room.message(k.c, m); } catch (e) { console.warn('bad msg', e); } });
        k.ch.subscribe(st => { if (st === 'SUBSCRIBED' && conns[p.cid] && !k.live) { k.live = true; room.join(k.c); room.message(k.c, hello); } });
      } catch (e) { console.warn('handshake failed', e && (e.stack || e.message) || e); }
    });
    // a phone that closes or loses its connection leaves the presence list (after Supabase's timeout)
    main.on('presence', { event: 'leave' }, ({ key }) => { for (const cid in conns) if (conns[cid].pk === key) drop(cid); });
    main.subscribe(async st => {
      if (st === 'SUBSCRIBED') { await main.track({ role: 'host', pub: kp.pub, v: 1 }); onUp(true); }
      // the host's own connection dropped: forget every phone link; each phone makes a new one when it is back
      else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED') { onUp(false); for (const cid in conns) drop(cid); }
    });
    return { room, code };
  }

  // ---------- phone ----------
  function phone(code, token, onState, role) {
    role = role || 'phone';
    const S = sb();
    let hostPub = null, key = null, cid = null, ch = null, live = false, kp = null, outbox = [];
    const api = { token, up: false, send: m => { if (live) push(m); else outbox.push(m); } };
    async function push(m) { try { await ch.send({ type: 'broadcast', event: 'm', payload: await seal(key, m) }); } catch (e) { console.warn('send', e); } }
    function setUp(v) { if (api.up === v) return; api.up = v; onState(null, v); }
    async function handshake(pub) {
      if (ch) { try { S.removeChannel(ch); } catch (e) {} ch = null; }
      live = false; setUp(false); hostPub = pub;
      kp = kp || await keyPair(); key = await shared(kp.k.privateKey, pub); cid = rid(16);
      const myCid = cid;
      ch = S.channel('tn-' + code + '-' + cid, { config: { broadcast: { self: false } } });
      ch.on('broadcast', { event: 's' }, async ({ payload }) => {
        if (myCid !== cid) return;
        try { const m = await open(key, payload); if (!live) { live = true; setUp(true); const q = outbox; outbox = []; q.forEach(push); } onState(m); } catch (e) { console.warn('bad state', e); }
      });
      ch.subscribe(async st => {
        if (st !== 'SUBSCRIBED' || myCid !== cid) return;
        await main.track({ role, at: Date.now() });
        const h = await seal(key, { t: 'hello', role, token });
        main.send({ type: 'broadcast', event: 'hi', payload: Object.assign({ cid: myCid, pk, pub: kp.pub }, h) });
        // no answer within 8 s (host busy or message lost): try again with a new connection id
        setTimeout(() => { if (myCid === cid && !live && hostPub) handshake(hostPub); }, 8000);
      });
    }
    // the phone's presence key is sent in the handshake, so the host knows which connection left
    const pk = rid(16);
    const main = S.channel('tn-' + code, { config: { presence: { key: pk }, broadcast: { self: false } } });
    main.on('presence', { event: 'sync' }, () => {
      const st = main.presenceState(), h = st.host && st.host[0];
      if (!h) { if (hostPub) { hostPub = null; live = false; setUp(false); } return; }
      if (h.pub !== hostPub) handshake(h.pub);
    });
    let lost = false;
    main.subscribe(st => {
      if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED') { lost = true; live = false; setUp(false); }
      // back online: build a fresh encrypted link to the host (the old one may be gone on the host's side)
      else if (st === 'SUBSCRIBED' && lost) { lost = false; if (hostPub) handshake(hostPub); }
    });
    addEventListener('pagehide', () => { if (live) push({ t: 'bye' }); });
    setInterval(() => { if (live) push({ t: 'ping' }); }, 20000);
    return api;
  }
  return { ready, host, phone, newCode, phoneUrl, qs, rid };
})();
