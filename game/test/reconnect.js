// Network drop test: every WebSocket is cut by the server; monitor and phones must reconnect by themselves and keep playing.
const { chromium } = require('playwright');
(async () => {
  const srv = require('../../server/index.js'); await srv.start(8098);
  const base = 'http://127.0.0.1:8098/12nights', b = await chromium.launch(), errs = [];
  const mon = await b.newPage(); mon.on('pageerror', e => errs.push('mon ' + e.message));
  await mon.goto(base + '/monitor.html'); await mon.waitForFunction(() => window.__ROOM);
  const code = new URL(mon.url()).searchParams.get('r');
  const ph = []; for (let i = 0; i < 2; i++) { const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); p.on('pageerror', e => errs.push('p' + i + ' ' + e.message)); await p.goto(base + '/phone.html?r=' + code); await p.waitForSelector('#nm', { timeout: 15000 }); await p.fill('#nm', 'P' + i); await p.locator('[data-house]').nth(i).click(); await p.click('[data-do=join]'); ph.push(p); }
  await mon.waitForTimeout(800);
  // cut every connection
  const n0 = await mon.evaluate(() => window.__ROOM.lobby.players.length);
  // terminate all sockets via the server's open handles
  for (const s of srv.__sockets()) s.terminate();
  await mon.waitForTimeout(6000);
  await ph[0].click('[data-do=start]');
  await mon.waitForFunction(() => window.__ROOM.G, null, { timeout: 15000 });
  await ph[1].waitForFunction(() => S && S.G && S.G.me === 1, null, { timeout: 15000 });
  console.log('players before cut', n0, 'game started after reconnect, phone 2 seated: ok', 'errors:', errs.length ? errs : 'none');
  await b.close(); process.exit(errs.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
