// The dated sky: opens at today's date, jumps to a date, Voyager follows the date (meets Jupiter
// on its flyby day, not launched before 1977), the pause/play button and 'now' work.
import { open, ready3d, closeCard, check, DESKTOP, PHONE } from './lib.mjs';
export default async ({ browser, base }) => {
  const out = [];
  const { ctx, page, errors } = await open(browser, `${base}/index.html`, DESKTOP);
  await ready3d(page); await closeCard(page);
  const today = new Date().toISOString().slice(0, 10);
  const D = () => page.evaluate(() => window.boundarySkyDate());
  let d = await D();
  out.push(check(`opens at today's date (${today})`, d.startLabel.startsWith(today), d.startLabel));   // where it STARTED; time runs on behind the welcome
  await page.click('#play-pause'); await page.waitForTimeout(200);
  const a = (await D()).label; await page.waitForTimeout(900); const b = await D();
  out.push(check('pause button stops time and shows play', b.paused && a === b.label && (await page.textContent('#play-pause')) === '▶', `${a} -> ${b.label}`));
  await page.fill('#sky-date', '1979-03-05'); await page.dispatchEvent('#sky-date', 'change'); await page.waitForTimeout(300);
  d = await D();
  out.push(check('date field jumps to 1979-03-05', d.label.startsWith('1979-03-05'), d.label));
  const gap = Math.hypot(...d.jupiterKm.map((x, i) => x - d.voyager1Km[i]));
  out.push(check("on that day Voyager 1 is at the app's Jupiter (within 10 million km)", d.v1visible && gap < 1e7, `${(gap / 1e6).toFixed(1)} million km`));
  await page.fill('#sky-date', '1976-06-01'); await page.dispatchEvent('#sky-date', 'change'); await page.waitForTimeout(300);
  out.push(check('before its 1977 launch Voyager 1 is not drawn', !(await D()).v1visible));
  await page.click('#date-now'); await page.waitForTimeout(300);
  out.push(check("'now' returns to today", (await D()).label.startsWith(today), (await D()).label));
  await page.click('#play-pause'); await page.waitForTimeout(700);
  out.push(check('play runs time again', !(await D()).paused && (await page.textContent('#play-pause')) === '⏸'));
  out.push(check('no page errors', errors.length === 0, errors.join(' | ')));
  await ctx.close();
  // the S10: the time bar must not cover the panel, and must fit on screen
  const ph = await open(browser, `${base}/index.html`, PHONE); await ready3d(ph.page); await closeCard(ph.page, true); await ph.page.waitForTimeout(300);
  const r = await ph.page.evaluate(() => { const a = document.getElementById('hud').getBoundingClientRect(), t = document.getElementById('timebar').getBoundingClientRect();
    return { overlap: a.left < t.right && t.left < a.right && a.top < t.bottom && t.top < a.bottom, fits: t.right <= innerWidth && t.left >= 0 && t.width > 0 }; });
  out.push(check('phone: time bar visible, on screen, not covering the panel', !r.overlap && r.fits, JSON.stringify(r)));
  await ph.ctx.close();
  return out;
};
