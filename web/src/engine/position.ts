// Chess rules: 0x88 board, incremental hashing, legal move generation, FEN and SAN.

export const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;
export const WHITE = 0, BLACK = 8;
export type Color = 0 | 8;
export type Move = number;

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const FLAG_EP = 1, FLAG_CASTLE = 2, FLAG_DOUBLE = 3;
export const mvFrom = (m: Move) => m & 127;
export const mvTo = (m: Move) => (m >> 7) & 127;
export const mvPromo = (m: Move) => (m >> 14) & 7;
const mvFlag = (m: Move) => (m >> 17) & 3;
const mk = (from: number, to: number, promo = 0, flag = 0): Move => from | (to << 7) | (promo << 14) | (flag << 17);

export const KNIGHT_D = [33, 31, 18, 14, -33, -31, -18, -14];
export const KING_D = [1, -1, 16, -16, 17, 15, -17, -15];
export const BISHOP_D = [17, 15, -17, -15];
export const ROOK_D = [1, -1, 16, -16];

export const sqName = (s: number) => 'abcdefgh'[s & 7] + ((s >> 4) + 1);
export const sqFrom = (n: string) => ((n.charCodeAt(1) - 49) << 4) | (n.charCodeAt(0) - 97);

// Deterministic Zobrist keys (xorshift), so hashes are the same in every worker.
let seed = 0x9e3779b9 | 0;
const rnd = () => {
  seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
  return seed | 0;
};
const Z_LO = new Int32Array(16 * 128), Z_HI = new Int32Array(16 * 128);
for (let i = 0; i < Z_LO.length; i++) { Z_LO[i] = rnd(); Z_HI[i] = rnd(); }
const C_LO = new Int32Array(16), C_HI = new Int32Array(16);
for (let i = 0; i < 16; i++) { C_LO[i] = rnd(); C_HI[i] = rnd(); }
const E_LO = new Int32Array(128), E_HI = new Int32Array(128);
for (let i = 0; i < 128; i++) { E_LO[i] = rnd(); E_HI[i] = rnd(); }
const S_LO = rnd(), S_HI = rnd();

const CASTLE_MASK = new Uint8Array(128).fill(15);
CASTLE_MASK[0x00] = 13; CASTLE_MASK[0x07] = 14; CASTLE_MASK[0x04] = 12;
CASTLE_MASK[0x70] = 7; CASTLE_MASK[0x77] = 11; CASTLE_MASK[0x74] = 3;

const MAX = 2048;

export class Position {
  board = new Uint8Array(128);
  turn: Color = WHITE;
  castling = 0;
  ep = -1;
  half = 0;
  full = 1;
  kingW = -1;
  kingB = -1;
  lo = 0;
  hi = 0;
  n = 0;
  private uMove = new Int32Array(MAX);
  private uCap = new Uint8Array(MAX);
  private uCastle = new Uint8Array(MAX);
  private uEp = new Int16Array(MAX);
  private uHalf = new Int16Array(MAX);
  private uLo = new Int32Array(MAX);
  private uHi = new Int32Array(MAX);

  constructor(fen = START_FEN) { this.load(fen); }

  load(fen: string) {
    this.board.fill(0);
    this.n = 0;
    const [pieces, turn, castle = '-', ep = '-', half = '0', full = '1'] = fen.trim().split(/\s+/);
    let r = 7, f = 0;
    for (const c of pieces) {
      if (c === '/') { r--; f = 0; }
      else if (c >= '1' && c <= '8') f += +c;
      else {
        const type = ' pnbrqk'.indexOf(c.toLowerCase());
        const col = c === c.toLowerCase() ? BLACK : WHITE;
        const s = (r << 4) | f++;
        this.board[s] = type | col;
        if (type === KING) { if (col) this.kingB = s; else this.kingW = s; }
      }
    }
    this.turn = turn === 'b' ? BLACK : WHITE;
    this.castling = 0;
    if (castle.includes('K')) this.castling |= 1;
    if (castle.includes('Q')) this.castling |= 2;
    if (castle.includes('k')) this.castling |= 4;
    if (castle.includes('q')) this.castling |= 8;
    this.ep = ep === '-' || !ep ? -1 : sqFrom(ep);
    if (this.ep >= 0 && !this.epPossible(this.ep, this.turn)) this.ep = -1;
    this.half = +half || 0;
    this.full = +full || 1;
    let lo = 0, hi = 0;
    for (let s = 0; s < 128; s++) {
      if (s & 0x88) { s += 7; continue; }
      const p = this.board[s];
      if (p) { lo ^= Z_LO[(p << 7) | s]; hi ^= Z_HI[(p << 7) | s]; }
    }
    lo ^= C_LO[this.castling]; hi ^= C_HI[this.castling];
    if (this.ep >= 0) { lo ^= E_LO[this.ep]; hi ^= E_HI[this.ep]; }
    if (this.turn) { lo ^= S_LO; hi ^= S_HI; }
    this.lo = lo; this.hi = hi;
  }

  /** Is there a pawn of `by` standing where it could take on the en-passant square? */
  private epPossible(ep: number, by: Color) {
    const back = by ? 16 : -16;
    const a = ep + back - 1, b = ep + back + 1;
    return (!(a & 0x88) && this.board[a] === (PAWN | by)) || (!(b & 0x88) && this.board[b] === (PAWN | by));
  }

  fen() {
    let out = '';
    for (let r = 7; r >= 0; r--) {
      let e = 0;
      for (let f = 0; f < 8; f++) {
        const p = this.board[(r << 4) | f];
        if (!p) { e++; continue; }
        if (e) { out += e; e = 0; }
        const c = ' pnbrqk'[p & 7];
        out += p & 8 ? c : c.toUpperCase();
      }
      if (e) out += e;
      if (r) out += '/';
    }
    const c = (this.castling & 1 ? 'K' : '') + (this.castling & 2 ? 'Q' : '') + (this.castling & 4 ? 'k' : '') + (this.castling & 8 ? 'q' : '');
    return `${out} ${this.turn ? 'b' : 'w'} ${c || '-'} ${this.ep >= 0 ? sqName(this.ep) : '-'} ${this.half} ${this.full}`;
  }

  attacked(s: number, by: Color): boolean {
    const b = this.board;
    const d = by ? 16 : -16;
    if (!((s + d - 1) & 0x88) && b[s + d - 1] === (PAWN | by)) return true;
    if (!((s + d + 1) & 0x88) && b[s + d + 1] === (PAWN | by)) return true;
    for (let i = 0; i < 8; i++) {
      const t = s + KNIGHT_D[i];
      if (!(t & 0x88) && b[t] === (KNIGHT | by)) return true;
    }
    for (let i = 0; i < 8; i++) {
      const step = KING_D[i];
      let t = s + step;
      if (t & 0x88) continue;
      if (b[t] === (KING | by)) return true;
      const slider = (i < 4 ? ROOK : BISHOP) | by;
      while (!(t & 0x88)) {
        const p = b[t];
        if (p) {
          if (p === slider || p === (QUEEN | by)) return true;
          break;
        }
        t += step;
      }
    }
    return false;
  }

  inCheck(color: Color = this.turn) {
    return this.attacked(color ? this.kingB : this.kingW, (color ^ 8) as Color);
  }

  /** Pseudo-legal moves into `out`; returns the count. */
  gen(out: Int32Array | number[], capturesOnly = false): number {
    const b = this.board, us = this.turn;
    let n = 0;
    for (let s = 0; s < 128; s++) {
      if (s & 0x88) { s += 7; continue; }
      const p = b[s];
      if (!p || (p & 8) !== us) continue;
      const type = p & 7;
      if (type === PAWN) {
        const d = us ? -16 : 16;
        const last = us ? 0 : 7, first = us ? 6 : 1;
        for (let k = -1; k <= 1; k += 2) {
          const t = s + d + k;
          if (t & 0x88) continue;
          const c = b[t];
          if (c && (c & 8) !== us) {
            if (t >> 4 === last) for (let q = QUEEN; q >= KNIGHT; q--) out[n++] = mk(s, t, q);
            else out[n++] = mk(s, t);
          } else if (t === this.ep && !c) out[n++] = mk(s, t, 0, FLAG_EP);
        }
        const t = s + d;
        if (!b[t]) {
          if (t >> 4 === last) {
            for (let q = QUEEN; q >= KNIGHT; q--) if (!capturesOnly || q === QUEEN) out[n++] = mk(s, t, q);
          } else if (!capturesOnly) {
            out[n++] = mk(s, t);
            if (s >> 4 === first && !b[t + d]) out[n++] = mk(s, t + d, 0, FLAG_DOUBLE);
          }
        }
      } else if (type === KNIGHT || type === KING) {
        const D = type === KNIGHT ? KNIGHT_D : KING_D;
        for (let i = 0; i < 8; i++) {
          const t = s + D[i];
          if (t & 0x88) continue;
          const c = b[t];
          if (c ? (c & 8) !== us : !capturesOnly) out[n++] = mk(s, t);
        }
        if (type === KING && !capturesOnly) {
          const them = (us ^ 8) as Color;
          const kr = us ? 4 : 1, qr = us ? 8 : 2;
          if (this.castling & (kr | qr) && !this.attacked(s, them)) {
            if (this.castling & kr && !b[s + 1] && !b[s + 2] && !this.attacked(s + 1, them)) out[n++] = mk(s, s + 2, 0, FLAG_CASTLE);
            if (this.castling & qr && !b[s - 1] && !b[s - 2] && !b[s - 3] && !this.attacked(s - 1, them)) out[n++] = mk(s, s - 2, 0, FLAG_CASTLE);
          }
        }
      } else {
        const from = type === BISHOP ? 4 : 0, to = type === ROOK ? 4 : 8;
        for (let i = from; i < to; i++) {
          const step = KING_D[i];
          for (let t = s + step; !(t & 0x88); t += step) {
            const c = b[t];
            if (!c) { if (!capturesOnly) out[n++] = mk(s, t); continue; }
            if ((c & 8) !== us) out[n++] = mk(s, t);
            break;
          }
        }
      }
    }
    return n;
  }

  /** Plays a pseudo-legal move. Returns false, with the position restored, if it leaves the king in check. */
  make(m: Move): boolean {
    const b = this.board, us = this.turn, them = (us ^ 8) as Color;
    const from = m & 127, to = (m >> 7) & 127, promo = (m >> 14) & 7, flag = (m >> 17) & 3;
    const n = this.n++;
    const p = b[from];
    let cap = b[to];
    this.uMove[n] = m; this.uCastle[n] = this.castling; this.uEp[n] = this.ep; this.uHalf[n] = this.half;
    this.uLo[n] = this.lo; this.uHi[n] = this.hi;
    let lo = this.lo, hi = this.hi;

    b[from] = 0;
    lo ^= Z_LO[(p << 7) | from]; hi ^= Z_HI[(p << 7) | from];
    if (flag === FLAG_EP) {
      const cs = to + (us ? 16 : -16);
      cap = b[cs]; b[cs] = 0;
      lo ^= Z_LO[(cap << 7) | cs]; hi ^= Z_HI[(cap << 7) | cs];
    } else if (cap) { lo ^= Z_LO[(cap << 7) | to]; hi ^= Z_HI[(cap << 7) | to]; }
    this.uCap[n] = cap;
    const placed = promo ? promo | us : p;
    b[to] = placed;
    lo ^= Z_LO[(placed << 7) | to]; hi ^= Z_HI[(placed << 7) | to];
    if ((p & 7) === KING) {
      if (us) this.kingB = to; else this.kingW = to;
      if (flag === FLAG_CASTLE) {
        const rf = to > from ? to + 1 : to - 2, rt = to > from ? to - 1 : to + 1;
        const r = b[rf];
        b[rf] = 0; b[rt] = r;
        lo ^= Z_LO[(r << 7) | rf] ^ Z_LO[(r << 7) | rt]; hi ^= Z_HI[(r << 7) | rf] ^ Z_HI[(r << 7) | rt];
      }
    }
    if (this.ep >= 0) { lo ^= E_LO[this.ep]; hi ^= E_HI[this.ep]; this.ep = -1; }
    if (flag === FLAG_DOUBLE) {
      const e = (from + to) >> 1;
      if (this.epPossible(e, them)) { this.ep = e; lo ^= E_LO[e]; hi ^= E_HI[e]; }
    }
    const c = this.castling & CASTLE_MASK[from] & CASTLE_MASK[to];
    if (c !== this.castling) { lo ^= C_LO[this.castling] ^ C_LO[c]; hi ^= C_HI[this.castling] ^ C_HI[c]; this.castling = c; }
    this.half = cap || (p & 7) === PAWN ? 0 : this.half + 1;
    if (us) this.full++;
    this.turn = them;
    this.lo = lo ^ S_LO; this.hi = hi ^ S_HI;
    if (this.attacked(us ? this.kingB : this.kingW, them)) { this.undo(); return false; }
    return true;
  }

  undo() {
    const b = this.board, n = --this.n, m = this.uMove[n];
    this.castling = this.uCastle[n]; this.ep = this.uEp[n]; this.half = this.uHalf[n];
    this.lo = this.uLo[n]; this.hi = this.uHi[n];
    this.turn = (this.turn ^ 8) as Color;
    if (m === 0) return; // null move
    const us = this.turn;
    if (us) this.full--;
    const from = m & 127, to = (m >> 7) & 127, promo = (m >> 14) & 7, flag = (m >> 17) & 3;
    const p = promo ? PAWN | us : b[to];
    b[from] = p;
    const cap = this.uCap[n];
    if (flag === FLAG_EP) { b[to] = 0; b[to + (us ? 16 : -16)] = cap; } else b[to] = cap;
    if ((p & 7) === KING) {
      if (us) this.kingB = from; else this.kingW = from;
      if (flag === FLAG_CASTLE) {
        const rf = to > from ? to + 1 : to - 2, rt = to > from ? to - 1 : to + 1;
        b[rf] = b[rt]; b[rt] = 0;
      }
    }
  }

  makeNull() {
    const n = this.n++;
    this.uMove[n] = 0; this.uCastle[n] = this.castling; this.uEp[n] = this.ep; this.uHalf[n] = this.half;
    this.uLo[n] = this.lo; this.uHi[n] = this.hi;
    if (this.ep >= 0) { this.lo ^= E_LO[this.ep]; this.hi ^= E_HI[this.ep]; this.ep = -1; }
    this.half = 0; // repetition must not be detected across a null move
    this.turn = (this.turn ^ 8) as Color;
    this.lo ^= S_LO; this.hi ^= S_HI;
  }

  /** How often the current position occurred before (within the reversible moves). */
  repetitions() {
    let c = 0;
    const stop = Math.max(0, this.n - this.half);
    for (let i = this.n - 2; i >= stop; i -= 2) if (this.uLo[i] === this.lo && this.uHi[i] === this.hi) c++;
    return c;
  }

  legal(): Move[] {
    const buf: number[] = [];
    const n = this.gen(buf);
    const out: Move[] = [];
    for (let i = 0; i < n; i++) if (this.make(buf[i])) { this.undo(); out.push(buf[i]); }
    return out;
  }

  insufficient() {
    let minor = 0, bishops = 0, colours = 0;
    for (let s = 0; s < 128; s++) {
      if (s & 0x88) { s += 7; continue; }
      const t = this.board[s] & 7;
      if (!t || t === KING) continue;
      if (t === PAWN || t === ROOK || t === QUEEN) return false;
      minor++;
      if (t === BISHOP) { bishops++; colours |= ((s >> 4) + s) & 1 ? 1 : 2; }
    }
    return minor <= 1 || (bishops === minor && colours !== 3);
  }

  bareKing(color: Color) {
    for (let s = 0; s < 128; s++) {
      if (s & 0x88) { s += 7; continue; }
      const p = this.board[s];
      if (p && (p & 8) === color && (p & 7) !== KING) return false;
    }
    return true;
  }

  outcome(): Outcome | null {
    if (!this.legal().length) {
      return this.inCheck() ? { result: this.turn ? '1-0' : '0-1', reason: 'checkmate' } : { result: '1/2-1/2', reason: 'stalemate' };
    }
    if (this.insufficient()) return { result: '1/2-1/2', reason: 'material' };
    if (this.half >= 100) return { result: '1/2-1/2', reason: 'fifty' };
    if (this.repetitions() >= 2) return { result: '1/2-1/2', reason: 'repetition' };
    return null;
  }

  uci(m: Move) { return sqName(m & 127) + sqName((m >> 7) & 127) + (mvPromo(m) ? ' pnbrq'[mvPromo(m)] : ''); }
  fromUci(u: string): Move | undefined { return this.legal().find((m) => this.uci(m) === u); }

  san(m: Move): string {
    const from = m & 127, to = (m >> 7) & 127, type = this.board[from] & 7;
    let s = '';
    if (mvFlag(m) === FLAG_CASTLE) s = to > from ? 'O-O' : 'O-O-O';
    else {
      const cap = this.board[to] || mvFlag(m) === FLAG_EP;
      if (type === PAWN) { if (cap) s = 'abcdefgh'[from & 7] + 'x'; }
      else {
        s = ' PNBRQK'[type];
        const rivals = this.legal().filter((o) => ((o >> 7) & 127) === to && (o & 127) !== from && (this.board[o & 127] & 7) === type);
        if (rivals.length) {
          if (!rivals.some((o) => (o & 7) === (from & 7))) s += 'abcdefgh'[from & 7];
          else if (!rivals.some((o) => ((o & 127) >> 4) === from >> 4)) s += (from >> 4) + 1;
          else s += sqName(from);
        }
        if (cap) s += 'x';
      }
      s += sqName(to);
      if (mvPromo(m)) s += '=' + ' PNBRQ'[mvPromo(m)];
    }
    this.make(m);
    if (this.inCheck()) s += this.legal().length ? '+' : '#';
    this.undo();
    return s;
  }

  fromSan(san: string): Move | undefined {
    const want = san.replace(/[+#!?]/g, '');
    return this.legal().find((m) => this.san(m).replace(/[+#]/g, '') === want);
  }
}

export interface Outcome {
  result: '1-0' | '0-1' | '1/2-1/2';
  reason: 'checkmate' | 'stalemate' | 'material' | 'fifty' | 'repetition' | 'time' | 'resign' | 'agreement';
}

export function perft(p: Position, depth: number): number {
  if (!depth) return 1;
  const buf = new Int32Array(256);
  const n = p.gen(buf);
  let c = 0;
  for (let i = 0; i < n; i++) if (p.make(buf[i])) { c += depth === 1 ? 1 : perft(p, depth - 1); p.undo(); }
  return c;
}
