// The 17 large moons added 2026-11-29: named when the camera rides with their planet, followable from the list.
import { open, ready3d, closeCard, check, DESKTOP } from './lib.mjs';
export default async ({ browser, base }) => {
  const out = [];
  const { ctx, page, errors } = await open(browser, `${base}/index.html`, DESKTOP);
  await ready3d(page); await closeCard(page);
  const opts = await page.evaluate(() => [...document.getElementById('focus-select').options].map(o => o.textContent));
  const want = ['Mimas', 'Enceladus', 'Tethys', 'Dione', 'Rhea', 'Iapetus', 'Miranda', 'Ariel', 'Umbriel', 'Titania', 'Oberon', 'Proteus', 'Nereid', 'Charon'];
  out.push(check('the large moons are in the follow list', want.every(w => opts.includes(w)), want.filter(w => !opts.includes(w)).join(', ')));
  if (!(await page.isVisible('#focus-select'))) await page.click('#hud-toggle');
  await page.selectOption('#focus-select', 'saturn'); await page.click('#hud-toggle'); await page.waitForTimeout(1200);
  const lbl = await page.evaluate(() => window.boundarySkyLabels);
  const saturnMoons = ['mimas', 'enceladus', 'tethys', 'dione', 'rhea', 'titan', 'hyperion', 'iapetus', 'phoebe', 'janus'];
  const wanted = saturnMoons.filter(k => k in lbl), shown = saturnMoons.filter(k => lbl[k] === 'shown');
  out.push(check('riding with Saturn: its moons are considered for labels, and some are shown', wanted.length === saturnMoons.length && shown.length >= 1, JSON.stringify(lbl)));
  await page.click('#hud-toggle'); await page.selectOption('#focus-select', 'charon'); await page.click('#hud-toggle'); await page.waitForTimeout(800);
  out.push(check('Charon can be followed', (await page.evaluate(() => document.getElementById('focus-select').value)) === 'charon'));
  out.push(check('no page errors', errors.length === 0, errors.join(' | ')));
  await ctx.close();
  return out;
};
