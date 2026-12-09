// The solar sail (ship.js, class SolarSail): the push, the escape limit, and the trip time. The time is
// checked against a DIFFERENT method written here: a step-by-step (RK4) simulation of the sail's motion,
// r'' = (beta - 1) GM / r^2, started at the circular-orbit speed, not the page's energy integral.
// Then the panel: a sail to Proxima flies past; IKAROS and a sail to Mars are refused with the reason.
import { open, ready3d, closeCard, check, DESKTOP } from './lib.mjs';
const AU = 149597870.7, MU = 1.32712440018e11, C = 299792.458;
export default async ({ browser, base }) => {
  const out = [];
  const src = await (await fetch(`${base}/ship.js`)).text();
  const { SolarSail } = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
  // by hand: a perfect mirror at 1 AU feels 2 x 1361 W/m^2 / c = 9.0796 micro-N/m^2; the Sun pulls 5.930 mm/s^2
  const P = 2 * 1361 / (C * 1000), g = MU * 1e9 / (AU * 1000) ** 2;
  const thin = new SolarSail({ preset: 'thin' }).startingAt(AU), ik = new SolarSail({ preset: 'ikaros' }).startingAt(AU);
  out.push(check(`the push: a 1 g/m² mirror is pushed ${(P / 1e-3 / g).toFixed(3)} times as hard as the Sun pulls; IKAROS (1.12 mN on 315 kg, measured) ${(1.12e-3 / 315 / g * 100).toFixed(3)}%`,
    Math.abs(thin.beta - P / 1e-3 / g) < 1e-9 && Math.abs(ik.beta - 1.12e-3 / 315 / g) < 1e-12 && Math.abs(thin.beta - 1.531) < 0.001, JSON.stringify([thin.beta, ik.beta])));
  let msg = ''; try { ik.plan(1e9); } catch (e) { msg = e instanceof RangeError ? e.message : 'not a RangeError'; }
  out.push(check('IKAROS cannot leave the Sun, and the page says why (needs more than 50% of the pull)', /cannot leave the Sun/.test(msg) && /50%/.test(msg), msg));
  // escape speed by hand: v_inf^2 = GM/r0 (2 beta - 1)
  const d = 4.0175e13 - AU, p = thin.plan(d), vInf = Math.sqrt(MU / AU * (2 * thin.beta - 1));
  // RK4 in time with a step of 1/2000 of r/v (the time to move by its own distance)
  let r = AU, v = Math.sqrt(MU / AU), t = 0;
  const acc = x => (thin.beta - 1) * MU / (x * x);
  while (r < AU + d) {
    let h = r / v / 2000;
    const k1r = v, k1v = acc(r), k2r = v + h / 2 * k1v, k2v = acc(r + h / 2 * k1r), k3r = v + h / 2 * k2v, k3v = acc(r + h / 2 * k2r), k4r = v + h * k3v, k4v = acc(r + h * k3r);
    const nr = r + h / 6 * (k1r + 2 * k2r + 2 * k3r + k4r);
    if (nr >= AU + d) { t += (AU + d - r) / v; r = AU + d; break; }
    v += h / 6 * (k1v + 2 * k2v + 2 * k3v + k4v); r = nr; t += h;
  }
  const yrs = p.days / 365.25, simYrs = t / 86400 / 365.25;
  out.push(check(`to Proxima from 1 AU: leaves at ${vInf.toFixed(2)} km/s (by hand), ${yrs.toFixed(0)} years; a step-by-step simulation gives ${simYrs.toFixed(0)} years (within 0.01%)`,
    Math.abs(p.vInfKmS - vInf) < 1e-9 && Math.abs(vInf - 42.77) < 0.01 && Math.abs(yrs / simYrs - 1) < 1e-4 && Math.abs(p.passKmS - vInf) < 0.01, JSON.stringify({ yrs, simYrs, p })));
  const half = thin.distanceAt(d, p.days / 2), back = thin.plan(half).days;
  out.push(check('where the sail is at half the trip time, and how long it takes to get there, agree (and it is at 0 at the start, all the way at the end)',
    Math.abs(back / (p.days / 2) - 1) < 1e-3 && thin.distanceAt(d, 0) === 0 && thin.distanceAt(d, p.days) === d, JSON.stringify({ half, back })));

  // ---- the panel ----
  const { ctx, page, errors } = await open(browser, `${base}/index.html`, DESKTOP);
  await ready3d(page); await closeCard(page);
  await page.evaluate(() => { document.getElementById('ship-panel').open = true; });
  const go = async (drive, to) => { await page.selectOption('#sh-from', 'earth'); await page.selectOption('#sh-drive', drive); await page.selectOption('#sh-to', to);
    await page.click('#sh-launch'); await page.waitForTimeout(500); return page.textContent('#sh-status'); };
  const s1 = await go('s:thin', 'star:proxima'), k1 = await page.evaluate(() => window.boundarySkyShip().kind);
  out.push(check('a thin sail to Proxima flies: about 29,500 years, past at about 43 km/s, no fuel, the push labelled assumed',
    k1 === 'sail' && /29\d{3} years to Proxima/.test(s1) && /flies past at 4[23]\.\d km\/s/.test(s1) && /push assumed/.test(s1) && /no fuel/.test(s1), s1));
  await page.click('#sh-stop'); await page.waitForTimeout(300);
  const s2 = await go('s:ikaros', 'star:proxima'), f2 = await page.evaluate(() => window.boundarySkyShip().flying);
  out.push(check('IKAROS to Proxima is refused, with the reason, and nothing flies', /cannot leave the Sun/.test(s2) && !f2, s2));
  const s3 = await go('s:thin', 'mars'), f3 = await page.evaluate(() => window.boundarySkyShip().flying);
  out.push(check('a sail to Mars is refused: it is pushed only away from the Sun, and spiralling is not modelled', /only away from the Sun/.test(s3) && !f3, s3));
  out.push(check('no page errors', errors.length === 0, JSON.stringify(errors)));
  await ctx.close();
  return out;
};
