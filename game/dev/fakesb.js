/* Development stand-in for the small part of supabase-js Realtime that net.js uses (channels, broadcast, presence).
   Talks to dev/relay.js over one WebSocket. Used only when config.js sets DEV_RELAY (local tests). */
(function () {
  function createClient(url) {
    let ws, open = false; const q = [], chans = {};
    function connect() {
      ws = new WebSocket(url);
      ws.onopen = () => { open = true; q.splice(0).forEach(m => ws.send(m)); };
      ws.onmessage = e => { const m = JSON.parse(e.data); const ch = chans[m.topic]; if (!ch) return; ch._in(m); };
    }
    const raw = o => { const s = JSON.stringify(o); if (open) ws.send(s); else q.push(s); };
    connect();
    function channel(topic, opts) {
      const cfg = (opts && opts.config) || {}, pkey = (cfg.presence && cfg.presence.key) || Math.random().toString(36).slice(2);
      const hs = [], ch = { topic, state: {} };
      ch.on = (type, f, cb) => { hs.push({ type, event: f.event, cb }); return ch; };
      ch.subscribe = cb => { chans[topic] = ch; raw({ op: 'join', topic, pkey }); setTimeout(() => cb && cb('SUBSCRIBED'), 30); return ch; };
      ch.send = async m => { raw({ op: 'bcast', topic, event: m.event, payload: m.payload }); return 'ok'; };
      ch.track = async meta => { raw({ op: 'track', topic, meta }); return 'ok'; };
      ch.presenceState = () => ch.state;
      ch._in = m => {
        if (m.op === 'bcast') hs.filter(h => h.type === 'broadcast' && h.event === m.event).forEach(h => h.cb({ event: m.event, payload: m.payload }));
        if (m.op === 'pres') { ch.state = m.state; hs.filter(h => h.type === 'presence' && h.event === 'sync').forEach(h => h.cb()); }
        if (m.op === 'pleave') hs.filter(h => h.type === 'presence' && h.event === 'leave').forEach(h => h.cb({ key: m.key }));
      };
      return ch;
    }
    return { channel, removeChannel(ch) { raw({ op: 'leave', topic: ch.topic }); delete chans[ch.topic]; } };
  }
  window.FakeSB = { createClient };
})();
