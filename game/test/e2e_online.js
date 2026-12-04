// Online end-to-end test: dev relay (stand-in for Supabase Realtime) + the built site. The monitor page hosts the game;
// N phones (and one remote viewer screen) join through the real join screens and the encrypted channels.
// The random bot then plays a whole game inside the monitor page; every state reaches the phones over the relay.
// Build first: DEV_RELAY=ws://127.0.0.1:8099/relay node ../tools/build_site.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const OUT = process.env.OUT || '/tmp/e2e_online', N = +(process.env.N || 3), SEED = +(process.env.SEED || 7), PORT = 8099;
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await require('../dev/relay.js').start(PORT, path.resolve(__dirname, '../../dist/site'));
  const base = 'http://127.0.0.1:' + PORT, b = await chromium.launch(), errs = [];
  const watch = (p, n) => { p.on('pageerror', e => errs.push(n + ': ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(n + ' console: ' + m.text()); }); };
  const mon = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage(); watch(mon, 'mon');
  await mon.goto(base + '/monitor.html'); await mon.waitForFunction(() => window.__ROOM);
  const code = new URL(mon.url()).searchParams.get('r'); console.log('room code', code);
  await mon.waitForTimeout(500); await mon.screenshot({ path: OUT + '/m_lobby.png' });
  const view = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); watch(view, 'viewer');
  await view.goto(base + '/monitor.html?r=' + code);
  const phones = [];
  for (let i = 0; i < N; i++) {
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })).newPage(); watch(p, 'p' + i);
    if (i === 0) { await p.goto(base + '/phone.html'); await p.fill('#rcode', code); await p.click('#rgo'); }   // typed code
    else await p.goto(base + '/phone.html?r=' + code);                                                        // QR link
    await p.waitForSelector('#nm', { timeout: 15000 });
    phones.push(p);
  }
  for (let i = 0; i < N; i++) { await phones[i].screenshot({ path: OUT + '/p_join' + i + '.png' }); await phones[i].fill('#nm', 'بازیکن' + (i + 1)); await phones[i].locator('[data-house]').nth(i).click(); await phones[i].click('[data-do=join]'); await phones[i].waitForTimeout(400); }
  await mon.waitForTimeout(800); await mon.screenshot({ path: OUT + '/m_lobby_full.png' }); await phones[0].screenshot({ path: OUT + '/p_lobby.png' });
  await phones[0].click('[data-do=start]');
  await mon.waitForFunction(() => window.__ROOM.G, null, { timeout: 15000 });
  // the bot runs inside the monitor page (where the game lives)
  const botSrc = fs.readFileSync(path.join(__dirname, 'bot.js'), 'utf8').replace(/^const \{ D, Game, Dun, WB \} = require\([^)]*\);/m, 'const D = DATA;').replace(/if \(require\.main === module\)[\s\S]*$/, '').replace(/module\.exports[^\n]*/g, '');
  await mon.addScriptTag({ content: botSrc + `\nwindow.__bot = botStep;` });
  await mon.evaluate(seed => { let s = seed; window.__r = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; }, SEED);
  const shot = {};
  let steps = 0, info;
  const t0 = Date.now();
  while (steps < 40000) {
    info = await mon.evaluate(() => { const R = window.__ROOM, G = R.G; let n = 0; for (; n < 3 && G.phase !== 'end'; n++) { window.__bot(G, window.__r); if (G.fight || G.battle || G.dun.place || G.dun.portal) break; } R.save(); R.broadcast();
      const k = G.phase === 'start' ? 'start' : G.battle ? 'battle_' + G.battle.phase : G.fight ? 'fight' : G.dun.place ? 'place' : G.dun.portal ? 'portal' : G.phase === 'night' ? 'night' : G.prompts.length ? 'prompt_' + G.prompts[0].k : G.turn && G.turn.played.length > 3 ? 'turn' : null;
      return { n, phase: G.phase, night: G.night, k, pid: G.turn ? G.turn.pid : (G.prompts[0] ? G.prompts[0].to : 0) }; });
    steps += info.n;
    if (info.k && !shot[info.k] && info.pid < N) { shot[info.k] = 1; await mon.waitForTimeout(450); await mon.screenshot({ path: `${OUT}/m_${info.k}.png` }); await phones[info.pid].screenshot({ path: `${OUT}/p_${info.k}.png` }); }
    else await mon.waitForTimeout(10);
    if (info.phase === 'end' || errs.length) break;
  }
  await mon.waitForTimeout(1500);
  await mon.screenshot({ path: OUT + '/m_end.png' }); await view.screenshot({ path: OUT + '/viewer_end.png' }); await phones[0].screenshot({ path: OUT + '/p_end.png' });
  // every phone must show the final screen (state arrived over the relay)
  const ends = await Promise.all(phones.map(p => p.evaluate(() => typeof S !== 'undefined' && S && S.G && S.G.phase)));
  const vend = await view.evaluate(() => typeof S !== 'undefined' && S && S.G && S.G.phase);
  console.log('steps', steps, 'phase', info.phase, 'night', info.night, 'secs', ((Date.now() - t0) / 1000).toFixed(0), 'phones', ends.join(','), 'viewer', vend);
  console.log('shots', Object.keys(shot).join(' '));
  // reconnect: reload a phone mid-lobby state and check it gets its seat back
  await phones[1].reload(); await phones[1].waitForTimeout(4000);
  const back = await phones[1].evaluate(() => S && S.G && S.G.me);
  console.log('phone 2 after reload: seat', back);
  if (back !== 1) errs.push('phone reconnect failed');
  if (ends.some(e => e !== 'end') || vend !== 'end') errs.push('not all screens reached the end');
  console.log('errors:', errs.length ? errs.slice(0, 10).join('\n') : 'none');
  await b.close(); process.exit(errs.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
