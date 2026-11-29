// Labels + true-scale hint on the S10 page size.
import { open, ready3d, closeCard, check, PHONE } from './lib.mjs';
const state = page => page.evaluate(() => {
  const vis = [...document.querySelectorAll('#labels .lbl')].filter(e => e.style.display !== 'none' && getComputedStyle(document.getElementById('labels')).display !== 'none');
  const r = vis.map(e => e.getBoundingClientRect()); let overlaps = 0;
  for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++)
    if (r[i].left < r[j].right && r[j].left < r[i].right && r[i].top < r[j].bottom && r[j].top < r[i].bottom) overlaps++;
  return { names: vis.map(e => e.textContent), overlaps, hint: !document.getElementById('scale-hint').hidden };
});
export default async ({ browser, base }) => {
  const out = [];
  const { ctx, page } = await open(browser, `${base}/index.html?intro`, PHONE);   // starts with the tour card open
  await ready3d(page);
  out.push(check('hint hidden while the tour card is open', !(await state(page)).hint));
  await closeCard(page, true); await page.waitForTimeout(400);
  let s = await state(page);
  out.push(check('true scale: hint shown', s.hint));
  out.push(check('true scale: Earth labelled, no overlaps', s.names.includes('Earth') && s.overlaps === 0, JSON.stringify(s)));
  await page.tap('#hud-toggle'); await page.check('#scale-toggle'); await page.tap('#hud-toggle'); await page.waitForTimeout(300);
  out.push(check('x20: hint hidden', !(await state(page)).hint));
  await page.tap('#hud-toggle'); await page.uncheck('#scale-toggle'); await page.check('#ladder-toggle'); await page.tap('#hud-toggle'); await page.waitForTimeout(1200);
  s = await state(page);
  out.push(check('ladder: Proxima Centauri labelled, no overlaps, no hint', s.names.includes('Proxima Centauri') && s.overlaps === 0 && !s.hint, JSON.stringify(s)));
  await page.tap('#hud-toggle'); await page.uncheck('#labels-toggle'); await page.tap('#hud-toggle'); await page.waitForTimeout(300);
  out.push(check('labels off hides every label', (await state(page)).names.length === 0));
  await ctx.close();
  return out;
};
