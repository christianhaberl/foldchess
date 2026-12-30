// Original piece set: turned silhouettes on a common foot, drawn on a 45 x 45 grid.
import { memo } from 'react';

const FOOT = 'M11.5 38.5v-2.6c0-1.7 1.2-2.9 2.9-2.9h16.2c1.7 0 2.9 1.2 2.9 2.9v2.6z';
const SHAPES: Record<number, { body: string; line?: string; dot?: [number, number, number][] }> = {
  1: { body: 'M18.6 22.2a6.6 6.6 0 1 1 7.8 0c.3 4.6 1.7 7.6 4.3 10.8H14.3c2.6-3.2 4-6.200 4.300-10.800z', line: 'M17.800 22.400h9.400' },
  2: { body: 'M14 33c-.4-6.500 5.600-8.400 6.700-13.600-2 1.900-4.200 2.200-5.900 3.900-1.300 1.300-3.300 1.500-4.400.200-1.100-1.200-.9-2.700-.1-4 2.100-3.300 3.200-6.900 6.400-9.300L16.500 6l4.600 2.600C29 9 33.600 15.200 33.600 24c0 3.300-.5 6.300-1.200 9z', line: 'M25.200 12.600c3.300 2.400 4.700 6.600 4.600 11.900', dot: [[17.700, 15.200, 1.300]] },
  3: { body: 'M22.500 9.200c5.200 4.300 7.700 8.200 7.700 11.800 0 2.900-1.500 5-3.600 6.100L28.500 33h-12l1.900-5.900c-2.100-1.100-3.600-3.200-3.600-6.100 0-3.600 2.500-7.500 7.700-11.800z', line: 'M25 14.500l-4.200 6.400M18 27.200h9', dot: [[22.500, 7.300, 2.300]] },
  4: { body: 'M12.500 9.500h4.900v3.200h2.900V9.500h4.400v3.200h2.900V9.500h4.900v7.600l-3 2.900L30.800 33H14.200l1.300-13-3-2.900z', line: 'M15.600 20h13.800M14.700 29.500h15.600' },
  5: { body: 'M9.300 13.600l6.300 8 1.700-11.400 5.200 10.200 5.200-10.200 1.700 11.400 6.300-8L31.300 33H13.700z', line: 'M13.400 29c6-1.700 12.200-1.700 18.200 0', dot: [[8.800, 12.200, 2.100], [16.900, 8.500, 2.100], [28.100, 8.500, 2.100], [36.200, 12.200, 2.100]] },
  6: { body: 'M22.500 13.600c2.600-2.900 11.800-3.400 11.800 4.100 0 5.600-3.700 9.200-4.700 15.300H15.400c-1-6.100-4.700-9.700-4.700-15.300 0-7.500 9.200-7 11.800-4.100z', line: 'M22.500 14v12.500M15 29.400c5-1.500 10-1.500 15 0' },
};
const CROSS = 'M21 3.600h3v2.700h2.700v2.900H24v4.400h-3V9.200h-2.700V6.300H21z';

export const PieceDefs = memo(() => (
  <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden>
    {[0, 8].flatMap((c) => [1, 2, 3, 4, 5, 6].map((t) => {
      const s = SHAPES[t], fill = c ? '#2c343b' : '#fcfbf8', edge = c ? '#0b0e11' : '#2c343b', inner = c ? '#c3ccd2' : '#2c343b';
      return (
        <symbol key={c | t} id={`p${c | t}`} viewBox="0 0 45 45">
          <g fill={fill} stroke={edge} strokeWidth="1.500" strokeLinejoin="round" strokeLinecap="round">
            {t === 6 && <path d={CROSS} />}
            <path d={s.body} />
            {t !== 2 && s.dot?.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} />)}
            <path d={FOOT} />
            {s.line && <path d={s.line} fill="none" stroke={inner} strokeWidth="1.300" />}
            {t === 2 && s.dot!.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill={inner} stroke="none" />)}
          </g>
        </symbol>
      );
    }))}
  </svg>
));
export const Piece = ({ p }: { p: number }) => <svg className="glyph" viewBox="0 0 45 45" aria-hidden><use href={`#p${p}`} /></svg>;
