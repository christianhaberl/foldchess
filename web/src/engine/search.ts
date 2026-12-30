// Engine: iterative-deepening alpha-beta with transposition table, null move, late-move
// reductions and quiescence search. Weaker levels search less and misjudge moves on purpose.
import { Position, BISHOP, BLACK, KING, KING_D, KNIGHT, KNIGHT_D, PAWN, QUEEN, ROOK, WHITE } from './position.ts';
import type { Color, Move } from './position.ts';

export const MATE = 30000;
export const isMate = (s: number) => Math.abs(s) > MATE - 500;

const VAL = [0, 100, 320, 330, 500, 900, 0];

// Piece-square tables, rank 8 first (Michniewski's simplified evaluation).
const T: Record<number, number[]> = {
  [PAWN]: [
    0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5,
    0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  [KNIGHT]: [
    -50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30,
    -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  [BISHOP]: [
    -20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10,
    -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  [ROOK]: [
    0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
  [QUEEN]: [
    -20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5,
    0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  [KING]: [
    -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30,
    -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
};
const KING_END = [
  -50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30,
  -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50];
const PASSED = [0, 5, 10, 20, 40, 70, 120, 0];

const PST = new Int16Array(16 * 128), KEND = new Int16Array(16 * 128);
for (let t = 1; t <= 6; t++) for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
  const s = (r << 4) | f;
  PST[(t << 7) | s] = VAL[t] + T[t][(7 - r) * 8 + f];
  PST[((t | 8) << 7) | s] = VAL[t] + T[t][r * 8 + f];
  if (t === KING) { KEND[(t << 7) | s] = KING_END[(7 - r) * 8 + f]; KEND[((t | 8) << 7) | s] = KING_END[r * 8 + f]; }
}
const PHASE = [0, 0, 1, 1, 2, 4, 0];
const MOB = [0, 0, 4, 4, 2, 1, 0];

const pawnMax = new Int8Array(16), pawnMin = new Int8Array(16), pawnCount = new Int8Array(16);

const dist = (a: number, b: number) => Math.max(Math.abs((a & 7) - (b & 7)), Math.abs((a >> 4) - (b >> 4)));
const edge = (s: number) => { const f = s & 7, r = s >> 4; return Math.max(3 - f, f - 4) + Math.max(3 - r, r - 4); };

/** Static evaluation in centipawns from the side to move. */
export function evaluate(p: Position): number {
  const b = p.board;
  let phase = 0, score = 0, matW = 0, matB = 0, pawnsW = 0, pawnsB = 0, bishW = 0, bishB = 0, bishSqW = 0, bishSqB = 0, nW = 0, nB = 0;
  pawnMax.fill(-1); pawnMin.fill(8); pawnCount.fill(0);
  for (let s = 0; s < 128; s++) {
    if (s & 0x88) { s += 7; continue; }
    const q = b[s];
    if ((q & 7) === PAWN) {
      const k = (q & 8) | (s & 7), r = s >> 4;
      pawnCount[k]++;
      if (r > pawnMax[k]) pawnMax[k] = r;
      if (r < pawnMin[k]) pawnMin[k] = r;
    }
  }
  for (let s = 0; s < 128; s++) {
    if (s & 0x88) { s += 7; continue; }
    const q = b[s];
    if (!q) continue;
    const t = q & 7, c = q & 8, sign = c ? -1 : 1, f = s & 7, r = s >> 4;
    let v = 0;
    if (t !== KING) {
      v = PST[(q << 7) | s];
      phase += PHASE[t];
      if (c) { matB += VAL[t]; if (t === PAWN) pawnsB++; } else { matW += VAL[t]; if (t === PAWN) pawnsW++; }
    }
    if (t === PAWN) {
      const own = c;
      const l = f > 0 ? pawnCount[own | (f - 1)] : 0, rr = f < 7 ? pawnCount[own | (f + 1)] : 0;
      if (!l && !rr) v -= 14;
      if (pawnCount[own | f] > 1) v -= 9;
      const foe = own ^ 8;
      let passed = true;
      for (let g = Math.max(0, f - 1); g <= Math.min(7, f + 1); g++) {
        if (c ? pawnMin[foe | g] < r : pawnMax[foe | g] > r) { passed = false; break; }
      }
      if (passed) v += PASSED[c ? 7 - r : r];
    } else if (t !== KING) {
      let m = 0;
      if (t === KNIGHT) {
        if (c) nB++; else nW++;
        for (let i = 0; i < 8; i++) { const x = s + KNIGHT_D[i]; if (!(x & 0x88) && (!b[x] || (b[x] & 8) !== c)) m++; }
      } else {
        for (let i = t === BISHOP ? 4 : 0, e = t === ROOK ? 4 : 8; i < e; i++) {
          const st = KING_D[i];
          for (let x = s + st; !(x & 0x88); x += st) { if (b[x]) { if ((b[x] & 8) !== c) m++; break; } m++; }
        }
        if (t === BISHOP) { if (c) { bishB++; bishSqB = s; } else { bishW++; bishSqW = s; } }
        if (t === ROOK) {
          if (!pawnCount[c | f]) v += pawnCount[(c ^ 8) | f] ? 10 : 20;
          if ((c ? 7 - r : r) === 6) v += 15;
        }
      }
      v += (m - (t === QUEEN ? 10 : t === ROOK ? 6 : 4)) * MOB[t];
    }
    score += sign * v;
  }
  if (bishW > 1) score += 30;
  if (bishB > 1) score -= 30;
  if (phase > 24) phase = 24;
  // King: shelter in the middlegame, activity in the endgame.
  for (let c = 0; c <= 8; c += 8) {
    const k = c ? p.kingB : p.kingW, code = (KING | c) << 7;
    let mg = PST[code | k];
    const f = k & 7;
    for (let g = Math.max(0, f - 1); g <= Math.min(7, f + 1); g++) {
      if (!pawnCount[c | g]) mg -= 18;
      else { const gap = c ? (k >> 4) - pawnMax[c | g] : pawnMin[c | g] - (k >> 4); if (gap > 2) mg -= 8; }
    }
    const v = (mg * phase + KEND[code | k] * (24 - phase)) / 24;
    score += c ? -v : v;
  }
  // Mop-up: when one side has a bare king or a decisive lead without pawns, drive the king to the edge.
  if (phase <= 10) {
    const strong = matW > matB + 200 ? WHITE : matB > matW + 200 ? BLACK : -1;
    if (strong >= 0 && (strong ? pawnsW : pawnsB) === 0) {
      const weakK = strong ? p.kingW : p.kingB, ownK = strong ? p.kingB : p.kingW;
      let v = edge(weakK) * 12 + (14 - 2 * dist(weakK, ownK)) * 5;
      if ((strong ? pawnsB : pawnsW) === 0) {
        const mat = strong ? matB : matW, bi = strong ? bishB : bishW, kn = strong ? nB : nW;
        if (mat === VAL[KNIGHT] + VAL[BISHOP] && bi === 1 && kn === 1) {
          // Bishop and knight: mate is only possible in a corner the bishop controls.
          const sq = strong ? bishSqB : bishSqW;
          const dark = (((sq >> 4) + sq) & 1) === 0;
          const c1 = dark ? 0x00 : 0x07, c2 = dark ? 0x77 : 0x70;
          const md = (a: number) => Math.abs((a & 7) - (weakK & 7)) + Math.abs((a >> 4) - (weakK >> 4));
          v += (14 - Math.min(md(c1), md(c2))) * 14;
        }
      }
      score += strong ? -v : v;
    }
  }
  // No pawns and at most a minor piece ahead: practically a draw.
  if (!pawnsW && score > 0 && matW - matB < 400 && matW < 1000) score /= matW <= 330 ? 16 : 5;
  if (!pawnsB && score < 0 && matB - matW < 400 && matB < 1000) score /= matB <= 330 ? 16 : 5;
  score = Math.round(score);
  return (p.turn ? -score : score) + 8;
}

const TT_BITS = 20, TT_SIZE = 1 << TT_BITS, TT_MASK = TT_SIZE - 1;
const EXACT = 1, LOWER = 2, UPPER = 3;
const MAX_PLY = 64;

class Abort extends Error {}

export interface Scored { move: Move; score: number }
export interface Analysis { best: Move; score: number; depth: number; nodes: number; pv: Move[] }

export class Engine {
  pos = new Position();
  nodes = 0;
  private lo = new Int32Array(TT_SIZE);
  private hi = new Int32Array(TT_SIZE);
  private mv = new Int32Array(TT_SIZE);
  private sc = new Int16Array(TT_SIZE);
  private dp = new Int8Array(TT_SIZE);
  private fl = new Uint8Array(TT_SIZE);
  private moves = Array.from({ length: MAX_PLY + 2 }, () => new Int32Array(256));
  private scores = Array.from({ length: MAX_PLY + 2 }, () => new Int32Array(256));
  private killers = new Int32Array((MAX_PLY + 2) * 2);
  private history = new Int32Array(16 * 128);
  private deadline = Infinity;

  setPosition(fen: string, uci: string[] = []) {
    this.pos.load(fen);
    for (const u of uci) {
      const m = this.pos.fromUci(u);
      if (m === undefined) throw new Error(`illegal move ${u}`);
      this.pos.make(m);
    }
  }

  private tick() {
    if ((++this.nodes & 1023) === 0 && performance.now() > this.deadline) throw new Abort();
  }

  private score(ply: number, n: number, hash: Move) {
    const ms = this.moves[ply], sc = this.scores[ply], b = this.pos.board;
    const k1 = this.killers[ply * 2], k2 = this.killers[ply * 2 + 1];
    for (let i = 0; i < n; i++) {
      const m = ms[i], to = (m >> 7) & 127, from = m & 127;
      if (m === hash) sc[i] = 1 << 30;
      else if (b[to]) sc[i] = (1 << 26) + VAL[b[to] & 7] * 16 - (b[from] & 7) + ((m >> 14) & 7 ? 9000 : 0);
      else if ((m >> 14) & 7) sc[i] = (1 << 25) + ((m >> 14) & 7);
      else if (m === k1) sc[i] = 1 << 24;
      else if (m === k2) sc[i] = (1 << 24) - 1;
      else sc[i] = this.history[(b[from] << 7) | to];
    }
  }

  private pick(ply: number, i: number, n: number): Move {
    const ms = this.moves[ply], sc = this.scores[ply];
    let k = i;
    for (let j = i + 1; j < n; j++) if (sc[j] > sc[k]) k = j;
    const m = ms[k], s = sc[k];
    ms[k] = ms[i]; sc[k] = sc[i]; ms[i] = m; sc[i] = s;
    return m;
  }

  private quiesce(alpha: number, beta: number, ply: number): number {
    this.tick();
    const p = this.pos;
    if (ply >= MAX_PLY) return evaluate(p);
    const stand = evaluate(p);
    if (stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
    let best = stand;
    const n = p.gen(this.moves[ply], true);
    this.score(ply, n, 0);
    for (let i = 0; i < n; i++) {
      const m = this.pick(ply, i, n);
      const vic = VAL[p.board[(m >> 7) & 127] & 7];
      const promo = (m >> 14) & 7;
      if (!promo && stand + vic + 180 < alpha) continue;
      if (!p.make(m)) continue;
      const s = -this.quiesce(-beta, -alpha, ply + 1);
      p.undo();
      if (s > best) {
        best = s;
        if (s > alpha) alpha = s;
        if (s >= beta) break;
      }
    }
    return best;
  }

  private hasPieces(c: Color) {
    const b = this.pos.board;
    for (let s = 0; s < 128; s++) {
      if (s & 0x88) { s += 7; continue; }
      const t = b[s] & 7;
      if (b[s] && (b[s] & 8) === c && t !== PAWN && t !== KING) return true;
    }
    return false;
  }

  private search(depth: number, alpha: number, beta: number, ply: number, nullOk: boolean): number {
    const p = this.pos;
    if (p.half >= 4 && p.repetitions() > 0) return 0;
    if (p.insufficient()) return 0;
    const check = p.inCheck();
    if (check) depth++;
    if (depth <= 0 || ply >= MAX_PLY) return this.quiesce(alpha, beta, ply);
    this.tick();
    if (p.half >= 100) return check && !p.legal().length ? -MATE + ply : 0;
    alpha = Math.max(alpha, -MATE + ply);
    beta = Math.min(beta, MATE - ply - 1);
    if (alpha >= beta) return alpha;

    const pv = beta - alpha > 1;
    const idx = p.lo & TT_MASK;
    let hash = 0;
    if (this.fl[idx] && this.lo[idx] === p.lo && this.hi[idx] === p.hi) {
      hash = this.mv[idx];
      if (this.dp[idx] >= depth && !pv) {
        let s = this.sc[idx];
        if (s > MATE - 500) s -= ply; else if (s < -MATE + 500) s += ply;
        const f = this.fl[idx];
        if (f === EXACT || (f === LOWER && s >= beta) || (f === UPPER && s <= alpha)) return s;
      }
    }

    let stand = 0;
    if (!check && !pv) {
      stand = evaluate(p);
      if (depth <= 3 && stand - 110 * depth >= beta && !isMate(beta)) return stand;
      if (nullOk && depth >= 3 && stand >= beta && this.hasPieces(p.turn)) {
        p.makeNull();
        const s = -this.search(depth - 3 - (depth >> 2), -beta, -beta + 1, ply + 1, false);
        p.undo();
        if (s >= beta) return isMate(s) ? beta : s;
      }
    }

    const n = p.gen(this.moves[ply]);
    this.score(ply, n, hash);
    let best = -MATE * 2, bestMove = 0, legal = 0, flag = UPPER;
    for (let i = 0; i < n; i++) {
      const m = this.pick(ply, i, n);
      const to = (m >> 7) & 127, from = m & 127;
      const quiet = !p.board[to] && !((m >> 14) & 7);
      const pc = p.board[from];
      if (!p.make(m)) continue;
      legal++;
      const gives = p.inCheck();
      if (quiet && !check && !pv && !gives && legal > 1 && depth <= 2 && stand + 130 * depth <= alpha && !isMate(alpha)) {
        p.undo();
        if (best < stand) best = stand;
        continue;
      }
      let s: number;
      if (legal === 1) s = -this.search(depth - 1, -beta, -alpha, ply + 1, true);
      else {
        let r = 0;
        if (quiet && depth >= 3 && legal > 3 && !check && !gives) r = legal > 10 && depth > 5 ? 3 : legal > 6 ? 2 : 1;
        if (r && pv) r--;
        s = -this.search(depth - 1 - r, -alpha - 1, -alpha, ply + 1, true);
        if (s > alpha && r) s = -this.search(depth - 1, -alpha - 1, -alpha, ply + 1, true);
        if (s > alpha && s < beta) s = -this.search(depth - 1, -beta, -alpha, ply + 1, true);
      }
      p.undo();
      if (s > best) {
        best = s; bestMove = m;
        if (s > alpha) {
          alpha = s; flag = EXACT;
          if (s >= beta) {
            flag = LOWER;
            if (quiet) {
              if (this.killers[ply * 2] !== m) { this.killers[ply * 2 + 1] = this.killers[ply * 2]; this.killers[ply * 2] = m; }
              const h = (pc << 7) | to;
              this.history[h] += depth * depth;
              if (this.history[h] > 1 << 22) for (let j = 0; j < this.history.length; j++) this.history[j] >>= 1;
            }
            break;
          }
        }
      }
    }
    if (!legal) return check ? -MATE + ply : 0;
    this.lo[idx] = p.lo; this.hi[idx] = p.hi; this.mv[idx] = bestMove; this.dp[idx] = depth; this.fl[idx] = flag;
    this.sc[idx] = best > MATE - 500 ? best + ply : best < -MATE + 500 ? best - ply : best;
    return best;
  }

  /** Best line within the limits. The current position must have a legal move. */
  analyse(maxDepth: number, ms: number): Analysis {
    const p = this.pos, base = p.n;
    const root = p.legal();
    this.nodes = 0;
    this.killers.fill(0);
    for (let i = 0; i < this.history.length; i++) this.history[i] >>= 3;
    const start = performance.now();
    this.deadline = Infinity; // depth 1 always completes
    let order: Scored[] = root.map((move) => ({ move, score: 0 }));
    let done: Analysis = { best: root[0], score: 0, depth: 0, nodes: 0, pv: [root[0]] };
    try {
      for (let d = 1; d <= maxDepth; d++) {
        let alpha = -MATE, best = order[0].move, bestScore = -MATE * 2;
        const next: Scored[] = [];
        for (let i = 0; i < order.length; i++) {
          const m = order[i].move;
          p.make(m);
          let s: number;
          if (i === 0) s = -this.search(d - 1, -MATE, -alpha, 1, true);
          else {
            s = -this.search(d - 1, -alpha - 1, -alpha, 1, true);
            if (s > alpha) s = -this.search(d - 1, -MATE, -alpha, 1, true);
          }
          p.undo();
          next.push({ move: m, score: s });
          if (s > bestScore) { bestScore = s; best = m; }
          if (s > alpha) alpha = s;
        }
        order = [{ move: best, score: bestScore }, ...next.filter((x) => x.move !== best)];
        done = { best, score: bestScore, depth: d, nodes: this.nodes, pv: [] };
        this.deadline = start + ms;
        if (isMate(bestScore) && MATE - Math.abs(bestScore) <= d) break;
        if (root.length === 1 && d >= 6) break;
        if (performance.now() - start > ms * 0.55) break;
      }
    } catch (e) {
      if (!(e instanceof Abort)) throw e;
      while (p.n > base) p.undo();
    }
    this.deadline = Infinity;
    done.nodes = this.nodes;
    done.pv = this.line(done.best, Math.min(10, done.depth));
    return done;
  }

  private line(first: Move, max: number): Move[] {
    const p = this.pos, out: Move[] = [], base = p.n;
    let m = first;
    while (out.length < max && m && p.legal().includes(m)) {
      p.make(m); out.push(m);
      if (p.repetitions()) break;
      const i = p.lo & TT_MASK;
      m = this.fl[i] && this.lo[i] === p.lo && this.hi[i] === p.hi ? this.mv[i] : 0;
    }
    while (p.n > base) p.undo();
    return out;
  }

  /** Exact score for every root move at a shallow depth. */
  scoreAll(depth: number): Scored[] {
    const p = this.pos;
    this.nodes = 0; this.deadline = Infinity;
    return p.legal().map((move) => {
      p.make(move);
      const s = depth <= 1 ? -this.quiesce(-MATE, MATE, 1) : -this.search(depth - 1, -MATE, MATE, 1, true);
      const mate = !p.legal().length && p.inCheck();
      p.undo();
      return { move, score: mate ? MATE - 1 : s };
    }).sort((a, b) => b.score - a.score);
  }

  play(level: number, rand: () => number = Math.random, msCap = Infinity): Move {
    const L = LEVELS[Math.min(Math.max(level, 1), LEVELS.length) - 1];
    const legal = this.pos.legal();
    if (legal.length === 1) return legal[0];
    if (L.ms) return this.analyse(L.depth, Math.min(L.ms, msCap)).best;
    if (rand() < L.slip) return legal[Math.floor(rand() * legal.length)];
    let best = legal[0], top = -Infinity;
    for (const { move, score } of this.scoreAll(L.depth)) {
      const s = score + (rand() + rand() - 1) * L.noise;
      if (s > top) { top = s; best = move; }
    }
    return best;
  }
}

/** slip: chance of a random move; noise: misjudgement in centipawns; ms: time budget (full-strength search). */
export interface Level { depth: number; noise: number; slip: number; ms: number }
export const LEVELS: Level[] = [
  { depth: 1, noise: 500, slip: 0.4, ms: 0 },
  { depth: 1, noise: 320, slip: 0.2, ms: 0 },
  { depth: 1, noise: 200, slip: 0.08, ms: 0 },
  { depth: 1, noise: 100, slip: 0.02, ms: 0 },
  { depth: 2, noise: 80, slip: 0, ms: 0 },
  { depth: 3, noise: 50, slip: 0, ms: 0 },
  { depth: 4, noise: 24, slip: 0, ms: 0 },
  { depth: 6, noise: 0, slip: 0, ms: 1500 },
  { depth: 40, noise: 0, slip: 0, ms: 700 },
  { depth: 40, noise: 0, slip: 0, ms: 3000 },
];
