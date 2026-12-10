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
  out.push(check('no page errors', errors.length === 0, JSON.stringify(errors)));
  await ctx.close();
  return out;
};
