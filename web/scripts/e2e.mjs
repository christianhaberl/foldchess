// Plays through the main flows with touch input. Usage: node scripts/e2e.mjs [url]
import { chromium } from 'playwright';
import { readdirSync } from 'node:fs';
import { homedir } from 'node:os';
const url = process.argv[2] ?? 'http://localhost:4179/', outDir = process.argv[3];
const root = homedir() + '/.cache/ms-playwright/', dir = readdirSync(root).filter((d) => /^chromium-\d+$/.test(d)).sort().at(-1);
const b = await chromium.launch({ executablePath: `${root}${dir}/${readdirSync(root + dir).find((d) => d.startsWith('chrome-'))}/chrome` });
let fails = 0;
const ok = (c, n) => { console.log(c ? 'ok  ' : 'FAIL', n); if (!c) fails++; };
const FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
async function open(store = {}) {
  const c = await b.newContext({ viewport: { width: 749, height: 827 }, deviceScaleFactor: 3, hasTouch: true, locale: 'en-GB', serviceWorkers: 'block' });
  const p = await c.newPage();
  p.on('pageerror', (e) => ok(false, 'page error ' + e.message));
  await p.addInitScript((o) => { if (!sessionStorage.x) { sessionStorage.x = 1; for (const [k, v] of Object.entries(o)) localStorage.setItem('foldchess.' + k, JSON.stringify(v)); } }, store);
  await p.goto(url);
  await p.evaluate(() => { window.__insets(30, 0, 20, 0); window.__fold({ axis: 'vertical', half: false, start: 374.5, end: 374.5 }); });
  p.flip = false;
  p.at = async (s) => { const r = await p.locator('.board').boundingBox(), k = r.width / 8, f = s.charCodeAt(0) - 97, n = +s[1] - 1; return [r.x + ((p.flip ? 7 - f : f) + 0.5) * k, r.y + ((p.flip ? n : 7 - n) + 0.5) * k]; };
  p.mv = async (a, z) => { await p.touchscreen.tap(...await p.at(a)); await p.touchscreen.tap(...await p.at(z)); };
  p.sans = () => p.locator('.moves button').allTextContents();
  p.game = (k = 'game') => p.evaluate((x) => JSON.parse(localStorage.getItem('foldchess.' + x) ?? 'null'), k);
  p.pic = (n) => outDir && p.screenshot({ path: `${outDir}/${n}.png`, scale: 'css' });
  return p;
}
const G = (o) => { const moves = o.moves ?? []; return { mode: 'two', level: 1, human: 'w', coach: false, fen: FEN, moves, result: null, date: '2026-12-30', clock: null, times: [...moves, ''].map(() => [0, 0]), ...o }; };
const wait = (p, f, ms = 8000) => p.waitForFunction(f, null, { timeout: ms }).then(() => true, () => false);

{ // two players: fool's mate by tapping, verdict, review available
  const p = await open(); await p.click('.modes button:nth-child(2)'); await p.click('.btn.big');
  await p.mv('f2', 'f3'); await p.mv('e7', 'e5'); await p.mv('g2', 'g4'); await p.mv('d8', 'h4');
  ok(await wait(p, () => document.querySelector('.verdict')?.textContent.includes('Black wins')), 'two players: mate ends the game');
  await p.pic('mate'); ok((await p.game('last')).moves.length === 4 && !(await p.game()), 'finished game stored for review');
  await p.click('.sheet .btn.main'); ok(await wait(p, () => document.querySelector('.stage .acc b')?.textContent.match(/\d/), 9000), 'review reports accuracy'); await p.pic('review');
}
{ // computer answers, take back removes both moves, illegal move is refused, drag works
  const p = await open({ setup: { mode: 'cpu', level: 3, side: 'w', clock: '300+0', coach: false } }); await p.click('.btn.big');
  await p.mv('e2', 'e5'); ok((await p.sans()).length === 0, 'illegal move refused');
  const [x, y] = await p.at('d2'), [u, v] = await p.at('d4');
  await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move((x + u) / 2, (y + v) / 2, { steps: 4 }); await p.mouse.move(u, v, { steps: 4 }); await p.mouse.up();
  ok(await wait(p, () => document.querySelectorAll('.moves button').length === 2), 'dragged move, computer replies'); ok((await p.sans())[0] === 'd4', 'drag landed on d4');
  const t0 = (await p.locator('time').allTextContents())[1]; await p.waitForTimeout(1300); ok(t0 !== (await p.locator('time').allTextContents())[1], 'clock runs');
  await p.click('[aria-label="Hint"]'); ok(await wait(p, () => document.querySelector('.mark.hint')), 'hint marks a piece');
  await p.click('[aria-label="Hint"]'); ok(await wait(p, () => document.querySelector('.arrows .hint')), 'second tap shows the move');
  await p.click('[aria-label="Take back"]'); ok((await p.game()).moves.length === 0, 'take back removes both plies');
}
{ // coach stops a blunder
  const p = await open({ game: G({ mode: 'cpu', level: 3, coach: true, moves: ['e2e4', 'e7e5'] }) }); await p.click('.resume'); await p.waitForTimeout(700);
  await p.mv('f1', 'a6'); ok(await wait(p, () => document.querySelector('.warn')), 'coach warns about Ba6'); await p.pic('coach');
  await p.click('.warn .btn.main'); ok((await p.game()).moves.length === 2 && !(await p.$('.warn')), 'coach take back');
  await p.mv('g1', 'f3'); ok(await wait(p, () => document.querySelectorAll('.moves button').length === 4), 'good move passes without comment');
  await p.mv('f3', 'g5'); await wait(p, () => document.querySelector('.warn')); if (await p.$('.warn')) { await p.click('.warn .btn:not(.main)'); ok(await wait(p, () => document.querySelectorAll('.moves button').length === 6), 'play it anyway continues'); }
}
{ // promotion picker, castling, en passant
  const p = await open({ game: G({ fen: '7k/P6p/8/8/8/8/8/K7 w - - 0 1', moves: ['a1b1', 'h8g8'] }) }); await p.click('.resume');
  await p.mv('a7', 'a8'); ok(await wait(p, () => document.querySelectorAll('.promo button').length === 4), 'promotion picker'); await p.pic('promo');
  await p.click('.promo button:nth-child(4)'); ok((await p.game()).moves.at(-1) === 'a7a8n', 'underpromotion to knight');
  const q = await open({ game: G({ moves: 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5'.split(' ') }) }); await q.click('.resume'); await q.mv('e1', 'g1'); ok((await q.game()).moves.at(-1) === 'e1g1', 'castling');
}
{ // time forfeits; bare king cannot win on time
  const p = await open({ game: G({ moves: ['e2e4'], clock: { base: 60, inc: 0 }, times: [[60000, 60000], [60000, 900]] }) }); await p.click('.resume');
  ok(await wait(p, () => document.querySelector('.verdict')?.textContent.includes('White wins')), 'flag fall loses');
  const q = await open({ game: G({ fen: '7k/8/8/8/8/8/R7/K7 w - - 0 1', moves: ['a2a3', 'h8g8'], clock: { base: 60, inc: 0 }, times: [[60000, 60000], [60000, 60000], [900, 60000]] }) }); await q.click('.resume');
  ok(await wait(q, () => document.querySelector('.verdict')?.textContent.includes('Draw')), 'flag fall against a bare king is a draw');
}
{ // unfold keeps the game, computer opens when the player is Black, resume after reload
  const p = await open({ setup: { mode: 'cpu', level: 2, side: 'b', clock: '0', coach: false } }); await p.click('.btn.big'); p.flip = true;
  ok(await wait(p, () => document.querySelectorAll('.moves button').length === 1), 'computer opens as White');
  await p.setViewportSize({ width: 380, height: 872 }); await p.evaluate(() => window.__fold(null)); await p.waitForTimeout(200); ok(await p.$('.stage.cover'), 'folding switches to the cover layout'); ok((await p.game()).moves.length === 1, 'game survives folding');
  await p.reload(); ok(await p.$('.resume'), 'game can be resumed after a restart');
}
{ // puzzles: solve one with the stored solution
  const p = await open(); await p.click('.drill >> nth=0'); await wait(p, () => document.querySelector('.r-bottom')?.textContent.includes('Find the best move'));
  p.flip = (await p.textContent('.co')) === 'h';
  for (let i = 0; i < 8 && !(await p.$('.btn.main')); i++) {
    if (!(await p.$('.arrows .hint'))) await p.click('.panel .btn');
    const s = await p.evaluate(() => { const [x1, y1, x2, y2] = document.querySelector('.arrows .hint path').getAttribute('d').match(/[\d.]+/g).map(Number); const h = document.querySelector('.arrows .head').getAttribute('d').match(/[\d.]+/g).map(Number); return [x1, y1, h[0], h[1]].map(Math.floor); });
    const r = await p.locator('.board').boundingBox(), k = r.width / 8;
    await p.touchscreen.tap(r.x + (s[0] + 0.5) * k, r.y + (s[1] + 0.5) * k); await p.touchscreen.tap(r.x + (s[2] + 0.5) * k, r.y + (s[3] + 0.5) * k);
    await p.waitForTimeout(300); if (await p.$('.promo')) await p.click('.promo button'); await p.waitForTimeout(700);
  }
  ok(await p.$('.btn.main'), 'puzzle solved to the end'); ok((await p.game('progress')).rating < 1000, 'using the solution costs rating'); await p.pic('puzzle-done');
}
{ // endgame reply, opening drill wrong/right move, coordinates
  const p = await open(); await p.click('.drill >> nth=1'); await p.click('.drill >> nth=0'); await p.mv('d1', 'd3'); ok(await wait(p, () => document.querySelector('.state')?.textContent.endsWith('2')), 'endgame: defender replies'); await p.pic('endgame');
  const q = await open(); await q.click('.drill >> nth=2'); await q.click('.drill >> nth=0'); await q.mv('d2', 'd4'); ok(await wait(q, () => document.querySelector('.mark.bad')), 'opening: wrong move flagged');
  await q.mv('e2', 'e4'); ok(await wait(q, () => document.querySelector('.r-bottom')?.textContent.includes('2 of')), 'opening: line continues'); await q.pic('opening');
  const r = await open(); await r.click('.drill >> nth=3'); await r.click('.btn.main');
  for (let i = 0; i < 3; i++) await r.touchscreen.tap(...await r.at((await r.textContent('.target')).trim())); ok((await r.textContent('.r-bottom')).includes('Score 3'), 'coordinates count');
}
await b.close(); console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
