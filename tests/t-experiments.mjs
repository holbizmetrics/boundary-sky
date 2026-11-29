// The two frontier experiments: nothing revealed before the pick, everything after.
import { open, selfChecks, check, PHONE } from './lib.mjs';
export default async ({ browser, base }) => {
  const out = [];
  let { ctx, page, logs, errors } = await open(browser, `${base}/borisov.html`, PHONE);
  await selfChecks(page, logs, 1);
  out.push(check('Borisov: reveal hidden before the pick', !(await page.isVisible('#reveal'))));
  const before = await page.evaluate(() => [...document.querySelectorAll('main > p, .box')].filter(e => !e.closest('#reveal')).map(e => e.innerText).join(' '));
  out.push(check('Borisov: no identity (MPEC, counts, issue dates) before the pick', !/MPEC|145|472|issued|11 Sept|24 Sept/.test(before)));
  await page.tap('#pick0'); await page.waitForTimeout(400);
  out.push(check('Borisov: reveal shown after the pick', await page.isVisible('#reveal')));
  out.push(check('Borisov: all three choices locked', await page.evaluate(() => ['pick0', 'pick1', 'pick2'].every(id => document.getElementById(id).disabled))));
  out.push(check('Borisov: both predictions drawn in the zoom', (await page.evaluate(() => document.querySelectorAll('#zoom circle').length)) >= 2));
  out.push(check('Borisov: no page errors', errors.length === 0, errors.join(' | ')));
  await ctx.close();
  ({ ctx, page, logs, errors } = await open(browser, `${base}/moon.html`, PHONE));
  await selfChecks(page, logs, 1);
  out.push(check('Moon: reveal hidden before the guess', !(await page.isVisible('#reveal'))));
  await page.tap('button[data-days="14"]'); await page.waitForTimeout(500);
  out.push(check('Moon: reveal shown after the guess', await page.isVisible('#reveal')));
  const v = await page.textContent('#verdict');
  out.push(check('Moon: verdict names day 8.5 and the 5.7 deg worst', v.includes('day 8.5') && v.includes('5.7°'), v.slice(0, 160)));
  out.push(check('Moon: no page errors', errors.length === 0, errors.join(' | ')));
  await ctx.close();
  return out;
};
