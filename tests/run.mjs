// tests/run.mjs -- run every tests/t-*.mjs against a local copy of the site.
//   node tests/run.mjs             all tests
//   node tests/run.mjs t-keys      only files whose name contains 't-keys'
//   node tests/run.mjs --mutants   plant each known bug and require the test aimed at it to go red
// Needs: playwright (with Chromium) and three@0.160.0, from node_modules or THREE_DIR.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { ROOT, prepareSite, serve, dropSite } from './lib.mjs';

const here = path.join(ROOT, 'tests');
const args = process.argv.slice(2), filter = args.find(a => !a.startsWith('--'));
const files = fs.readdirSync(here).filter(f => /^t-.*\.mjs$/.test(f) && (!filter || f.includes(filter))).sort();

async function runFiles(browser, site, names) {
  const { base, close } = await serve(site);
  const results = [];
  try {
    for (const f of names) {
      const mod = await import(path.join(here, f));
      let checks;
      try { checks = await mod.default({ browser, base }); }
      catch (e) { checks = [{ name: 'test crashed', ok: false, detail: String(e).slice(0, 300) }]; }
      for (const c of checks) results.push({ file: f, ...c });
    }
  } finally { close(); }
  return results;
}

const browser = await chromium.launch();
let failed = 0;
try {
  if (!args.includes('--mutants')) {
    const res = await runFiles(browser, prepareSite(), files);
    for (const r of res) { console.log(`  ${r.ok ? 'PASS' : 'FAIL'} ${r.file}: ${r.name}${r.ok ? '' : ' -- ' + r.detail}`); if (!r.ok) failed++; }
    console.log(`\nRECORD: boundary-sky tests files=${files.length} checks=${res.length} passed=${res.length - failed} failed=${failed}`);
  } else {
    const { MUTANTS } = await import(path.join(here, 'mutants.mjs'));
    for (const m of MUTANTS) {
      let site;
      try { site = prepareSite(m.edits); }
      catch (e) { console.log(`  FAIL mutant '${m.name}': ${e.message}`); failed++; continue; }
      const res = await runFiles(browser, site, [m.caughtBy]);
      dropSite(site);                                  // one mutant's copy at a time, not 50 at once
      const red = res.filter(r => !r.ok);
      const caught = red.length > 0;
      console.log(`  ${caught ? 'PASS' : 'FAIL'} mutant '${m.name}' ${caught ? 'caught' : 'NOT caught'} by ${m.caughtBy} (${red.length} red${caught ? ', e.g. "' + red[0].name + '"' : ''})`);
      if (!caught) failed++;
    }
    console.log(`\nRECORD: boundary-sky mutants=${MUTANTS.length} caught=${MUTANTS.length - failed} missed=${failed}`);
  }
} finally { await browser.close(); }
process.exit(failed ? 1 : 0);
