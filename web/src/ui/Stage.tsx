import type { ReactNode } from 'react';
import { layout, useView, type Layout, type Rect } from '../fold.ts';

const box = (r: Rect) => ({ left: r.x, top: r.y, width: r.w, height: r.h });
interface Props { top: ReactNode; bottom: ReactNode; panel: ReactNode; tools: ReactNode; board: (size: number, l: Layout) => ReactNode; face?: boolean; wide?: boolean; children?: ReactNode }

/** Common frame of every screen with a board: regions are placed around the hinge. */
export function Stage({ top, bottom, panel, tools, board, face, wide, children }: Props) {
  const l = layout(useView(), face, wide);
  return (
    <main className={'stage ' + l.mode}>
      <div className="region r-top" style={box(l.top)}>{top}</div>
      <div className="region" style={box(l.board)}>{board(l.board.w, l)}</div>
      {l.bottom.w > 0 && <div className="region r-bottom" style={box(l.bottom)}>{bottom}</div>}
      {l.panel.h > 24 && <div className="region r-panel" style={box(l.panel)}>{panel}</div>}
      <div className="region r-tools" style={box(l.tools)}>{tools}</div>
      {children}
    </main>
  );
}

const I: Record<string, string> = {
  back: 'M15 5l-7 7 7 7', undo: 'M9 7L4 12l5 5M4.500 12H15a5 5 0 0 1 0 10h-2', hint: 'M9.500 18h5M10.500 21h3M12 3a6 6 0 0 0-3.500 10.900c.700.600 1 1.300 1 2.100h5c0-.800.300-1.500 1-2.100A6 6 0 0 0 12 3z',
  flip: 'M7 4v15M7 19l-3.500-3.500M7 19l3.500-3.500M17 20V5M17 5l-3.500 3.500M17 5l3.500 3.500', menu: 'M5 7h14M5 12h14M5 17h14', next: 'M9 5l7 7-7 7', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5', again: 'M5 12a7 7 0 1 0 2.300-5.200M5 4v4h4', close: 'M6 6l12 12M18 6L6 18', eye: 'M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12zM12 14.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
};
export const Icon = ({ n }: { n: string }) => <svg className="icon" viewBox="0 0 24 24" aria-hidden><path d={I[n]} /></svg>;
export const Tool = ({ n, label, onClick, disabled, on }: { n: string; label: string; onClick: () => void; disabled?: boolean; on?: boolean }) => (
  <button className={'tool' + (on ? ' on' : '')} onClick={onClick} disabled={disabled} aria-label={label} title={label}><Icon n={n} /></button>
);
export function Seg<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map(([v, n]) => <button key={v} role="radio" aria-checked={v === value} onClick={() => onChange(v)}>{n}</button>)}
    </div>
  );
}
export const Switch = ({ label, sub, on, set }: { label: string; sub?: string; on: boolean; set: (v: boolean) => void }) => (
  <button className="switch" role="switch" aria-checked={on} onClick={() => set(!on)}><span><b>{label}</b>{sub && <small>{sub}</small>}</span><i /></button>
);
