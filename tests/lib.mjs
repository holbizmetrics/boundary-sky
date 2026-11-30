// tests/lib.mjs -- shared helpers for the boundary-sky browser tests.
//
// The site loads three.js from a CDN. Tests must not depend on the network, so
// prepareSite() copies the site into a temp folder, rewrites the two CDN URLs to a
// local copy of three@0.160.0 (from node_modules, or THREE_DIR), and serve() serves
// that folder. A mutant is just a prepareSite() with a text edit applied first.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CDN_BUILD = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
const CDN_ADDONS = 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/';
// A GLOB, not a hand-written list: a new page added at the root is tested without anyone
// remembering to list it (phone-sbb's CI orphaned four suites with a hand-written list).
const SITE_FILES = fs.readdirSync(ROOT).filter(f => /\.(html|js|mjs|json|jsonl|css)$/.test(f) && fs.statSync(path.join(ROOT, f)).isFile());

function threeDir() {
  if (process.env.THREE_DIR) return process.env.THREE_DIR;
  const d = path.join(ROOT, 'node_modules', 'three');            // three does not export its package.json
  if (!fs.existsSync(path.join(d, 'build', 'three.module.js'))) throw new Error('three@0.160.0 not found: npm install three@0.160.0, or set THREE_DIR');
  return d;
}

// Every site copy is deleted when the process exits. Before 2026-11-30 they were never deleted:
// 738 copies (each with three.js) filled the disk, and a mutant run then reported 21 "missed"
// mutants that were really "no space left on device".
const made = [];
process.on('exit', () => { for (const d of made) try { fs.rmSync(d, { recursive: true, force: true }); } catch {} });
export function dropSite(dir) { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} }

// edits: { 'index.html': text => text', ... } applied AFTER the CDN rewrite.
export function prepareSite(edits = {}) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'bsky-'));
  made.push(out);
  for (const f of SITE_FILES) {
    let t = fs.readFileSync(path.join(ROOT, f), 'utf8');
    if (f.endsWith('.html')) t = t.split(CDN_BUILD).join('./three/build/three.module.js').split(CDN_ADDONS).join('./three/examples/jsm/');
    fs.writeFileSync(path.join(out, f), t);
  }
  fs.cpSync(path.join(ROOT, 'data'), path.join(out, 'data'), { recursive: true });
  const td = threeDir();
  fs.mkdirSync(path.join(out, 'three'));
  fs.cpSync(path.join(td, 'build'), path.join(out, 'three', 'build'), { recursive: true });
  fs.cpSync(path.join(td, 'examples', 'jsm'), path.join(out, 'three', 'examples', 'jsm'), { recursive: true });
  for (const [f, fn] of Object.entries(edits)) {
    const p = path.join(out, f), before = fs.readFileSync(p, 'utf8'), after = fn(before);
    if (after === before) throw new Error(`mutant edit to ${f} changed nothing -- the mutant would be a no-op`);
    fs.writeFileSync(p, after);
  }
  return out;
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.jsonl': 'text/plain' };
export function serve(dir) {
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      const p = path.join(dir, decodeURIComponent(req.url.split('?')[0]));
      if (!p.startsWith(dir) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' });
      fs.createReadStream(p).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve({ base: `http://127.0.0.1:${srv.address().port}`, close: () => srv.close() }));
  });
}

export const PHONE = { viewport: { width: 360, height: 590 }, isMobile: true, hasTouch: true };   // the S10's real page area in Brave
export const DESKTOP = { viewport: { width: 1280, height: 800 } };

// Open a page, collect console lines and page errors.
export async function open(browser, url, ctxOpts = DESKTOP, { freshVisit = true } = {}) {
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  const logs = [], errors = [];
  page.on('console', m => logs.push(m.text()));
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(url);
  return { ctx, page, logs, errors };
}

// Wait until at least n '[boundary-sky ...' self-check lines have been printed.
export async function selfChecks(page, logs, n, timeout = 30000) {
  const t0 = Date.now();
  while (logs.filter(l => l.startsWith('[boundary-sky')).length < n && Date.now() - t0 < timeout) await page.waitForTimeout(100);
  return logs.filter(l => l.startsWith('[boundary-sky'));
}

// Wait for the 3D page to be running (the clock line is written every frame).
export async function ready3d(page, timeout = 30000) {
  await page.waitForFunction(() => (document.getElementById('clock') || {}).textContent, null, { timeout });
  await page.waitForTimeout(300);
}

export async function closeCard(page, tap = false) {   // the first-visit welcome, or the tour card
  if (await page.isVisible('#welcome')) { tap ? await page.tap('#welcome-look') : await page.click('#welcome-look'); await page.waitForTimeout(150); }
  if (await page.isVisible('#invite')) { tap ? await page.tap('#invite-skip') : await page.click('#invite-skip'); await page.waitForTimeout(150); }
}

// Results: each test file exports default async ({ browser, base }) => [{ name, ok, detail }]
export const check = (name, ok, detail = '') => ({ name, ok: !!ok, detail: ok ? '' : String(detail) });
