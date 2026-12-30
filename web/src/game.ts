import { Position, START_FEN, type Outcome } from './engine/position.ts';
import { load, save } from './store.ts';

export interface Game {
  mode: 'cpu' | 'two'; level: number; human: 'w' | 'b'; coach: boolean;
  fen: string; moves: string[]; result: Outcome | null; date: string;
  clock: { base: number; inc: number } | null;
  /** Remaining milliseconds [white, black] before each ply; the last entry is running. */
  times: [number, number][];
}
export function newGame(o: Pick<Game, 'mode' | 'level' | 'human' | 'coach' | 'clock'> & { fen?: string; moves?: string[] }): Game {
  const ms = (o.clock?.base ?? 0) * 1000, moves = o.moves ?? [];
  return { ...o, fen: o.fen ?? START_FEN, moves, result: null, date: new Date().toISOString().slice(0, 10), times: Array.from({ length: moves.length + 1 }, () => [ms, ms]) };
}
export function replay(fen: string, moves: string[]): Position {
  const p = new Position(fen);
  for (const u of moves) { const m = p.fromUci(u); if (m === undefined) break; p.make(m); }
  return p;
}
export function sans(fen: string, moves: string[]): string[] {
  const p = new Position(fen);
  return moves.map((u) => { const m = p.fromUci(u)!; const s = p.san(m); p.make(m); return s; });
}
export function pgn(g: Game): string {
  const cpu = `Foldchess level ${g.level}`;
  const w = g.mode === 'two' ? 'White' : g.human === 'w' ? 'Player' : cpu, b = g.mode === 'two' ? 'Black' : g.human === 'b' ? 'Player' : cpu;
  const res = g.result?.result ?? '*', first = new Position(g.fen);
  const tags = [['Event', 'Foldchess'], ['Site', '?'], ['Date', g.date.replaceAll('-', '.')], ['Round', '-'], ['White', w], ['Black', b], ['Result', res]];
  if (g.fen !== START_FEN) tags.push(['SetUp', '1'], ['FEN', g.fen]);
  let text = '', n = first.full, black = !!first.turn;
  sans(g.fen, g.moves).forEach((s, i) => {
    if (!black) text += `${n}. `; else if (!i) text += `${n}... `;
    text += s + ' ';
    if (black) n++;
    black = !black;
  });
  return tags.map(([k, v]) => `[${k} "${v}"]`).join('\n') + '\n\n' + (text + res).replace(/(.{1,78})(\s|$)/g, '$1\n');
}
export const loadGame = (key: 'game' | 'last'): Game | null => { const g = load<Partial<Game>>(key, {}); return g.moves && g.fen ? (g as Game) : null; };
export const saveGame = (key: 'game' | 'last', g: Game) => save(key, g);
