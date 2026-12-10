// Platform-independent room logic: authoritative game state + per-player redacted views.
// Used by the Supabase Edge Function and by the local Node test server.
import { createEngine } from './engine.gen.mjs';
const E = createEngine();
const clone = o => JSON.parse(JSON.stringify(o));
const LOBBY_ACTS = new Set(['shuffle','seatUp','move','optTog','vi','rolesOk','tmOn','tmSnd','tm+','tm-','start','again']);
const RES_MS = n => Math.round((0.9 + n * 1.75 + 0.5 + 3.2) * 1000);
const ROOM_TTL = 8 * 3600 * 1000;
export const DROP_MS = 15000;                            // lobby: a phone silent this long is removed from the room

export class GameError extends Error { constructor(code) { super(code); this.code = code; } }

export function newRoom(code, uid, name, now = Date.now()) {
  E.fresh(); const G = E.G;
  G.lobby = [cleanName(name)]; G.n = 1; G.phase = 'lobby'; G.rolesOk = false; G.log = [];
  return { code, members: [{ uid, name: G.lobby[0], seen: now }], host: uid, G, ver: 1, pk: 'lobby', pkAt: now, deadline: null, touched: now };
}
export function cleanName(s) { s = String(s || '').replace(/[<>&"]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14); return s || 'بازیکن'; }
const seatOf = (room, uid) => room.members.findIndex(m => m.uid === uid);

export function join(room, uid, name, now = Date.now()) {
  const s0 = seatOf(room, uid); if (s0 >= 0) { room.members[s0].seen = now; return room; }   // already in: reconnect
  const G = room.G;
  if (G.phase !== 'lobby') throw new GameError('started');
  if (room.members.length >= 10) throw new GameError('full');
  let nm = cleanName(name), base = nm, k = 2;
  while (G.lobby.includes(nm)) nm = base + ' ' + String(k++).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
  room.members.push({ uid, name: nm, seen: now }); G.lobby.push(nm); G.n = G.lobby.length;
  G.rolesOk = false; G.roleSel = []; G.vi = 0; G.autoSel = false;
  G.log.unshift(`${nm} وارد اتاق شد.`);
  return bump(room, now);
}

export function leave(room, uid, now = Date.now()) {
  const s = seatOf(room, uid); if (s < 0) return room;
  const G = room.G;
  if (G.phase === 'end') { room.members[s].left = true; return bump(room, now); }   // exit after the game: seats stay, the room goes when everyone left
  if (G.phase !== 'lobby') throw new GameError('started');
  const [m] = room.members.splice(s, 1); G.lobby.splice(G.lobby.indexOf(m.name), 1); G.n = G.lobby.length;
  G.rolesOk = false; G.roleSel = []; G.vi = 0; G.autoSel = false;
  if (room.host === uid && room.members.length) room.host = room.members[0].uid;
  G.log.unshift(`${m.name} از اتاق خارج شد.`);
  return bump(room, now);
}

// host ends the game at any point: the room is closed for everyone (caller then publishes the closed view and deletes the room)
export function close(room, uid, now = Date.now()) {
  if (room.host !== uid) throw new GameError('hostOnly');
  room.closed = true; return bump(room, now);
}

// presence: every request from a member refreshes its heartbeat (stored only when it moved on by >3s)
export const allLeft = room => !room.members.length || room.members.every(m => m.left);
export function touch(room, uid, now = Date.now()) {
  const m = room.members.find(x => x.uid === uid); if (!m) return false;
  if (m.seen && now - m.seen < 3000) return false;
  m.seen = now; room.ver++; return true;
}
// lobby only: drop phones that went silent (closed the app, lost network). Returns the removed uids.
export function prune(room, now = Date.now()) {
  if (room.G.phase !== 'lobby') return [];
  const gone = room.members.filter(m => now - (m.seen || 0) > DROP_MS).map(m => m.uid);
  for (const uid of gone) leave(room, uid, now);
  return gone;
}

export function act(room, uid, a, d, now = Date.now()) {
  const seat = seatOf(room, uid); if (seat < 0) throw new GameError('notMember');
  tick(room, now);
  E.G = room.G;
  if (LOBBY_ACTS.has(a) && room.host !== uid) throw new GameError('hostOnly');
  if (a === 'start' && room.members.length < 4) throw new GameError('fewPlayers');
  const ok = E.gAct(a, seat, d || {});
  if (!ok) return room;                                   // invalid / stale action: ignore
  if (a === 'again') room.members.forEach(m => m.seen = now);   // back to lobby: everyone starts with a fresh heartbeat
  if (a === 'shuffle' || a === 'seatUp' || a === 'move') room.members = room.G.lobby.map(nm => room.members.find(m => m.name === nm));
  return bump(room, now);
}

// run timer-driven steps that are due (result reveal, revealer, hunt, final battle)
export function tick(room, now = Date.now()) {
  let guard = 0, changed = false;
  for (;;) {
    track(room, now);
    if (room.deadline == null || now < room.deadline || guard++ > 20) break;
    E.G = room.G; const ph = room.G.phase;
    if (ph === 'result') E.afterResult();
    else if (ph === 'revShow') E.revDone();
    else if (ph === 'huntDecide') E.hdResolve();
    else if (ph === 'huntShow') E.hsNext();
    else if (ph === 'huntRes') E.huntEnd();
    else if (ph === 'lcShow') E.lcEnd();
    changed = true; room.pkAt = room.deadline; room.pk = null;
  }
  if (changed) { room.ver++; room.touched = now; }
  return changed;
}

function phaseKey(G) { return [G.phase, G.qi, G.lcs && G.lcs.k, G.results && G.results.length].join(':'); }
function track(room, now) {
  const G = room.G, k = phaseKey(G);
  if (room.pk !== k) { room.pk = k; room.pkAt = room.pkAt && room.pk === null ? room.pkAt : now; }
  const at = room.pkAt, ph = G.phase;
  let dl = null;
  if (ph === 'result') dl = at + RES_MS((G.results.at(-1) || { cards: [] }).cards.length);
  else if (ph === 'revShow') dl = at + 8800;
  else if (ph === 'huntDecide') dl = G.hd.end;
  else if (ph === 'huntShow') dl = at + (G.hd.hunt ? 4200 : 3200);
  else if (ph === 'huntRes') dl = at + 14800;
  else if (ph === 'lcShow' && G.lcs.steps[G.lcs.k].fin) dl = at + 4200;
  room.deadline = dl;
}
function bump(room, now) { room.ver++; room.touched = now; track(room, now); return room; }
export const expired = (room, now = Date.now()) => now - room.touched > ROOM_TTL;

// what one player may see
export function viewFor(room, uid, now = Date.now()) {
  const seat = seatOf(room, uid); const G = room.G;
  const env = { code: room.code, you: seat, host: seatOf(room, room.host), ver: room.ver, now, deadline: room.deadline };
  if (room.closed) return { ...env, closed: true, G: null };
  if (seat < 0) return { ...env, G: null };
  const g = clone(G); g.view = seat;
  if (G.players && G.players.length && G.phase !== 'lobby') {
    E.G = G;
    const me = G.players[seat];
    g._know = E.knowledge(seat); g._sideOK = E.qbSideOK(seat);
    const all = ['huntRes', 'lcShow', 'end'].includes(G.phase);
    const vis = new Set([seat]);
    G.players.forEach(p => {
      if (all) vis.add(p.id);
      if (p.role === 'revealer' && G.revealed) vis.add(p.id);
      if (p.role === 'hunter' && G.hd && G.hd.hunt && ['huntShow', 'hunt', 'huntRes'].includes(G.phase)) vis.add(p.id);
      if (me.role === 'arthur' && p.role === 'morgana') vis.add(p.id);
    });
    g.players.forEach(p => { if (!vis.has(p.id)) { p.role = 'hidden'; p.img = null; } });
    if (g.plays) for (const k in g.plays) if (+k !== seat) g.plays[k] = 'x';
    if (g.guess && G.phase !== 'end') g.guess = { [seat]: (G.guess || {})[seat] || {} };
    if (g.hd && G.phase === 'huntDecide' && me.role !== 'hunter') g.hd.hunt = false;
    if (g.hunt && G.phase === 'hunt' && me.role !== 'hunter') g.hunt.picks = [];
    if (g.lc && G.phase === 'lc') for (const k in g.lc.picks) if (+k !== seat) g.lc.picks[k] = [];
    if (g.lv && G.phase === 'lvote') for (const k in g.lv) if (+k !== seat) g.lv[k] = -1;
    if (!all) {
      if (g.amuCard != null && seat !== G.amuHolder && seat !== G.amuTarget) g.amuCard = null;
      if (g.checks) g.checks = g.checks.map(c => (c.by === seat || c.t === seat) ? c : { ...c, c: null });
      g.setAside = null; g.lcs = g.lcs || null;
    }
  }
  return { ...env, G: g };
}
export const membersOf = room => room.members.map(m => m.uid);
