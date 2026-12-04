// The three suggestions of the stakeholder review of 27 November 2026 (OPEN-SUGGESTIONS.md), adopted:
// 1. Planet Nine says, at the object, that it is hypothetical -- readable in a narrow screenshot.
// 2. The on-screen PASS says what it checks: orbit math.
// 3. With the graphics library blocked, the page says so and offers the experiments that work without it.
import { open, ready3d, closeCard, check, PHONE, DESKTOP } from './lib.mjs';
export default async ({ browser, base }) => {
  const out = [];
  // ---- 1 and 2, on a phone-sized screen (the narrow crop) ----
  {
    const { ctx, page, errors } = await open(browser, `${base}/index.html`, { ...PHONE, viewport: { width: 360, height: 740 } });
    await ready3d(page); await closeCard(page, true);
    await page.evaluate(() => { const t = document.getElementById('ladder-toggle'); t.checked = true; t.dispatchEvent(new Event('change')); });
    await page.waitForTimeout(1200);
    const p9 = await page.evaluate(() => { const e = [...document.querySelectorAll('#labels .lbl')].find(x => x.textContent.startsWith('Planet Nine') && x.style.display !== 'none');
      if (!e) return null; const r = e.getBoundingClientRect(); return { t: e.textContent, left: r.left, right: r.right, top: r.top, bottom: r.bottom }; });
    out.push(check('Planet Nine is labelled "Planet Nine (hypothetical · representative 2021 fit)", whole and inside a 360 px screen',
      !!p9 && p9.t === 'Planet Nine (hypothetical · representative 2021 fit)' && p9.left >= 0 && p9.right <= 360.5 && p9.top >= 0 && p9.bottom <= 740, JSON.stringify(p9)));
    const clock = await page.textContent('#clock');
    out.push(check('the status line says "orbit math PASS", not a bare "self-check PASS"', /orbit math PASS \(\d+ orbits/.test(clock) && !/self-check PASS/.test(clock), clock.slice(-140)));
    out.push(check('phone: 0 page errors', errors.length === 0, errors.join(' | ')));
    await ctx.close();
  }
  // ---- 3: the graphics library blocked ----
  {
    const { ctx, page } = await open(browser, `${base}/index.html`, DESKTOP, { freshVisit: true });
    await page.waitForTimeout(1500);
    out.push(check('control: with three.js loading, the sky starts and the fallback box stays hidden',
      await page.evaluate(() => window.__bsStarted === true && document.getElementById('nogl').hidden)));
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 740 } }), page = await ctx.newPage();
    await ctx.route(/three\.module\.js$/, r => r.abort());
    await page.goto(`${base}/index.html`);
    let shown = false; const t0 = Date.now();
    while (Date.now() - t0 < 17000 && !(shown = await page.evaluate(() => !document.getElementById('nogl').hidden))) await page.waitForTimeout(200);
    const box = await page.evaluate(() => { const b = document.getElementById('nogl'), r = b.getBoundingClientRect();
      return { text: b.textContent.replace(/\s+/g, ' '), links: [...b.querySelectorAll('a')].map(a => a.getAttribute('href')), inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight,
        started: !!window.__bsStarted }; });
    out.push(check(`three.js blocked: ${((Date.now() - t0) / 1000).toFixed(1)} s after the page loaded, it says the 3D sky could not start and why, and links the Borisov and Moon experiments; the box fits a phone`,
      shown && !box.started && /could not start/.test(box.text) && /cdn\.jsdelivr\.net/.test(box.text) && box.links.includes('borisov.html') && box.links.includes('moon.html') && box.inside, JSON.stringify(box)));
    // and the offered experiment really works with three.js still blocked
    const errs = []; page.on('pageerror', e => errs.push(String(e)));
    await page.click('a[href="borisov.html"]'); await page.waitForTimeout(1500);
    const ok = await page.evaluate(() => document.body.textContent.length > 200);
    out.push(check('three.js still blocked: the Borisov experiment opens from the box, with 0 page errors', ok && errs.length === 0, errs.join(' | ')));
    await ctx.close();
  }
  return out;
};
