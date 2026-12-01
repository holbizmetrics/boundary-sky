// The ship: physics (ship.js imported directly) and the panel in the sky (Earth -> Mars at 1 g,
// a warp trip, refusals, take off). The arrival check reads the ship a hair BEFORE arrival, when it
// is still flying its own line: after arrival it rides with the target and would pass by construction.
import { open, ready3d, closeCard, check, DESKTOP, ROOT } from './lib.mjs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
export default async ({ browser, base }) => {
  const out = [];
  // from the SERVED site, not the repo, so a planted bug in ship.js reaches these checks too (2026-12-01)
  const shipSrc = await (await fetch(`${base}/ship.js`)).text();
  const { EpsteinDrive, WarpDrive } = await import('data:text/javascript;base64,' + Buffer.from(shipSrc).toString('base64'));
  const throws = f => { try { f(); return false; } catch (e) { return e instanceof RangeError && e.message.length > 10; } };
  out.push(check('drives refuse impossible input with a reason (0 g, 31 g, negative mass, warp 0.5, warp 10)',
    [() => new EpsteinDrive({ accelG: 0, massT: 500 }), () => new EpsteinDrive({ accelG: 31, massT: 500 }),
     () => new EpsteinDrive({ accelG: 1, massT: -3 }), () => new WarpDrive({ factor: 0.5 }), () => new WarpDrive({ factor: 10 })].every(throws)));
  const e = new EpsteinDrive({ accelG: 1, massT: 500 }), d = 2.2e8, T = e.plan(d).days;
  out.push(check('flip-and-burn: halfway in distance at halfway in time, at rest at both ends',
    Math.abs(e.distanceAt(d, T / 2) / d - 0.5) < 1e-9 && e.distanceAt(d, T) === d && e.distanceAt(d, 0) === 0));
  out.push(check('a drive is frozen: its numbers cannot change after it is made', Object.isFrozen(e) && Object.isFrozen(new WarpDrive({ factor: 2 }))));

  const { ctx, page, errors } = await open(browser, `${base}/index.html`, DESKTOP);
  await ready3d(page); await closeCard(page);
  await page.evaluate(() => { document.getElementById('ship-panel').open = true; });
  await page.click('#sh-launch'); await page.waitForTimeout(400);
  let s = await page.evaluate(() => ({ ...window.boundarySkyShip(), follow: window.boundarySkyView().follow, rate: document.getElementById('rate-select').selectedOptions[0].textContent }));
  out.push(check('launch Earth -> Mars, 1 g: ship drawn, camera follows it', s.flying && s.shown && s.follow === 'ship', JSON.stringify(s).slice(0, 200)));
  out.push(check('status is derived and gives time, fuel, power and the heat limit', ['derived', 'days to Mars', 'propellant', 'TW', 'millionths', 'fan figure'].every(x => s.status.includes(x)), s.status));
  out.push(check('time rate slowed so the trip can be watched', s.rate !== '1 s = 1 day' && /trip lasts/.test(s.status), s.rate));
  const a = await page.evaluate(() => { const x = window.boundarySkyShip(); const r = window.boundarySkyShipAt(x.t0 + x.days * (1 - 1e-9));
    return Math.hypot(r.pos.x - r.target.x, r.pos.y - r.target.y, r.pos.z - r.target.z); });
  out.push(check('it flies onto Mars: a hair before arrival it is within 50 km of where Mars is then', a < 50, `${Math.round(a)} km`));
  await page.selectOption('#rate-select', '1'); await page.waitForTimeout(5000);
  const lbl = await page.evaluate(() => [...document.querySelectorAll('#labels .lbl.ship')].filter(x => x.style.display !== 'none').map(x => x.textContent).join());
  out.push(check('after arrival the label says so', /arrived at Mars/.test(lbl), lbl));

  await page.selectOption('#sh-to', 'neptune'); await page.selectOption('#sh-drive', 'w:2');
  out.push(check('warp: no ship-mass field (warp has no fuel model)', await page.evaluate(() => document.getElementById('sh-mass-row').style.display === 'none')));
  await page.click('#sh-launch'); await page.waitForTimeout(300);
  s = await page.evaluate(() => window.boundarySkyShip());
  out.push(check('warp 2 to Neptune: conjectured, speed and time only, no energy or fuel number',
    s.kind === 'warp' && s.status.includes('conjectured') && s.status.includes('10.08') && !/TW|propellant|millionths/.test(s.status) && s.days * 1440 > 15 && s.days * 1440 < 40, s.status));

  await page.click('#sh-stop'); await page.waitForTimeout(300);
  s = await page.evaluate(() => ({ ...window.boundarySkyShip(), follow: window.boundarySkyView().follow, opt: !!document.querySelector('#focus-select option[value="craft:ship"]') }));
  out.push(check('take off: ship gone, camera released, "the ship" no longer offered', !s.shown && !s.flying && s.follow === null && !s.opt, JSON.stringify(s).slice(0, 160)));
  const refuse = async (setup, want) => { await setup(); await page.click('#sh-launch'); await page.waitForTimeout(100);
    const t = await page.textContent('#sh-status'), f = await page.evaluate(() => window.boundarySkyShip().flying); return !f && t.includes(want) ? '' : `${f} ${t}`; };
  const r1 = await refuse(async () => { await page.selectOption('#sh-from', 'mars'); await page.selectOption('#sh-to', 'mars'); }, 'same');
  const r2 = await refuse(async () => { await page.selectOption('#sh-from', 'station'); await page.selectOption('#sh-to', 'mars'); }, 'Deploy the station first');
  const r3 = await refuse(async () => { await page.selectOption('#sh-from', 'earth'); await page.selectOption('#sh-drive', 'e:1'); await page.fill('#sh-mass', '-3'); }, 'mass');
  out.push(check('refused, with the reason: same start and end; station not deployed; negative mass', !r1 && !r2 && !r3, [r1, r2, r3].join(' | ')));
  // to the stars: Proxima at 1 g (relativistic; the fuel is impossible and the page says so)
  await page.selectOption('#sh-from', 'earth'); await page.fill('#sh-mass', '500'); await page.selectOption('#sh-drive', 'e:1');
  await page.selectOption('#sh-to', 'star:proxima'); await page.click('#sh-launch'); await page.waitForTimeout(400);
  s = await page.evaluate(() => window.boundarySkyShip());
  out.push(check('to Proxima at 1 g: relativistic, ship time shorter than Earth time, below light, the fuel shown as impossible',
    s.star && s.plan.relativistic && s.plan.shipDays < s.plan.days && s.plan.peakC < 1 && s.plan.log10MassRatio > 20 &&
    ['on board', "Earth's clock", 'beyond the research note', 'impossible', '1 AU short'].every(x => s.status.includes(x)), s.status));
  const stop = await page.evaluate(() => { const x = window.boundarySkyShip(), r = window.boundarySkyShipAt(x.t0 + x.days + 1); return Math.hypot(r.pos.x - r.target.x, r.pos.y - r.target.y, r.pos.z - r.target.z); });
  out.push(check('it stops 1 AU (149,597,871 km) short of the star', Math.abs(stop - 149597870.7) < 1, `${Math.round(stop)} km`));
  // halfway (jump the date): the sky is drawn from the ship, so the Sun is a star behind it
  const mid = await page.evaluate(() => { const x = window.boundarySkyShip(); return new Date((x.t0 + x.days / 2 + 2451545 - 2440587.5) * 864e5).toISOString().slice(0, 10); });
  await page.fill('#sky-date', mid); await page.dispatchEvent('#sky-date', 'change'); await page.waitForTimeout(600);
  const sky = await page.evaluate(() => ({ sun: window.boundarySkySky().sunMarker, lbl: window.boundarySkyLabels.sun, follow: window.boundarySkyView().follow }));
  out.push(check('halfway to Proxima, following the ship: the sky is drawn from the ship (the Sun has become a star)', sky.sun && sky.follow === 'ship', JSON.stringify(sky)));
  // on board, halfway: Vega is SEEN where special relativity puts it, computed here from the catalogue
  // (frame-free: the angle between Vega and Proxima, the flight direction) -- independent of the page's code
  // pause with the BUTTON and confirm it: a Space key-press here went to the date field (the page ignores
  // keys typed into inputs), so time kept running and the on-board and outside checks saw different moments
  // (found 2026-12-01: an unexplained 0.086 deg, traced to this)
  if (!(await page.evaluate(() => window.boundarySkyView().paused))) await page.click('#play-pause');
  out.push(check('paused for the measurements (the sky clock stands still)', await page.evaluate(() => window.boundarySkyView().paused)));
  await page.click('#sh-view'); await page.waitForTimeout(500);
  const ob = await page.evaluate(() => { const x = window.boundarySkyShip(), sk = window.boundarySkySky(), nr = window.boundarySkyNear();
    const fld = document.querySelector('canvas') && (window.boundarySkyView().follow);
    return { view: x.view, beta: x.boost && x.boost.beta, frac: x.frac, prox: sk.proxima, vega: nr.seen.Vega, clock: document.getElementById('clock').textContent }; });
  const LYK = 9460730472580.8, AUK = 149597870.7, D2 = Math.PI / 180;
  const eq = (ra, dec, r) => [r * Math.cos(dec * D2) * Math.cos(ra * D2), r * Math.cos(dec * D2) * Math.sin(ra * D2), r * Math.sin(dec * D2)];
  const fs = await import('node:fs'), bodies = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/bodies.json'), 'utf8'));
  const stars = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/near-stars.json'), 'utf8')).stars, vg = stars.find(x => x.name === 'Vega');
  const pp = bodies.proxima.star_position, P = eq(pp.ra_deg, pp.dec_deg, pp.distance_ly * LYK), Pn = Math.hypot(...P);
  const S = P.map(x => x * (1 - AUK / Pn) * ob.frac), V = eq(vg.ra_deg, vg.dec_deg, 1000 / vg.parallax_mas * 3.261563777 * LYK);
  const sub = (a, b2) => a.map((x, i) => x - b2[i]), dot = (a, b2) => a.reduce((t, x, i) => t + x * b2[i], 0) / Math.hypot(...a) / Math.hypot(...b2);
  const cosT = dot(sub(V, S), sub(P, S)), expSeen = Math.acos((cosT + ob.beta) / (1 + ob.beta * cosT)) / D2, rest = Math.acos(cosT) / D2;
  const gotSeen = Math.acos(Math.max(-1, Math.min(1, ob.prox.x * ob.vega.x + ob.prox.y * ob.vega.y + ob.prox.z * ob.vega.z))) / D2;
  out.push(check(`on board halfway (${(ob.beta * 100).toFixed(1)}% c): Vega, really ${rest.toFixed(1)}° from ahead, is seen at ${expSeen.toFixed(2)}° (special relativity, from the catalogue)`,
    ob.view === 'board' && Math.abs(gotSeen - expSeen) < 0.01, `drawn at ${gotSeen.toFixed(4)}°, off by ${Math.abs(gotSeen - expSeen).toFixed(4)}°`));
  out.push(check('on board: the decorative background points are hidden, and the status says the sky is shifted',
    !(await page.evaluate(() => window.boundarySkyBg && window.boundarySkyBg())) && /on board at 9\d\.\d\d% of light/.test(ob.clock), ob.clock.slice(0, 120)));
  await page.click('#sh-view'); await page.waitForTimeout(400);
  const off = await page.evaluate(() => { const sk = window.boundarySkySky(), nr = window.boundarySkyNear(); return Math.acos(Math.max(-1, Math.min(1, sk.proxima.x * nr.seen.Vega.x + sk.proxima.y * nr.seen.Vega.y + sk.proxima.z * nr.seen.Vega.z))) * 180 / Math.PI; });
  // outside, the camera sits ~2e9 km from the ship. The sky is drawn around the camera (since 2026-12-01),
  // so Vega's angle is the true one from there: from the ship's own place it differs by under 0.01 deg.
  // Before, the sphere sat around the ship and up to 0.95 deg of bend was allowed here.
  out.push(check(`outside view: no shift, Vega back at its true ${rest.toFixed(1)}° (drawn within 0.02°)`, Math.abs(off - rest) < 0.02, `${off.toFixed(3)}°, off by ${Math.abs(off - rest).toFixed(3)}°`));
  if (await page.evaluate(() => window.boundarySkyView().paused)) await page.click('#play-pause');
  await page.click('#sh-stop'); await page.selectOption('#sh-drive', 'w:9');
  const sirius = await page.$$eval('#sh-to option', o => (o.find(x => x.textContent.startsWith('Sirius A')) || {}).value);
  await page.selectOption('#sh-to', sirius); await page.click('#sh-launch'); await page.waitForTimeout(300);
  s = await page.evaluate(() => window.boundarySkyShip());
  await page.click('#sh-view'); await page.waitForTimeout(300);
  const wb = await page.evaluate(() => ({ boost: window.boundarySkyShip().boost, clock: document.getElementById('clock').textContent }));
  out.push(check('warp on board: no shift (unknown physics), and the status says so', !wb.boost && wb.clock.includes('what the crew sees is unknown'), wb.clock.slice(0, 120)));
  await page.click('#sh-view');
  out.push(check('warp 9 to Sirius A (8.6 ly): about 2 days, conjectured, no fuel number', s.kind === 'warp' && s.days > 1.9 && s.days < 2.2 && s.status.includes('conjectured') && !/propellant|10\^/.test(s.status), `${s.days} d: ${s.status}`));
  await page.click('#sh-stop');
  out.push(check('no page errors', errors.length === 0, errors.join(' | ')));
  await ctx.close();
  return out;
};
