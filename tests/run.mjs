// tests/run.mjs -- run every tests/t-*.mjs against a local copy of the site.
//   node tests/run.mjs             all tests
//   node tests/run.mjs t-keys      only files whose name contains 't-keys'
//   node tests/run.mjs --mutants   plant each known bug and require the test aimed at it to go red
//   --jobs=N                       planted bugs run N at a time (default: BS_JOBS, else min(3, CPUs)).
//      Run one at a time they took ~17 min on GitHub for 93 planted bugs (2026-12-07). In parallel there is
//      one risk: a timing-sensitive test failing from load would count a planted bug as caught. So the
//      CONTROL runs first: every test file the planted bugs use runs on the clean site at the same
//      parallel load, and if any of them goes red the run stops -- no planted-bug result is reported.
//      Measured 2026-12-08 on a 4-CPU box: at 4 the control went red (phone double-tap near Halley, a
//      timing-sensitive check) and the run stopped, as it should; at 3 the control was 264/264 green and
//      93/93 planted bugs were caught in 8.0 min. Hence the default of 3.
// Needs: playwright (with Chromium) and three@0.160.0, from node_modules or THREE_DIR.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { ROOT, prepareSite, serve, dropSite } from './lib.mjs';

const here = path.join(ROOT, 'tests');
const args = process.argv.slice(2), filter = args.find(a => !a.startsWith('--'));
const jobsArg = args.find(a => a.startsWith('--jobs='));
const JOBS = Math.max(1, parseInt(jobsArg ? jobsArg.slice(7) : process.env.BS_JOBS || Math.min(3, os.cpus().length), 10) || 1);
const files = fs.readdirSync(here).filter(f => /^t-.*\.mjs$/.test(f) && (!filter || f.includes(filter))).sort();

// run task(item) for every item, at most n at a time; results in the items' order
async function pool(items, n, task) {
  const out = new Array(items.length); let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await task(items[i], i); }
  }));
  return out;
}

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
    const t0 = Date.now();
    // CONTROL: the clean site, every test file the planted bugs use, at the same parallel load
    const used = [...new Set(MUTANTS.map(m => m.caughtBy))].sort();
    const clean = prepareSite();
    const control = (await pool(used, JOBS, f => runFiles(browser, clean, [f]))).flat();
    dropSite(clean);
    const redClean = control.filter(r => !r.ok);
    console.log(`  control: ${used.length} test files on the clean site, ${JOBS} at a time: ${control.length - redClean.length} of ${control.length} checks green`);
    if (redClean.length) {
      for (const r of redClean) console.log(`  FAIL control ${r.file}: ${r.name} -- ${r.detail}`);
      console.log(`\nRECORD: boundary-sky mutants=${MUTANTS.length} NOT RUN: the clean site is red under this load (jobs=${JOBS}), so a planted bug's red would prove nothing`);
      process.exitCode = 1; failed = 1;
    } else {
      const lines = await pool(MUTANTS, JOBS, async m => {
        let site;
        try { site = prepareSite(m.edits); }
        catch (e) { return { ok: false, line: `  FAIL mutant '${m.name}': ${e.message}` }; }
        try {
          const res = await runFiles(browser, site, [m.caughtBy]);
          const red = res.filter(r => !r.ok), caught = red.length > 0;
          return { ok: caught, line: `  ${caught ? 'PASS' : 'FAIL'} mutant '${m.name}' ${caught ? 'caught' : 'NOT caught'} by ${m.caughtBy} (${red.length} red${caught ? ', e.g. "' + red[0].name + '"' : ''})` };
        } finally { dropSite(site); }                  // at most JOBS copies on disk at once
      });
      for (const l of lines) { console.log(l.line); if (!l.ok) failed++; }
    }
    console.log(`  (planted bugs: jobs=${JOBS}, ${((Date.now() - t0) / 60000).toFixed(1)} min including the control)`);
    if (!redClean.length) console.log(`\nRECORD: boundary-sky mutants=${MUTANTS.length} caught=${MUTANTS.length - failed} missed=${failed}`);
  }
} finally { await browser.close(); }
process.exit(failed ? 1 : 0);
