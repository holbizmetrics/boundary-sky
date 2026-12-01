// The station (step 1) and go-to-body navigation.
import { open, ready3d, closeCard, check, DESKTOP, PHONE } from './lib.mjs';
async function planetLabel(page) {
  return page.evaluate(() => { const l = [...document.querySelectorAll('#labels .lbl')].find(e => e.style.display !== 'none' &&
    !['Sun', 'Station (viewpoint)'].includes(e.textContent) && !e.classList.contains('star') &&
    !e.classList.contains('craft') && !e.classList.contains('fly'));   // probes are not followable yet
    return l ? { name: l.textContent, x: parseFloat(l.style.left), y: parseFloat(l.style.top) } : null; });
}
const following = page => page.evaluate(() => document.getElementById('focus-select').selectedOptions[0].textContent);
export default async ({ browser, base }) => {
  const out = [];
  // the class's own rules, without a browser, loaded from the SERVED site (so a planted bug reaches it)
  {
    const src = await (await fetch(`${base}/station.js`)).text();
    const { Station } = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
    const world = { GM: () => 398600.435436, bodyPosKm: () => ({ x: 0, y: 0, z: 0 }), radiusOf: () => 6371, nameOf: () => 'Earth' };
    const st = new Station(world);
    const inside = st.deployOrbit('earth', 6000, 0), ok = st.deployOrbit('earth', 20000, 0);
    out.push(check('Station: an orbit inside the body is refused with the reason; outside it is accepted',
      /inside Earth/.test(inside || '') && ok === null && st.deployed, `${inside} / ${ok}`));
    out.push(check('Station: 20,000 km around Earth = one orbit every 7.82 hours (the station page says so)', Math.abs(st.periodDays * 24 - 7.82) < 0.005, st.periodDays * 24));
    const tgt = { name: 'Proxima', km: { x: 4.0175e13, y: 0, z: 0 }, ly: 4.2465 };
    const r0 = st.deployToward('star:proxima', tgt, 0), r5 = st.deployToward('star:proxima', tgt, 5), r2 = st.deployToward('star:proxima', tgt, 2.12325);
    out.push(check('Station: toward a star, 0 ly and beyond the star are refused, halfway is accepted', /more than 0/.test(r0 || '') && /4\.2465/.test(r5 || '') && r2 === null && st.mode === 'toward', `${r0} | ${r5} | ${r2}`));
    st.view = 'body'; const seq = [st.cycleView(), st.cycleView(), st.cycleView()].join(' -> ');
    out.push(check('Station: view cycles outside -> inside -> body', seq === 'outside -> inside -> body', seq));
  }
  let { ctx, page, errors } = await open(browser, `${base}/index.html`, DESKTOP);
  await ready3d(page); await closeCard(page);
  await page.click('#station-panel summary');
  const V = () => page.evaluate(() => window.boundarySkyView());
  await page.fill('#st-radius', '100'); await page.click('#st-deploy');
  out.push(check('a radius inside Earth is refused', (await page.textContent('#st-status')).includes('inside Earth')));
  await page.fill('#st-radius', '20000'); await page.click('#st-deploy'); await page.waitForTimeout(600);
  const st = await page.textContent('#st-status');
  out.push(check('deployed in orbit, period from GM (7.82 hours at 20,000 km)', st.includes('7.82 hours'), st));
  out.push(check('view switches to outside', (await page.textContent('#st-view')) === 'view: outside'));
  await page.click('#st-view'); await page.waitForTimeout(500); const i1 = await V();
  out.push(check('inside: eye 1 km from the station, clock says so', Math.abs(i1.dist - 0.001) < 1e-6 && (await page.textContent('#clock')).startsWith('inside the station')));
  await page.keyboard.press('+'); const i2 = await V();
  out.push(check('inside: zoom is locked', Math.abs(i2.dist - i1.dist) < 1e-9));
  await page.click('#st-view'); await page.waitForTimeout(300);
  out.push(check('view cycles back to off', (await page.textContent('#st-view')) === 'view: off'));
  await page.click('#st-remove');
  out.push(check('take off removes it', (await page.textContent('#st-status')) === 'No station deployed.'));
  // step 2: toward a star -- the sky is drawn from the station
  await page.selectOption('#st-where', 'toward');
  await page.fill('#st-ly', '5'); await page.click('#st-deploy');
  out.push(check('toward Proxima: a distance beyond the star is refused', (await page.textContent('#st-status')).includes('less than 4.2465')));
  await page.fill('#st-ly', '2.12325'); await page.click('#st-deploy'); await page.waitForTimeout(400);
  await page.click('#st-view'); await page.waitForTimeout(800);
  const sky = await page.evaluate(() => window.boundarySkySky());
  const deg = (a, c) => Math.acos(Math.max(-1, Math.min(1, a.x * c.x + a.y * c.y + a.z * c.z))) * 180 / Math.PI;
  out.push(check('halfway to Proxima: Proxima and the Sun in opposite directions (180 deg)', Math.abs(deg(sky.proxima, sky.sun) - 180) < 0.01, deg(sky.proxima, sky.sun)));
  out.push(check('halfway to Proxima: the Sun is drawn as a star and labelled, the view starts on it',
    sky.sunMarker && (await page.evaluate(() => window.boundarySkyLabels.sun)) === 'shown'));
  out.push(check('at the station, the true-scale hint is hidden', !(await page.isVisible('#scale-hint'))));
  await page.click('#st-remove');
  out.push(check('no page errors', errors.length === 0, errors.join(' | ')));
  await ctx.close();
  for (const how of ['double-click', 'G key', 'middle-click']) {
    ({ ctx, page } = await open(browser, `${base}/index.html`, DESKTOP));
    await ready3d(page); await closeCard(page);
    if (!(await page.isVisible('#focus-select'))) await page.click('#hud-toggle');
    await page.selectOption('#focus-select', 'sun'); await page.evaluate(() => document.activeElement.blur()); await page.waitForTimeout(1200);
    const t = await planetLabel(page);
    if (!t) { out.push(check(`${how}: a planet label to aim at`, false, 'none on screen')); await ctx.close(); continue; }
    if (how === 'double-click') await page.mouse.dblclick(t.x + 2, t.y + 1);
    else if (how === 'G key') { await page.mouse.move(t.x + 2, t.y + 1); await page.keyboard.press('g'); }
    else await page.mouse.click(t.x + 2, t.y + 1, { button: 'middle' });
    await page.waitForTimeout(500);
    out.push(check(`${how} near ${t.name} flies there`, (await following(page)) === t.name, await following(page)));
    await ctx.close();
  }
  ({ ctx, page } = await open(browser, `${base}/index.html`, PHONE));
  await ready3d(page); await closeCard(page, true);
  await page.tap('#hud-toggle'); await page.selectOption('#focus-select', 'sun'); await page.tap('#hud-toggle'); await page.waitForTimeout(1200);
  const t = await planetLabel(page);
  if (t) { await page.touchscreen.tap(t.x + 2, t.y); await page.waitForTimeout(120); await page.touchscreen.tap(t.x + 2, t.y); await page.waitForTimeout(500); }
  out.push(check(`phone: double-tap near ${t ? t.name : '(none)'} flies there`, t && (await following(page)) === t.name));
  await ctx.close();
  return out;
};
