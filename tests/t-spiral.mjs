// A sail between planets (ship.js, class SailSpiral): it spirals, steered to gain (or shed) orbital energy as fast
// as it can. Checked three ways that do not use the page's own integrator:
//  1. the steering angle against a brute-force search over all angles;
//  2. a slow spiral against the small-thrust formula derived by hand (near-circular orbit, only the tangential push
//     counts: da/dt = 2 a^(3/2) a_t / sqrt(mu), a_t = k / a^2, k = 2/(3 sqrt 3) a_c AU^2, so
//     t = sqrt(mu) (r1^(3/2) - r0^(3/2)) / (3 k));
//  3. the same trip flown by a different integrator written here (leapfrog, a fixed small step).
// Then the panel: IKAROS reaches Mars' orbit (about 200 years) slow enough to stay, the thin sail flies past,
// the thin sail cannot be steered inward, and the ship is drawn on its spiral.
import { open, ready3d, closeCard, check, DESKTOP } from './lib.mjs';
const AU = 149597870.7, MU = 1.32712440018e11;
export default async ({ browser, base }) => {
  const out = [];
  const src = await (await fetch(`${base}/ship.js`)).text();
  const { SailSpiral: S, SolarSail } = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
  const worst = [10, 45, 90, 120, 170].map(d => { const p = d * Math.PI / 180; let best = -1, ba = 0;
    for (let a = 0; a < Math.PI / 2; a += 1e-5) { const v = Math.cos(a) ** 2 * Math.cos(p - a); if (v > best) { best = v; ba = a; } }
    return Math.abs(S.coneFor(p) - ba); }).reduce((a, b) => Math.max(a, b));
  out.push(check(`the steering angle equals a brute-force search at 10, 45, 90, 120 and 170 degrees (worst ${(worst * 180 / Math.PI).toFixed(4)} degrees); 35.26 degrees on a circle`,
    worst < 2e-5 && Math.abs(S.coneFor(Math.PI / 2) * 180 / Math.PI - 35.264) < 0.001, String(worst)));
  const rM = 1.523679 * AU, k = 2 / (3 * Math.sqrt(3)) * 1e-5 / 1000 * AU * AU, tHand = Math.sqrt(MU) * (rM ** 1.5 - AU ** 1.5) / (3 * k) / 86400;
  const slow = new S({ accel1AU: 1e-5, r0Km: AU, r1Km: rM }).result;
  out.push(check(`0.01 mm/s² sail, Earth's orbit to Mars': ${(slow.days / 365.25).toFixed(2)} years; the hand formula ${(tHand / 365.25).toFixed(2)} (within 0.5%)`,
    Math.abs(slow.days / tHand - 1) < 0.005 && slow.relKmS < 0.2, JSON.stringify({ days: slow.days, tHand })));
  // a different integrator: leapfrog (kick-drift-kick), a fixed step of 0.05 days, the same force law
  const ac = 1e-4, mid = new S({ accel1AU: ac, r0Km: AU, r1Km: rM }).result;
  let x = AU, y = 0, vx = 0, vy = Math.sqrt(MU / AU), t = 0; const h = 0.05 * 86400;
  const acc = (x, y, vx, vy) => { const r = Math.hypot(x, y), ux = x / r, uy = y / r, phi = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
    const al = S.coneFor(Math.abs(phi)) * Math.sign(phi), f = ac / 1000 * (AU / r) ** 2 * Math.cos(al) ** 2;
    const Nx = Math.cos(al) * ux - Math.sin(al) * uy, Ny = Math.cos(al) * uy + Math.sin(al) * ux, g = -MU / r ** 3;
    return [g * x + f * Nx, g * y + f * Ny]; };
  while (Math.hypot(x, y) < rM) { let [ax, ay] = acc(x, y, vx, vy); vx += ax * h / 2; vy += ay * h / 2; x += vx * h; y += vy * h;
    [ax, ay] = acc(x, y, vx, vy); vx += ax * h / 2; vy += ay * h / 2; t += h; }
  out.push(check(`0.1 mm/s² sail to Mars' orbit: the page ${(mid.days / 365.25).toFixed(3)} years, a leapfrog integrator written here ${(t / 86400 / 365.25).toFixed(3)} (within 0.1%)`,
    Math.abs(mid.days / (t / 86400) - 1) < 1e-3, JSON.stringify([mid.days, t / 86400])));
  const ik = new SolarSail({ preset: 'ikaros' }).startingAt(AU).toOrbit(rM).result, th = new SolarSail({ preset: 'thin' }).startingAt(AU).toOrbit(rM).result;
  out.push(check(`IKAROS spirals ${(ik.days / 365.25).toFixed(0)} years, ${ik.turns.toFixed(0)} times around the Sun, and arrives ${ik.relKmS.toFixed(3)} km/s off Mars' own motion; the thin sail ${(th.days).toFixed(0)} days, ${th.relKmS.toFixed(0)} km/s off`,
    ik.days / 365.25 > 150 && ik.days / 365.25 < 260 && ik.relKmS < 0.1 && th.days < 100 && th.relKmS > 10, JSON.stringify([ik.days, ik.relKmS, th.days, th.relKmS])));
  let m1 = ''; try { new SolarSail({ preset: 'thin' }).startingAt(AU).toOrbit(0.723 * AU); } catch (e) { m1 = e.message; }
  let m2 = ''; try { new SolarSail({ preset: 'thin' }).startingAt(AU).toOrbit(AU * 1.001); } catch (e) { m2 = e.message; }
  out.push(check('inward with a sail pushed harder than the Sun pulls is refused; so is a trip to the same distance', /as hard as the Sun pulls/.test(m1) && /same distance/.test(m2), m1 + ' | ' + m2));
  // the guards: a sail steered the wrong way must stop with a reason, not run forever (found when a planted bug filled memory)
  let m3 = ''; const back = class extends S { _acc(x, y, vx, vy, o) { super._acc(x, y, -vx, -vy, o); } };
  try { new back({ accel1AU: 1e-4, r0Km: AU, r1Km: rM }); } catch (e) { m3 = e.message; }
  out.push(check('a sail steered the wrong way ends with a reason (fell into the Sun, or too many steps), not a hang', /fell into the Sun|more than 400,000 steps/.test(m3), m3));
  const ven = new S({ accel1AU: 1e-4, r0Km: AU, r1Km: 0.723332 * AU }).result;
  out.push(check(`inward works for a gentle sail: 0.1 mm/s² to Venus' orbit ${(ven.days / 365.25).toFixed(2)} years, ending inside`, ven.rKm <= 0.723332 * AU && ven.days > 365, String(ven.days)));

  // ---- the panel ----
  const { ctx, page, errors } = await open(browser, `${base}/index.html`, DESKTOP);
  await ready3d(page); await closeCard(page);
  await page.evaluate(() => { document.getElementById('ship-panel').open = true; });
  const go = async (drive, from, to) => { await page.selectOption('#sh-from', from); await page.selectOption('#sh-drive', drive); await page.selectOption('#sh-to', to);
    await page.click('#sh-launch'); await page.waitForTimeout(800); return page.textContent('#sh-status'); };
  const s1 = await go('s:ikaros', 'earth', 'mars'), sh = await page.evaluate(() => window.boundarySkyShip());
  out.push(check('IKAROS from Earth to Mars: about 200 years of spiralling, slow enough to stay, Mars\' phase named',
    sh.flying && sh.kind === 'sail' && /(1[5-9]\d|2[0-5]\d) years to Mars's orbit/.test(s1) && /times around the Sun/.test(s1) && /slow enough to stay/.test(s1) && /degrees away along its orbit/.test(s1), s1));
  // on the spiral: half way in time, the ship is between the two orbits and in the ecliptic
  const [p0, pm, mars0] = await page.evaluate(([t0, d]) => [window.boundarySkyShipAt(t0).pos, window.boundarySkyShipAt(t0 + d / 2).pos, window.boundarySkyShipAt(t0).target], [sh.t0, sh.days]);
  const r0 = Math.hypot(p0.x, p0.y, p0.z), rm = Math.hypot(pm.x, pm.y, pm.z);
  // the same spiral flown here: its distance from the Sun half way through must be the drawn one
  const own = new SolarSail({ preset: 'ikaros' }).startingAt(r0).toOrbit(Math.hypot(mars0.x, mars0.y, mars0.z)), q = own.at(own.result.days / 2);
  out.push(check(`drawn on the spiral: half way through, ${(rm / AU).toFixed(3)} AU from the Sun (between ${(r0 / AU).toFixed(3)} and Mars), in the ecliptic`,
    Math.abs(rm / Math.hypot(q.x, q.y) - 1) < 1e-6 && Math.abs(own.result.days / sh.days - 1) < 1e-6 && Math.abs(pm.y) < 1, JSON.stringify({ rm, qr: Math.hypot(q.x, q.y), od: own.result.days, sd: sh.days, r0, r1: Math.hypot(mars0.x, mars0.y, mars0.z) })));
  await page.click('#sh-stop'); await page.waitForTimeout(300);
  const s2 = await go('s:thin', 'earth', 'mars');
  out.push(check('the thin sail to Mars: weeks, and too fast to stay', /days to Mars's orbit/.test(s2) && /flies past/.test(s2), s2));
  await page.click('#sh-stop'); await page.waitForTimeout(300);
  const s3 = await go('s:thin', 'earth', 'venus'), f3 = await page.evaluate(() => window.boundarySkyShip().flying);
  out.push(check('the thin sail to Venus is refused with the reason', /as hard as the Sun pulls/.test(s3) && !f3, s3));
  out.push(check('no page errors', errors.length === 0, JSON.stringify(errors)));
  await ctx.close();
  return out;
};
