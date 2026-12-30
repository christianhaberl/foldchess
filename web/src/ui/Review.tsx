import { useEffect, useMemo, useState } from 'react';
import { analyst, winPct } from '../engine/client.ts';
import type { AnalysisDto } from '../engine/worker.ts';
import { replay, sans as toSans, type Game } from '../game.ts';
import { loc, t, type Key } from '../i18n.ts';
import { Board } from './Board.tsx';
import { Moves } from './Moves.tsx';
import { Stage, Tool } from './Stage.tsx';

/** Usual annotation signs, for the narrow strips beside the unfolded board. */
const SIGN = { blunder: '??', mistake: '?', inaccuracy: '?!' };
type Kind = 'blunder' | 'mistake' | 'inaccuracy' | 'goodMove' | 'bestMove';

export function Review({ g, onExit }: { g: Game; onExit: () => void }) {
  const [ev, setEv] = useState<(AnalysisDto | null)[]>([]);
  const [at, setAt] = useState(g.moves.length);
  const [flip, setFlip] = useState(g.mode === 'cpu' && g.human === 'b');
  const list = useMemo(() => toSans(g.fen, g.moves), [g]);
  const n = g.moves.length;

  useEffect(() => {
    let live = true;
    void (async () => {
      const out: (AnalysisDto | null)[] = [];
      for (let i = 0; i <= n && live; i++) {
        const p = replay(g.fen, g.moves.slice(0, i)), end = p.outcome();
        out.push(end ? { best: '', score: end.reason === 'checkmate' ? -30000 : 0, depth: 0, pv: [] } : await analyst.analyse(g.fen, g.moves.slice(0, i), 220));
        if (live) setEv([...out]);
      }
    })();
    return () => { live = false; analyst.cancel(); };
  }, [g]);

  const ready = ev.length === n + 1;
  const blackFirst = g.fen.split(' ')[1] === 'b';
  const isBlack = (ply: number) => (ply % 2 === 1) !== blackFirst; // side to move at that ply
  const white = ev.map((e, i) => (e ? (isBlack(i) ? 100 - winPct(e.score) : winPct(e.score)) : 50));
  const kinds = g.moves.map((m, i): Kind | undefined => {
    const a = ev[i], b = ev[i + 1];
    if (!a || !b) return undefined;
    if (a.best === m) return 'bestMove';
    const loss = winPct(a.score) - (100 - winPct(b.score));
    return loss >= 20 ? 'blunder' : loss >= 10 ? 'mistake' : loss >= 5 ? 'inaccuracy' : 'goodMove';
  });
  const acc = (black: boolean) => {
    const v = g.moves.flatMap((_, i) => (isBlack(i) === black && ev[i + 1] ? [Math.max(0, Math.min(100, 103.17 * Math.exp(-0.04354 * Math.max(0, winPct(ev[i]!.score) - (100 - winPct(ev[i + 1]!.score)))) - 3.17))] : []));
    return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
  };
  const pos = useMemo(() => replay(g.fen, g.moves.slice(0, at)), [g, at]);
  const kind = at ? kinds[at - 1] : undefined, prev = at ? ev[at - 1] : null;
  const showBest = kind && kind !== 'bestMove' && kind !== 'goodMove' && prev;
  const better = showBest ? (() => { const p = replay(g.fen, g.moves.slice(0, at - 1)); return loc(p.san(p.fromUci(prev.best)!)); })() : '';
  const go = (d: number) => setAt((x) => Math.max(0, Math.min(n, x + d)));
  const nextSlip = () => { for (let k = 1; k <= n; k++) { const i = (at + k - 1) % n; if (kinds[i] === 'blunder' || kinds[i] === 'mistake') { setAt(i + 1); return; } } };
  const side = (black: boolean) => (
    <div className="strip"><span className="who"><b>{t(black ? 'black' : 'white')}</b><span className="tally">{(['blunder', 'mistake', 'inaccuracy'] as const).map((k) => <small key={k} className={k}>{kinds.filter((x, i) => x === k && isBlack(i) === black).length} <span className="word">{t(k)}</span><span className="sign" aria-hidden>{SIGN[k]}</span></small>)}</span></span><span className="acc"><small>{t('accuracy')}</small><b>{ready ? acc(black) ?? '–' : '…'}</b></span></div>
  );
  const pts = white.map((w, i) => `${(i / Math.max(1, n)) * 100},${100 - w}`).join(' ');
  return (
    <Stage top={side(!flip)} bottom={side(flip)}
      board={(size) => <Board pos={pos} size={size} flip={flip} movable={null} last={g.moves[at - 1]}
        marks={showBest ? { [g.moves[at - 1].slice(2, 4)]: 'bad' } : undefined}
        arrows={showBest ? [{ from: prev.best.slice(0, 2), to: prev.best.slice(2, 4), kind: 'best' }] : []} />}
      panel={<div className="panel" onKeyDown={(e) => { if (e.key === 'ArrowLeft') go(-1); if (e.key === 'ArrowRight') go(1); }}>
        <div className="say"><p>{!ready ? t('analysing', { n: ev.length, m: n + 1 }) : !at ? t('startPos') : <><b className={kind}>{loc(list[at - 1])}: {t((kind ?? 'goodMove') as Key)}.</b> {better && t('better', { m: better })}</>}</p></div>
        <svg className="graph" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden onClick={(e) => { const b = e.currentTarget.getBoundingClientRect(); setAt(Math.round(((e.clientX - b.left) / b.width) * n)); }}>
          <rect width="100" height="100" className="g-b" />
          {ev.length > 1 && <polygon points={`0,100 ${pts} ${((ev.length - 1) / Math.max(1, n)) * 100},100`} className="g-w" />}
          <path d="M0 50H100" className="g-m" vectorEffect="non-scaling-stroke" />
          <path d={`M${(at / Math.max(1, n)) * 100} 0V100`} className="g-c" vectorEffect="non-scaling-stroke" />
        </svg>
        <Moves sans={list} cursor={at} onPick={setAt} marks={kinds} black={blackFirst} from={+(g.fen.split(' ')[5] ?? 1)} />
      </div>}
      tools={<div className="tools">
        <Tool n="close" label={t('close')} onClick={onExit} /><Tool n="flip" label={t('flip')} onClick={() => setFlip(!flip)} />
        <Tool n="eye" label={`${t('mistake')} / ${t('blunder')}`} onClick={nextSlip} disabled={!ready} />
        <Tool n="back" label={'−1'} onClick={() => go(-1)} disabled={!at} /><Tool n="next" label={'+1'} onClick={() => go(1)} disabled={at === n} />
      </div>} />
  );
}
