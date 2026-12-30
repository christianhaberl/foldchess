// Exhaustive forced-mate solver, independent of the engine. Usage: node scripts/mate-check.ts "<fen>" [max]
import { Position } from '../src/engine/position.ts';
const p = new Position(process.argv[2]);
const wins = (n: number): boolean => p.legal().some((m) => {
  p.make(m);
  const r = p.legal();
  const ok = r.length ? n > 1 && r.every((x) => { p.make(x); const w = wins(n - 1); p.undo(); return w; }) : p.inCheck();
  p.undo();
  return ok;
});
for (let n = 1; n <= +(process.argv[3] ?? 3); n++) if (wins(n)) { console.log('mate in', n); process.exit(0); }
console.log('none');
