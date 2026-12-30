import { MATE } from './search.ts';
import type { AnalysisDto } from './worker.ts';

/** What the Android shell offers: Stockfish as a native process, spoken to in UCI lines. */
export interface NativeUci { uciStart(): boolean; uciSend(line: string): void; cores(): number }
declare global { interface Window { __uci?: (line: string) => void } }

interface Job { owner: object; setup: string[]; go: string; done: (a: AnalysisDto) => void; dropped?: boolean }
type Send = (line: string) => void;

/** One shared Stockfish. Jobs run one after another; a dropped job is stopped and never answers. */
class Stockfish {
  private send: Send | null = null;
  private starting: Promise<void> | null = null;
  private wait: { token: string; ok: () => void } | null = null;
  private queue: Job[] = [];
  private now: Job | null = null;
  private last: AnalysisDto = { best: '', score: 0, depth: 0, pv: [] };
  kind: 'native' | 'wasm' | null = null;

  private line = (raw: string) => {
    for (const l of raw.split('\n')) {
      if (this.wait && l.startsWith(this.wait.token)) { const w = this.wait; this.wait = null; w.ok(); }
      else if (l.startsWith('info ') && !/ (upperbound|lowerbound) /.test(l)) {
        const m = / depth (\d+).* score (cp|mate) (-?\d+).* pv (.+)$/.exec(l);
        if (m) {
          const n = +m[3];
          this.last = { best: '', depth: +m[1], pv: m[4].trim().split(' '), score: m[2] === 'cp' ? n : n > 0 ? MATE - 2 * n + 1 : -MATE - 2 * n };
        }
      } else if (l.startsWith('bestmove')) {
        const j = this.now; this.now = null;
        if (j && !j.dropped) j.done({ ...this.last, best: l.split(' ')[1] });
        this.next();
      }
    }
  };

  private expect(token: string, cmd: string, ms: number) {
    return new Promise<void>((ok, no) => {
      const t = setTimeout(() => { this.wait = null; no(new Error('Stockfish did not answer ' + cmd)); }, ms);
      this.wait = { token, ok: () => { clearTimeout(t); ok(); } };
      this.send!(cmd);
    });
  }
  private async connect(kind: 'native' | 'wasm') {
    if (kind === 'native') {
      const n = window.FoldNative as unknown as NativeUci;
      window.__uci = this.line;
      if (!n.uciStart()) throw new Error('no native engine');
      this.send = (l) => n.uciSend(l);
    } else {
      const w = new Worker('stockfish/stockfish-19-lite-single.js');
      const failed = new Promise<never>((_, no) => { w.onerror = (e) => no(new Error(e.message || 'Stockfish failed to load')); });
      w.onmessage = (e) => { if (typeof e.data === 'string') this.line(e.data); };
      this.send = (l) => w.postMessage(l);
      await Promise.race([this.expect('uciok', 'uci', 30000), failed]);
    }
    if (kind === 'native') {
      await this.expect('uciok', 'uci', 8000);
      // Leave two cores to the interface; more than six mostly makes heat.
      this.send(`setoption name Threads value ${Math.max(1, Math.min(6, (window.FoldNative as unknown as NativeUci).cores() - 2))}`);
      this.send('setoption name Hash value 128');
    } else this.send('setoption name Hash value 32');
    await this.expect('readyok', 'isready', 15000);
    this.kind = kind;
  }
  ready() {
    return (this.starting ??= (async () => {
      if (window.FoldNative && 'uciStart' in window.FoldNative) {
        try { return await this.connect('native'); } catch (e) { console.warn(String(e)); }
      }
      await this.connect('wasm');
    })());
  }

  private next() {
    if (this.now) return;
    const j = this.queue.shift();
    if (!j) return;
    this.now = j; this.last = { best: '', score: 0, depth: 0, pv: [] };
    for (const l of j.setup) this.send!(l);
    this.send!(j.go);
  }
  /** `elo` limits the playing strength (1320 to 3190); without it Stockfish plays at full strength. */
  async run(owner: object, fen: string, moves: string[], ms: number, elo?: number, depth?: number) {
    let dropped = false; const token = { cancel: () => { dropped = true; } }; this.early.add(token); this.owners.set(token, owner);
    try { await this.ready(); } finally { this.early.delete(token); }
    return new Promise<AnalysisDto>((done) => {
      if (dropped) return;
      const setup = [`setoption name UCI_LimitStrength value ${!!elo}`, ...(elo ? [`setoption name UCI_Elo value ${elo}`] : []), `position fen ${fen}${moves.length ? ' moves ' + moves.join(' ') : ''}`];
      this.queue.push({ owner, setup, go: `go movetime ${Math.round(ms)}${depth ? ` depth ${depth}` : ''}`, done });
      this.next();
    });
  }
  private early = new Set<{ cancel: () => void }>();
  private owners = new WeakMap<object, object>();
  cancel(owner: object) {
    for (const t of this.early) if (this.owners.get(t) === owner) t.cancel();
    this.queue = this.queue.filter((j) => j.owner !== owner);
    if (this.now?.owner === owner && !this.now.dropped) { this.now.dropped = true; this.send!('stop'); }
  }
}
export const stockfish = new Stockfish();
