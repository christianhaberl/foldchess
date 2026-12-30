// Rough strength estimate: a level against Stockfish limited by UCI_Elo.
// Usage: node scripts/calibrate.ts <path to stockfish js> <level> <elo> <games> [offset]
// Stockfish (GPL) is only a measuring tool here and is not part of the app.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { Position, START_FEN } from '../src/engine/position.ts';
import { Engine } from '../src/engine/search.ts';
import { OPENINGS } from '../src/data/openings.ts';
const [path, lv, elo, games, off = '0'] = process.argv.slice(2);
const sf = spawn('node', [path]), waits: [RegExp, (l: string) => void][] = [];
createInterface({ input: sf.stdout }).on('line', (l) => { if (waits.length && waits[0][0].test(l)) waits.shift()![1](l); });
const until = (r: RegExp) => new Promise<string>((ok) => waits.push([r, ok]));
const say = (s: string) => sf.stdin.write(s + '\n');
let w = until(/^uciok/); say('uci'); await w;
say('setoption name UCI_LimitStrength value true'); say(`setoption name UCI_Elo value ${elo}`);
w = until(/^readyok/); say('isready'); await w;
let win = 0, draw = 0;
for (let g = 0; g < +games; g++) {
  const e = new Engine(), p = new Position(), seq: string[] = [], white = g % 2 === 0;
  const line = OPENINGS[((g >> 1) + +off) % OPENINGS.length].line.split(' ').slice(0, 6);
  for (const s of line) { const m = p.fromSan(s)!; seq.push(p.uci(m)); p.make(m); }
  say('ucinewgame');
  let o = p.outcome(), n = 0;
  while (!o && n++ < 300) {
    let u: string;
    if ((p.turn === 0) === white) { e.setPosition(START_FEN, seq); u = p.uci(e.play(+lv)); }
    else { const b = until(/^bestmove/); say(`position startpos moves ${seq.join(' ')}`); say('go movetime 300'); u = (await b).split(' ')[1]; }
    seq.push(u); p.make(p.fromUci(u)!); o = p.outcome();
  }
  if (!o || o.result === '1/2-1/2') draw++; else if ((o.result === '1-0') === white) win++;
}
console.log(`level ${lv} vs ${elo}: +${win} =${draw} -${+games - win - draw}`);
sf.kill(); process.exit(0);
