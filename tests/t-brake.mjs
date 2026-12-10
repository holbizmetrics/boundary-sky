// The braking sail (ship.js, class BrakingSail; Heller & Hippke 2017, ApJL 835, L32, arXiv:1701.08803).
// The page uses Eq. 3 in closed form. Here Eq. 3 is integrated a DIFFERENT way: step by step in r, out to
// a million stellar radii, plus the tail (the integrand falls as 1.5 (R/r)^2). Then the paper's own printed
// numbers, each with the paper's own inputs: alpha Cen A for a 1 g, 10 m^2 sail (about 1,200 km/s), graphene
// at alpha Cen A (13,800) and Proxima (1,280), Sirius A for the fiducial sail (44,600), the Sun (about 11,500).
// Then the panel: it stops at Rigel Kentaurus, Proxima's light is the limit, and stars without the data are refused.
import { open, ready3d, closeCard, check, DESKTOP } from './lib.mjs';
const C = 299792.458e3, L_SUN = 3.828e26, R_SUN = 6.957e8, GM_SUN = 1.32712440018e20, LY = 9.4607304725808e15;
export default async ({ browser, base }) => {
  const out = [];
  const src = await (await fetch(`${base}/ship.js`)).text();
  const { BrakingSail: B } = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
  // Eq. 3 by steps: integral from 5 R to 1e6 R of [1 - (1 - (R/r)^2)^(3/2)] dr, in units of R, Simpson in ln r
  const f = r => 1 - (1 - 1 / (r * r)) ** 1.5;
  let I = 0; const a = Math.log(5), b = Math.log(1e6), N = 20000, h = (b - a) / N;
  for (let i = 0; i < N; i++) { const u = a + i * h, g = x => Math.exp(x) * f(Math.exp(x)); I += h / 6 * (g(u) + 4 * g(u + h / 2) + g(u + h)); }
  I += 1.5 / 1e6;
  out.push(check(`Eq. 3 from 5 stellar radii outward, integrated step by step: ${I.toFixed(6)} R; the page's closed form gives ${B.J(0.2).toFixed(6)} R`,
    Math.abs(B.J(0.2) / I - 1) < 1e-6, JSON.stringify([I, B.J(0.2)])));
  // Eq. 4 written out here, with the paper's inputs, against the paper's printed results
  const vred = (s, sigmaKgM2) => { const R = s.r * R_SUN, e = s.l * L_SUN / (3 * Math.PI * C * R * sigmaKgM2) * I; return Math.sqrt(2 * e - 2 * GM_SUN * s.m / (5 * R)) / 1000; };
  const aCenA = { name: 'alpha Cen A', lLsun: 1.522, rRsun: 1.224, mMsun: 1.1055 }, A = { l: 1.522, r: 1.224, m: 1.1055 };
  const prox = { name: 'Proxima (paper)', lLsun: 0.0017, rRsun: 0.154, mMsun: 0.1221 }, sir = { name: 'Sirius A', lLsun: 25.4, rRsun: 1.711, mMsun: 2.063 };
  const ex = B.stopSpeedKmS(aCenA, 0.1), gA = B.stopSpeedKmS(aCenA, 7.6e-4), gP = B.stopSpeedKmS(prox, 7.6e-4), sS = B.stopSpeedKmS(sir), sun = B.stopSpeedKmS(B.SUN);
  out.push(check(`alpha Cen A, 1 g on 10 m²: ${ex.toFixed(0)} km/s (paper: about 1,200); written out here: ${vred(A, 1e-4).toFixed(0)}`,
    Math.abs(ex / 1200 - 1) < 0.03 && Math.abs(ex / vred(A, 1e-4) - 1) < 1e-6, String(ex)));
  out.push(check(`graphene (7.6e-4 g/m²): alpha Cen A ${gA.toFixed(0)} km/s (paper 13,800), Proxima ${gP.toFixed(0)} (paper 1,280)`,
    Math.abs(gA / 13800 - 1) < 0.01 && Math.abs(gP / 1280 - 1) < 0.01, JSON.stringify([gA, gP])));
  out.push(check(`the fiducial sail (8.6e-4 g/m²): Sirius A ${sS.toFixed(0)} km/s (paper 44,600), leaving the Sun ${sun.toFixed(0)} (paper about 11,500)`,
    Math.abs(sS / 44600 - 1) < 0.01 && Math.abs(sun / 11500 - 1) < 0.02, JSON.stringify([sS, sun])));
  const noG = B.stopSpeedKmS({ ...prox, mMsun: 1e-12 }, 7.6e-4);
  out.push(check(`gravity is subtracted: at Proxima it costs ${(noG - gP).toFixed(0)} km/s (light alone would take ${noG.toFixed(0)})`, noG - gP > 20, JSON.stringify([noG, gP])));
  let m1 = ''; try { B.stopSpeedKmS({ name: 'X', lLsun: 1, rRsun: 1, mMsun: null }); } catch (e) { m1 = e.message; }
  let m2 = ''; try { B.stopSpeedKmS({ name: 'Y', lLsun: 1e-6, rRsun: 0.1, mMsun: 0.1 }); } catch (e) { m2 = e.message; }
  out.push(check('a star with no mass is refused; a star too dim to beat its own gravity is refused', /no mass known/.test(m1) && /too dim/.test(m2), m1 + ' | ' + m2));
  const bs = new B(aCenA, 1.495978707e8), d = 4.37 * LY / 1000, p = bs.plan(d);
  out.push(check(`to alpha Cen A from 1 AU: the Sun's light is the limit, ${(p.days / 365.25).toFixed(1)} years (paper: about 115), it stops; the fall to the Sun ${p.fallDays.toFixed(1)} days`,
    p.limitedBy === 'departure' && p.flyby === false && Math.abs(p.days / 365.25 - d / sun / 86400 / 365.25) < 1e-9 && Math.abs(p.days / 365.25 / 115 - 1) < 0.03 &&
    Math.abs(p.fallDays - Math.PI / 2 * Math.sqrt(1.495978707e8 ** 3 / 2 / 1.32712440018e11) / 86400) < 1e-9 && bs.distanceAt(d, p.days / 2) === d / 2 && bs.distanceAt(d, 0) === 0, JSON.stringify(p)));

  // ---- the panel ----
  const radii = await (await fetch(`${base}/data/star-radii.json`)).json(), pg = radii.radii['gaia:5853498713190525696'];
  const pData = B.stopSpeedKmS({ name: 'Proxima', lLsun: pg.l_lsun.value, rRsun: pg.r_rsun, mMsun: pg.m_msun.value });
  const { ctx, page, errors } = await open(browser, `${base}/index.html`, DESKTOP);
  await ready3d(page); await closeCard(page);
  await page.evaluate(() => { document.getElementById('ship-panel').open = true; });
  const go = async to => { await page.selectOption('#sh-from', 'earth'); await page.selectOption('#sh-drive', 'b:heller'); await page.selectOption('#sh-to', to);
    await page.click('#sh-launch'); await page.waitForTimeout(500); return page.textContent('#sh-status'); };
  const fly = () => page.evaluate(() => window.boundarySkyShip().flying);
  const s1 = await go('near:simbad:3396054'), k1 = await page.evaluate(() => window.boundarySkyShip().kind);
  out.push(check('to Rigel Kentaurus (alpha Cen A): cruises at 11,633 km/s, the Sun\'s light is the limit, about 113 years, and it STOPS',
    k1 === 'brake' && /cruises at 11,633 km\/s/.test(s1) && /the Sun's light is the limit/.test(s1) && /11[23] years to Rigel Kentaurus[^,]*, and it STOPS/.test(s1) && /drawn 1 AU short/.test(s1) && /design assumed/.test(s1), s1));
  await page.click('#sh-stop'); await page.waitForTimeout(300);
  const s2 = await go('star:proxima');
  out.push(check(`to Proxima: its own dim light is the limit, ${Math.round(pData).toLocaleString('en')} km/s from Gaia's brightness, radius and the cited mass`,
    s2.includes(`cruises at ${Math.round(pData).toLocaleString('en')} km/s`) && /Proxima Centauri's light is the limit/.test(s2) && /years to Proxima/.test(s2), s2));
  await page.click('#sh-stop'); await page.waitForTimeout(300);
  const s3 = await go('near:simbad:988145'), f3 = await fly();
  out.push(check('Procyon A (radius measured, no luminosity in the data) is refused with the reason', /Procyon A[^:]*: no luminosity known/.test(s3) && !f3, s3));
  const s4 = await go('near:gaia:4472832130942575872'), f4 = await fly();
  out.push(check("Barnard's star (Gaia gives no mass) is refused with the reason", /Barnard's star[^:]*: no mass known/.test(s4) && !f4, s4));
  const s5 = await go('mars'), f5 = await fly();
  out.push(check('a braking sail to a planet is refused: no light to brake on', /no light to brake on/.test(s5) && !f5, s5));
  // ---- the chain: past alpha Cen A and B to Proxima ----
  const rk = radii.radii['simbad:3396054'], tl = radii.radii['simbad:3396297'];
  const A2 = { name: 'A', lLsun: rk.l_lsun.value, rRsun: rk.r_rsun, mMsun: rk.m_msun.value }, B2 = { name: 'B', lLsun: tl.l_lsun.value, rRsun: tl.r_rsun, mMsun: tl.m_msun.value };
  // fly-by budgets written out here: Eq. 3 alone, no gravity term (gravity gives back on the way out what it took on the way in)
  const bA = 2 * A2.lLsun * L_SUN / (3 * Math.PI * C * A2.rRsun * R_SUN * 8.6e-7) * I / 1e6, bB = 2 * B2.lLsun * L_SUN / (3 * Math.PI * C * B2.rRsun * R_SUN * 8.6e-7) * I / 1e6;
  out.push(check(`fly-by budgets: alpha Cen A ${Math.sqrt(bA).toFixed(0)} km/s, B ${Math.sqrt(bB).toFixed(0)} km/s (as speeds); the page agrees`,
    Math.abs(B.photonV2(A2) / bA - 1) < 1e-6 && Math.abs(B.photonV2(B2) / bB - 1) < 1e-6, JSON.stringify([bA, bB, B.photonV2(A2), B.photonV2(B2)])));
  // the paper's route at the paper's own launch speed: 13,800 km/s at A must fit the budget (the upper bound), and the bound is above it
  const paperProx = B.stopSpeedKmS(prox), bound = Math.sqrt(paperProx ** 2 + B.photonV2(aCenA) + B.photonV2({ name: 'B', lLsun: 0.503, rRsun: 0.863, mMsun: 0.9373 }));
  out.push(check(`the paper's chain (13,800 km/s at A, simulated) is inside the frontal-dive bound ${bound.toFixed(0)} km/s, ${((bound / 13800 - 1) * 100).toFixed(0)}% above it`,
    bound > 13800 && bound < 13800 * 1.25, String(bound)));
  const fast = new B(prox, 1.5e8).routed([aCenA, { name: 'B', lLsun: 0.503, rRsun: 0.863, mMsun: 0.9373 }], [1e13, 2e9, 1.9e12]).plan(1e13 + 2e9 + 1.9e12);
  out.push(check('a route that cannot use one star alone: each fly-by takes its share, and the last leg is at the stop speed',
    fast.used.length === 2 && fast.legs[2].kmS === Math.min(fast.legs[1].kmS, paperProx) && fast.legs.every((l, i) => i === 0 || l.kmS <= fast.legs[i - 1].kmS) && Math.abs(fast.legs[2].kmS - paperProx) < 1e-6, JSON.stringify(fast)));
  await page.click('#sh-stop'); await page.waitForTimeout(300);
  await page.selectOption('#sh-from', 'earth'); await page.selectOption('#sh-drive', 'b:chain'); await page.selectOption('#sh-to', 'star:proxima');
  await page.click('#sh-launch'); await page.waitForTimeout(600);
  const c1 = await page.textContent('#sh-status'), sh = await page.evaluate(() => window.boundarySkyShip());
  const legs = sh.plan.legs, A1 = 11633.36;
  const yrs = sh.plan.days / 365.25;
  out.push(check(`the chain to Proxima: leaves at 11,633 km/s, alpha Cen A alone brakes it to ${Math.round(pData)} km/s, Toliman is not needed, ${yrs.toFixed(0)} years in all`,
    sh.kind === 'brake' && legs.length === 3 && Math.abs(legs[0].kmS - A1) < 0.01 && Math.abs(legs[1].kmS - pData) < 1e-6 && Math.abs(legs[2].kmS - pData) < 1e-6 &&
    sh.plan.used[0] > 0.5 && sh.plan.used[0] < 1 && sh.plan.used[1] === 0 && /passed without braking/.test(c1) && /it STOPS at Proxima/.test(c1) && yrs > 150 && yrs < 200, c1 + ' ' + JSON.stringify(sh.plan)));
  const P = sh.path, dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
  out.push(check(`the path: ${(legs[2].km / 149597870.7).toFixed(0)} AU from Toliman to Proxima (1 AU short); legs add up to the trip, and the time sums its legs (distance over speed, written out here)`,
    P.length === 4 && Math.abs(legs.reduce((x, l) => x + l.km, 0) / sh.dKm - 1) < 1e-12 && Math.abs(dist(P[0], P[1]) / legs[0].km - 1) < 1e-12 &&
    Math.abs(sh.plan.days - legs.reduce((x, l) => x + l.km / l.kmS / 86400, 0)) < 1e-6, JSON.stringify(legs)));
  const [atA, half] = await page.evaluate(([t0, d]) => [window.boundarySkyShipAt(t0 + d).pos, window.boundarySkyShipAt(t0 + d / 2).pos], [sh.t0, legs[0].days]);
  const mid = { x: (P[0].x + P[1].x) / 2, y: (P[0].y + P[1].y) / 2, z: (P[0].z + P[1].z) / 2 };
  out.push(check('the ship follows the bent path: at alpha Cen A when the first leg ends, half way along it at half that time',
    dist(atA, P[1]) / legs[0].km < 1e-9 && dist(half, mid) / legs[0].km < 1e-9, JSON.stringify({ atA, P1: P[1], half, mid })));
  const s6 = await go('near:simbad:3396054');
  await page.click('#sh-stop'); await page.waitForTimeout(300);
  await page.selectOption('#sh-drive', 'b:chain'); await page.selectOption('#sh-to', 'near:simbad:8399845'); await page.click('#sh-launch'); await page.waitForTimeout(400);
  const c2 = await page.textContent('#sh-status');
  out.push(check('the chain aimed anywhere but Proxima is refused with the reason', /Pick Proxima Centauri/.test(c2), c2 + ' | ' + s6));
  // ---- the chain, laser-launched at the paper's 13,800 km/s ----
  // the paper's own legs with the paper's inputs: Earth to alpha Cen A at 13,800 km/s (4.37 ly): about 95 years;
  // Proxima at 1,280 km/s over 12,500 AU: about 46 years
  const pl = new B(prox, null).launchedAt(13800).routed([aCenA, { name: 'B', lLsun: 0.503, rRsun: 0.863, mMsun: 0.9373 }], [4.37 * LY / 1000, 16 * 1.495978707e8, 12500 * 1.495978707e8]);
  const pp = pl.plan(4.37 * LY / 1000 + 16 * 1.495978707e8 + 12500 * 1.495978707e8), y = d => d / 365.25;
  // the paper's 1,280 km/s at Proxima is the GRAPHENE sail's (7.6e-4 g/m^2: 1,277 here); the 86 g sail stops less there
  const yGraphene = y(12500 * 1.495978707e8 / B.stopSpeedKmS(prox, 7.6e-4) / 86400);
  out.push(check(`the paper's chain with the paper's inputs: ${y(pp.legs[0].days).toFixed(1)} years to alpha Cen A (paper: about 95); B to Proxima ${yGraphene.toFixed(1)} years for graphene (paper: 46), ${y(pp.legs[2].days).toFixed(1)} for the 86 g sail`,
    Math.abs(y(pp.legs[0].days) / 95 - 1) < 0.02 && Math.abs(yGraphene / 46 - 1) < 0.02 && Math.abs(pp.legs[2].kmS - B.stopSpeedKmS(prox)) < 1e-9 && pp.legs[0].kmS === 13800 && pp.used[0] > 0 && pp.used[1] > 0 && pp.fallDays === null, JSON.stringify(pp)));
  let lm = ''; try { new B(prox).launchedAt(400000); } catch (e) { lm = e.message; }
  out.push(check('a launch at or above light speed is refused', /below light/.test(lm), lm));
  await page.click('#sh-stop'); await page.waitForTimeout(300);
  await page.selectOption('#sh-from', 'earth'); await page.selectOption('#sh-drive', 'b:chainlaser'); await page.selectOption('#sh-to', 'star:proxima');
  await page.click('#sh-launch'); await page.waitForTimeout(600);
  const c3 = await page.textContent('#sh-status'), sh3 = await page.evaluate(() => window.boundarySkyShip()), L3 = sh3.plan.legs;
  // written out here: after A, v^2 = 13,800^2 - A's budget; Toliman takes the rest down to Proxima's stop speed
  const vA = Math.sqrt(13800 ** 2 - bA);
  out.push(check(`laser-launched: alpha Cen A takes it from 13,800 to ${Math.round(vA)} km/s, Toliman to ${Math.round(pData)}; both brake; ${(sh3.plan.days / 365.25).toFixed(0)} years in all`,
    L3[0].kmS === 13800 && Math.abs(L3[1].kmS - vA) < 0.01 && Math.abs(L3[2].kmS - pData) < 1e-6 && Math.abs(sh3.plan.used[0] - 1) < 1e-9 && sh3.plan.used[1] > 0 && sh3.plan.used[1] < 1 &&
    /laser-launched/.test(c3) && /launched by a laser at 13,800 km\/s/.test(c3) && !/passed without braking/.test(c3) && !/fall to the Sun/.test(c3) && /it STOPS at Proxima/.test(c3), c3 + ' ' + JSON.stringify(sh3.plan)));
  await page.click('#sh-stop'); await page.waitForTimeout(300);
  await page.selectOption('#sh-from', 'mars'); await page.selectOption('#sh-drive', 'b:chainlaser'); await page.selectOption('#sh-to', 'star:proxima');
  await page.click('#sh-launch'); await page.waitForTimeout(400);
  const c4 = await page.textContent('#sh-status'), f4b = await page.evaluate(() => window.boundarySkyShip().flying);
  out.push(check('the laser-launched chain from Mars is refused: the laser is on Earth', /launch it from Earth/.test(c4) && !f4b, c4));
  out.push(check('no page errors', errors.length === 0, JSON.stringify(errors)));
  await ctx.close();
  return out;
};
