/* Realtime client for the game-table relay (server/relay.js): channels with broadcast and presence, the small part of
   the supabase-js Realtime API that net.js uses. One WebSocket per page; it reconnects by itself and rejoins every
   channel and presence entry, so a phone that loses the internet for a moment carries on. */
(function () {
  function createClient(url) {
    const wsUrl = /^wss?:/.test(url) ? url : new URL(url, location.href).href.replace(/^http/, 'ws');
    let ws = null, open = false, tries = 0; const chans = {};
    function send(o) { if (open && ws.readyState === 1) ws.send(JSON.stringify(o)); }
    function connect() {
      ws = new WebSocket(wsUrl);
      ws.onopen = () => { open = true; tries = 0; for (const t in chans) { const c = chans[t]; send({ op: 'join', topic: t, pkey: c.pkey }); if (c.meta) send({ op: 'track', topic: t, meta: c.meta }); c._status('SUBSCRIBED'); } };
      ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (er) { return; } const ch = chans[m.topic]; if (ch) ch._in(m); };
      ws.onclose = () => { const was = open; open = false; if (was) for (const t in chans) chans[t]._status('CHANNEL_ERROR'); setTimeout(connect, Math.min(5000, 400 * ++tries)); };
      ws.onerror = () => { try { ws.close(); } catch (e) {} };
    }
    connect();
    function channel(topic, opts) {
      const cfg = (opts && opts.config) || {};
      const hs = [], ch = { topic, state: {}, pkey: (cfg.presence && cfg.presence.key) || Math.random().toString(36).slice(2), meta: null, cb: null, subscribed: false };
      ch.on = (type, f, cb) => { hs.push({ type, event: f.event, cb }); return ch; };
      ch._status = s => { if (s === 'SUBSCRIBED') { if (ch.subscribed) return; ch.subscribed = true; } else ch.subscribed = false; if (ch.cb) setTimeout(() => ch.cb(s), 0); };
      ch.subscribe = cb => { ch.cb = cb; chans[topic] = ch; if (open) { send({ op: 'join', topic, pkey: ch.pkey }); ch._status('SUBSCRIBED'); } return ch; };
      ch.send = async m => { send({ op: 'bcast', topic, event: m.event, payload: m.payload }); return open ? 'ok' : 'error'; };
      ch.track = async meta => { ch.meta = meta; send({ op: 'track', topic, meta }); return 'ok'; };
      ch.presenceState = () => ch.state;
      ch._in = m => {
        if (m.op === 'bcast') hs.filter(h => h.type === 'broadcast' && h.event === m.event).forEach(h => h.cb({ event: m.event, payload: m.payload }));
        else if (m.op === 'pres') { ch.state = m.state; hs.filter(h => h.type === 'presence' && h.event === 'sync').forEach(h => h.cb()); }
        else if (m.op === 'pleave') hs.filter(h => h.type === 'presence' && h.event === 'leave').forEach(h => h.cb({ key: m.key }));
      };
      return ch;
    }
    return { channel, removeChannel(ch) { send({ op: 'leave', topic: ch.topic }); delete chans[ch.topic]; } };
  }
  window.RelayClient = { createClient };
})();
