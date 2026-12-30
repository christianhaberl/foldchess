import { useEffect, useMemo, useRef, useState } from 'react';
import { BLACK, KING, sqName, mvPromo, type Move, type Position } from '../engine/position.ts';
import { useSettings } from '../store.ts';
import { t } from '../i18n.ts';
import { Piece } from './pieces.tsx';

export interface Arrow { from: string; to: string; kind?: 'hint' | 'best' }
interface Props {
  pos: Position; size: number; flip?: boolean; face?: boolean;
  /** Which side may be moved by hand; null = locked. */
  movable: 'w' | 'b' | 'both' | null;
  onMove?: (uci: string) => void;
  onSquare?: (sq: string) => void;
  last?: string; arrows?: Arrow[]; marks?: Record<string, 'good' | 'bad' | 'hint'>;
  hidePieces?: boolean; hideCoords?: boolean;
}
interface Item { id: number; p: number; s: number }
let nextId = 1;

/** Keeps piece identities between positions so moves animate instead of jumping. */
function reconcile(old: Item[], board: Uint8Array): Item[] {
  const left = new Map(old.map((i) => [i.s, i])), out: Item[] = [], open: number[] = [];
  for (let s = 0; s < 128; s++) {
    if (s & 0x88) { s += 7; continue; }
    if (!board[s]) continue;
    const o = left.get(s);
    if (o && o.p === board[s]) { out.push(o); left.delete(s); } else open.push(s);
  }
  for (const s of open) {
    let best: Item | null = null, bd = 99;
    for (const o of left.values()) if (o.p === board[s]) {
      const d = Math.abs((o.s & 7) - (s & 7)) + Math.abs((o.s >> 4) - (s >> 4));
      if (d < bd) { bd = d; best = o; }
    }
    if (best) left.delete(best.s);
    out.push({ id: best?.id ?? nextId++, p: board[s], s });
  }
  return out.sort((a, b) => a.id - b.id);
}

export function Board({ pos, size, flip = false, face = false, movable, onMove, onSquare, last, arrows, marks, hidePieces, hideCoords }: Props) {
  const set = useSettings();
  const cell = size / 8;
  const fen = pos.fen();
  const items = useRef<Item[]>([]), seen = useRef('');
  if (seen.current !== fen) { items.current = reconcile(items.current, pos.board); seen.current = fen; }

  const [sel, setSel] = useState<number | null>(null);
  const [promo, setPromo] = useState<Move[] | null>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const [dropped, setDropped] = useState<number | null>(null); // a dragged piece must not animate again
  const drag = useRef<{ s: number; el: HTMLElement; was: boolean; moved: boolean; x: number; y: number } | null>(null);
  const armed = useRef(false); // the tap that opens the picker must not also choose from it
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => { setSel(null); setPromo(null); }, [fen, movable]);

  const legal = useMemo(() => {
    const mine = movable === 'both' || movable === (pos.turn ? 'b' : 'w');
    return mine && onMove ? pos.legal() : [];
  }, [fen, movable, !onMove]);
  const targets = sel === null ? [] : legal.filter((m) => (m & 127) === sel).map((m) => (m >> 7) & 127);

  const xy = (s: number) => { const f = s & 7, r = s >> 4; return [(flip ? 7 - f : f) * cell, (flip ? r : 7 - r) * cell]; };
  const at = (e: React.PointerEvent) => {
    const b = root.current!.getBoundingClientRect();
    const c = Math.floor(((e.clientX - b.left) / b.width) * 8), r = Math.floor(((e.clientY - b.top) / b.height) * 8);
    if (c < 0 || c > 7 || r < 0 || r > 7) return -1;
    return ((flip ? r : 7 - r) << 4) | (flip ? 7 - c : c);
  };
  const tryMove = (from: number, to: number) => {
    const ms = legal.filter((m) => (m & 127) === from && ((m >> 7) & 127) === to);
    if (!ms.length) return false;
    setSel(null);
    if (ms.length > 1) { armed.current = false; setPromo(ms); } else onMove!(pos.uci(ms[0]));
    return true;
  };
  const tap = (s: number) => {
    if (sel !== null && tryMove(sel, s)) return;
    setSel(s !== sel && legal.some((m) => (m & 127) === s) ? s : null);
  };

  const down = (e: React.PointerEvent) => {
    if (promo || e.button) return;
    const s = at(e);
    if (s < 0) return;
    if (onSquare) { onSquare(sqName(s)); return; }
    setCursor(null);
    if (!legal.some((m) => (m & 127) === s)) { if (sel !== null) tap(s); return; }
    if (sel !== null && sel !== s && targets.includes(s)) { tryMove(sel, s); return; }
    const el = root.current!.querySelector<HTMLElement>(`[data-s="${s}"]`);
    if (!el) return;
    root.current!.setPointerCapture(e.pointerId);
    drag.current = { s, el, was: sel === s, moved: false, x: e.clientX, y: e.clientY };
    setSel(s);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return;
    d.moved = true;
    const b = root.current!.getBoundingClientRect();
    const lift = e.pointerType === 'touch' ? cell * 0.5 : 0; // keep the piece visible above the finger
    d.el.classList.add('drag');
    d.el.style.transform = `translate3d(${e.clientX - b.left - cell / 2}px,${e.clientY - b.top - cell / 2 - lift}px,0) scale(1.25)`;
  };
  const up = (e: React.PointerEvent, cancelled = false) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    const [x, y] = xy(d.s);
    d.el.classList.remove('drag');
    d.el.style.transform = `translate3d(${x}px,${y}px,0)`;
    if (!d.moved) { if (d.was) setSel(null); return; }
    const s = cancelled ? -1 : at(e);
    if (s >= 0 && s !== d.s) { setDropped(s); if (!tryMove(d.s, s)) setDropped(null); }
  };
  useEffect(() => { if (dropped === null) return; const id = setTimeout(() => setDropped(null), 60); return () => clearTimeout(id); }, [dropped]);

  const key = (e: React.KeyboardEvent) => {
    const d = { ArrowUp: 16, ArrowDown: -16, ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (d) {
      e.preventDefault(); e.stopPropagation();
      const c = cursor ?? (flip ? 0x74 : 0x04), n = c + (flip ? -d : d);
      setCursor(n & 0x88 ? c : n);
    } else if ((e.key === 'Enter' || e.key === ' ') && cursor !== null) { e.preventDefault(); if (onSquare) onSquare(sqName(cursor)); else tap(cursor); }
    else if (e.key === 'Escape') { setSel(null); setPromo(null); }
  };

  const checkSq = !hidePieces && pos.inCheck() ? (pos.turn ? pos.kingB : pos.kingW) : -1;
  const ring = (s: number, cls: string, k = cls + s) => { const [x, y] = xy(s); return <i key={k} className={'sq ' + cls} style={{ width: cell, height: cell, transform: `translate(${x}px,${y}px)` }} />; };
  const code = (n: string) => ((n.charCodeAt(1) - 49) << 4) | (n.charCodeAt(0) - 97);

  return (
    <div ref={root} className="board" style={{ width: size, height: size, fontSize: cell }} tabIndex={0} role="application" aria-label={t('boardLabel')}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={(e) => up(e, true)} onKeyDown={key} onBlur={() => setCursor(null)}>
      <svg className="grid" viewBox="0 0 8 8" shapeRendering="crispEdges" aria-hidden>
        <rect width="8" height="8" className="light" />
        <path className="dark" d={Array.from({ length: 32 }, (_, i) => { const r = i >> 2, c = (i & 3) * 2 + ((r + 1) & 1); return `M${c} ${r}h1v1h-1z`; }).join('')} />
      </svg>
      {last && [last.slice(0, 2), last.slice(2, 4)].map((n) => ring(code(n), 'last', 'l' + n))}
      {marks && Object.entries(marks).map(([n, k]) => ring(code(n), 'mark ' + k, 'm' + n))}
      {sel !== null && ring(sel, 'sel')}
      {checkSq >= 0 && ring(checkSq, 'check')}
      {set.coords && !hideCoords && Array.from({ length: 8 }, (_, i) => (
        <span key={i} aria-hidden>
          <b className={'co ' + (i & 1 ? 'on-l' : 'on-d')} style={{ left: i * cell + cell * 0.8, top: size - cell * 0.27 }}>{'abcdefgh'[flip ? 7 - i : i]}</b>
          <b className={'co ' + (i & 1 ? 'on-d' : 'on-l')} style={{ left: cell * 0.05, top: i * cell + cell * 0.04 }}>{flip ? i + 1 : 8 - i}</b>
        </span>
      ))}
      {!hidePieces && items.current.map((i) => {
        const [x, y] = xy(i.s), away = face && ((i.p & 8) === BLACK) !== flip;
        return (
          <div key={i.id} data-s={i.s} className={'pc' + (dropped === i.s ? ' now' : '')} style={{ width: cell, height: cell, transform: `translate3d(${x}px,${y}px,0)` }}>
            <span className={away ? 'away' : ''}><Piece p={i.p} /></span>
          </div>
        );
      })}
      {set.dots && [...new Set(targets)].map((s) => ring(s, pos.board[s] ? 'take' : 'dot'))}
      {cursor !== null && ring(cursor, 'cursor')}
      {arrows && arrows.length > 0 && (
        <svg className="arrows" viewBox="0 0 8 8" aria-hidden>
          {arrows.map((a, i) => {
            const c = (n: string) => xy(code(n)).map((v) => v / cell + 0.5);
            const [x1, y1] = c(a.from), [x2, y2] = c(a.to), L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L;
            const ex = x2 - ux * 0.38, ey = y2 - uy * 0.38;
            return (
              <g key={i} className={a.kind ?? 'hint'}>
                <path d={`M${x1 + ux * 0.3} ${y1 + uy * 0.3}L${ex} ${ey}`} strokeWidth="0.16" strokeLinecap="round" />
                <path d={`M${x2 - ux * 0.08} ${y2 - uy * 0.08}L${ex - uy * 0.22} ${ey + ux * 0.22}L${ex + uy * 0.22} ${ey - ux * 0.22}z`} className="head" />
              </g>
            );
          })}
        </svg>
      )}
      {promo && (() => {
        const to = (promo[0] >> 7) & 127, [x, y] = xy(to), down = y < size / 2;
        return (
          <div className="promo-veil" onPointerDown={(e) => { e.stopPropagation(); setPromo(null); }}>
            <div className="promo" role="dialog" aria-label={t('promote')} style={{ left: x, top: down ? y : y - 3 * cell, width: cell, height: 4 * cell, flexDirection: down ? 'column' : 'column-reverse' }}>
              {[...promo].sort((a, b) => mvPromo(b) - mvPromo(a)).map((m) => (
                <button key={m} className={face && (pos.turn === BLACK) !== flip ? 'away' : ''} aria-label={sqName(to) + ' ' + ' PNBRQ'[mvPromo(m)]}
                  onPointerDown={(e) => { e.stopPropagation(); armed.current = true; }}
                  onClick={(e) => { if (!armed.current && e.detail) return; setPromo(null); onMove!(pos.uci(m)); }}><Piece p={mvPromo(m) | pos.turn} /></button>
              ))}
            </div>
          </div>
        );
      })()}
      <span className="sr" aria-live="polite">{cursor !== null ? `${sqName(cursor)} ${pos.board[cursor] ? (pos.board[cursor] & 8 ? t('black') : t('white')) + ' ' + ' PNBRQK'[pos.board[cursor] & 7] : ''}` : ''}</span>
      {checkSq >= 0 && (pos.board[checkSq] & 7) === KING && <span className="sr" aria-live="assertive">{t('check')}</span>}
    </div>
  );
}
