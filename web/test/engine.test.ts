import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Position, perft, START_FEN } from '../src/engine/position.ts';
import { Engine, evaluate, isMate, MATE } from '../src/engine/search.ts';

const PERFT: [string, string, number, number][] = [
  ['start', START_FEN, 4, 197281],
  ['kiwipete', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 4, 4085603],
  ['rook ending', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 5, 674624],
  ['promotions', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 4, 422333],
  ['position 5', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', 4, 2103487],
  ['position 6', 'r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10', 4, 3894594],
];
for (const [name, fen, d, want] of PERFT) test(`perft ${name}`, () => assert.equal(perft(new Position(fen), d), want));

test('make/undo keeps the hash and FEN consistent', () => {
  const p = new Position();
  let seed = 7;
  for (let g = 0; g < 40; g++) {
    p.load(START_FEN);
    for (let i = 0; i < 120; i++) {
      const ms = p.legal();
      if (!ms.length) break;
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      const before = p.fen(), lo = p.lo;
      const m = ms[seed % ms.length];
      p.make(m); p.undo();
      assert.equal(p.fen(), before); assert.equal(p.lo, lo);
      p.make(m);
      const q = new Position(p.fen());
      assert.equal(q.lo, p.lo); assert.equal(q.hi, p.hi);
    }
  }
});

test('evaluation is colour-symmetric', () => {
  const flip = (fen: string) => {
    const [b, t, c] = fen.split(' ');
    const sw = (s: string) => [...s].map((x) => (x === x.toLowerCase() ? x.toUpperCase() : x.toLowerCase())).join('');
    return `${sw(b.split('/').reverse().join('/'))} ${t === 'w' ? 'b' : 'w'} ${c === '-' ? '-' : sw(c)} - 0 1`;
  };
  for (const [, fen] of PERFT) assert.equal(evaluate(new Position(fen)), evaluate(new Position(flip(fen))));
  for (const fen of ['8/8/4k3/8/8/2BNK3/8/8 w - - 0 1', '8/5k2/8/3P4/8/4K3/8/8 b - - 0 1', '8/8/4k3/8/8/4K2R/8/8 w - - 0 1'])
    assert.equal(evaluate(new Position(fen)), evaluate(new Position(flip(fen))));
});

const play = (sans: string, fen = START_FEN) => {
  const p = new Position(fen);
  for (const s of sans.split(' ')) { const m = p.fromSan(s); assert.ok(m !== undefined, s); p.make(m!); }
  return p;
};
test('outcomes', () => {
  assert.deepEqual(play('f3 e5 g4 Qh4#').outcome(), { result: '0-1', reason: 'checkmate' });
  assert.equal(new Position('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').outcome()?.reason, 'stalemate');
  assert.equal(new Position('7k/8/6K1/8/8/8/8/6N1 b - - 0 1').outcome()?.reason, 'material');
  assert.equal(new Position('7k/8/6K1/8/8/8/8/5NN1 b - - 0 1').outcome(), null);
  assert.equal(play('Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1').outcome(), null);
  assert.equal(play('Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1 Ng8').outcome()?.reason, 'repetition');
  assert.equal(new Position('7k/8/6K1/8/8/8/8/R7 w - - 100 90').outcome()?.reason, 'fifty');
});
test('SAN disambiguation, castling, en passant, promotion', () => {
  const p = new Position('4k3/8/8/8/8/8/4K3/R6R w - - 0 1');
  assert.equal(p.san(p.fromUci('a1d1')!), 'Rad1');
  assert.equal(play('e4 Nf6 e5 d5 exd6').fen().split(' ')[0], 'rnbqkb1r/ppp1pppp/3P1n2/8/8/8/PPPP1PPP/RNBQKBNR');
  play('e4 e5 Nf3 Nc6 Bc4 Bc5 O-O');
  const q = new Position('8/P6k/8/8/8/8/8/K7 w - - 0 1');
  assert.deepEqual(q.legal().map((m) => q.san(m)).filter((s) => s.startsWith('a8')).sort(), ['a8=B', 'a8=N', 'a8=Q', 'a8=R']);
});

test('engine finds forced mates', () => {
  const e = new Engine();
  for (const [fen, n] of [
    ['6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', 1],
    ['r2qkb1r/pp2nppp/3p4/2pNN1B1/2BnP3/3P4/PPP2PPP/R2bK2R w KQkq - 1 1', 2],
    ['1rb4r/pkPp3p/1b1P3n/1Q6/N3Pp2/8/P1P3PP/7K w - - 1 1', 2],
  ] as const) {
    e.setPosition(fen);
    const a = e.analyse(12, 4000);
    assert.ok(isMate(a.score), fen);
    assert.equal(Math.ceil((MATE - a.score) / 2), n, fen);
  }
});

test('engine mates with queen, rook and two bishops', () => {
  for (const fen of ['8/8/8/4k3/8/8/8/3QK3 w - - 0 1', '8/8/8/4k3/8/8/8/R3K3 w - - 0 1', '8/8/8/4k3/8/8/8/2B1KB2 w - - 0 1']) {
    const e = new Engine();
    const moves: string[] = [];
    const p = new Position(fen);
    while (!p.outcome()) {
      e.setPosition(fen, moves);
      const m = e.analyse(30, 120).best;
      moves.push(p.uci(m)); p.make(m);
    }
    assert.equal(p.outcome()?.reason, 'checkmate', fen);
  }
});

test('every level returns a legal move', () => {
  const e = new Engine();
  for (let l = 1; l <= 10; l++) { e.setPosition(PERFT[1][1]); assert.ok(e.pos.legal().includes(e.play(l, Math.random, 200))); }
});
