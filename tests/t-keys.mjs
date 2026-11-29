// Keyboard controls. Rotate and pan are measured RELATIVE TO THE FOLLOWED BODY: the camera
// moves with Earth even when no key is pressed, so "the camera moved" would prove nothing.
import { open, ready3d, closeCard, check, DESKTOP } from './lib.mjs';
const ang = (a, b) => Math.acos(Math.min(1, (a[0]*b[0]+a[1]*b[1]+a[2]*b[2]) / (Math.hypot(...a) * Math.hypot(...b))));
export default async ({ browser, base }) => {
  const out = [];
  const { ctx, page, errors } = await open(browser, `${base}/index.html`, DESKTOP);
  await ready3d(page); await closeCard(page);
  await page.mouse.click(900, 500); await page.waitForTimeout(500);
  const V = () => page.evaluate(() => window.boundarySkyView());
  const v0 = await V(); await page.keyboard.press('+'); await page.waitForTimeout(150); const v1 = await V();
  out.push(check('+ zooms in', v1.dist < v0.dist * 0.9, `${v0.dist} -> ${v1.dist}`));
  await page.keyboard.press('-'); await page.keyboard.press('-'); await page.waitForTimeout(150); const v2 = await V();
  out.push(check('- zooms out', v2.dist > v1.dist * 1.4));
  await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(150); const v3 = await V();
  out.push(check('arrow rotates the view, distance kept', ang(v3.offset, v2.offset) > 0.05 && Math.abs(v3.dist - v2.dist) / v2.dist < 0.05));
  await page.keyboard.press('Shift+ArrowRight'); await page.waitForTimeout(150); const v4 = await V();
  out.push(check('Shift+arrow pans off the body', Math.hypot(...v4.targetFromBody.map((c, i) => c - v3.targetFromBody[i])) > 0.02 * v3.dist));
  const chk = id => page.isChecked('#' + id);
  for (const [k, id] of [['l', 'labels-toggle'], ['x', 'scale-toggle'], ['d', 'ladder-toggle']]) {
    const b = await chk(id); await page.keyboard.press(k); await page.waitForTimeout(100);
    out.push(check(`${k.toUpperCase()} toggles ${id}`, (await chk(id)) !== b)); await page.keyboard.press(k); await page.waitForTimeout(100);
  }
  const r0 = (await V()).rate; await page.keyboard.press(']');
  out.push(check('] makes time faster', (await V()).rate === r0 + 1)); await page.keyboard.press('[');
  await page.keyboard.press(' '); await page.waitForTimeout(100);
  const c1 = await page.textContent('#clock'); await page.waitForTimeout(700); const c2 = await page.textContent('#clock');
  const dt = t => t.match(/\d{4}-\d\d-\d\d \d\d:\d\d UTC/)[0];
  out.push(check('Space pauses time and says so', dt(c1) === dt(c2) && c2.includes('paused')));
  await page.keyboard.press(' ');
  await page.keyboard.press('?'); out.push(check('? shows the key list', await page.isVisible('#keys-help')));
  await page.keyboard.press('Escape'); out.push(check('Esc closes it', !(await page.isVisible('#keys-help'))));
  if (!(await page.isVisible('#focus-select'))) await page.click('#hud-toggle');
  await page.locator('#focus-select').focus(); const l1 = await chk('labels-toggle'); await page.keyboard.press('l');
  out.push(check('keys ignored while a form field has focus', (await chk('labels-toggle')) === l1));
  out.push(check('no page errors', errors.length === 0, errors.join(' | ')));
  await ctx.close();
  return out;
};
