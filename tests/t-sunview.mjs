// The view back at the Sun: far from home the Sun is one star among the others, as bright as its
// light still is at that distance; the stars around you brighten the same way; and one button turns
// the view to the Sun. The expected magnitudes are computed HERE from the catalogue distance and the
// published absolute magnitude, not read back from the page.
import fs from 'node:fs';
import path from 'node:path';
import { open, ready3d, closeCard, check, DESKTOP, ROOT } from './lib.mjs';
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/near-stars.json'), 'utf8'));
const bodies = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/bodies.json'), 'utf8'));
const PC_KM = 3.0856775814913673e13, AU_KM = 149597870.7, D = Math.PI / 180, M_V = 4.81;
const load = async (base, f) => import('data:text/javascript;base64,' + Buffer.from(await (await fetch(`${base}/${f}`)).text()).toString('base64'));
const lum = c => c[0] + c[1] + c[2];
export default async ({ browser, base }) => {
  const out = [];
  // ---- the two classes, from the SERVED site (where a planted bug lives), without a browser ----
  const THREE = await import('three'), { SunAsStar } = await load(base, 'sun-star.js'), { NearStars } = await load(base, 'near-stars.js');
  const m1au = SunAsStar.apparentMag(AU_KM), m10 = SunAsStar.apparentMag(10 * PC_KM);
  // -26.76 = 4.81 - 31.572 (5 log10 of 10 pc in AU); worked by hand, and it is the Sun's known V magnitude
  out.push(check('magnitude law: from 10 pc the Sun has its absolute magnitude 4.81; from 1 AU it is -26.76',
    Math.abs(m10 - M_V) < 1e-12 && Math.abs(m1au - (-26.762)) < 0.001, `${m10} ${m1au}`));
  let refused = false; try { SunAsStar.apparentMag(-1); } catch (e) { refused = e instanceof RangeError; }
  out.push(check('a distance of zero or less is refused with a reason', refused));
  const scene = { add() {} }, ss = new SunAsStar({ THREE, scene, colourOf: NearStars.colourOf, shell: 100 });
  ss.frame({ show: true, observerKm: { x: 1.3 * PC_KM, y: 0, z: 0 }, centre: { x: 5, y: 6, z: 7 }, dir: { x: 0, y: 1, z: 0 } });
  const near = ss.marker.material.color.toArray(), pos = ss.marker.position.toArray(), lblNear = ss.labelText();
  ss.frame({ show: true, observerKm: { x: 300 * PC_KM, y: 0, z: 0 }, centre: { x: 0, y: 0, z: 0 }, dir: { x: 1, y: 0, z: 0 } });
  const far = ss.marker.material.color.toArray(), lblFar = ss.labelText();
  out.push(check('the point sits on the sky sphere in the given direction, and dims with distance (1.3 pc vs 300 pc)',
    pos.join() === '5,106,7' && lum(far) < lum(near) * 0.6, JSON.stringify({ pos, near, far })));
  out.push(check('the label gives the magnitude from there, and says when the Sun is too faint for the naked eye',
    /magnitude 0\.4 from here/.test(lblNear) && !/too faint/.test(lblNear) && /magnitude 12\.2/.test(lblFar) && /too faint/.test(lblFar), `${lblNear} | ${lblFar}`));
  ss.frame({ show: false });
  out.push(check('not far out: hidden, no magnitude, plain label', !ss.visible && ss.mag === null && ss.labelText() === 'Sun'));

  const starDir = sp => { const a = sp.ra_deg * D, d = sp.dec_deg * D; return { x: Math.cos(d) * Math.cos(a), y: Math.sin(d), z: Math.cos(d) * Math.sin(a) }; };
  const skyDir = (f, t) => { const x = t.x - f.x, y = t.y - f.y, z = t.z - f.z, n = Math.hypot(x, y, z); return { x: x / n, y: y / n, z: z / n }; };
  const ns = new NearStars(data, { THREE, scene, starDir, skyDir, u: k => k / 1000, shell: 2.5e8 });
  const iB = ns.stars.findIndex(s => s.name === "Barnard's star"), B = ns.stars[iB];
  const colOf = i => { const a = ns.cloud.geometry.attributes.color; return [a.getX(i), a.getY(i), a.getZ(i)]; };
  const common = { visible: true, observerKm: { x: 0, y: 0, z: 0 }, ladderRadius: null, boost: null, seen: d => d, doppler: () => 1 };
  ns.frame(common); const home = colOf(iB);
  const by = { x: B.km.x + AU_KM, y: B.km.y, z: B.km.z };
  ns.frame({ ...common, brightFromKm: by }); const there = colOf(iB), mThere = ns.magFrom(B, by);
  ns.frame(common); const back = colOf(iB);
  // by hand: 8.194 + 5 log10(1 AU / 1.828 pc) = 8.194 - 27.88 = about -19.7
  out.push(check("Barnard's star (magnitude 8.2 from home) seen from 1 AU beside it: about magnitude -19.7, drawn brighter; back home it is the catalogue's again",
    Math.abs(mThere - (B.mag + 5 * Math.log10(AU_KM / B.rKm))) < 1e-9 && mThere < -19 && mThere > -20.5 && lum(there) > lum(home) * 1.3 && back.every((v, i) => Math.abs(v - home[i]) < 1e-6),
    JSON.stringify({ mThere, home, there, back })));

  // ---- in the page: fly to Proxima (warp 9), arrive, look back ----
  const { ctx, page, errors } = await open(browser, `${base}/index.html`, DESKTOP);
  await ready3d(page); await closeCard(page);
  await page.evaluate(() => { document.getElementById('ship-panel').open = true; });
  await page.selectOption('#focus-select', 'sun'); await page.waitForTimeout(300);
  await page.click('#sh-sun'); await page.waitForTimeout(200);
  out.push(check('riding with the Sun, the button says so instead of turning the view',
    /riding with the Sun/.test(await page.textContent('#sh-status')), await page.textContent('#sh-status')));
  await page.selectOption('#sh-from', 'earth'); await page.selectOption('#sh-drive', 'w:9'); await page.selectOption('#sh-to', 'star:proxima');
  await page.click('#sh-launch'); await page.waitForTimeout(400);
  const after = await page.evaluate(() => { const x = window.boundarySkyShip(); return new Date((x.t0 + x.days + 2 + 2451545 - 2440587.5) * 864e5).toISOString().slice(0, 10); });
  await page.fill('#sky-date', after); await page.dispatchEvent('#sky-date', 'change'); await page.waitForTimeout(700);
  if (!(await page.evaluate(() => window.boundarySkyView().paused))) await page.click('#play-pause');
  await page.waitForTimeout(300);
  const st = await page.evaluate(() => window.boundarySkySunStar());
  const want = M_V + 5 * Math.log10(bodies.proxima.star_position.distance_km / PC_KM / 10);   // 1 AU short changes it by 0.00002
  out.push(check(`arrived at Proxima: the Sun is drawn as a star of magnitude ${want.toFixed(2)} (from the catalogue distance)`,
    st.shown && Math.abs(st.mag - want) < 0.001, JSON.stringify(st)));
  const lbl = await page.evaluate(() => [...document.querySelectorAll('#labels .lbl')].filter(x => x.style.display !== 'none').map(x => x.textContent));
  const fwd = async () => page.evaluate(() => { const v = window.boundarySkyView(), s = window.boundarySkySky().sun;
    const f = v.target.map((t, i) => t - v.cam[i]), n = Math.hypot(...f); return (f[0] * s.x + f[1] * s.y + f[2] * s.z) / n; });
  const before = await fwd();
  await page.click('#sh-sun'); await page.waitForTimeout(400);
  const aft = await fwd(), status = await page.textContent('#sh-status');
  const lbl2 = await page.evaluate(() => [...document.querySelectorAll('#labels .lbl')].filter(x => x.style.display !== 'none').map(x => x.textContent));
  // from outside the ship sits in the middle of the view, so the Sun is put 3 degrees above it: cos 3 deg = 0.99863
  const sunY = await page.evaluate(() => { const e = [...document.querySelectorAll('#labels .lbl')].find(x => /^Sun: /.test(x.textContent) && x.style.display !== 'none'); return e ? parseFloat(e.style.top) : null; });
  out.push(check('"look at the Sun" turns the view: the Sun was off to the side (control), now it is 3 degrees from the middle, above the ship',
    before < 0.99 && Math.abs(aft - Math.cos(3 * D)) < 1e-5 && sunY !== null && sunY < 400 - 10, JSON.stringify({ before, aft, sunY })));
  out.push(check('the button reports the magnitude, and the Sun\'s name is in the sky with it, beside the ship\'s',
    /magnitude 0\.4 from here \(4\.2\d ly\)/.test(status) && lbl2.some(t => /^Sun: magnitude 0\.4 from here/.test(t)) && lbl2.some(t => /^ship: arrived/.test(t)),
    JSON.stringify({ status, lbl, lbl2 })));
  // the stars around you: Rigil Kentaurus (alpha Cen A), 0.2 ly from Proxima, is far brighter from here
  const names = ['Rigel Kentaurus', "Barnard's star"];
  const here = await page.evaluate(n => n.map(x => window.boundarySkyNearColour(x)), names);
  const cat = names.map(n => NearStars.colourOf(data.stars.find(s => s.name === n)));
  out.push(check("from Proxima, Barnard's star (now 6.5 ly away instead of 6.0) is drawn a little fainter than from home; α Centauri A, already at the brightest the drawing goes, stays there",
    lum(here[1]) < lum(cat[1]) - 1e-4 && lum(here[1]) > lum(cat[1]) * 0.9 && Math.abs(lum(here[0]) - lum(cat[0])) < 1e-6,
    JSON.stringify({ here, cat })));
  // back home (ship taken off): the Sun is a body again, the stars have their catalogue brightness
  await page.click('#sh-stop'); await page.waitForTimeout(600);
  const home2 = await page.evaluate(n => ({ sun: window.boundarySkySunStar(), col: window.boundarySkyNearColour(n) }), names[1]);
  out.push(check('ship taken off: the Sun is no longer a star point, and the stars are back at their catalogue brightness',
    !home2.sun.shown && home2.sun.label === 'Sun' && home2.col.every((v, i) => Math.abs(v - cat[1][i]) < 1e-6), JSON.stringify(home2)));

  // on board a fast ship: the button turns to where the crew SEES the Sun (aberration), not where it is
  await page.selectOption('#sh-drive', 'e:1'); await page.fill('#sh-mass', '500'); await page.selectOption('#sh-to', 'star:proxima');
  await page.click('#sh-launch'); await page.waitForTimeout(400);
  const mid = await page.evaluate(() => { const x = window.boundarySkyShip(); return new Date((x.t0 + x.days / 2 + 2451545 - 2440587.5) * 864e5).toISOString().slice(0, 10); });
  await page.fill('#sky-date', mid); await page.dispatchEvent('#sky-date', 'change'); await page.waitForTimeout(600);
  if (!(await page.evaluate(() => window.boundarySkyView().paused))) await page.click('#play-pause');
  await page.click('#sh-view'); await page.waitForTimeout(500);
  const b0 = await fwd(), beta = await page.evaluate(() => (window.boundarySkyShip().boost || {}).beta);
  await page.click('#sh-sun'); await page.waitForTimeout(400);
  const b1 = await fwd();
  out.push(check('on board at near light speed: before, the crew looks ahead and the Sun is behind (control); after, the Sun is straight ahead',
    beta > 0.9 && b0 < 0 && b1 > 0.999999, JSON.stringify({ beta, b0, b1 })));
  // on board the Sun is exactly straight ahead, and named there (the page is 800 px high: the middle is 400)
  const sunL = await page.evaluate(() => { const e = [...document.querySelectorAll('#labels .lbl')].find(x => /^Sun: /.test(x.textContent) && x.style.display !== 'none'); return e ? [parseFloat(e.style.left), parseFloat(e.style.top)] : null; });
  out.push(check("on board, looking back: the Sun's name stands in the middle of the view", !!sunL && Math.abs(sunL[0] - 640) < 2 && Math.abs(sunL[1] - 400) < 2, JSON.stringify(sunL)));
  out.push(check('0 page errors', errors.length === 0, errors.join(' | ')));
  await ctx.close();
  return out;
};
