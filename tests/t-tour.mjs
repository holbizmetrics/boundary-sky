// The first-minute tour card on the S10's real page size: it must fit and its button must be tappable,
// on a first visit and after "show tour again" with the panel open. On a desktop the panel comes back.
import { open, ready3d, closeCard, check, PHONE, DESKTOP } from './lib.mjs';
const cardOk = page => page.evaluate(() => {
  const c = document.getElementById('invite'), n = document.getElementById('invite-next').getBoundingClientRect();
  const hit = document.elementFromPoint(n.left + n.width / 2, n.top + n.height / 2);
  return { shown: !c.hidden, fits: c.scrollHeight <= c.clientHeight + 1, tappable: !!hit && hit.id === 'invite-next' && n.bottom <= innerHeight };
});
export default async ({ browser, base }) => {
  const out = [];
  for (const h of [590, 760]) {
    let { ctx, page } = await open(browser, `${base}/index.html?intro`, { ...PHONE, viewport: { width: 360, height: h } });   // ?intro opens the tour directly
    await ready3d(page);
    let r = await cardOk(page);
    out.push(check(`${h}px ?intro: card shown, fits, button tappable`, r.shown && r.fits && r.tappable, JSON.stringify(r)));
    await closeCard(page, true);
    if (!(await page.isVisible('#tour-again'))) await page.tap('#hud-toggle');
    await page.waitForTimeout(200); await page.tap('#tour-again'); await page.waitForTimeout(400);
    r = await cardOk(page);
    out.push(check(`${h}px restart with panel open: card fits, button tappable`, r.shown && r.fits && r.tappable, JSON.stringify(r)));
    const before = await page.textContent('#invite-text'); await page.tap('#invite-next'); await page.waitForTimeout(300);
    out.push(check(`${h}px restart: next button advances the tour`, (await page.textContent('#invite-text')) !== before));
    await ctx.close();
  }
  const { ctx, page } = await open(browser, `${base}/index.html?intro`, DESKTOP);
  await ready3d(page); await closeCard(page);
  out.push(check('desktop: panel open again after the first-visit card', !((await page.getAttribute('#hud', 'class')) || '').includes('collapsed')));
  await ctx.close();
  return out;
};
