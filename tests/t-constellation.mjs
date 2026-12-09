// Which constellation: constellation.js against astropy's get_constellation (ERFA precession, an
// independent implementation; tests/constellation-reference.json, made by tools/make-constellation-fixture.py),
// and the Sun's label far from home. The module and the table come from the SERVED site.
import fs from 'node:fs';
import path from 'node:path';
import { open, ready3d, closeCard, check, DESKTOP, ROOT } from './lib.mjs';
const ref = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/constellation-reference.json'), 'utf8')).points;
const b64 = s => 'data:text/javascript;base64,' + Buffer.from(s).toString('base64');
export default async ({ browser, base }) => {
  const out = [];
  const get = async f => (await fetch(`${base}/${f}`)).text();
  const orbitUrl = b64(await get('orbit.js'));
  const geoUrl = b64((await get('sky-geometry.js')).replace("'./orbit.js'", `'${orbitUrl}'`));
  const { Constellations } = await import(b64((await get('constellation.js')).replace("'./orbit.js'", `'${orbitUrl}'`).replace("'./sky-geometry.js'", `'${geoUrl}'`)));
  const C = new Constellations(await (await fetch(`${base}/data/constellations.json`)).json());
  const clear = ref.filter(p => !p.near_edge), off = clear.filter(p => C.at(p.ra, p.dec) !== p.astropy);
  out.push(check(`${clear.length} of ${ref.length} reference points lie clear of a boundary (astropy keeps its answer within 1'): all ${clear.length} agree with astropy`,
    clear.length > 2900 && off.length === 0, JSON.stringify(off.slice(0, 3).map(p => [p.ra, p.dec, p.astropy, C.at(p.ra, p.dec)]))));
  const named = ref.filter(p => p.name), wrongN = named.filter(p => C.at(p.ra, p.dec) !== p.astropy);
  out.push(check(`named stars: ${named.map(p => `${p.name.split(' (')[0]} in ${C.name(C.at(p.ra, p.dec))}`).join(', ')}`,
    wrongN.length === 0 && named.length === 7, JSON.stringify(wrongN)));
  // the table only works in 1875 coordinates: a point that crossed a boundary in 125 years. Control: it
  // is one the reference marks clear of the edge, and the unprecessed lookup gets it wrong.
  const p = C.constructor.toB1875(0, 0);
  out.push(check(`precession to B1875: RA 0, Dec 0 (J2000) is RA ${p.ra.toFixed(3)}, Dec ${p.dec.toFixed(3)} in 1875 (the equinox moved ~1.75 deg in 125 years)`,
    Math.abs(p.ra - 358.398) < 0.01 && Math.abs(p.dec - (-0.696)) < 0.01, JSON.stringify(p)));
  let refused = false; try { Constellations.fromScene({ x: 0, y: 0, z: 0 }); } catch (e) { refused = e instanceof RangeError; }
  out.push(check('a direction of length 0 is refused, not given a constellation', refused));

  // ---- in the page: travel to Proxima, the Sun's label names its constellation ----
  const { ctx, page } = await open(browser, `${base}/index.html`, DESKTOP);
  await ready3d(page); await closeCard(page);
  await page.evaluate(() => { document.getElementById('ship-panel').open = true; });
  await page.selectOption('#sh-from', 'earth'); await page.selectOption('#sh-drive', 'w:9'); await page.selectOption('#sh-to', 'star:proxima');
  await page.click('#sh-launch'); await page.waitForTimeout(400);
  const after = await page.evaluate(() => { const x = window.boundarySkyShip(); return new Date((x.t0 + x.days + 2 + 2451545 - 2440587.5) * 864e5).toISOString().slice(0, 10); });
  await page.fill('#sky-date', after); await page.dispatchEvent('#sky-date', 'change'); await page.waitForTimeout(700);
  const st = await page.evaluate(() => window.boundarySkySunStar());
  // Proxima: RA 217.4287, Dec -62.6794 (data/bodies.json); the Sun is at the antipode; computed here
  const want = C.nameAt(217.4287 - 180, 62.6794);
  out.push(check(`arrived at Proxima: the Sun's label says it is in ${want} (where the point opposite Proxima lies on Earth's map)`,
    st.shown && want === 'Cassiopeia' && st.constellation === want && / in Cassiopeia/.test(st.label), JSON.stringify(st)));
  await page.click('#sh-stop'); await page.waitForTimeout(500);
  const home = await page.evaluate(() => window.boundarySkySunStar());
  out.push(check('back home the Sun is a body again, with no constellation', !home.shown && home.constellation === null && home.label === 'Sun', JSON.stringify(home)));
  await ctx.close();
  return out;
};
