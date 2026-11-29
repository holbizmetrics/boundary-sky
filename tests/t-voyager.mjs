// Voyager 1 and 2: both probes labelled with distance and light-time, the flybys appear when you
// zoom in, and the spacecraft switch really hides them.
import { open, ready3d, closeCard, check, DESKTOP } from './lib.mjs';
export default async ({ browser, base }) => {
  const out = [];
  const { ctx, page, errors } = await open(browser, `${base}/index.html`, DESKTOP);
  await ready3d(page); await closeCard(page);
  if (!(await page.isVisible('#focus-select'))) await page.click('#hud-toggle');
  await page.selectOption('#focus-select', 'sun'); await page.click('#hud-toggle'); await page.mouse.click(1200, 700);
  for (let i = 0; i < 6; i++) await page.keyboard.press('-');
  await page.waitForTimeout(1000);
  const lbl = () => page.evaluate(() => window.boundarySkyLabels);
  let w = await lbl();
  const texts = await page.evaluate(() => [...document.querySelectorAll('#labels .lbl.craft')].filter(e => e.style.display !== 'none').map(e => e.textContent));
  out.push(check('zoomed out: both Voyagers labelled', w.__voyager_1 === 'shown' && w.__voyager_2 === 'shown', JSON.stringify(w)));
  out.push(check('labels give distance and light-time', texts.length === 2 && texts.every(t => / AU · light takes [\d.]+ h /.test(t)), texts.join(' | ')));
  out.push(check('Voyager 1 is the farther one (172.5 AU)', texts.some(t => t.startsWith('Voyager 1 · 172.5 AU'))));
  // follow a probe: double-click its label, then the list, then the fallback before launch
  const pos = await page.evaluate(() => { const e = [...document.querySelectorAll('#labels .lbl.craft')].find(x => x.textContent.startsWith('Voyager 1') && x.style.display !== 'none');
    return e ? [parseFloat(e.style.left), parseFloat(e.style.top)] : null; });
  if (pos) { await page.mouse.dblclick(pos[0] + 3, pos[1]); await page.waitForTimeout(800); }
  let v = await page.evaluate(() => window.boundarySkyView());
  out.push(check('double-click on Voyager 1 follows it (list shows Voyager 1)', pos && v.follow === 'voyager_1' &&
    (await page.evaluate(() => (document.getElementById('focus-select').selectedOptions[0] || {}).textContent)) === 'Voyager 1', JSON.stringify(v.follow)));
  const off = v.craftPos ? Math.hypot(...v.target.map((x, i) => x - v.craftPos[i])) / Math.hypot(...v.craftPos) : 1;
  out.push(check('the camera looks straight at the probe (target within 1e-6 of its position)', off < 1e-6, off));
  out.push(check('clock line says which probe is followed', (await page.textContent('#clock')).includes('following Voyager 1')));
  await page.click('#hud-toggle'); await page.selectOption('#focus-select', 'craft:voyager_2'); await page.click('#hud-toggle'); await page.waitForTimeout(600);
  out.push(check('Voyager 2 can be chosen from the list', (await page.evaluate(() => window.boundarySkyView())).follow === 'voyager_2'));
  await page.evaluate(() => window.boundarySkySetDate('1970-01-01T00:00:00Z')); await page.waitForTimeout(500);
  v = await page.evaluate(() => window.boundarySkyView());
  out.push(check('before launch the probe is not drawn, so the camera falls back to the Sun', v.follow === null &&
    (await page.evaluate(() => document.getElementById('focus-select').value)) === 'sun'));
  await page.evaluate(() => window.boundarySkySetDate(new Date().toISOString()));
  await page.click('#hud-toggle'); await page.selectOption('#focus-select', 'sun'); await page.click('#hud-toggle');
  await page.keyboard.press('r'); await page.waitForTimeout(600);
  for (let i = 0; i < 8; i++) await page.keyboard.press('+');
  await page.waitForTimeout(800); w = await lbl();
  const fly = Object.entries(w).filter(([k, v]) => k.startsWith('__fly') && v === 'shown').length;
  out.push(check('zoomed in on the inner system: flyby points labelled', fly >= 1, `${fly} shown: ${JSON.stringify(w)}`));
  await page.click('#hud-toggle'); await page.uncheck('#craft-toggle'); await page.click('#hud-toggle'); await page.waitForTimeout(400);
  w = await lbl();
  out.push(check('switch off hides probes and flybys', Object.entries(w).filter(([k]) => k.startsWith('__voyager') || k.startsWith('__fly')).every(([, v]) => v === 'switched off'), JSON.stringify(w)));
  out.push(check('no page errors', errors.length === 0, errors.join(' | ')));
  await ctx.close();
  return out;
};
