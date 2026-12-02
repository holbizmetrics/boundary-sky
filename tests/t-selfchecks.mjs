// Every page loads with 0 errors and every self-check it should print is there and PASS.
// The EXPECTED list matters: a check that silently stops running must fail this test.
import { open, selfChecks, check } from './lib.mjs';
const PAGES = {
  'index.html': ['rung 4', 'starfield', 'ladder', 'pulsation', 'marker', 'precession', 'station', 'parallax', 'voyager', 'date', 'moons', 'ship', 'stars', 'sunstar', 'hoststars', 'radii'],
  'borisov.html': ['borisov'], 'moon.html': ['moon'], 'station.html': [], 'help.html': [], 'ship.html': [],
};
export default async ({ browser, base }) => {
  const out = [];
  // every root page must be in PAGES: a new page with no entry fails here instead of going unchecked
  const fs = await import('node:fs'), { ROOT } = await import('./lib.mjs');
  const pages = fs.readdirSync(ROOT).filter(f => f.endsWith('.html'));
  for (const pg of pages) out.push(check(`${pg} is listed in t-selfchecks PAGES`, pg in PAGES));
  for (const [pg, want] of Object.entries(PAGES)) {
    const { ctx, page, logs, errors } = await open(browser, `${base}/${pg}`);
    const lines = want.length ? await selfChecks(page, logs, want.length) : (await page.waitForTimeout(800), []);
    for (const w of want) {
      const l = lines.find(x => x.startsWith(`[boundary-sky ${w}`));
      out.push(check(`${pg}: self-check '${w}' present and PASS`, l && /PASS/.test(l) && !/\bFAIL\b/.test(l), l || 'never printed'));
    }
    out.push(check(`${pg}: no page errors`, errors.length === 0, errors.join(' | ')));
    await ctx.close();
  }
  return out;
};
