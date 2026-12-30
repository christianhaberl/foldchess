import type { AnalysisDto, Req } from './worker.ts';

/** One engine worker. `cancel` drops whatever is running by restarting the worker. */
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
  play(fen: string, moves: string[], level: number, ms?: number) { return this.call<string>({ type: 'play', fen, moves, level, ms }); }
  analyse(fen: string, moves: string[], ms: number, depth = 40) { return this.call<AnalysisDto>({ type: 'analyse', fen, moves, ms, depth }); }
  cancel() {
    if (!this.pending.size) return;
    this.w?.terminate(); this.w = null; this.pending.clear();
  }
}
export const player = new Client();
export const analyst = new Client();

/** Winning chances in percent for the side the score belongs to. */
export const winPct = (cp: number) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, cp)))) - 1);
