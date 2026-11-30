// How to steer: the ? button in the time bar opens the list (mouse, touch, keys) and closes it;
// Shift+drag pans (touchpads have no comfortable right-drag); names never sit under the panel.
import { open, ready3d, closeCard, check, DESKTOP } from './lib.mjs';
export default async ({ browser, base }) => {
  const out = [];
  const { ctx, page, errors } = await open(browser, `${base}/index.html`, DESKTOP);
  await ready3d(page); await closeCard(page);
  await page.click('#steer'); await page.waitForTimeout(150);
  const t = (await page.isVisible('#keys-help')) ? await page.textContent('#keys-help') : '';
  out.push(check('? button opens "how to steer" with mouse, touch and keys', ['Mouse:', 'Touch:', 'Keys:', 'Shift'].every(x => t.includes(x)), t.slice(0, 120)));
  await page.click('#keys-close'); await page.waitForTimeout(150);
  out.push(check('its ✕ closes it', !(await page.isVisible('#keys-help'))));
  // Shift + left-drag pans: the target moves off the body (a plain left drag does not)
  await page.click('#play-pause'); await page.waitForTimeout(200);
  const v = () => page.evaluate(() => window.boundarySkyView().targetFromBody);
  const drag = async shift => {
    const a = await v(); if (shift) await page.keyboard.down('Shift');
    await page.mouse.move(800, 400); await page.mouse.down();
    for (let i = 1; i <= 10; i++) { await page.mouse.move(800 + i * 20, 400 + i * 8); await page.waitForTimeout(16); }
    await page.mouse.up(); if (shift) await page.keyboard.up('Shift'); await page.waitForTimeout(600);
    const z = await v(); return Math.hypot(...a.map((x, i) => x - z[i]));
  };
  const plain = await drag(false), shifted = await drag(true);
  out.push(check('Shift+drag pans; a plain drag does not', shifted > 1 && plain < 1e-6, JSON.stringify({ plain, shifted })));
  // names under the panel: ride with Saturn, all moons -> some names are skipped as 'under the panel',
  // and no shown name has its anchor inside the panel
  await page.selectOption('#moons-mode', 'all');
  await page.selectOption('#focus-select', 'saturn'); await page.waitForTimeout(1500);
  const r = await page.evaluate(() => {
    const p = document.getElementById('hud').getBoundingClientRect();
    const inside = [...document.querySelectorAll('#labels .lbl')].filter(e => e.style.display !== 'none')
      .filter(e => { const x = parseFloat(e.style.left), y = parseFloat(e.style.top); return x >= p.left && x <= p.right && y >= p.top && y <= p.bottom; })
      .map(e => e.textContent);
    const skipped = Object.values(window.boundarySkyLabels).filter(w => w === 'under the panel').length;
    return { inside, skipped };
  });
  out.push(check('riding with Saturn: names under the panel are skipped, none drawn on it', r.skipped > 0 && r.inside.length === 0, JSON.stringify(r)));
  out.push(check('no page errors', errors.length === 0, errors.join(' | ')));
  await ctx.close();
  return out;
};
