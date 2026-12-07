// A star you have travelled to is a sun: it glows, and its label says how bright it is from there and
// how its light compares with the Sun's on Earth. The expected numbers are computed HERE from the
// catalogue (magnitude, parallax, position) and the Sun's published absolute magnitude.
import fs from 'node:fs';
import path from 'node:path';
import { open, ready3d, closeCard, check, DESKTOP, ROOT } from './lib.mjs';
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/near-stars.json'), 'utf8'));
const radii = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/star-radii.json'), 'utf8')).radii;
const bodies = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/bodies.json'), 'utf8'));
const R_SUN = 695700, discDeg = (r, d) => 2 * Math.asin(r / d) / D;
const PC_KM = 3.0856775814913673e13, AU_KM = 149597870.7, D = Math.PI / 180, M_V = 4.81, M_G = 4.67;
const SUN1AU = { V: M_V + 5 * Math.log10(AU_KM / PC_KM / 10), G: M_G + 5 * Math.log10(AU_KM / PC_KM / 10) };
const load = async (base, f) => import('data:text/javascript;base64,' + Buffer.from(await (await fetch(`${base}/${f}`)).text()).toString('base64'));
const star = n => data.stars.find(s => s.name === n);
const xyz = s => { const r = 1000 / s.parallax_mas * PC_KM; return [r * Math.cos(s.dec_deg * D) * Math.cos(s.ra_deg * D), r * Math.cos(s.dec_deg * D) * Math.sin(s.ra_deg * D), r * Math.sin(s.dec_deg * D)]; };
const flyTo = async (page, name) => {
  const val = name.startsWith('star:') ? name : await page.$$eval('#sh-to option', (o, n) => o.find(x => x.textContent.startsWith(n)).value, name);
  await page.selectOption('#sh-drive', 'w:9'); await page.selectOption('#sh-to', val); await page.click('#sh-launch'); await page.waitForTimeout(400);
  const after = await page.evaluate(() => { const x = window.boundarySkyShip(); return new Date((x.t0 + x.days + 2 + 2451545 - 2440587.5) * 864e5).toISOString().slice(0, 10); });
  await page.fill('#sky-date', after); await page.dispatchEvent('#sky-date', 'change'); await page.waitForTimeout(700);
  if (!(await page.evaluate(() => window.boundarySkyView().paused))) await page.click('#play-pause');
  await page.waitForTimeout(300);
};
const labels = page => page.evaluate(() => [...document.querySelectorAll('#labels .lbl')].filter(x => x.style.display !== 'none').map(x => x.textContent));
export default async ({ browser, base }) => {
  const out = [];
  // ---- the class, from the SERVED site, without a browser ----
  const THREE = await import('three'), { HostStars } = await load(base, 'host-stars.js');
  const A = star('Rigel Kentaurus'), dA = 1000 / A.parallax_mas * PC_KM;
  const mA = HostStars.magHere(A.mag, dA, AU_KM), wantA = A.mag + 5 * Math.log10(AU_KM / dA);
  // by hand: M_V = 0.01 - 5 log10(1.3475 / 10) = 4.36, so 10^(0.4 x (4.81 - 4.36)) = 1.5 Suns: alpha Cen A's known luminosity
  const rA = HostStars.lightRatio(mA, SUN1AU.V);
  out.push(check('α Centauri A from 1 AU: magnitude -27.2, and 1.5 times the Sun\'s light on Earth (its known luminosity)',
    Math.abs(mA - wantA) < 1e-12 && Math.abs(mA + 27.21) < 0.01 && rA > 1.45 && rA < 1.57, `${mA} ${rA}`));
  out.push(check('glow size: smallest at the threshold, grows with brightness, capped',
    HostStars.sizePx(-5) === 10 && HostStars.sizePx(-15) === 25 && HostStars.sizePx(-40) === 44 && HostStars.sizePx(3) === 10, [-5, -15, -40, 3].map(HostStars.sizePx).join()));
  const scene = { add() {} }, cand = (id, x, mag, extra = {}) => ({ id, name: id, km: { x, y: 0, z: 0 }, rKm: Math.abs(x), band: 'V', mag, colour: [1, 0.5, 0.25], ...extra });
  const far = 1e14;
  const hs = new HostStars({ THREE, scene, shell: 100, glow: null, sunMagAt1AU: SUN1AU },
    [cand('faint', far, 9), cand('b', -far, 0), cand('a', far + 3 * AU_KM, -1), cand('c', far * 2, 1), cand('d', -2 * far, 2), cand('nomag', far + AU_KM, null),
     cand('breathing', 3 * far, () => 4)]);
  const common = { cameraKm: { x: 0, y: 0, z: 0 }, centre: { x: 1, y: 2, z: 3 }, seen: d => d };
  out.push(check('no observer (home): nothing glows', hs.frame({ ...common, observerKm: null }).length === 0 && hs.points.every(p => !p.visible)));
  // beside the faint star (1 AU): it and its neighbour 'a' (2 AU away) and 'nomag' are near; 'nomag' has no magnitude
  const near = hs.frame({ ...common, observerKm: { x: far + AU_KM, y: 0, z: 0 } });
  const mFaint = 9 + 5 * Math.log10(AU_KM / far), mNear = -1 + 5 * Math.log10(2 * AU_KM / (far + 3 * AU_KM));
  out.push(check('beside a faint star: it and its close neighbour glow, brightest first; a star with no magnitude is skipped; the far ones do not glow',
    near.length === 2 && near[0].id === 'a' && near[1].id === 'faint' && Math.abs(near[0].mag - mNear) < 1e-9 && Math.abs(near[1].mag - mFaint) < 1e-9 &&
    hs.points[0].visible && hs.points[1].visible && !hs.points[2].visible, JSON.stringify(near.map(n => [n.id, n.mag]))));
  out.push(check('the glow sits on the sky sphere in the star\'s direction from the camera, in the star\'s colour',
    hs.points[0].position.toArray().join() === '101,2,3' && hs.points[0].material.color.toArray().map(v => +v.toFixed(3)).join() === '1,0.5,0.25', hs.points[0].position.toArray().join()));
  // a live magnitude (a function) is read each frame; at most MAX glow
  const many = new HostStars({ THREE, scene, shell: 100, glow: null, sunMagAt1AU: SUN1AU }, [1, 2, 3, 4, 5].map(k => cand('s' + k, far + k * AU_KM, () => k)));
  const m = many.frame({ ...common, observerKm: { x: far, y: 0, z: 0 } });
  out.push(check('five suns in range: only the 3 brightest glow, in order', m.length === 3 && m.map(x => x.id).join() === 's1,s2,s3', m.map(x => x.id).join()));
  out.push(check('wording: more than the Sun, a fraction of it, and no comparison at all for a merely brilliant star',
    /1\.5 times the Sun's light on Earth$/.test(`x, ${HostStars.ratioText(1.51)}`) && HostStars.ratioText(1 / 3139) === "1/3,139 of the Sun's light on Earth" &&
    /from here$/.test(new HostStars({ THREE, scene, shell: 1, glow: null, sunMagAt1AU: SUN1AU }, [cand('v', far, 0)]).frame({ ...common, observerKm: { x: far * 0.95, y: 0, z: 0 } })[0].label)));

  // the disc: true angular size 2 asin(R/d); none without a radius
  const sunDeg = HostStars.discDeg(R_SUN, AU_KM);
  let inside = false; try { HostStars.discDeg(10, 5); } catch (e) { inside = e instanceof RangeError; }
  const dh = new HostStars({ THREE, scene, shell: 100, glow: null, sunMagAt1AU: SUN1AU },
    [cand('withR', far, 0, { radiusKm: 1.224 * R_SUN }), cand('noR', -far, 0)]);
  const dd = dh.frame({ ...common, observerKm: { x: far - AU_KM, y: 0, z: 0 } });
  const d0 = dh.discs[0];
  out.push(check('disc: the Sun from Earth is 0.533°; a 1.224-Sun star from 1 AU is drawn on the sky sphere at exactly its angular size; none for a star without a radius; inside a star is refused',
    Math.abs(sunDeg - 0.5330) < 0.0005 && inside && dd.length === 1 && Math.abs(dd[0].discDeg - discDeg(1.224 * R_SUN, AU_KM)) < 1e-9 &&
    d0.visible && Math.abs(2 * Math.atan(d0.scale.x / 100) / D - dd[0].discDeg) < 1e-9 && d0.position.toArray().join() === dh.points[0].position.toArray().join() &&
    !dh.discs[1].visible, JSON.stringify({ sunDeg, dd: dd.map(x => [x.id, x.discDeg]) })));
  const noR = new HostStars({ THREE, scene, shell: 100, glow: null, sunMagAt1AU: SUN1AU }, [cand('noR', far, 0)]).frame({ ...common, observerKm: { x: far - AU_KM, y: 0, z: 0 } });
  out.push(check('a sun whose radius is not known says so, and gets no disc', /, its size is not known$/.test(noR[0].label) && noR[0].discDeg === null, noR[0].label));

  // the Cepheid light curve (cepheid.js, moved out of the page): brightest at phase 0, faintest at the end of the slow decline
  const { pulsationMag, magBrightness, CEPHEID_RISE_FRAC } = await load(base, 'cepheid.js');
  const P = { period_days: 5.366249, mag_bright: 3.48, mag_faint: 4.37 };
  out.push(check('Cepheid light curve: brightest at phase 0, faintest three quarters through, back to brightest after one period; 5 magnitudes = 1/100 of the light',
    pulsationMag(P, 0) === 3.48 && Math.abs(pulsationMag(P, 0.75 * P.period_days) - 4.37) < 1e-9 && CEPHEID_RISE_FRAC === 0.25 &&
    Math.abs(pulsationMag(P, 7 * P.period_days) - 3.48) < 1e-9 && pulsationMag(P, 0.5 * P.period_days) > 3.48 && pulsationMag(P, 0.5 * P.period_days) < 4.37 &&
    Math.abs(magBrightness(8.48, 3.48) - 0.01) < 1e-12, [0, 0.5, 0.75, 7].map(k => pulsationMag(P, k * P.period_days)).join()));

  // ---- in the page ----
  const { ctx, page, errors } = await open(browser, `${base}/index.html`, DESKTOP);
  await ready3d(page); await closeCard(page);
  out.push(check('at home no star is a sun (control)', (await page.evaluate(() => window.boundarySkyHosts())).length === 0));
  await page.evaluate(() => { document.getElementById('ship-panel').open = true; });
  await flyTo(page, 'Rigel Kentaurus');
  let h = await page.evaluate(() => window.boundarySkyHosts());
  // B's distance from the ship, from the catalogue alone: the ship is 1 AU short of A on the line from Earth, so within 1 AU of A
  const B = star('Toliman'), a3 = xyz(A), b3 = xyz(B), sepAB = Math.hypot(...a3.map((v, i) => v - b3[i]));
  out.push(check(`arrived at α Centauri A: it is a sun (magnitude ${wantA.toFixed(1)}, 1.5 Suns), and B is a second one, ${Math.round(sepAB / AU_KM)} AU away`,
    h.length === 2 && /Rigel Kentaurus/.test(h[0].name) && Math.abs(h[0].mag - wantA) < 0.001 && h[0].ratio > 1.45 && h[0].ratio < 1.57 && h[0].sizePx > 40 &&
    /Toliman/.test(h[1].name) && Math.abs(h[1].dKm - sepAB) < 1.01 * AU_KM && Math.abs(h[1].mag - (B.mag + 5 * Math.log10(h[1].dKm / (1000 / B.parallax_mas * PC_KM)))) < 1e-6 && h[1].sizePx < h[0].sizePx,
    JSON.stringify(h.map(x => [x.name, x.mag, x.dKm / AU_KM, x.sizePx, x.ratio]))));
  let L = await labels(page);
  out.push(check("its label in the sky says so, and replaces the plain name", L.some(t => /^Rigel Kentaurus \(α Cen A\): magnitude -27\.2 from here, 1\.5 times the Sun's light on Earth, disc 0\.65° \(the Sun from Earth: 0\.53°\)$/.test(t)) && !L.includes('Rigel Kentaurus (α Cen A)'), JSON.stringify(L)));
  // its disc, from the radius file and the distance the page reports: drawn at exactly that size
  const radA = radii[A.id].r_rsun * R_SUN, radB = radii[B.id].r_rsun * R_SUN;
  out.push(check(`α Centauri A's disc: ${discDeg(radA, h[0].dKm).toFixed(3)}° from 1 AU (radius ${radii[A.id].r_rsun} Suns, interferometry), drawn at that size; B's: ${(discDeg(radB, h[1].dKm) * 60).toFixed(2)}′`,
    h[0].discShown && Math.abs(h[0].discDeg - discDeg(radA, h[0].dKm)) < 1e-12 && Math.abs(h[0].discSeenDeg - h[0].discDeg) < 1e-6 && h[0].discDeg > 0.6 && h[0].discDeg < 0.7 &&
    h[1].discShown && Math.abs(h[1].discDeg - discDeg(radB, h[1].dKm)) < 1e-12 && Math.abs(h[1].discSeenDeg - h[1].discDeg) < 1e-6,
    JSON.stringify(h.map(x => [x.name, x.discDeg, x.discSeenDeg]))));
  await page.click('#sh-stop'); await page.waitForTimeout(500);
  out.push(check('ship taken off: no sun left', (await page.evaluate(() => window.boundarySkyHosts())).length === 0));

  // Proxima is its own sky object (not in the nearest-stars cloud): its own label must become the sun's
  await flyTo(page, 'star:proxima');
  h = await page.evaluate(() => window.boundarySkyHosts());
  const pg = data.stars.find(s => s.name === 'Proxima Centauri'), wantP = pg.mag + 5 * Math.log10(AU_KM / (1000 / pg.parallax_mas * PC_KM));
  const ratioP = 10 ** (-0.4 * (wantP - SUN1AU.G));
  L = await labels(page);
  out.push(check(`arrived at Proxima: magnitude ${wantP.toFixed(1)}, 1/${Math.round(1 / ratioP).toLocaleString('en')} of the Sun's light on Earth (Gaia band against the Sun in that band)`,
    h.length >= 1 && h[0].id === 'star:proxima' && Math.abs(h[0].mag - wantP) < 0.01 && Math.abs(h[0].ratio / ratioP - 1) < 0.01 &&
    L.some(t => t.startsWith('Proxima Centauri: magnitude -18.2 from here, 1/3,1')) && !L.includes('Proxima Centauri'), JSON.stringify({ h: h.map(x => [x.id, x.mag, x.ratio]), L })));
  const rP = bodies.proxima.radius_km;
  out.push(check(`Proxima's disc uses its measured radius (${(rP / R_SUN).toFixed(4)} Suns, bodies.json): ${(discDeg(rP, h[0].dKm) * 60).toFixed(1)}′ from 1 AU, and the label says so`,
    h[0].discShown && Math.abs(h[0].discDeg - discDeg(rP, h[0].dKm)) < 1e-12 && Math.abs(h[0].discSeenDeg - h[0].discDeg) < 1e-6 &&
    L.some(t => /^Proxima Centauri: .*, disc 4\.9′ \(the Sun from Earth: 0\.53°\)$/.test(t)), JSON.stringify({ d: h[0].discDeg, L })));
  const acen = h.find(x => /Rigel Kentaurus/.test(x.name));
  out.push(check('from Proxima, α Centauri A is brilliant (about magnitude -6.5) but no sun: it glows small and its label makes no comparison with sunlight',
    !!acen && acen.mag < -6 && acen.mag > -7 && acen.sizePx < 14 && / from here$/.test(acen.label), JSON.stringify(acen)));
  await page.click('#sh-stop'); await page.waitForTimeout(500);
  L = await labels(page);
  out.push(check("back home: Proxima's label is its plain name again", L.every(t => !/^Proxima Centauri: /.test(t)) && (await page.evaluate(() => window.boundarySkyHosts())).length === 0, JSON.stringify(L)));
  // Sirius: since one date and one distance (2026-12-07), its white-dwarf companion is a second sun at Sirius A
  await page.click('#sh-stop'); await page.waitForTimeout(300);
  await flyTo(page, 'Sirius A');
  h = await page.evaluate(() => window.boundarySkyHosts());
  const sBm = data.stars.find(s => s.name === 'Sirius B'), bAt = h.find(x => /Sirius B/.test(x.name));
  out.push(check(`at Sirius A, Sirius B is a second sun, about ${bAt ? (bAt.dKm / AU_KM).toFixed(0) : '?'} AU away (it was 6,856 AU and no sun before the distances were made one)`,
    h.length >= 2 && /^Sirius A/.test(h[0].name) && !!bAt && bAt.dKm / AU_KM > 7 && bAt.dKm / AU_KM < 33 &&
    Math.abs(bAt.mag - (sBm.mag + 5 * Math.log10(bAt.dKm / (1000 / sBm.parallax_mas * PC_KM)))) < 1e-6, JSON.stringify(h.map(x => [x.name, x.mag, x.dKm / AU_KM]))));
  // control: Vega has no radius here (a fast rotator, left out on purpose): a sun, but no disc, and the label says so
  await flyTo(page, 'Vega');
  h = await page.evaluate(() => window.boundarySkyHosts());
  out.push(check('at Vega (no radius in the file, on purpose): a sun with a glow, no disc, and the label says its size is not known',
    h.length >= 1 && /^Vega/.test(h[0].name) && !h[0].discShown && h[0].discDeg === null && /, its size is not known$/.test(h[0].label) && !radii[star('Vega').id],
    JSON.stringify(h.map(x => [x.name, x.discDeg, x.label]))));
  out.push(check('0 page errors', errors.length === 0, errors.join(' | ')));
  await ctx.close();
  return out;
};
