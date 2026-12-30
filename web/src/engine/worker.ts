import { Engine } from './search.ts';

export type Req =
  | { type: 'play'; fen: string; moves: string[]; level: number; ms?: number }
  | { type: 'analyse'; fen: string; moves: string[]; depth: number; ms: number };
export interface AnalysisDto { best: string; score: number; depth: number; pv: string[] }

const engine = new Engine();
self.onmessage = (e: MessageEvent<{ id: number; req: Req }>) => {
  const { id, req } = e.data;
  engine.setPosition(req.fen, req.moves);
  const uci = (m: number) => engine.pos.uci(m);
  if (req.type === 'play') self.postMessage({ id, res: uci(engine.play(req.level, Math.random, req.ms)) });
  else {
    const a = engine.analyse(req.depth, req.ms);
    self.postMessage({ id, res: { best: uci(a.best), score: a.score, depth: a.depth, pv: a.pv.map(uci) } satisfies AnalysisDto });
  }
};
