import { useState } from 'react';
import { useView } from '../fold.ts';
import { loadGame, newGame, type Game } from '../game.ts';
import { load, save, setSettings, useProgress, useSettings } from '../store.ts';
import { LEVEL_NAMES, li, t } from '../i18n.ts';
import { Piece } from './pieces.tsx';
import { Icon, Seg, Switch } from './Stage.tsx';
import { ENDGAMES, OPENINGS } from './Train.tsx';

export type Go = (r: Route) => void;
export type Route = { s: 'home' } | { s: 'play'; g: Game } | { s: 'review'; g: Game } | { s: 'puzzles' } | { s: 'coords' } | { s: 'endgames' } | { s: 'openings' } | { s: 'endgame'; i: number } | { s: 'opening'; i: number } | { s: 'settings' };

const CLOCKS: [string, string][] = [['0', ''], ['180+2', '3+2'], ['300+0', '5'], ['600+5', '10+5'], ['1800+0', '30']];
interface Setup { mode: 'cpu' | 'two'; level: number; side: 'w' | 'b' | 'r'; clock: string; coach: boolean }

export function Home({ go }: { go: Go }) {
  const prog = useProgress(), set = useSettings(), v = useView();
  const [o, setO] = useState<Setup>(() => load<Setup>('setup', { mode: 'cpu', level: 3, side: 'w', clock: '0', coach: true }));
  const up = (p: Partial<Setup>) => { const n = { ...o, ...p }; setO(n); save('setup', n); };
  const open = loadGame('game'), last = loadGame('last');
  const start = () => {
    const [base, inc] = o.clock.split('+').map(Number);
    go({ s: 'play', g: newGame({ mode: o.mode, level: o.level, human: o.side === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : o.side, coach: o.mode === 'cpu' && o.coach, clock: base ? { base, inc: inc || 0 } : null }) });
  };
  // On an unfolded device the two columns meet exactly at the hinge.
  const h = v.hinge?.axis === 'vertical' ? v.hinge : null;
  const cols = h ? { gridTemplateColumns: `${h.start - v.l}px ${v.w - h.start - v.r}px` } : undefined;
  return (
    <main className={'home' + (h || v.w - v.l - v.r >= 640 ? ' two' : '')} style={{ padding: `${v.t}px ${v.r}px ${v.b}px ${v.l}px`, ...cols }}>
      <section className="col">
        <header><h1>Foldchess</h1></header>
        {open && open.moves.length > 0 && <button className="resume" onClick={() => go({ s: 'play', g: open })}><span className="tile"><Piece p={2} /></span><span><b>{t('resume')}</b><small>{open.mode === 'two' ? t('friend') : LEVEL_NAMES[open.level - 1][li()]}, {t('move').toLowerCase()} {Math.floor(open.moves.length / 2) + 1}</small></span><Icon n="next" /></button>}
        <div className="modes" role="radiogroup" aria-label={t('play')}>
          <button role="radio" aria-checked={o.mode === 'cpu'} onClick={() => up({ mode: 'cpu' })}><span className="tile"><Piece p={13} /></span><b>{t('computer')}</b></button>
          <button role="radio" aria-checked={o.mode === 'two'} onClick={() => up({ mode: 'two' })}><span className="tile pair"><Piece p={6} /><Piece p={14} /></span><b>{t('friend')}</b></button>
        </div>
        {o.mode === 'cpu' ? <>
          <div className="field"><label htmlFor="lv">{t('level')}</label><output>{o.level} · {LEVEL_NAMES[o.level - 1][li()]}</output>
            <input id="lv" type="range" min={1} max={10} value={o.level} style={{ '--p': (o.level - 1) / 9 } as React.CSSProperties} onChange={(e) => up({ level: +e.target.value })} /></div>
          <div className="field"><span>{t('youPlay')}</span><Seg label={t('youPlay')} value={o.side} options={[['w', t('white')], ['b', t('black')], ['r', t('random')]]} onChange={(side) => up({ side })} /></div>
        </> : <Switch label={t('faceMode')} sub={t('faceSub')} on={set.face} set={(face) => setSettings({ face })} />}
        <div className="field"><span>{t('clock')}</span><Seg label={t('clock')} value={o.clock} options={CLOCKS.map(([a, b]) => [a, b || t('noClock')])} onChange={(clock) => up({ clock })} /></div>
        {o.mode === 'cpu' && <Switch label={t('coach')} sub={t('coachSub')} on={o.coach} set={(coach) => up({ coach })} />}
        <button className="btn main big" onClick={start}>{t('start')}</button>
      </section>
      <section className="col train">
        <header><h2>{t('train')}</h2><button className="tool" onClick={() => go({ s: 'settings' })} aria-label={t('settings')} title={t('settings')}><Icon n="gear" /></button></header>
        <button className="drill" onClick={() => go({ s: 'puzzles' })}><span className="tile"><Piece p={2} /></span><b>{t('puzzles')}</b><small>{t('puzzlesSub')} {prog.rating}</small></button>
        <button className="drill" onClick={() => go({ s: 'endgames' })}><span className="tile"><Piece p={4} /></span><b>{t('endgames')}</b><small>{prog.endgames.length} / {ENDGAMES.length}</small></button>
        <button className="drill" onClick={() => go({ s: 'openings' })}><span className="tile"><Piece p={1} /></span><b>{t('openings')}</b><small>{Object.keys(prog.openings).length} / {OPENINGS.length}</small></button>
        <button className="drill" onClick={() => go({ s: 'coords' })}><span className="tile"><Piece p={3} /></span><b>{t('coordsT')}</b><small>{t('coordsSub')} {prog.coords}</small></button>
        <button className="drill" disabled={!last} onClick={() => last && go({ s: 'review', g: last })}><span className="tile"><Piece p={5} /></span><b>{t('review')}</b><small>{last ? t('reviewSub') : t('noReview')}</small></button>
      </section>
    </main>
  );
}

const Page = ({ title, back, children }: { title: string; back: () => void; children: React.ReactNode }) => {
  const v = useView();
  return <main className="page" style={{ padding: `${v.t}px ${v.r}px ${v.b}px ${v.l}px` }}><header><button className="tool" onClick={back} aria-label={t('back')}><Icon n="back" /></button><h1>{title}</h1></header>{children}</main>;
};
export function EndgameList({ go }: { go: Go }) {
  const p = useProgress();
  return <Page title={t('endgames')} back={() => go({ s: 'home' })}><div className="list">{ENDGAMES.map((e, i) => <button key={e.id} className="drill" onClick={() => go({ s: 'endgame', i })}><b>{e.name[li()]}</b><small>{p.endgames.includes(e.id) ? t('done') : t(e.goal === 'win' ? 'goalWin' : 'goalDraw')}</small></button>)}</div></Page>;
}
export function OpeningList({ go }: { go: Go }) {
  const p = useProgress();
  return <Page title={t('openings')} back={() => go({ s: 'home' })}><div className="list">{(['w', 'b'] as const).flatMap((c) => [<h2 key={c}>{t(c === 'w' ? 'white' : 'black')}</h2>, ...OPENINGS.map((o, i) => o.side === c && <button key={o.id} className="drill" onClick={() => go({ s: 'opening', i })}><b>{o.name}</b><small>{p.openings[o.id] ? `${t('clean')}: ${p.openings[o.id]}` : ''}</small></button>)])}</div></Page>;
}
export function SettingsPage({ go }: { go: Go }) {
  const s = useSettings();
  return (
    <Page title={t('settings')} back={() => go({ s: 'home' })}>
      <div className="list single">
        <div className="field"><span>{t('language')}</span><Seg label={t('language')} value={s.lang} options={[['en', 'English'], ['de', 'Deutsch']]} onChange={(lang) => setSettings({ lang })} /></div>
        <div className="field"><span>{t('look')}</span><Seg label={t('look')} value={s.theme} options={[['auto', t('auto')], ['light', t('light')], ['dark', t('dark')]]} onChange={(theme) => setSettings({ theme })} /></div>
        <Switch label={t('sound')} on={s.sound} set={(sound) => setSettings({ sound })} />
        <Switch label={t('haptics')} on={s.haptics} set={(haptics) => setSettings({ haptics })} />
        <Switch label={t('coordsS')} on={s.coords} set={(coords) => setSettings({ coords })} />
        <Switch label={t('dots')} on={s.dots} set={(dots) => setSettings({ dots })} />
        <p className="fine">{t('credits')}<br />{t('version')} {__VERSION__}</p>
      </div>
    </Page>
  );
}
