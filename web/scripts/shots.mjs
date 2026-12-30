// Screenshots at the OPPO Find N6 sizes with a simulated hinge. Usage: node scripts/shots.mjs <outdir> [url]
import { chromium } from 'playwright';
import { readdirSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
const out = process.argv[2], url = process.argv[3] ?? 'http://localhost:4179/';
mkdirSync(out, { recursive: true });
const root = homedir() + '/.cache/ms-playwright/', dir = readdirSync(root).filter((d) => /^chromium-\d+$/.test(d)).sort().at(-1);
const sub = readdirSync(root + dir).find((d) => d.startsWith('chrome-'));
const b = await chromium.launch({ executablePath: `${root}${dir}/${sub}/chrome` });
const D = 3, IN = { width: 749, height: 827 }, LAND = { width: 827, height: 749 }, COVER = { width: 380, height: 872 };
const V = { axis: 'vertical', start: 374.5, end: 374.5 }, H = { axis: 'horizontal', start: 374.5, end: 374.5 };
async function page(viewport, fold, opts = {}) {
  const c = await b.newContext({ viewport, deviceScaleFactor: D, hasTouch: true, locale: opts.locale ?? 'en-GB', colorScheme: opts.dark ? 'dark' : 'light', serviceWorkers: 'block' });
  const p = await c.newPage();
  p.on('pageerror', (e) => console.log('PAGE ERROR', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text()));
  await p.addInitScript((o) => { if (o) for (const [k, v] of Object.entries(o)) localStorage.setItem('foldchess.' + k, JSON.stringify(v)); }, opts.store);
  await p.goto(url); await p.evaluate(([f, i]) => { window.__insets(...i); window.__fold(f); }, [fold, [viewport === COVER ? 36 : 30, 0, 20, 0]]);
  await p.waitForTimeout(250);
  return p;
}
const shot = (p, n) => p.screenshot({ path: `${out}/${n}.png`, scale: 'css' });
const mid = 'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 f3g5 d7d5 e4d5 f6d5 g5f7 e8f7 d1f3 f7e6 b1c3'.split(' ');
const game = (o) => ({ mode: 'cpu', level: 5, human: 'b', coach: false, fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', moves: mid, result: null, date: '2026-12-30', clock: { base: 300, inc: 0 }, times: mid.concat('').map(() => [243000, 188000]), ...o });
let p;
for (const [n, vp, f, o] of [['home-open', IN, { ...V, half: false }, {}], ['home-cover', COVER, null, { dark: true, locale: 'de-AT' }]]) { p = await page(vp, f, o); await shot(p, n); }
for (const [n, vp, f] of [['play-open', IN, { ...V, half: false }], ['play-wide', LAND, { ...H, half: false }], ['play-tabletop', LAND, { ...H, half: true }], ['play-book', IN, { ...V, half: true }], ['play-cover', COVER, null], ['play-desk', { width: 1366, height: 768 }, null]]) {
  p = await page(vp, f, { store: { game: game() } }); await p.click('.resume'); await p.waitForTimeout(300); await shot(p, n);
}
p = await page(IN, { ...V, half: false }, { store: { game: game({ mode: 'two' }) } }); await p.click('.resume'); await p.waitForTimeout(300); await shot(p, 'two-open');
p = await page(COVER, null, { store: { last: game({ result: { result: '1-0', reason: 'resign' } }) } }); await p.click('.drill:last-child'); await p.waitForTimeout(5500); await p.click('.moves span:nth-child(12) button'); await shot(p, 'review-cover');
p = await page(IN, { ...V, half: false }, {}); await p.click('.drill:nth-of-type(1)'); await p.waitForTimeout(1500); await shot(p, 'puzzle-open');
await b.close();
