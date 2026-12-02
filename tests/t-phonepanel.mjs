// On a phone the whole menu must be reachable: scrolled to its end, the ship panel's buttons are on
// screen and NOTHING covers them (the status line, the hint and the view badge used to sit on top of the
// panel's last sections, and the panel could not be scrolled far enough: operator, S10, 2026-12-02).
// "Covered" is measured the way a finger meets it: the element at the button's centre must be the button.
// Each control is scrolled into view ON ITS OWN, as a person does: on a 320x480 screen the ship section
// is taller than the visible menu, so demanding all of them at once failed on CI (its fonts render a
// little larger) without anything being wrong (2026-12-02).
import { open, ready3d, closeCard, check, PHONE } from './lib.mjs';
const ids = ['sh-from', 'sh-to', 'sh-drive', 'sh-launch', 'sh-stop', 'sh-sun'];
export default async ({ browser, base }) => {
  const out = [];
  for (const [label, opts] of [['S10 (360x590)', PHONE], ['small phone (320x480)', { ...PHONE, viewport: { width: 320, height: 480 } }]]) {
    const { ctx, page, errors } = await open(browser, `${base}/index.html`, opts);
    await ready3d(page); await closeCard(page, true);
    await page.tap('#hud-toggle'); await page.waitForTimeout(400);
    await page.evaluate(() => { document.getElementById('ship-panel').open = true; });
    await page.waitForTimeout(300);
    await page.evaluate(() => { const h = document.getElementById('hud'); h.scrollTop = h.scrollHeight; });   // scroll the menu to its end
    await page.waitForTimeout(300);
    const r = await page.evaluate(ids => {
      const hud = document.getElementById('hud').getBoundingClientRect(), clock = document.getElementById('clock').getBoundingClientRect();
      const res = ids.map(id => { const el = document.getElementById(id); el.scrollIntoView({ block: 'nearest' });
        const b = el.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
        const hit = document.elementFromPoint(x, y);
        return { id, onScreen: b.top >= 0 && b.bottom <= innerHeight, top: Math.round(b.top), hit: hit === el || el.contains(hit), by: hit ? (hit.id || hit.tagName) : null }; });
      const badge = document.getElementById('mode-badge').getBoundingClientRect();
      const badgeOver = badge.height > 0 && badge.left < hud.right && badge.top < hud.bottom;   // the badge may not sit on the panel
      return { res, hudBottom: Math.round(hud.bottom), clockTop: Math.round(clock.top), badgeOver, h: innerHeight };
    }, ids);
    out.push(check(`${label}: each ship control, scrolled to, is on screen and nothing covers it`,
      r.res.every(x => x.onScreen && x.hit), JSON.stringify(r.res.filter(x => !(x.onScreen && x.hit)))));
    out.push(check(`${label}: the menu ends above the status line and the view badge, and neither overlaps it`, r.hudBottom <= r.clockTop && !r.badgeOver,
      JSON.stringify({ hudBottom: r.hudBottom, clockTop: r.clockTop, badgeOver: r.badgeOver })));
    // and the panel works from there: launch reaches the ship
    await page.selectOption('#sh-drive', 'w:9'); await page.evaluate(() => document.getElementById('sh-launch').scrollIntoView({ block: 'nearest' }));
    await page.tap('#sh-launch'); await page.waitForTimeout(400);
    out.push(check(`${label}: tapping launch at the end of the menu launches the ship`, await page.evaluate(() => window.boundarySkyShip().flying)));
    // folded again: the panel is small, and its size limit is released
    await page.tap('#hud-toggle'); await page.waitForTimeout(300);
    out.push(check(`${label}: folded, the panel has no leftover size limit`, (await page.evaluate(() => document.getElementById('hud').style.maxHeight)) === ''));
    out.push(check(`${label}: 0 page errors`, errors.length === 0, errors.join(' | ')));
    await ctx.close();
  }
  return out;
};
