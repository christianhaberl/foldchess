// Picks a balanced puzzle set from the Lichess CSV and replays every line with our own rules.
// Usage: node scripts/build-puzzles.ts <puzzles.csv>
import { readFileSync, writeFileSync } from 'node:fs';
import { Position } from '../src/engine/position.ts';
import { THEMES } from '../src/data/themes.ts';

const PER_THEME = 14; // per theme and 200-point rating band
const seen = new Set<string>(), out: [string, string, string, number, number][] = [];
const count = new Map<string, number>();
for (const line of readFileSync(process.argv[2], 'utf8').split('\n').slice(1)) {
  const [id, fen, moves, rating, dev, pop, plays, themes] = line.split(',');
  if (!themes || +pop < 92 || +plays < 1500 || +dev > 90 || seen.has(id)) continue;
  const tags = themes.split(' ');
  const mask = THEMES.reduce((m, t, i) => (tags.includes(t) ? m | (1 << i) : m), 0);
  if (!mask) continue;
  const band = Math.min(12, Math.floor(+rating / 200));
  const need = THEMES.filter((t, i) => mask & (1 << i) && (count.get(t + band) ?? 0) < PER_THEME);
  if (!need.length) continue;
  const p = new Position(fen);
  const seq = moves.split(' ');
  if (seq.length > 11) continue; // keep lines to five moves
  if (!seq.every((u) => { const m = p.fromUci(u); return m !== undefined && p.make(m); })) { console.error('illegal', id); continue; }
  if (tags.some((t) => t.startsWith('mateIn')) && p.outcome()?.reason !== 'checkmate') { console.error('no mate', id); continue; }
  for (const t of THEMES) if (tags.includes(t)) count.set(t + band, (count.get(t + band) ?? 0) + 1);
  seen.add(id);
  out.push([id, fen.split(' ').slice(0, 4).join(' '), moves, +rating, mask]);
}
out.sort((a, b) => a[3] - b[3]);
writeFileSync(new URL('../src/data/puzzles.json', import.meta.url), '[\n' + out.map((x) => JSON.stringify(x)).join(',\n') + '\n]\n');
console.log(out.length, 'puzzles', out[0][3], '-', out.at(-1)![3]);
for (const [i, t] of THEMES.entries()) console.log(t, out.filter((x) => x[4] & (1 << i)).length);
