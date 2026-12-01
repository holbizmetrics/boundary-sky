// The view badge (bottom right) says which view you are in, and changes when the view does.
import { open, ready3d, closeCard, check, DESKTOP, PHONE } from './lib.mjs';
const badge = page => page.textContent('#mode-badge');
export default async ({ browser, base }) => {
  const out = [];
  let { ctx, page, errors } = await open(browser, `${base}/index.html`, DESKTOP);
  await ready3d(page); await closeCard(page);
  out.push(check('default: riding with Earth', (await badge(page)) === 'riding with Earth', await badge(page)));
  await page.selectOption('#focus-select', 'saturn'); await page.waitForTimeout(300);
  out.push(check('ride with Saturn: says so', (await badge(page)) === 'riding with Saturn', await badge(page)));
  await page.evaluate(() => { document.getElementById('station-panel').open = true; document.getElementById('ship-panel').open = true; });
  await page.click('#st-deploy'); await page.waitForTimeout(300);
  out.push(check('station deployed: "the station, from outside"', (await badge(page)) === 'the station, from outside', await badge(page)));
  await page.click('#st-view'); await page.waitForTimeout(300);
  out.push(check('station view: "inside the station"', (await badge(page)) === 'inside the station', await badge(page)));
  await page.click('#st-remove'); await page.waitForTimeout(300);
  await page.selectOption('#sh-to', 'star:proxima'); await page.click('#sh-launch'); await page.waitForTimeout(400);
  out.push(check('ship launched: "following the ship → Proxima Centauri"', (await badge(page)) === 'following the ship → Proxima Centauri', await badge(page)));
  await page.click('#sh-view'); await page.waitForTimeout(800);
  out.push(check('on board: says so, with the speed', /^on board the ship · \d+\.\d\d% of light$/.test(await badge(page)), await badge(page)));
  await page.click('#sh-stop'); await page.waitForTimeout(300);
  await page.check('#ladder-toggle'); await page.waitForTimeout(300);
  out.push(check('ladder view: says so', (await badge(page)).startsWith('distance-ladder view'), await badge(page)));
  out.push(check('no page errors', errors.length === 0, errors.join(' | ')));
  await ctx.close();
  // phone: the badge sits above the bottom line and the true-scale hint, not on them
  ({ ctx, page } = await open(browser, `${base}/index.html`, PHONE));
  await ready3d(page); await closeCard(page, true); await page.waitForTimeout(300);
  const r = await page.evaluate(() => { const R = id => document.getElementById(id).getBoundingClientRect(); const b = R('mode-badge'), c = R('clock'), h = document.getElementById('scale-hint');
    const hr = h.hidden ? null : R('scale-hint'); return { b: b.bottom, c: c.top, h: hr && hr.top, inView: b.top >= 0 && b.right <= innerWidth }; });
  out.push(check('phone: badge above the bottom line and the true-scale hint, inside the screen', r.b <= r.c && (r.h == null || r.b <= r.h) && r.inView, JSON.stringify(r)));
  await ctx.close();
  return out;
};
