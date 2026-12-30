import { stockfish } from './stockfish.ts';
import type { AnalysisDto, Req } from './worker.ts';

/**
 * Who plays which level. Stockfish cannot be limited below 1320, so levels 1 to 5 are the small built-in engine.
 * Elo values are Stockfish's own UCI_Elo scale; the last level is unlimited.
 */
const STOCKFISH_LEVELS: Record<number, { elo?: number; ms: number }> = { 6: { elo: 1600, ms: 400 }, 7: { elo: 1900, ms: 500 }, 8: { elo: 2250, ms: 700 }, 9: { elo: 2700, ms: 1000 }, 10: { ms: 2500 } };

/** One user of the engines. `cancel` drops whatever is running ; the small engine's worker is restarted for that. */
class Client {
  private w: Worker | null = null;
  private id = 0;
  private pending = new Map<number, (r: never) => void>();

  private call<T>(req: Req): Promise<T> {
    if (!this.w) {
      this.w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      this.w.onmessage = (e) => { this.pending.get(e.data.id)?.(e.data.res as never); this.pending.delete(e.data.id); };
      this.w.onerror = (e) => console.error('engine worker', e.message);
    }
    const id = ++this.id;
    return new Promise<T>((ok) => { this.pending.set(id, ok as never); this.w!.postMessage({ id, req }); });
  }
  async play(fen: string, moves: string[], level: number, ms = Infinity) {
    const L = STOCKFISH_LEVELS[level];
    if (L) {
      try { return (await stockfish.run(this, fen, moves, Math.min(L.ms, ms), L.elo)).best; } catch (e) { console.warn(String(e)); }
    }
    return this.call<string>({ type: 'play', fen, moves, level, ms: Number.isFinite(ms) ? ms : undefined });
  }
  async analyse(fen: string, moves: string[], ms: number, depth = 40): Promise<AnalysisDto> {
    try { return await stockfish.run(this, fen, moves, ms, undefined, depth); } catch (e) { console.warn(String(e)); }
    return this.call<AnalysisDto>({ type: 'analyse', fen, moves, ms, depth });
  }
  cancel() {
    stockfish.cancel(this);
    if (!this.pending.size) return;
    this.w?.terminate(); this.w = null; this.pending.clear();
  }
}
export const player = new Client();
export const analyst = new Client();

/** Winning chances in percent for the side the score belongs to. */
export const winPct = (cp: number) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, cp)))) - 1);
