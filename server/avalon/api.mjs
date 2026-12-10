// Avalon Quest online server on the game-table app (replaces the Supabase backend, Farshad 2026-12-10).
// The game files stay on GitHub Pages (https://arttapart.github.io/avalon-quest/); this module is only the game server:
//   POST /avalon/api      every player action (header x-uid = the phone's own random id); the engine runs here
//   GET  /avalon/events   server-sent events: each phone receives only its own redacted view
//   GET  /avalon/health   room / stream counts
// core.mjs + engine.gen.mjs are copied from the avalon-quest repo (supabase/functions/_shared, see sync note in README).
import fs from 'node:fs';
import { newRoom, join, leave, close, allLeft, act, tick, touch, prune, viewFor, GameError, expired } from './core.mjs';

const rooms = new Map(), streams = new Map();          // code -> room, uid -> Set(res)
const MAX_ROOMS = 2000, MAX_BODY = 64 * 1024, MAX_STREAMS_PER_UID = 4;
const STATE = process.env.AVALON_STATE || '';           // optional file to keep rooms across restarts
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, x-uid', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-max-age': '86400' };
const okUid = u => typeof u === 'string' && /^[\w-]{8,64}$/.test(u);

function send(res, uid, env) { try { res.write('data: ' + JSON.stringify(env) + '\n\n'); } catch (e) {} }
function push(room) { const now = Date.now(); for (const m of room.members) for (const res of streams.get(m.uid) || []) send(res, m.uid, viewFor(room, m.uid, now)); dirty(); }

function handle(uid, b) {
  const now = Date.now(); const code = String(b.code || '').replace(/\D/g, '').slice(0, 4);
  let room = code ? rooms.get(code) : null;
  if (room && expired(room, now)) { rooms.delete(room.code); room = null; }
  if (room) { touch(room, uid, now); if (prune(room, now).length) { if (!room.members.length) rooms.delete(room.code); push(room); } }
  switch (b.op) {
    case 'ping': if (!room) throw new GameError('notFound'); if (!room.members.some(m => m.uid === uid)) throw new GameError('notMember'); return { ok: true };
    case 'create': {
      if (rooms.size >= MAX_ROOMS) throw new GameError('busy');
      let c, k = 0; do c = String(1000 + Math.floor(Math.random() * 9000)); while (rooms.has(c) && ++k < 50);
      if (rooms.has(c)) throw new GameError('busy');
      room = newRoom(c, uid, b.name, now); rooms.set(c, room); break;
    }
    case 'peek': if (!room) throw new GameError('notFound'); if (room.members.some(m => m.uid === uid)) return { ok: true }; if (room.G.phase !== 'lobby') throw new GameError('started'); if (room.members.length >= 10) throw new GameError('full'); return { ok: true };
    case 'join': if (!room) throw new GameError('notFound'); join(room, uid, b.name, now); break;
    case 'leave': if (!room) throw new GameError('notFound'); leave(room, uid, now); if (allLeft(room)) rooms.delete(room.code); push(room); return { ok: true };
    case 'close': if (!room) throw new GameError('notFound'); close(room, uid, now); push(room); rooms.delete(room.code); dirty(); return { ok: true };
    case 'act': if (!room) throw new GameError('notFound'); act(room, uid, String(b.a || ''), b.d && typeof b.d === 'object' ? b.d : {}, now); break;
    case 'tick': case 'sync': if (!room) throw new GameError('notFound'); tick(room, now); break;
    default: throw new GameError('badOp');
  }
  if (!room.members.some(m => m.uid === uid)) throw new GameError('notMember');
  push(room); return { ok: true, view: viewFor(room, uid, now) };
}

const json = (res, o, st = 200) => { res.writeHead(st, { ...CORS, 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };

// returns true when the request was for Avalon
export function serve(req, res, u) {
  if (!(u === '/avalon' || u.startsWith('/avalon/'))) return false;
  if (req.method === 'OPTIONS') { res.writeHead(204, CORS); res.end(); return true; }
  if (u === '/avalon/' || u === '/avalon') { res.writeHead(302, { Location: 'https://arttapart.github.io/avalon-quest/' }); res.end(); return true; }
  if (u === '/avalon/health') { json(res, { rooms: rooms.size, streams: [...streams.values()].reduce((a, s) => a + s.size, 0) }); return true; }
  if (u === '/avalon/events' && req.method === 'GET') {
    const uid = new URL(req.url, 'http://x').searchParams.get('uid');
    if (!okUid(uid)) { json(res, { ok: false, err: 'auth' }, 400); return true; }
    res.writeHead(200, { ...CORS, 'content-type': 'text/event-stream', 'cache-control': 'no-cache, no-transform', connection: 'keep-alive', 'x-accel-buffering': 'no' });
    res.write('retry: 2000\n: hi\n\n');
    let set = streams.get(uid); if (!set) streams.set(uid, set = new Set());
    if (set.size >= MAX_STREAMS_PER_UID) { const old = set.values().next().value; set.delete(old); try { old.end(); } catch (e) {} }
    set.add(res);
    req.on('close', () => { set.delete(res); if (!set.size && streams.get(uid) === set) streams.delete(uid); });
    return true;
  }
  if (u === '/avalon/api' && req.method === 'POST') {
    const uid = req.headers['x-uid'];
    if (!okUid(uid)) { json(res, { ok: false, err: 'auth' }, 401); return true; }
    let body = '', big = false;
    req.on('data', c => { if (big) return; body += c; if (body.length > MAX_BODY) { big = true; json(res, { ok: false, err: 'badOp' }, 413); } });
    req.on('end', () => {
      if (big) return;
      let out; try { out = handle(uid, JSON.parse(body || '{}')); } catch (e) { out = { ok: false, err: e instanceof GameError ? e.code : (e instanceof SyntaxError ? 'badOp' : 'server') }; if (!(e instanceof GameError) && !(e instanceof SyntaxError)) console.error('avalon', e); }
      json(res, out);
    });
    return true;
  }
  json(res, { ok: false, err: 'badOp' }, 404); return true;
}

// keep-alive comments (proxies close quiet streams) + server-side timers (result reveal, hunt, final battle) + lobby drops
setInterval(() => { for (const set of streams.values()) for (const r of set) try { r.write(': k\n\n'); } catch (e) {} }, 20000).unref();
setInterval(() => {
  const now = Date.now();
  for (const r of [...rooms.values()]) {
    if (expired(r, now)) { rooms.delete(r.code); continue; }
    try {
      if (prune(r, now).length) { if (!r.members.length) rooms.delete(r.code); push(r); }
      if (r.deadline != null && now >= r.deadline && tick(r, now)) push(r);
    } catch (e) { console.error('avalon tick', r.code, e); }
  }
}, 500).unref();

// optional persistence (AVALON_STATE=/path/file.json on a writable disk): rooms survive a restart / new deploy
let dirtyT = null;
function dirty() { if (!STATE || dirtyT) return; dirtyT = setTimeout(save, 1000); }
function save() { dirtyT = null; try { fs.writeFileSync(STATE + '.tmp', JSON.stringify([...rooms.values()])); fs.renameSync(STATE + '.tmp', STATE); } catch (e) { console.error('avalon save', e.message); } }
if (STATE) {
  try { for (const r of JSON.parse(fs.readFileSync(STATE, 'utf8'))) rooms.set(r.code, r); console.log('avalon: restored', rooms.size, 'rooms'); } catch (e) {}
  process.on('SIGTERM', () => { save(); process.exit(0); });
}
export const stats = () => ({ rooms: rooms.size });
