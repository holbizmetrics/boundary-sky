// The solar sail (ship.js, class SolarSail): the push, the escape limit, and the trip time. The time is
// checked against a DIFFERENT method written here: a step-by-step (RK4) simulation of the sail's motion,
// r'' = (beta - 1) GM / r^2, started at the circular-orbit speed, not the page's energy integral.
// Then the panel: a sail to Proxima flies past; IKAROS and a sail to Mars are refused with the reason.
// The laser sail (class LaserSail, Starshot design of Parkin 2018): its energy against the paper's 1.9 GWh,
// both clocks, the coast, and the panel's refusals (not from Earth, not to a planet).
import { open, ready3d, closeCard, check, DESKTOP } from './lib.mjs';
const AU = 149597870.7, MU = 1.32712440018e11, C = 299792.458;
export default async ({ browser, base }) => {
  const out = [];
  const src = await (await fetch(`${base}/ship.js`)).text();
  const { SolarSail, LaserSail } = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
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

  // ---- the laser sail ----
  const L = new LaserSail(), lp = L.plan(4.0175e13 - AU);
  // by hand: gamma at 0.2 c = 1/sqrt(0.96) = 1.020621; kinetic energy (gamma - 1) m c^2 for 3.6 g, in GWh
  const gam = 1 / Math.sqrt(0.96), keGWh = (gam - 1) * 3.6e-3 * (C * 1000) ** 2 / 3.6e12;
  out.push(check(`Starshot design: 3.6 g at 0.2 c carries ${keGWh.toFixed(2)} GWh (the paper, computed with its own model: 1.9 GWh)`,
    Math.abs(lp.kineticGWh - keGWh) < 1e-9 && Math.abs(keGWh - 1.9) < 0.06, String(lp.kineticGWh)));
  const coastYr = (4.0175e13 - AU - 0.13 * AU) / (0.2 * C) / 86400 / 365.25, boostYr = 550 / 86400 / 365.25;
  out.push(check(`to Proxima: ${(lp.days / 365.25).toFixed(2)} years on Earth's clock, ${(lp.shipDays / 365.25).toFixed(2)} on board (the coast's clock runs 1/${gam.toFixed(4)} as fast)`,
    Math.abs(lp.days / 365.25 - (boostYr + coastYr)) < 1e-9 && Math.abs(lp.shipDays / 365.25 - (boostYr + coastYr / gam)) < 1e-9 && lp.shipDays < lp.days, JSON.stringify(lp)));
  out.push(check('the boost ends at 0.13 AU after 550 s, then it coasts at 0.2 c; it never passes its target',
    Math.abs(L.distanceAt(1e14, 550 / 86400) - 0.13 * AU) < 1e-3 && Math.abs(L.distanceAt(1e14, 1) - (0.13 * AU + (86400 - 550) * 0.2 * C)) < 1e-3 &&
    L.velocityC(1e14, 1) === 0.2 && L.distanceAt(1e9, 10) === 1e9 && L.distanceAt(1e14, 0) === 0));
  let lmsg = ''; try { L.plan(1e6); } catch (e) { lmsg = e.message; }
  out.push(check('a trip shorter than the boost is refused with the reason', /pushes for 0.13 AU/.test(lmsg), lmsg));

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
  const s4 = await go('l:starshot', 'star:proxima'), k4 = await page.evaluate(() => window.boundarySkyShip().kind);
  out.push(check('the laser sail to Proxima: 21.2 years on Earth, 20.8 on board, flies past, pictures 4.2 years more',
    k4 === 'laser' && /21\.2 years to Proxima[^.]*on Earth's clock, 20\.8 years on board/.test(s4) && /flies past/.test(s4) && /another 4\.2 years/.test(s4), s4));
  await page.click('#sh-stop'); await page.waitForTimeout(300);
  const s5 = await go('l:starshot', 'mars'), f5 = await page.evaluate(() => window.boundarySkyShip().flying);
  out.push(check('the laser sail to a planet is refused (built for the stars, no brakes)', /built for the stars/.test(s5) && !f5, s5));
  await page.selectOption('#sh-from', 'mars'); await page.selectOption('#sh-drive', 'l:starshot'); await page.selectOption('#sh-to', 'star:proxima');
  await page.click('#sh-launch'); await page.waitForTimeout(400);
  const s6 = await page.textContent('#sh-status'), f6 = await page.evaluate(() => window.boundarySkyShip().flying);
  out.push(check('the laser sail from Mars is refused: the laser is on Earth', /laser is on Earth/.test(s6) && !f6, s6));
  out.push(check('no page errors', errors.length === 0, JSON.stringify(errors)));
  await ctx.close();
  return out;
};
