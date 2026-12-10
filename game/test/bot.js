// Random-play bot: plays whole games through the public act() interface and checks invariants.
const { D, Game, Dun, WB } = require('../shared/index.js');
const { botStep } = require('../shared/bot.js').makeBots(D, Game, Dun);
function check(G) {
  for (const p of G.players) {
    for (const r of ['coin', 'scroll', 'ess']) if (p.store[r] < 0 || p.store[r] > 4) throw new Error('store ' + r + ' ' + p.store[r]);
    if (p.torch < 0 || p.pick < 0 || p.torch + p.pick > 3) throw new Error('tokens');
    const n = p.deck.length + p.hand.length + p.discard.length + p.keep.length + (G.turn && G.turn.pid === p.id ? G.turn.played.length : 0) + (G.turn && G.turn.pick3 && G.turn.pid === p.id ? G.turn.pick3.length : 0);
    const us = new Set([...p.deck, ...p.hand, ...p.discard, ...p.keep].map(x => x.u)); if (us.size !== p.deck.length + p.hand.length + p.discard.length + p.keep.length) throw new Error('duplicate card uid');
  }
  if (G.turn && G.turn.pool.power < 0) throw new Error('neg power');
  for (const k of ['coin', 'scroll', 'ess', 'step', 'tele']) if (G.turn && G.turn.pool[k] < 0) throw new Error('neg ' + k);
  JSON.stringify(G);
}
function run(seed, n, bf) {
  let s = seed; const r = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  const G = Game.newGame({ seed, bf, players: Array.from({ length: n }, (_, i) => ({ name: 'P' + i })) });
  let steps = 0;
  while (G.phase !== 'end') { botStep(G, r); check(G); if (++steps > 60000) throw new Error('too many steps, night ' + G.night + ' phase ' + G.phase); }
  return G;
}
if (require.main === module) {
  const N = +process.argv[2] || 30; let fails = 0; const stat = { breach: 0, tiles: 0, fame: [] };
  for (let i = 0; i < N; i++) {
    const n = 2 + (i % 4);
    try { const G = run(1000 + i, n, i % 2 === 0); stat.tiles += G.dun.order.length; const L = G.log.map(x => x.t).join('\n'); stat.breach += G.players.reduce((s, p) => s + p.discard.concat(p.deck, p.hand).filter(x => x.c === 'W').length, 0); stat.chests = (stat.chests || 0) + G.players.reduce((s, p) => s + p.chests, 0); stat.hunt = (stat.hunt || 0) + G.players.reduce((s, p) => s + p.hunt, 0); stat.fame.push(Math.max(...G.final.rows.map(r => r.total))); }
    catch (e) { fails++; console.log('seed', 1000 + i, 'players', n, e.stack.split('\n').slice(0, 4).join(' | ')); }
  }
  console.log('wounds', (stat.breach / (N - fails)).toFixed(1), 'chests', ((stat.chests||0) / (N - fails)).toFixed(1), 'hunt', ((stat.hunt||0) / (N - fails)).toFixed(1));
  console.log('games', N, 'fails', fails, 'avg tiles', (stat.tiles / (N - fails)).toFixed(1), 'avg top score', (stat.fame.reduce((a, b) => a + b, 0) / stat.fame.length).toFixed(1));
}
module.exports = { run, botStep };
