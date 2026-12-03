// The trip survives a reload (Android reloads a sleeping tab and everything was gone: operator, 2026-12-03),
// and the ship's status never keeps naming a time rate that is no longer in force (operator, 2026-12-02).
import { open, ready3d, closeCard, check, DESKTOP } from './lib.mjs';
const flyTo = async (page, name, drive = 'w:9') => {
  await page.evaluate(() => { document.getElementById('ship-panel').open = true; });
  const val = await page.$$eval('#sh-to option', (o, n) => o.find(x => x.textContent.startsWith(n)).value, name);
  await page.selectOption('#sh-drive', drive); await page.selectOption('#sh-to', val); await page.click('#sh-launch'); await page.waitForTimeout(300);
};
const status = page => page.textContent('#sh-status');
export default async ({ browser, base }) => {
  const out = [];
  const { ctx, page, errors } = await open(browser, `${base}/index.html`, DESKTOP);
  await ready3d(page); await closeCard(page);
  out.push(check('first visit: nothing to restore (control)', (await page.evaluate(() => window.boundarySkyTripRestore())) === 'nothing saved'));

  // ---- the rate sentence follows the rate ----
  await flyTo(page, 'Rigel Kentaurus', 'w:1');     // 4.4 years: the page picks "1 s = 1 month"
  const s0 = await status(page);
  out.push(check('at launch the status names the rate it chose', /Time rate set to "1 s = 1 month": the trip lasts .* to watch\./.test(s0), s0));
  await page.selectOption('#rate-select', { label: '1 s = 1 second (real time)' }); await page.waitForTimeout(200);
  const s1 = await status(page);
  out.push(check('change the rate: the status says the new rate, and the old claim is gone',
    /Time rate now "1 s = 1 second \(real time\)": the (rest of the )?trip lasts [\d.]+ h to watch\./.test(s1) && !/1 s = 1 month/.test(s1), s1));
  await page.click('#sh-sun'); await page.waitForTimeout(200);
  const reply = await status(page);
  await page.selectOption('#rate-select', { label: '1 s = 1 day' }); await page.waitForTimeout(200);
  out.push(check("a reply in the status (here 'look at the Sun') is not overwritten by a rate change", (await status(page)) === reply, `${reply} | ${await status(page)}`));

  // ---- remembered: fly, set a date, a rate, pause; reload ----
  await page.click('#sh-stop'); await page.waitForTimeout(200);
  await flyTo(page, 'Rigel Kentaurus');
  const before = await page.evaluate(() => { const x = window.boundarySkyShip(); return { t0: x.t0, days: x.days, to: x.to }; });
  await page.evaluate(d => window.boundarySkySetDate(d), new Date((before.t0 + before.days + 3 + 2451545 - 2440587.5) * 864e5).toISOString());
  await page.selectOption('#rate-select', { label: '1 s = 1 hour' });
  if (!(await page.evaluate(() => window.boundarySkyView().paused))) await page.click('#play-pause');
  await page.waitForTimeout(300);
  const want = await page.evaluate(() => window.boundarySkyDays ? window.boundarySkyDays() : null);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));   // not hidden: saved by the 2 s timer instead
  await page.waitForTimeout(2300);
  await page.reload(); await ready3d(page); await closeCard(page); await page.waitForTimeout(400);
  const after = await page.evaluate(() => ({ r: window.boundarySkyTripRestore(), ship: window.boundarySkyShip(), view: window.boundarySkyView(),
    rate: document.getElementById('rate-select').selectedOptions[0].textContent, days: window.boundarySkyDays && window.boundarySkyDays(),
    status: document.getElementById('sh-status').textContent, hosts: window.boundarySkyHosts().map(h => h.name) }));
  out.push(check('after a reload: the same trip, from the same launch date, followed, with its rate and pause',
    after.r === 'restored' && after.ship.flying && after.ship.to === before.to && Math.abs(after.ship.t0 - before.t0) < 1e-9 &&
    after.view.follow === 'ship' && after.view.paused && after.rate === '1 s = 1 hour', JSON.stringify({ r: after.r, to: after.ship.to, t0: after.ship.t0, f: after.view.follow, p: after.view.paused, rate: after.rate })));
  out.push(check('after a reload: the date is put back, so the ship has arrived and the star is a sun again, and the status says it was restored',
    (want === null || Math.abs(after.days - want) < 1e-6) && after.hosts.some(n => /Rigel Kentaurus/.test(n)) && /^Restored after the page reloaded/.test(after.status),
    JSON.stringify({ want, days: after.days, hosts: after.hosts, status: after.status.slice(0, 80) })));

  // ---- not restored: taken off, ?fresh, too old, unreadable ----
  await page.evaluate(() => { document.getElementById('ship-panel').open = true; });   // after a reload the ship section starts folded
  await page.click('#sh-stop'); await page.waitForTimeout(2300);
  await page.reload(); await ready3d(page); await closeCard(page); await page.waitForTimeout(300);
  out.push(check('ship taken off before the reload: nothing restored', (await page.evaluate(() => [window.boundarySkyTripRestore(), window.boundarySkyShip().flying])).join() === 'nothing saved,false'));
  await flyTo(page, 'Rigel Kentaurus'); await page.waitForTimeout(2300);
  await page.goto(`${base}/index.html?fresh`); await ready3d(page); await closeCard(page); await page.waitForTimeout(300);
  out.push(check("'?fresh' in the address: a clean start", (await page.evaluate(() => [window.boundarySkyTripRestore(), window.boundarySkyShip().flying])).join() === 'skipped: ?fresh,false'));
  // a page that saves on leaving would clear a planted entry, so the entries are planted from help.html
  const planted = { v: 1, savedAt: Date.now(), simDays: 9800, paused: false, rateIdx: 3,
    ship: { from: 'earth', to: 'mars', drive: 'e:1', mass: '500', t0: 9800, view: 'outside' } };
  for (const [what, value] of [['too old', JSON.stringify({ ...planted, savedAt: Date.now() - 25 * 3600e3 })], ['unreadable', '{not json'],
                               ['restored', JSON.stringify(planted)]]) {
    await page.goto(`${base}/help.html`);
    await page.evaluate(v => localStorage.setItem('boundary-sky.trip.v1', v), value);
    await page.goto(`${base}/index.html`); await ready3d(page); await closeCard(page); await page.waitForTimeout(300);
    const got = (await page.evaluate(() => [window.boundarySkyTripRestore(), window.boundarySkyShip().flying])).join();
    out.push(check(what === 'restored' ? 'control: the same planted entry, fresh and readable, IS restored' : `saved trip ${what}: not restored, and no page error`,
      got === (what === 'restored' ? 'restored,true' : `${what},false`), got));
  }
  out.push(check('0 page errors', errors.length === 0, errors.join(' | ')));
  await ctx.close();
  return out;
};
