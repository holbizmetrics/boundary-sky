// The first-visit welcome (see-through, over the running sky), its two buttons, the version line,
// and the help page.
import { open, ready3d, check, DESKTOP, PHONE } from './lib.mjs';
export default async ({ browser, base }) => {
  const out = [];
  let { ctx, page, errors } = await open(browser, `${base}/index.html`, PHONE);
  await ready3d(page);
  const w = await page.evaluate(() => { const el = document.getElementById('welcome'); const bg = getComputedStyle(el).backgroundColor;
    const a = +(bg.match(/rgba?\(([^)]+)\)/)[1].split(',')[3] ?? 1); const card = document.querySelector('#welcome .card').getBoundingClientRect();
    return { shown: !el.hidden, alpha: a, fits: card.top >= 0 && card.bottom <= innerHeight && card.right <= innerWidth };
  });
  out.push(check('first visit: welcome shown, see-through (background alpha < 1), fits the S10 screen', w.shown && w.alpha < 1 && w.fits, JSON.stringify(w)));
  out.push(check('first visit: the tour card waits until asked for', !(await page.isVisible('#invite'))));
  const t0 = await page.textContent('#clock'); await page.waitForTimeout(900);
  out.push(check('the sky keeps running behind the welcome', (await page.textContent('#clock')) !== t0));
  const v = await page.textContent('#welcome-version');
  out.push(check('no deploy here: version says "dev build", not a made-up number', v.includes('dev build'), v));
  await page.tap('#welcome-look'); await page.waitForTimeout(200);
  out.push(check("'Just look' closes it", !(await page.isVisible('#welcome'))));
  await page.reload(); await ready3d(page);
  out.push(check('and it stays closed on the next visit', !(await page.isVisible('#welcome')) && !(await page.isVisible('#invite'))));
  out.push(check('no page errors', errors.length === 0, errors.join(' | ')));
  await ctx.close();
  ({ ctx, page } = await open(browser, `${base}/index.html`, PHONE)); await ready3d(page);
  await page.tap('#welcome-tour'); await page.waitForTimeout(400);
  out.push(check("'Take the tour' closes the welcome and starts the tour", !(await page.isVisible('#welcome')) && (await page.isVisible('#invite'))));
  await ctx.close();
  // a returning visitor who saw the OLD tour still gets the welcome once (the S10 never saw it)
  ({ ctx, page } = await open(browser, `${base}/index.html`, PHONE)); await ready3d(page);
  await page.evaluate(() => { localStorage.setItem('boundary-sky.invite.seen', '1'); localStorage.removeItem('boundary-sky.welcome.seen'); });
  await page.reload(); await ready3d(page);
  out.push(check('returning visitor who saw the old tour: welcome shown once', await page.isVisible('#welcome')));
  await page.tap('#welcome-look'); await page.waitForTimeout(200);
  // full screen: the button toggles it and says which way it goes
  const fsOk = await page.isVisible('#fullscreen');
  if (fsOk) { await page.tap('#fullscreen'); await page.waitForTimeout(500); }
  const inFs = await page.evaluate(() => !!document.fullscreenElement), label = await page.textContent('#fullscreen');
  if (fsOk) { await page.tap('#fullscreen'); await page.waitForTimeout(500); }
  const outFs = !(await page.evaluate(() => !!document.fullscreenElement));
  out.push(check('full-screen button: on (shows ✕), then off again', fsOk && inFs && label === '✕' && outFs, JSON.stringify({ fsOk, inFs, label, outFs })));
  await ctx.close();
  ({ ctx, page, errors } = await open(browser, `${base}/help.html`, DESKTOP)); await page.waitForTimeout(600);
  const txt = await page.textContent('main');
  out.push(check('help page: features, keys, labels and version are there',
    ['Real date', 'Station', 'Voyager', 'Keys', 'What the labels mean', 'conjectured'].every(x => txt.includes(x)) && /version: dev build/.test(txt), txt.slice(0, 120)));
  out.push(check('help page: no errors', errors.length === 0, errors.join(' | ')));
  await ctx.close();
  return out;
};
