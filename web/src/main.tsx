import '@fontsource-variable/archivo/wdth.css';
import './styles.css';
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { native } from './fold.ts';
import { newGame } from './game.ts';
import { useSettings } from './store.ts';
import { EndgameList, Home, OpeningList, SettingsPage, type Route } from './ui/Home.tsx';
import { PieceDefs } from './ui/pieces.tsx';
import { Play } from './ui/Play.tsx';
import { Review } from './ui/Review.tsx';
import { Coords, EndgamePlay, ENDGAMES, OpeningDrill, OPENINGS, Puzzles } from './ui/Train.tsx';

const parent = (r: Route): Route => (r.s === 'endgame' ? { s: 'endgames' } : r.s === 'opening' ? { s: 'openings' } : { s: 'home' });

function App() {
  const set = useSettings();
  const [r, setR] = useState<Route>({ s: 'home' });
  const n = useRef(0);
  const go = (x: Route) => { n.current++; setR(x); };
  const cur = useRef(r); cur.current = r;
  useEffect(() => { window.__back = () => { if (cur.current.s === 'home') return false; go(parent(cur.current)); return true; }; native?.ready(); }, []);
  useEffect(() => {
    document.documentElement.lang = set.lang;
    const q = matchMedia('(prefers-color-scheme: dark)');
    const f = () => { const dark = set.theme === 'dark' || (set.theme === 'auto' && q.matches); document.documentElement.dataset.theme = dark ? 'dark' : 'light'; native?.bars(dark); };
    f(); q.addEventListener('change', f);
    return () => q.removeEventListener('change', f);
  }, [set.theme, set.lang]);
  const home = () => go({ s: 'home' });
  const k = n.current;
  return (
    <>
      <PieceDefs />
      {r.s === 'home' && <Home go={go} />}
      {r.s === 'play' && <Play key={k} initial={r.g} onExit={home} onReview={(g) => go({ s: 'review', g })} />}
      {r.s === 'review' && <Review key={k} g={r.g} onExit={home} />}
      {r.s === 'puzzles' && <Puzzles onExit={home} />}
      {r.s === 'coords' && <Coords onExit={home} />}
      {r.s === 'endgames' && <EndgameList go={go} />}
      {r.s === 'openings' && <OpeningList go={go} />}
      {r.s === 'endgame' && <EndgamePlay key={k} e={ENDGAMES[r.i]} onExit={() => go({ s: 'endgames' })} onNext={() => go(r.i + 1 < ENDGAMES.length ? { s: 'endgame', i: r.i + 1 } : { s: 'endgames' })} />}
      {r.s === 'opening' && <OpeningDrill key={k} o={OPENINGS[r.i]} onExit={() => go({ s: 'openings' })} onPlay={(moves, human) => go({ s: 'play', g: newGame({ mode: 'cpu', level: 5, human, coach: true, clock: null, moves }) })} />}
      {r.s === 'settings' && <SettingsPage go={go} />}
    </>
  );
}
createRoot(document.getElementById('root')!).render(<App />);

if (!native && 'serviceWorker' in navigator && import.meta.env.PROD) void import('virtual:pwa-register').then((m) => m.registerSW({ immediate: true }));
