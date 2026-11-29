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
