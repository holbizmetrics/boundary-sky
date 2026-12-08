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
  // the class's own rule, without a browser: a Doppler tint never sticks -- after a frame with a boost,
  // a frame without one puts every star back on its catalogue colour
  {
    // load the class from the SERVED site (where a planted bug lives), not from the repo: importing the
    // repo file made this check blind to its own mutant (2026-12-01). near-stars.js imports nothing.
    const src = await (await fetch(`${base}/near-stars.js`)).text();
    const THREE = await import('three'), { NearStars } = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
    const scene = { add() {} }, starDir = sp => { const a = sp.ra_deg * D, d = sp.dec_deg * D; return { x: Math.cos(d) * Math.cos(a), y: Math.sin(d), z: Math.cos(d) * Math.sin(a) }; };
    const skyDir = (f, t) => { const x = t.x - f.x, y = t.y - f.y, z = t.z - f.z, n = Math.hypot(x, y, z); return { x: x / n, y: y / n, z: z / n }; };
    const ns = new NearStars(data, { THREE, scene, starDir, skyDir, u: k => k / 1000, shell: 2.5e8 });
    const col = () => Array.from(ns.cloud.geometry.attributes.color.array);
    const base0 = col(), common = { visible: true, observerKm: { x: 1e12, y: 0, z: 0 }, ladderRadius: null, seen: (d, b) => b ? { x: d.x, y: d.y, z: d.z } : d, doppler: (c, b) => 1 / (Math.sqrt(1 - b * b) ** -1 * (1 - b * c)) };
    ns.frame({ ...common, boost: { n: { x: 1, y: 0, z: 0 }, beta: 0.9 } }); const tinted = col();
    ns.frame({ ...common, boost: null }); const after = col();
    const changed = tinted.some((v, i) => Math.abs(v - base0[i]) > 1e-6), back = after.every((v, i) => Math.abs(v - base0[i]) < 1e-6);
    out.push(check('NearStars: a boost tints the stars, and the next unboosted frame restores every catalogue colour', changed && back, JSON.stringify({ changed, back })));
  }
  // sky-geometry.js (moved out of the page 2026-12-02): the distance-ladder scale is the one the README
  // states -- 600 scene units per decade of km above 100,000 km, which puts Proxima at about 5162
  {
    const src = await (await fetch(`${base}/sky-geometry.js`)).text(), orbitSrc = await (await fetch(`${base}/orbit.js`)).text();
    const orbitUrl = 'data:text/javascript;base64,' + Buffer.from(orbitSrc).toString('base64');
    const g = await import('data:text/javascript;base64,' + Buffer.from(src.replace("'./orbit.js'", `'${orbitUrl}'`)).toString('base64'));
    const prox = g.ladderRadius(4.0175e13);
    out.push(check('distance ladder: 1e6 km is one decade (600 units), the floor is 0, Proxima sits at about 5162 (README)',
      Math.abs(g.ladderRadius(1e6) - 600) < 1e-9 && g.ladderRadius(1e5) === 0 && g.ladderRadius(0) === 0 && Math.abs(prox - 5162) < 1, `${g.ladderRadius(1e6)} ${prox}`));
  }
  // one date, no star twice, and one distance per star system (operator rulings 2026-12-07/08; tools/align-near-stars.py).
  // Read from the SERVED site, not the repo: a planted data bug lives in the served copy (both planted bugs
  // for these checks got through when they read the repo file, 2026-12-07).
  {
    const data = await (await fetch(`${base}/data/near-stars.json`)).json();
    const PCK = 3.0856775814913673e13, AUK = 149597870.7, xyz = s => vec(s.ra_deg, s.dec_deg, 1000 / s.parallax_mas * PCK);
    const sep = (a, b) => { const p = xyz(data.stars.find(s => s.name === a)), q = xyz(data.stars.find(s => s.name === b)); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) / AUK; };
    const simbad = data.stars.filter(s => s.id.startsWith('simbad:'));
    out.push(check(`every position is for J2016.0; the ${simbad.length} SIMBAD stars were moved there by their own measured proper motion, and keep their J2000 values`,
      data.stars.every(s => String(s.epoch).startsWith('J2016')) && simbad.length === 10 && simbad.every(s => s.pm_mas_yr && /proper motion: \d{4}/.test(s.pm_source) && typeof s.ra_j2000_deg === 'number'),
      JSON.stringify(simbad.filter(s => !s.pm_mas_yr).map(s => s.name))));
    const sB = data.stars.find(s => s.name === 'Sirius B'), sA = data.stars.find(s => s.name === 'Sirius A');
    // Sirius B's orbit (Bond et al. 2017): a = 19.8 AU, e = 0.59 -> between 8.1 and 31.5 AU from A
    out.push(check(`Sirius A and B: one distance (A's Hipparcos ${sA.parallax_mas} mas; B keeps its own Gaia ${sB.parallax_own_mas} mas on record), ${sep('Sirius A', 'Sirius B').toFixed(1)} AU apart, inside their orbit's 8-32 AU`,
      sB.parallax_mas === sA.parallax_mas && sB.parallax_own_mas === 374.4896 && /operator rulings? 2026-12-07/.test(sB.parallax_note) && sep('Sirius A', 'Sirius B') > 8 && sep('Sirius A', 'Sirius B') < 32,
      JSON.stringify({ sep: sep('Sirius A', 'Sirius B') })));
    // no star twice, and one distance per system (operator ruling 2026-12-08). Recomputed here from the
    // positions alone; the 'system' field the tool writes is NOT trusted.
    const arcsec = (a, b) => { const p = vec(a.ra_deg, a.dec_deg, 1), q = vec(b.ra_deg, b.dec_deg, 1);
      return Math.acos(Math.max(-1, Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2]))) * 180 / Math.PI * 3600; };
    const gaia = data.stars.filter(s => s.id.startsWith('gaia:'));
    const twins = simbad.filter(sb => gaia.some(g => arcsec(sb, g) < 5 && Math.abs(sb.mag - g.mag) < 0.5)).map(s => s.name);
    const rem = data._source.removed_duplicates || [];
    out.push(check(`no star twice: no SIMBAD star sits within 5 arcsec and 0.5 mag of a Gaia star (SIMBAD's "70 Oph" was Gaia's "70 Oph A", removed and listed)`,
      twins.length === 0 && rem.some(r => r.name === '70 Oph' && r.same_as === '70 Oph A') && !data._source.bright_added_from_simbad.includes('70 Oph'),
      JSON.stringify({ twins, rem })));
    const parent = data.stars.map((_, i) => i), find = i => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
    for (let i = 0; i < data.stars.length; i++) for (let j = i + 1; j < data.stars.length; j++)
      if (arcsec(data.stars[i], data.stars[j]) < 300) parent[find(i)] = find(j);
    const groups = {}; data.stars.forEach((s, i) => (groups[find(i)] ||= []).push(s));
    const sys = Object.values(groups).filter(g => g.length > 1);
    const bad = sys.filter(g => { const top = g.reduce((a, b) => (b.mag ?? 99) < (a.mag ?? 99) ? b : a);
      return g.some(m => m.parallax_mas !== top.parallax_mas || (m !== top && typeof m.parallax_own_mas !== 'number')); }).map(g => g.map(m => m.name));
    const nIn = sys.reduce((n, g) => n + g.length, 0);
    out.push(check(`one distance per system: ${sys.length} groups (${nIn} stars) lie within 300 arcsec of each other; every member has its brightest member's parallax and keeps its own on record`,
      sys.length >= 40 && bad.length === 0, JSON.stringify(bad.slice(0, 5))));
    const w = sep('Wolf 424 A', 'Wolf 424 B'), o = sep('70 Oph A', '70 Oph B');
    out.push(check(`close pairs are close in depth too: Wolf 424 A-B ${w.toFixed(1)} AU (was 30,515), 70 Oph A-B ${o.toFixed(1)} AU (both under 100)`,
      w < 100 && o < 100, JSON.stringify({ w, o })));
  }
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
  // the sky is drawn around the CAMERA (since 2026-12-01), so a drawn angle is the true one from there; from
  // near Earth that equals the catalogue's to well under 0.01 deg (Barnard's parallax is 0.55 arcsec). Before,
  // the sphere sat around the Sun and the camera off its centre: up to 0.068 deg was allowed here.
  out.push(check(`near the Sun: Barnard's star to Vega is ${exp0.toFixed(3)}° apart, as the catalogue says (drawn within 0.01°)`,
    Math.abs(got0 - exp0) < 0.01, `got ${got0.toFixed(4)}°, off by ${Math.abs(got0 - exp0).toFixed(4)}°`));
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
  // the station toward any nearest star: Sirius A, halfway; then a distance past the star is refused and the
  // refusal STAYS readable while the station is deployed (it used to flash for one frame and vanish)
  await page.click('#st-remove');
  const sir = await page.$$eval('#st-star option', o => (o.find(x => x.textContent.startsWith('Sirius A')) || {}).value);
  out.push(check("the station's star list offers the nearest stars (Sirius A among them)", !!sir));
  if (!sir) { await ctx.close(); return out; }
  await page.selectOption('#st-star', sir); const half = await page.inputValue('#st-ly');
  await page.click('#st-deploy'); await page.waitForTimeout(300);
  const ok = await page.textContent('#st-status');
  out.push(check(`station toward Sirius A (a nearest star), halfway at ${half} ly`, !!sir && ok.includes('Sirius A') && ok.includes(half + ' light-years out'), ok));
  await page.fill('#st-ly', '9'); await page.click('#st-deploy'); await page.waitForTimeout(1500);
  const refused = await page.textContent('#st-status');
  out.push(check('9 ly toward Sirius A (8.6 ly away) is refused, and the reason is still there 1.5 s later', refused.includes('less than 8.6') && refused.includes('Sirius A'), refused));
  await page.fill('#st-ly', '2'); await page.click('#st-deploy'); await page.waitForTimeout(300);
  out.push(check('a valid deploy right after replaces the refusal at once', (await page.textContent('#st-status')).includes('2 light-years out')));
  out.push(check('no page errors', errors.length === 0, errors.join(' | ')));
  await ctx.close();
  return out;
};
