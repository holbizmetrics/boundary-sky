// Labels on a narrow screen (operator's S10, 2026-12-03): a sun's label is about 640 px long and ran off
// a 360 px screen. It must wrap inside the screen and keep its whole text. Looking back at the Sun from
// alpha Cen A, the star's name was crowded out by the ship's; it must move a row instead of vanishing.
// And with the nearest stars switched off, their names must go too.
import { open, ready3d, closeCard, check, PHONE, DESKTOP } from './lib.mjs';
const arrive = async (page, name) => {
  await page.evaluate(n => {
    const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('change')); };
    set('sh-drive', 'w:9'); set('sh-to', [...document.querySelectorAll('#sh-to option')].find(x => x.textContent.startsWith(n)).value);
    document.getElementById('sh-launch').click(); }, name);
  await page.waitForTimeout(300);
  await page.evaluate(() => { const x = window.boundarySkyShip(); window.boundarySkySetDate(new Date((x.t0 + x.days + 2 + 2451545 - 2440587.5) * 864e5).toISOString()); });
  if (!(await page.evaluate(() => window.boundarySkyView().paused))) await page.evaluate(() => document.getElementById('play-pause').click());
  await page.waitForTimeout(500);
};
const shown = page => page.evaluate(() => [...document.querySelectorAll('#labels .lbl')].filter(x => x.style.display !== 'none')
  .map(x => { const r = x.getBoundingClientRect(); return { t: x.textContent, left: r.left, right: r.right, top: r.top, h: r.height, cls: x.className }; }));
export default async ({ browser, base }) => {
  const out = [];
  {
    const { ctx, page, errors } = await open(browser, `${base}/index.html`, { ...PHONE, viewport: { width: 360, height: 740 } });
    await ready3d(page); await closeCard(page, true);
    await arrive(page, 'Rigel Kentaurus');
    const L = await shown(page), W = 360;
    const star = L.find(l => l.t.startsWith('Rigel Kentaurus (α Cen A): magnitude'));
    out.push(check("phone, at α Centauri A: the sun's label is whole (it ends with the disc size), inside the screen, on more than one line",
      !!star && / disc 0\.65° \(the Sun from Earth: 0\.53°\)$/.test(star.t) && star.right <= W + 0.5 && star.h > 20, JSON.stringify(star)));
    const ship = L.find(l => l.t.startsWith('ship:'));
    out.push(check("phone: the ship's label fits too", !!ship && ship.right <= W + 0.5, JSON.stringify(ship)));
    const over = L.filter((a, i) => L.some((b, j) => j > i && a.left < b.right && b.left < a.right && a.top < b.top + b.h - 1 && b.top < a.top + a.h - 1));
    out.push(check('phone: no two shown labels overlap, wrapped ones included', over.length === 0, JSON.stringify(over.map(o => o.t.slice(0, 30)))));
    out.push(check('phone: 0 page errors', errors.length === 0, errors.join(' | ')));
    await ctx.close();
  }
  {
    const { ctx, page, errors } = await open(browser, `${base}/index.html`, DESKTOP);
    await ready3d(page); await closeCard(page);
    await arrive(page, 'Rigel Kentaurus');
    await page.evaluate(() => document.getElementById('sh-sun').click()); await page.waitForTimeout(500);
    const why = await page.evaluate(() => window.boundarySkyLabels), L = await shown(page);
    out.push(check("looking back at the Sun from beside α Centauri A: the star's name is shown next to the ship's, not crowded out",
      why.__host0 === 'shown' && why.__ship === 'shown' && L.some(l => l.t.startsWith('Rigel Kentaurus (α Cen A): magnitude')) && L.some(l => l.t.startsWith('Sun: magnitude')),
      JSON.stringify({ host: why.__host0, ship: why.__ship, labels: L.map(l => l.t.slice(0, 25)) })));
    await page.evaluate(() => { const t = document.getElementById('near-toggle'); t.checked = false; t.dispatchEvent(new Event('change')); });
    await page.waitForTimeout(400);
    const L2 = await shown(page);
    out.push(check('nearest stars switched off: none of their names stays on screen (control: some were shown before)',
      L.some(l => /\bnear\b/.test(l.cls)) && !L2.some(l => /\bnear\b/.test(l.cls)), JSON.stringify(L2.filter(l => /\bnear\b/.test(l.cls)).map(l => l.t))));
    out.push(check('desktop: 0 page errors', errors.length === 0, errors.join(' | ')));
    await ctx.close();
  }
  return out;
};
