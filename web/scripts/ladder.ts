// Plays neighbouring levels against each other to check that every step really is stronger.
// Usage: node scripts/ladder.ts [games per pair] [first level] [last level]
import { Position } from '../src/engine/position.ts';
import { Engine } from '../src/engine/search.ts';

const games = +(process.argv[2] ?? 20), from = +(process.argv[3] ?? 1), to = +(process.argv[4] ?? 10);
const OPEN = ['e2e4 e7e5', 'd2d4 d7d5', 'e2e4 c7c5', 'g1f3 g8f6', 'c2c4 e7e5', 'e2e4 e7e6', 'd2d4 g8f6', 'e2e4 c7c6', 'b2b3 e7e5', 'd2d4 f7f5'];

for (let l = from; l < to; l++) {
  let pts = 0, w = 0, d = 0;
  for (let g = 0; g < games; g++) {
    const hi = new Engine(), lo = new Engine();
    const hiWhite = g % 2 === 0;
    const moves = OPEN[(g >> 1) % OPEN.length].split(' ');
    const p = new Position();
    for (const u of moves) p.make(p.fromUci(u)!);
    const start = p.fen();
    let o = p.outcome(), n = 0;
    const seq: string[] = [];
    while (!o && n++ < 240) {
      const hiMoves = (p.turn === 0) === hiWhite;
      const e = hiMoves ? hi : lo;
      e.setPosition(start, seq);
      const m = e.play(hiMoves ? l + 1 : l, Math.random, 400);
      seq.push(p.uci(m)); p.make(m); o = p.outcome();
    }
    if (!o || o.result === '1/2-1/2') { pts += 0.5; d++; }
    else if ((o.result === '1-0') === hiWhite) { pts++; w++; }
  }
  console.log(`level ${l + 1} vs ${l}: ${pts}/${games}  (+${w} =${d} -${games - w - d})`);
}
