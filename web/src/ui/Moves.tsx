import { useEffect, useRef } from 'react';
import { loc } from '../i18n.ts';

export function Moves({ sans, cursor, onPick, marks, black = false, from = 1 }: { sans: string[]; cursor: number; onPick: (ply: number) => void; marks?: (string | undefined)[]; black?: boolean; from?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = ref.current, el = box?.querySelector<HTMLElement>('[aria-current]');
    if (box && el) box.scrollTop = el.offsetTop - box.clientHeight / 2 + el.offsetHeight / 2;
  }, [cursor, sans.length]);
  const off = black ? 1 : 0;
  return (
    <div className="moves" ref={ref}>
      {sans.map((s, i) => (
        <span key={i}>
          {((i + off) % 2 === 0 || i === 0) && <em>{from + ((i + off) >> 1)}{(i + off) % 2 ? '…' : '.'}</em>}
          <button className={marks?.[i] ?? ''} aria-current={cursor === i + 1 || undefined} onClick={() => onPick(i + 1)}>{loc(s)}</button>
        </span>
      ))}
    </div>
  );
}
