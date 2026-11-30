// The nearest real stars (Gaia DR3 + bright ones from SIMBAD). The parallax check is INDEPENDENT of
// the page's code: it works in equatorial coordinates straight from the catalogue numbers (an angle
// between two directions does not care which frame they are in), and compares with what is drawn.
import fs from 'node:fs';
import path from 'node:path';
import { open, ready3d, closeCard, check, DESKTOP, ROOT } from './lib.mjs';
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/near-stars.json'), 'utf8'));
const bodies = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/bodies.json'), 'utf8'));
const PC_LY = 3.261563777, D = Math.PI / 180;
const vec = (ra, dec, r) => [r * Math.cos(dec * D) * Math.cos(ra * D), r * Math.cos(dec * D) * Math.sin(ra * D), r * Math.sin(dec * D)];
const ang = (a, b) => { const n = v => Math.hypot(...v), d = a.reduce((s, x, i) => s + x * b[i], 0) / n(a) / n(b); return Math.acos(Math.max(-1, Math.min(1, d))) / D; };
const deg = (a, c) => Math.acos(Math.max(-1, Math.min(1, a.x * c.x + a.y * c.y + a.z * c.z))) / D;
export default async ({ browser, base }) => {
  const out = [];
  const nG = data.stars.filter(s => s.source === 'Gaia DR3').length;
  out.push(check(`data: ${data.stars.length} stars (Gaia ${nG} + SIMBAD ${data.stars.length - nG}), all with parallax > 100 mas, each with its source`,
    data.stars.length > 300 && data.stars.every(s => s.parallax_mas > 100 && s.source) && ['Sirius A', 'Vega', 'Rigel Kentaurus', "Barnard's star"].every(n => data.stars.some(s => s.name === n))));
  const { ctx, page, errors } = await open(browser, `${base}/index.html`, DESKTOP);
  await ready3d(page); await closeCard(page);
  let n = await page.evaluate(() => window.boundarySkyNear());
  out.push(check('drawn: every star but Proxima (which is its own sky object), switch on by default', n.shown && n.n === data.stars.length - 1, JSON.stringify({ shown: n.shown, n: n.n, err: n.err })));
  await page.uncheck('#near-toggle'); await page.waitForTimeout(200);
  out.push(check('the switch hides them', !(await page.evaluate(() => window.boundarySkyNear().shown))));
  await page.check('#near-toggle');
  // From the Sun: Barnard's star is where the catalogue says (any frame: compare with Vega, angle between them)
  const sunSeen = (await page.evaluate(() => window.boundarySkyNear())).seen;
  const st = nm => data.stars.find(s => s.name === nm), V = nm => { const s = st(nm); return vec(s.ra_deg, s.dec_deg, 1000 / s.parallax_mas * PC_LY); };
  const exp0 = ang(V("Barnard's star"), V('Vega')), got0 = deg(sunSeen["Barnard's star"], sunSeen.Vega);
  // the sky is drawn on a sphere (radius 2.5e8 units) around the Sun; the camera near Earth sits ~1.5e5 units
  // off its centre, which bends a drawn angle by up to 1.5e5/2.5e8 rad = 0.034 deg. So the bound is that, not 0.01.
  const camOff = await page.evaluate(() => Math.hypot(...window.boundarySkyView().cam)), bound = camOff / 2.5e8 * 2 / D;
  out.push(check(`near the Sun: Barnard's star to Vega is ${exp0.toFixed(3)}° apart, as the catalogue says (within the drawing's ${bound.toFixed(3)}° off-centre bound)`,
    Math.abs(got0 - exp0) < bound, `got ${got0.toFixed(4)}°`));
  // Station halfway to Proxima: Barnard's star must move by what plain geometry predicts
  const p = bodies.proxima.star_position, O = vec(p.ra_deg, p.dec_deg, 2.12325);
  const sub = (a, b) => a.map((x, i) => x - b[i]);
  const expShift = ang(V("Barnard's star"), sub(V("Barnard's star"), O));
  const expVega = ang(V('Vega'), sub(V('Vega'), O));
  await page.evaluate(() => { document.getElementById('station-panel').open = true; });
  await page.selectOption('#st-where', 'toward'); await page.fill('#st-ly', '2.12325'); await page.click('#st-deploy'); await page.waitForTimeout(400);
  await page.click('#st-view'); await page.waitForTimeout(800);
  const far = (await page.evaluate(() => window.boundarySkyNear())).seen;
  const gotShift = deg(sunSeen["Barnard's star"], far["Barnard's star"]), gotVega = deg(sunSeen.Vega, far.Vega);
  out.push(check(`halfway to Proxima: Barnard's star moves ${expShift.toFixed(2)}° (geometry from the catalogue), Vega ${expVega.toFixed(2)}°`,
    Math.abs(gotShift - expShift) < 0.01 * expShift + 0.01 && Math.abs(gotVega - expVega) < 0.01 * expVega + 0.01, `got ${gotShift.toFixed(3)}°, ${gotVega.toFixed(3)}°`));
  out.push(check('and the near star moves more than the far one', gotShift > 2 * gotVega, `${gotShift} vs ${gotVega}`));
  out.push(check('no page errors', errors.length === 0, errors.join(' | ')));
  await ctx.close();
  return out;
};
