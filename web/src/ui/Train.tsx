import { useEffect, useMemo, useRef, useState } from 'react';
import { player } from '../engine/client.ts';
import { Position, START_FEN } from '../engine/position.ts';
import { ENDGAMES, type Endgame } from '../data/endgames.ts';
import { OPENINGS, type Opening } from '../data/openings.ts';
import { THEMES } from '../data/themes.ts';
import { cue } from '../feedback.ts';
import { replay, sans as toSans } from '../game.ts';
import { getProgress, setProgress, useProgress } from '../store.ts';
import { li, loc, t, THEME_NAMES } from '../i18n.ts';
import { Board, type Arrow } from './Board.tsx';
import { Moves } from './Moves.tsx';
import { moveCue, reasonText } from './Play.tsx';
import { Stage, Tool } from './Stage.tsx';

type Raw = [id: string, fen: string, moves: string, rating: number, mask: number];
const Title = ({ a, b, r }: { a: string; b: string; r?: string }) => <div className="strip"><span className="who"><b>{a}</b><small>{b}</small></span>{r && <span className="state">{r}</span>}</div>;

export function Puzzles({ onExit }: { onExit: () => void }) {
  const prog = useProgress();
  const [all, setAll] = useState<Raw[]>([]);
  const [theme, setTheme] = useState(-1);
  const [pz, setPz] = useState<Raw | null>(null);
  const [played, setPlayed] = useState<string[]>([]);
  const [state, setState] = useState<'intro' | 'go' | 'wrong' | 'done'>('intro');
  const [say, setSay] = useState('');
  const [arrow, setArrow] = useState<Arrow[]>([]);
  const [mark, setMark] = useState<string>();
  const clean = useRef(true);
  useEffect(() => { void import('../data/puzzles.json').then((m) => setAll(m.default as unknown as Raw[])); }, []);

  const next = (th = theme) => {
    const { rating, done } = getProgress();
    let pool = all.filter((p) => (th < 0 || p[4] & (1 << th)) && !done.includes(p[0]));
    if (!pool.length) {
      const again = new Set(all.filter((p) => th < 0 || p[4] & (1 << th)).map((p) => p[0]));
      setProgress({ done: done.filter((id) => !again.has(id)) });
      pool = all.filter((p) => again.has(p[0]));
      setSay(t('noneLeft'));
    }
    pool.sort((a, b) => Math.abs(a[3] - rating) - Math.abs(b[3] - rating));
    const p = pool[Math.floor(Math.random() * Math.min(8, pool.length))];
    clean.current = true;
    setPz(p); setPlayed([]); setState('intro'); setArrow([]); setMark(undefined);
  };
  useEffect(() => { if (all.length) next(); }, [all]);

  const line = pz ? pz[2].split(' ') : [];
  const pos = useMemo(() => (pz ? replay(pz[1], played) : new Position()), [pz, played]);
  const me = pz && pz[1].split(' ')[1] === 'w' ? 'b' : 'w'; // the first move of a line belongs to the opponent
  const auto = (moves: string[]) => { moveCue(replay(pz![1], moves), line[moves.length]); setPlayed([...moves, line[moves.length]]); };

  useEffect(() => {
    if (!pz || played.length || state !== 'intro') return;
    const id = setTimeout(() => { auto([]); setState('go'); setSay(t('findMove', { c: t(me === 'w' ? 'white' : 'black') })); }, 650);
    return () => clearTimeout(id);
  }, [pz, state]);

  const settle = (won: boolean) => {
    if (!clean.current && !won) return;
    const p = getProgress(), exp = 1 / (1 + 10 ** ((pz![3] - p.rating) / 400)), k = p.tried < 20 ? 48 : 24;
    const streak = won ? p.streak + 1 : 0;
    setProgress({ rating: Math.max(300, Math.round(p.rating + k * ((won ? 1 : 0) - exp))), tried: p.tried + 1, solved: p.solved + (won ? 1 : 0), streak, best: Math.max(p.best, streak) });
  };
  const onMove = (u: string) => {
    const want = line[played.length];
    const p = replay(pz![1], played);
    let ok = u === want;
    if (!ok) { p.make(p.fromUci(u)!); ok = p.outcome()?.reason === 'checkmate'; p.undo(); } // any mate is a solution
    if (!ok) {
      cue('bad'); if (clean.current) { settle(false); clean.current = false; }
      setState('wrong'); setSay(t('wrong')); setMark(u.slice(2, 4));
      return;
    }
    setMark(undefined); setArrow([]);
    moveCue(p, u);
    const now = [...played, u];
    setPlayed(now);
    if (u !== want || now.length >= line.length) {
      setTimeout(() => cue('good'), 160);
      if (clean.current) settle(true);
      setProgress({ done: [...getProgress().done, pz![0]] });
      setState('done'); setSay(clean.current ? t('solved') : t('solvedLate'));
    } else { setState('intro'); setSay(t('rightGo')); setTimeout(() => { auto(now); setState('go'); }, 480); }
  };
  const reveal = () => {
    if (clean.current) { settle(false); clean.current = false; }
    const m = line[played.length]; setMark(undefined); setArrow([{ from: m.slice(0, 2), to: m.slice(2, 4) }]);
  };
  const tags = pz ? THEMES.filter((_, i) => pz[4] & (1 << i)).map((x) => THEME_NAMES[x][li()]).join(', ') : '';
  return (
    <Stage top={<Title a={t('puzzles')} b={`${t('puzzlesSub')} ${prog.rating}`} r={`${t('streak')} ${prog.streak}`} />}
      bottom={<Title a={say || '…'} b={state === 'done' && pz ? `${t('puzzleNo')} ${pz[3]}: ${tags}` : ''} />}
      board={(size) => <Board pos={pos} size={size} flip={me === 'b'} last={played.at(-1)} arrows={arrow} marks={mark ? { [mark]: 'bad' } : state === 'done' && played.length ? { [played.at(-1)!.slice(2, 4)]: 'good' } : undefined}
        movable={state === 'go' || state === 'wrong' ? me : null} onMove={onMove} />}
      panel={<div className="panel inline">
        {state === 'done' ? <button className="btn main" onClick={() => next()}>{t('next')}</button> : <button className="btn" onClick={reveal} disabled={state === 'intro' || arrow.length > 0}>{t('solution')}</button>}
        <label className="pick"><span className="sr">{t('allThemes')}</span>
          <select value={theme} onChange={(e) => { setTheme(+e.target.value); next(+e.target.value); }}>
            <option value={-1}>{t('allThemes')}</option>{THEMES.map((x, i) => <option key={x} value={i}>{THEME_NAMES[x][li()]}</option>)}
          </select></label>
      </div>}
      tools={<div className="tools"><Tool n="back" label={t('back')} onClick={onExit} /><Tool n="hint" label={t('solution')} onClick={reveal} disabled={state === 'intro' || state === 'done'} /><Tool n="next" label={t('next')} onClick={() => next()} disabled={!all.length} /></div>} />
  );
}

export function EndgamePlay({ e, onExit, onNext }: { e: Endgame; onExit: () => void; onNext: () => void }) {
  const [moves, setMoves] = useState<string[]>([]);
  const pos = useMemo(() => replay(e.fen, moves), [e, moves]);
  const me = e.fen.split(' ')[1] as 'w' | 'b';
  const out = useMemo(() => pos.outcome(), [pos]);
  const held = e.goal === 'draw' && !out && moves.length >= 60; // thirty moves without losing counts as held
  const lost = !!out && (e.goal === 'win' ? out.reason !== 'checkmate' || (out.result === '1-0') !== (me === 'w') : out.result !== '1/2-1/2');
  const won = held || (!!out && !lost), over = won || lost;
  useEffect(() => { setMoves([]); }, [e]);
  useEffect(() => {
    if (!over) return;
    cue(won ? 'good' : 'bad');
    const p = getProgress();
    if (won && !p.endgames.includes(e.id)) setProgress({ endgames: [...p.endgames, e.id] });
  }, [over]);
  useEffect(() => {
    if (over || (pos.turn ? 'b' : 'w') === me) return;
    let live = true;
    void player.play(e.fen, moves, 10, 700).then((u) => setTimeout(() => { if (live) { moveCue(replay(e.fen, moves), u); setMoves([...moves, u]); } }, 200));
    return () => { live = false; player.cancel(); };
  }, [pos, over]);
  const list = useMemo(() => toSans(e.fen, moves), [e, moves]);
  return (
    <Stage top={<Title a={e.name[li()]} b={t(e.goal === 'win' ? 'goalWin' : 'goalDraw')} r={`${t('move')} ${Math.floor(moves.length / 2) + 1}`} />}
      bottom={<Title a={over ? t(won ? 'reached' : 'missed') : (pos.turn ? 'b' : 'w') === me ? t('yourTurn') : t('thinking')} b={out ? reasonText(out) : ''} />}
      board={(size) => <Board pos={pos} size={size} flip={me === 'b'} last={moves.at(-1)} movable={over ? null : me} onMove={(u) => { moveCue(replay(e.fen, moves), u); setMoves([...moves, u]); }} />}
      panel={<div className="panel">
        {over ? <div className="row"><button className="btn main" onClick={won ? onNext : () => setMoves([])}>{t(won ? 'nextOne' : 'again')}</button></div> : <div className="say"><p>{e.tip[li()]}</p></div>}
        {list.length > 0 && <Moves sans={list} cursor={list.length} onPick={() => {}} black={me === 'b'} />}
      </div>}
      tools={<div className="tools"><Tool n="back" label={t('back')} onClick={onExit} /><Tool n="undo" label={t('undo')} onClick={() => { player.cancel(); setMoves(moves.slice(0, moves.length - (moves.length % 2 ? 1 : 2))); }} disabled={!moves.length} /><Tool n="again" label={t('again')} onClick={() => { player.cancel(); setMoves([]); }} /></div>} />
  );
}

export function OpeningDrill({ o, onExit, onPlay }: { o: Opening; onExit: () => void; onPlay: (moves: string[], side: 'w' | 'b') => void }) {
  const line = useMemo(() => { const p = new Position(); return o.line.split(' ').map((s) => { const m = p.fromSan(s)!, u = p.uci(m); p.make(m); return u; }); }, [o]);
  const [n, setN] = useState(0);
  const [slips, setSlips] = useState(0);
  const [say, setSay] = useState<string>(o.idea[li()]);
  const [arrow, setArrow] = useState<Arrow[]>([]);
  const [mark, setMark] = useState<string>();
  const moves = line.slice(0, n), pos = useMemo(() => replay(START_FEN, moves), [n, line]);
  const mine = (n % 2 === 0) === (o.side === 'w'), done = n >= line.length;
  const start = o.side === 'w' ? 0 : 1, total = Math.ceil((line.length - start) / 2);
  const step = () => { moveCue(replay(START_FEN, moves), line[n]); setN(n + 1); setArrow([]); setMark(undefined); };
  const finish = (s: number) => {
    setSay(s ? t('openingDone', { n: s }) : t('openingClean')); setTimeout(() => cue('good'), 160);
    if (!s) { const p = getProgress(); setProgress({ openings: { ...p.openings, [o.id]: (p.openings[o.id] ?? 0) + 1 } }); }
  };
  useEffect(() => { if (done) { finish(slips); return; } if (!mine) { const id = setTimeout(step, 520); return () => clearTimeout(id); } }, [n]);
  const show = () => { setArrow([{ from: line[n].slice(0, 2), to: line[n].slice(2, 4) }]); setSay(t('openingHint', { m: loc(o.line.split(' ')[n]) })); setSlips(slips + 1); };
  const onMove = (u: string) => {
    if (u === line[n]) { setSay(o.idea[li()]); step(); return; }
    cue('bad'); setSlips(slips + 1); setMark(u.slice(2, 4)); setSay(t('openingWrong'));
  };
  return (
    <Stage top={<Title a={o.name} b={t(o.side === 'w' ? 'white' : 'black')} />}
      bottom={<Title a={done ? t('done') : t('openingGo', { n: Math.min(total, Math.floor((n - start + 1) / 2) + 1), m: total })} b="" />}
      board={(size) => <Board pos={pos} size={size} flip={o.side === 'b'} last={moves.at(-1)} arrows={arrow} marks={mark ? { [mark]: 'bad' } : undefined} movable={mine && !done ? o.side : null} onMove={onMove} />}
      panel={<div className="panel">
        <div className="say"><p>{say}</p>{done && <div className="row"><button className="btn main" onClick={() => onPlay(moves, o.side)}>{t('playFrom')}</button><button className="btn" onClick={() => { setN(0); setSlips(0); setSay(o.idea[li()]); }}>{t('again')}</button></div>}</div>
        {n > 0 && <Moves sans={o.line.split(' ').slice(0, n)} cursor={n} onPick={() => {}} />}
      </div>}
      tools={<div className="tools"><Tool n="back" label={t('back')} onClick={onExit} /><Tool n="hint" label={t('hint')} onClick={show} disabled={!mine || done || arrow.length > 0} /><Tool n="again" label={t('again')} onClick={() => { setN(0); setSlips(0); setArrow([]); setMark(undefined); setSay(o.idea[li()]); }} /></div>} />
  );
}

export function Coords({ onExit }: { onExit: () => void }) {
  const prog = useProgress();
  const [flip, setFlip] = useState(false);
  const [want, setWant] = useState('');
  const [score, setScore] = useState(0);
  const [left, setLeft] = useState(0);
  const [mark, setMark] = useState<Record<string, 'good' | 'bad'>>();
  const [ended, setEnded] = useState(false);
  const end = useRef(0), pts = useRef(0);
  const pick = (not: string) => { let s = not; while (s === not) s = 'abcdefgh'[Math.floor(Math.random() * 8)] + (1 + Math.floor(Math.random() * 8)); return s; };
  const empty = useMemo(() => new Position('8/8/8/8/8/8/8/8 w - - 0 1'), []);
  const on = left > 0;
  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => {
      const l = Math.max(0, end.current - performance.now()); setLeft(l);
      if (!l) { setEnded(true); setWant(''); setMark(undefined); cue('end'); setProgress({ coords: Math.max(getProgress().coords, pts.current) }); }
    }, 100);
    return () => clearInterval(id);
  }, [on]);
  const go = () => { pts.current = 0; setScore(0); setMark(undefined); setEnded(false); setWant(pick('')); end.current = performance.now() + 30000; setLeft(30000); };
  return (
    <Stage top={<Title a={t('coordsT')} b={`${t('coordsSub')} ${prog.coords}`} r={on ? (left / 1000).toFixed(1) : ''} />}
      bottom={<Title a={on ? `${t('find')} ${want}` : ended ? t('coordsEnd', { n: score }) : ''} b={on ? `${t('score')} ${score}` : ''} />}
      board={(size) => <Board pos={empty} size={size} flip={flip} hidePieces hideCoords movable={null} marks={mark}
        onSquare={(s) => { if (!on) return; if (s === want) { pts.current++; setScore(pts.current); setMark({ [s]: 'good' }); cue('move'); setWant(pick(s)); } else { setMark({ [s]: 'bad' }); cue('bad'); } }} />}
      panel={<div className="panel">{on ? <p className="target" aria-live="assertive">{want}</p> : <><div className="say"><p>{t('coordsGo')}</p></div><button className="btn main" onClick={go}>{t(ended ? 'again' : 'startT')}</button></>}</div>}
      tools={<div className="tools"><Tool n="back" label={t('back')} onClick={onExit} /><Tool n="flip" label={t('flip')} onClick={() => setFlip(!flip)} /><Tool n="again" label={t('again')} onClick={go} /></div>} />
  );
}
export { ENDGAMES, OPENINGS };
