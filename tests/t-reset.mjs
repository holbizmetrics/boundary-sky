// "Reset view had no effect" (S10 report, 2026-11-29): after a fast drag the camera kept gliding
// (damping momentum) and carried the reset view away again -- 115 deg on the old code. Reset must
// land on the default view and stay there, by button and by key, even mid-glide.
import { open, ready3d, closeCard, check, DESKTOP } from './lib.mjs';
const ang = (a, c) => Math.acos(Math.min(1, (a[0]*c[0]+a[1]*c[1]+a[2]*c[2]) / (Math.hypot(...a) * Math.hypot(...c)))) * 180 / Math.PI;
export default async ({ browser, base }) => {
  const out = [];
  for (const how of ['R key', 'button']) {
    const { ctx, page, errors } = await open(browser, `${base}/index.html`, DESKTOP);
    await ready3d(page); await closeCard(page);
    const V = () => page.evaluate(() => window.boundarySkyView());
    const start = await V();
    await page.mouse.move(700, 450); await page.mouse.down(); await page.mouse.move(1100, 300, { steps: 3 }); await page.mouse.up();
    await page.mouse.wheel(0, -500);
    if (how === 'R key') await page.keyboard.press('r');
    else { if (!(await page.isVisible('#reset-view'))) await page.click('#hud-toggle'); await page.click('#reset-view'); }
    await page.waitForTimeout(1500);
    const after = await V();
    out.push(check(`${how}: back to the default view mid-glide and stays (angle < 0.5 deg, same distance)`,
      ang(after.offset, start.offset) < 0.5 && Math.abs(after.dist - start.dist) / start.dist < 0.01,
      `angle ${ang(after.offset, start.offset).toFixed(2)} deg, dist ${start.dist.toFixed(1)} -> ${after.dist.toFixed(1)}`));
    out.push(check(`${how}: no page errors`, errors.length === 0, errors.join(' | ')));
    await ctx.close();
  }
  return out;
};
