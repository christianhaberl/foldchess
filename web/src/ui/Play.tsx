import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { analyst, player, winPct } from '../engine/client.ts';
import type { AnalysisDto } from '../engine/worker.ts';
import { BLACK, type Outcome, type Position } from '../engine/position.ts';
import { cue } from '../feedback.ts';
import { native } from '../fold.ts';
import { newGame, pgn, replay, saveGame, sans as toSans, type Game } from '../game.ts';
import { drop, useSettings } from '../store.ts';
import { LEVEL_NAMES, li, loc, t } from '../i18n.ts';
import { Board, type Arrow } from './Board.tsx';
import { Moves } from './Moves.tsx';
import { Piece } from './pieces.tsx';
import { Stage, Tool } from './Stage.tsx';

export const reasonText = (o: Outcome) => t(o.reason === 'resign' ? 'resigned' : o.reason);
export function moveCue(p: Position, u: string) {
  const m = p.fromUci(u);
  if (m === undefined) return;
  const cap = p.board[(m >> 7) & 127];
  p.make(m); const ch = p.inCheck(); p.undo();
  cue(ch ? 'check' : cap ? 'capture' : 'move');
}
const fmt = (ms: number) => {
  const s = Math.max(0, ms) / 1000;
  return s < 20 ? s.toFixed(1) : `${Math.floor(Math.ceil(s) / 60)}:${String(Math.ceil(s) % 60).padStart(2, '0')}`;
};
const VAL = [0, 1, 3, 3, 5, 9, 0];
/** Pieces each side has lost, and the material balance for White. */
function material(p: Position) {
  const n = new Array(16).fill(0);
  let bal = 0;
  for (let s = 0; s < 128; s++) { if (s & 0x88) { s += 7; continue; } const q = p.board[s]; if (q) { n[q]++; bal += (q & 8 ? -1 : 1) * VAL[q & 7]; } }
  const lost = (c: number) => [5, 4, 3, 2, 1].flatMap((k) => Array(Math.max(0, [0, 8, 2, 2, 2, 1][k] - n[c | k])).fill(c | k) as number[]);
  return { bal, lost };
}

interface Warn { ply: number; text: string; arrow: Arrow }

export function Play({ initial, onExit, onReview }: { initial: Game; onExit: () => void; onReview: (g: Game) => void }) {
  const set = useSettings();
  const [g, setG] = useState(initial);
  const [flip, setFlip] = useState(initial.mode === 'cpu' && initial.human === 'b');
  const [view, setView] = useState<number | null>(null); // ply being looked at, null = live
  const [menu, setMenu] = useState(false);
  const [note, setNote] = useState('');
  const [hint, setHint] = useState<{ ply: number; move: string; full: boolean } | null>(null);
  const [warn, setWarn] = useState<Warn | null>(null);
  const [checking, setChecking] = useState(false);
  const evals = useRef(new Map<string, AnalysisDto>());
  const cleared = useRef(-1); // ply the coach has passed
  const gRef = useRef(g); gRef.current = g;

  const pos = useMemo(() => replay(g.fen, g.moves), [g.fen, g.moves]);
  const shown = useMemo(() => (view === null ? pos : replay(g.fen, g.moves.slice(0, view))), [pos, view]);
  const list = useMemo(() => toSans(g.fen, g.moves), [g.fen, g.moves]);
  const ply = g.moves.length, turn = pos.turn ? 'b' : 'w';
  const cpuTurn = g.mode === 'cpu' && turn !== g.human;
  const face = g.mode === 'two' && set.face;

  useEffect(() => { if (g.result) { drop('game'); saveGame('last', g); } else saveGame('game', g); }, [g.moves, g.result]);
  useEffect(() => { native?.keepAwake(true); return () => { native?.keepAwake(false); player.cancel(); analyst.cancel(); }; }, []);

  const finish = useCallback((result: Outcome) => {
    if (gRef.current.result) return;
    cue('end'); setWarn(null); setHint(null);
    setG((x) => ({ ...x, result }));
  }, []);

  const push = useCallback((u: string) => {
    const cur = gRef.current;
    if (cur.result) return;
    const p = replay(cur.fen, cur.moves), m = p.fromUci(u);
    if (m === undefined) return;
    moveCue(p, u);
    p.make(m);
    const side = p.turn ? 0 : 1, now = cur.times.at(-1)!, next: [number, number] = [...now];
    if (cur.clock) next[side] += cur.clock.inc * 1000;
    const result = p.outcome();
    if (result) setTimeout(() => cue('end'), 180);
    setHint(null); setWarn(null); setNote(''); setView(null);
    const ng = { ...cur, moves: [...cur.moves, u], times: [...cur.times, next], result };
    gRef.current = ng;
    setG(ng);
  }, []);

  const evalAt = useCallback(async (moves: string[], ms: number) => {
    const k = moves.join();
    const hit = evals.current.get(k);
    if (hit) return hit;
    const a = await analyst.analyse(gRef.current.fen, moves, ms);
    evals.current.set(k, a);
    return a;
  }, []);

  // Coach: know the value of the position before the player moves.
  useEffect(() => { if (g.coach && !cpuTurn && !g.result) void evalAt(g.moves, 450); }, [g.moves, g.coach, cpuTurn, g.result]);

  // The computer's move, after the coach has had a look at the player's.
  useEffect(() => {
    if (!cpuTurn || g.result) return;
    let live = true;
    void (async () => {
      const began = performance.now();
      if (g.coach && ply > 0 && cleared.current !== ply) {
        setChecking(true);
        const [before, after] = [await evalAt(g.moves.slice(0, -1), 450), await evalAt(g.moves, 450)];
        if (!live) return;
        setChecking(false);
        const a = winPct(before.score), b = 100 - winPct(after.score), mine = g.moves.at(-1)!;
        if (a - b >= 14 && before.best !== mine) {
          const p = replay(g.fen, g.moves);
          cue('bad');
          setWarn({ ply, text: t('coachWarn', { m: loc(p.san(p.fromUci(after.best)!)), a: Math.round(a), b: Math.round(b) }), arrow: { from: after.best.slice(0, 2), to: after.best.slice(2, 4) } });
          return;
        }
        cleared.current = ply;
      }
      const left = g.clock ? gRef.current.times.at(-1)![g.human === 'w' ? 1 : 0] : Infinity;
      const u = await player.play(g.fen, g.moves, g.level, Math.max(60, left / 30));
      if (!live) return;
      await new Promise((r) => setTimeout(r, Math.max(0, Math.min(450, left / 40) - (performance.now() - began))));
      if (live) push(u);
    })();
    return () => { live = false; setChecking(false); player.cancel(); };
  }, [g.moves, g.result, cpuTurn, warn === null]);

  // Clock: starts with Black's first reply time, pauses while the app is hidden or the coach is talking.
  const running = !!g.clock && !g.result && ply > 0 && !warn && !checking && !menu;
  useEffect(() => {
    if (!running) return;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now(), d = now - last;
      last = now;
      if (document.hidden) return;
      const cur = gRef.current, i = turn === 'b' ? 1 : 0, times = cur.times.slice(), e: [number, number] = [...times.at(-1)!];
      e[i] = Math.max(0, e[i] - d); times[times.length - 1] = e;
      if (e[i] <= 0) {
        const p = replay(cur.fen, cur.moves);
        finish(p.bareKing(i ? 0 : BLACK) ? { result: '1/2-1/2', reason: 'time' } : { result: i ? '1-0' : '0-1', reason: 'time' });
      } else { const ng = { ...cur, times }; gRef.current = ng; setG(ng); }
    }, 100);
    return () => clearInterval(id);
  }, [running, turn, finish]);
  useEffect(() => { const f = () => { if (document.hidden && !gRef.current.result) saveGame('game', gRef.current); }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, []);

  const undo = () => {
    if (!ply) return;
    const mineLast = g.mode === 'cpu' && cpuTurn && !g.result;
    const n = g.mode === 'two' ? 1 : mineLast || (g.result && (pos.turn ? 'b' : 'w') !== g.human) ? 1 : 2;
    if (n > ply) return;
    player.cancel(); setWarn(null); setHint(null); setNote(''); setView(null); cleared.current = -1;
    setG({ ...g, moves: g.moves.slice(0, -n), times: g.times.slice(0, -n), result: null });
  };
  const askHint = async () => {
    if (hint && hint.ply === ply) { setHint({ ...hint, full: true }); return; }
    const a = await evalAt(g.moves, 700);
    if (gRef.current.moves.length !== ply) return;
    setHint({ ply, move: a.best, full: false }); setNote(t('hintPiece'));
  };
  const share = async () => {
    const text = pgn(g);
    setMenu(false);
    if (native) native.share(text);
    else { try { await navigator.clipboard.writeText(text); setNote(t('copied')); } catch { setNote(text); } }
  };
  const again = () => { evals.current.clear(); cleared.current = -1; setMenu(false); setView(null); setNote(''); setHint(null); setWarn(null); const human = g.mode === 'cpu' ? (g.human === 'w' ? 'b' : 'w') : g.human; setFlip(g.mode === 'cpu' && human === 'b'); setG(newGame({ mode: g.mode, level: g.level, human, coach: g.coach, clock: g.clock })); };

  const o = g.result;
  const headline = o ? (o.result === '1/2-1/2' ? t('drawn') : g.mode === 'cpu' ? ((o.result === '1-0') === (g.human === 'w') ? t('youWin') : t('youLose')) : `${o.result === '1-0' ? t('white') : t('black')} ${t('wins')}`) : '';
  const { bal, lost } = material(shown);
  const strip = (c: 'w' | 'b') => {
    const black = c === 'b', name = g.mode === 'two' ? t(black ? 'black' : 'white') : c === g.human ? t('you') : `${LEVEL_NAMES[g.level - 1][li()]} · ${g.level}`;
    const active = turn === c && !o, ms = g.times.at(-1)![black ? 1 : 0], diff = black ? -bal : bal;
    return (
      <div className={'strip' + (active ? ' active' : '')}>
        <span className="chip"><Piece p={6 | (black ? 8 : 0)} /></span>
        <span className="who"><b>{name}</b><span className="lost">{lost(black ? 0 : 8).map((p, i) => <Piece key={i} p={p} />)}{diff > 0 && <small>+{diff}</small>}</span></span>
        {g.clock ? <time className={ms < 20000 && active ? 'low' : ''}>{fmt(ms)}</time> : <span className="state">{active ? (g.mode === 'cpu' ? (c === g.human ? t('yourTurn') : t('thinking')) : t('toMove')) : ''}</span>}
      </div>
    );
  };
  const topC = flip ? 'w' : 'b', botC = flip ? 'b' : 'w';
  const live = view === null || view === ply;
  const arrows: Arrow[] = !live ? [] : warn ? [warn.arrow] : hint?.full && hint.ply === ply ? [{ from: hint.move.slice(0, 2), to: hint.move.slice(2, 4) }] : [];
  const go = (d: number) => { const n = Math.max(0, Math.min(ply, (view ?? ply) + d)); setView(n === ply ? null : n); };

  return (
    <Stage face={face} wide={!!warn || !!o} top={<div className={face ? 'away fill' : 'fill'}>{strip(topC)}</div>} bottom={strip(botC)}
      board={(size) => <Board pos={shown} size={size} flip={flip} face={face} last={g.moves[(view ?? ply) - 1]} arrows={arrows}
        marks={live && hint && hint.ply === ply ? { [hint.move.slice(0, 2)]: 'hint' } : undefined}
        movable={!live || o || warn || menu ? null : g.mode === 'two' ? 'both' : g.human} onMove={push} />}
      panel={
        <div className="panel" onKeyDown={(e) => { if (e.key === 'ArrowLeft') go(-1); if (e.key === 'ArrowRight') go(1); }}>
          {warn ? (
            <div className="say warn" role="alert"><p>{warn.text}</p><div className="row"><button className="btn main" onClick={undo}>{t('undo')}</button><button className="btn" onClick={() => { cleared.current = warn.ply; setWarn(null); }}>{t('playOn')}</button></div></div>
          ) : o ? (
            <div className="say end"><p><b>{headline}</b> {reasonText(o)}</p><div className="row"><button className="btn main" onClick={() => onReview(g)}>{t('review')}</button><button className="btn" onClick={again}>{t('newGame')}</button></div></div>
          ) : note ? <div className="say"><p>{note}</p></div> : null}
          {list.length ? <Moves sans={list} cursor={view ?? ply} onPick={(n) => setView(n === ply ? null : n)} black={g.fen.split(' ')[1] === 'b'} from={+(g.fen.split(' ')[5] ?? 1)} /> : !note && <p className="empty">{g.coach ? t('coachOk') : t('firstMove')}</p>}
        </div>
      }
      tools={<div className="tools">
        <Tool n="back" label={t('back')} onClick={onExit} />
        <Tool n="undo" label={t('undo')} onClick={undo} disabled={!ply} />
        {!face && <Tool n="hint" label={t('hint')} onClick={askHint} disabled={cpuTurn || !!o || !live} on={!!hint} />}
        <Tool n="flip" label={t('flip')} onClick={() => setFlip(!flip)} />
        <Tool n="menu" label={t('more')} onClick={() => setMenu(true)} on={menu} />
      </div>}>
      {(menu || (o && face && view === null)) && (
        <div className="veil" onClick={() => setMenu(false)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label={t('more')} onClick={(e) => e.stopPropagation()}>
            {o && <div className="verdict"><b>{headline}</b><span>{reasonText(o)}</span></div>}
            {!o && ply > 0 && <button className="btn" onClick={() => { setMenu(false); finish({ result: (g.mode === 'cpu' ? g.human : turn) === 'w' ? '0-1' : '1-0', reason: 'resign' }); }}>{t('resign')}</button>}
            {!o && g.mode === 'two' && ply > 0 && <button className="btn" onClick={() => { setMenu(false); finish({ result: '1/2-1/2', reason: 'agreement' }); }}>{t('draw')}</button>}
            {ply > 1 && <button className={'btn' + (o ? ' main' : '')} onClick={() => onReview(g)}>{t('review')}</button>}
            {ply > 0 && <button className="btn" onClick={share}>{t('sharePgn')}</button>}
            <button className="btn" onClick={again}>{t('newGame')}</button>
            {o ? <button className="btn quiet" onClick={onExit}>{t('back')}</button> : <button className="btn quiet" onClick={() => setMenu(false)}>{t('close')}</button>}
          </div>
        </div>
      )}
    </Stage>
  );
}
