// The page knows its own version (the deploy stamps it in) and compares it with version.json,
// fetched past every cache. Same commit -> quiet. Different commit -> "a newer version is out" with
// reload/later. No stamp (dev, tests) -> never claims an update. The stamp and version.json are
// supplied by intercepting the requests, so a mutant applied to the site is still what runs.
import { ready3d, closeCard, check, DESKTOP } from './lib.mjs';
async function visit(browser, base, { build, live }) {
  const ctx = await browser.newContext(DESKTOP), page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  if (build) await page.route('**/index.html', async r => {
    const res = await r.fetch(), body = await res.text();
    const out = body.replace(/^const BUILD = \{ commit: 'dev', date: '' \};.*$/m, `const BUILD = { commit: '${build}', date: '2026-11-30' };`);
    if (out === body) throw new Error('BUILD-STAMP line not found -- the deploy stamp would fail too');
    await r.fulfill({ response: res, body: out });
  });
  if (live) await page.route('**/version.json*', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ commit: live, date: '2026-12-01', run: '1' }) }));
  await page.goto(`${base}/index.html`); await ready3d(page); await closeCard(page);
  await page.waitForFunction(() => window.boundarySkyUpdate && (window.boundarySkyUpdate().build === 'dev' || window.boundarySkyUpdate().checked > 0), null, { timeout: 10000 }).catch(() => {});
  return { ctx, page, errors, u: await page.evaluate(() => window.boundarySkyUpdate()), line: await page.textContent('#version-line') };
}
export default async ({ browser, base }) => {
  const out = [];
  let v = await visit(browser, base, {});
  out.push(check('dev build: says so, never checks, never claims an update', v.u.build === 'dev' && v.u.checked === 0 && !v.u.shown && v.line.includes('dev build'), JSON.stringify(v.u)));
  await v.ctx.close();
  v = await visit(browser, base, { build: 'aaa1111', live: 'aaa1111' });
  out.push(check('stamped, live is the same commit: checked, quiet, version line shows the PAGE\'s commit', v.u.checked > 0 && !v.u.newer && !v.u.shown && v.line.includes('aaa1111'), JSON.stringify(v.u) + ' ' + v.line));
  await v.ctx.close();
  v = await visit(browser, base, { build: 'aaa1111', live: 'bbb2222' });
  const txt = await v.page.textContent('#update');
  out.push(check('live is newer: notice shown, naming both commits', v.u.newer && v.u.shown && txt.includes('bbb2222') && txt.includes('aaa1111'), JSON.stringify(v.u) + ' ' + txt));
  out.push(check('version line still shows what THIS page is (aaa1111), not version.json', v.line.includes('aaa1111') && !v.line.includes('bbb2222'), v.line));
  await v.page.click('#update-later'); await v.page.waitForTimeout(150);
  out.push(check("'later' hides the notice", !(await v.page.isVisible('#update'))));
  await v.page.evaluate(() => { document.getElementById('update').hidden = false; window.__marker = 1; });
  await Promise.all([v.page.waitForEvent('load'), v.page.click('#update-reload')]);
  out.push(check("'reload' reloads the page", await v.page.evaluate(() => window.__marker === undefined)));
  out.push(check('no page errors', v.errors.length === 0, v.errors.join(' | ')));
  await v.ctx.close();
  return out;
};
