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
    // the layout rules themselves (label-layout.js), with the page's real label styles, at exact points
    const r = await page.evaluate(async () => {
      const { LabelLayout } = await import('./label-layout.js');
      const layer = document.getElementById('labels'), mk = t => { const e = document.createElement('div'); e.className = 'lbl conj'; e.textContent = t; layer.appendChild(e); return e; };
      const box = e => { const b = e.getBoundingClientRect(); return { l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top), b: Math.round(b.bottom), flip: e.classList.contains('flip') }; };
      const P9 = 'Planet Nine (hypothetical · representative 2021 fit)', out = {};   // about 273 px at 11 px
      const SUN = "Rigel Kentaurus (α Cen A): magnitude -27.2 from here, 1.5 times the Sun's light on Earth, disc 0.65° (the Sun from Earth: 0.53°)";
      let L = new LabelLayout(360, 740);
      const a = mk(P9); out.edge = [L.fit(a, 340, 300), box(a)];                 // 20 px from the right edge (the operator's screenshot)
      const b = mk('Mars'); out.short = [L.fit(b, 100, 500), box(b)];            // short: stays on one line to the right
      L = new LabelLayout(360, 740);
      const c = mk(P9); out.leftside = [L.fit(c, 150, 300), box(c)];             // 198 px to its right, 138 to its left: wraps to the right
      L = new LabelLayout(360, 740);
      const f = mk(SUN); out.leftlong = [L.fit(f, 330, 300), box(f)];            // ~640 px with 318 px on the left: about 3 rows, not a column
      f.remove();
      L = new LabelLayout(360, 740);
      L.reserve(250, 313); L.reserve(250, 326);                                  // the rows below, on the left side, are taken
      const d = mk(SUN); out.blocked = [L.fit(d, 340, 300), box(d)];             // ~640 px: on the left it would need 2 rows
      for (const e of [a, b, c, d]) e.remove();
      return out;
    });
    out.push(check('a long name whose point is 20 px from the right edge goes to the LEFT of the point, whole and inside the screen',
      r.edge[0] === 'left' && r.edge[1].flip && r.edge[1].l >= 0 && r.edge[1].r <= 360 + 0.5 && r.edge[1].r >= 340, JSON.stringify(r.edge)));
    out.push(check('a long name on the left uses the room there (about 3 rows), ends at its point, and stays inside the screen -- not a column of single words',
      r.leftlong[0] === 'left' && r.leftlong[1].flip && r.leftlong[1].b - r.leftlong[1].t <= 3 * 13 + 4 && r.leftlong[1].r - r.leftlong[1].l > 200 &&
      r.leftlong[1].l >= 0 && Math.abs(r.leftlong[1].r - 335) <= 2, JSON.stringify(r.leftlong)));
    out.push(check('with more room to its right than to its left, the same name wraps to the right of its point, inside the screen; a short name just stays',
      r.leftside[0] === 'wrap' && !r.leftside[1].flip && r.leftside[1].l >= 140 && r.leftside[1].r <= 360 + 0.5 && r.leftside[1].b - r.leftside[1].t > 20 && r.short[0] === 'right',
      JSON.stringify({ leftside: r.leftside, short: r.short })));
    out.push(check('a name needing two rows on the left, where the second is taken, is not drawn over it: it stays on one line, cut at the edge',
      r.blocked[0] === 'cut' && !r.blocked[1].flip, JSON.stringify(r.blocked)));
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
