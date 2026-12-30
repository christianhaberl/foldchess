// Checks the opening lines with our rules and the endgame goals with the public tablebase.
import { Position } from '../src/engine/position.ts';
import { OPENINGS } from '../src/data/openings.ts';
import { ENDGAMES } from '../src/data/endgames.ts';
for (const o of OPENINGS) {
  const p = new Position();
  for (const s of o.line.split(' ')) { const m = p.fromSan(s); if (m === undefined || p.san(m) !== s) { console.log('BAD', o.id, s); break; } p.make(m); }
}
for (const e of ENDGAMES) {
  const r = await (await fetch('https://tablebase.lichess.ovh/standard?fen=' + e.fen.replaceAll(' ', '_'))).json() as any;
  console.log(r.category === e.goal ? 'ok ' : 'BAD', e.id, r.category, 'dtm', r.dtm, r.moves[0]?.san);
}
