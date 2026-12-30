// Where is the hinge, and how is the device folded? The Android shell reports it through Jetpack
// WindowManager; in a browser the Viewport Segments and Device Posture APIs are used where they exist.
import { useSyncExternalStore } from 'react';

export interface Hinge { axis: 'vertical' | 'horizontal'; half: boolean; start: number; end: number }
export interface View { w: number; h: number; t: number; r: number; b: number; l: number; hinge: Hinge | null }
interface NativeFold { half: boolean; axis: 'vertical' | 'horizontal'; start: number; end: number }

interface Native {
  ready(): void; haptic(kind: string): void; keepAwake(on: boolean): void; share(text: string): void; bars(dark: boolean): void;
}
declare global {
  interface Window {
    FoldNative?: Native;
    __fold?: (f: NativeFold | null) => void;
    __insets?: (t: number, r: number, b: number, l: number) => void;
    __back?: () => boolean;
    viewport?: { segments?: DOMRect[] | null };
  }
  interface Navigator { devicePosture?: EventTarget & { type: string } }
}
export const native = window.FoldNative;

let nativeFold: NativeFold | null = null;
let nativeInsets: number[] | null = null;
let probe: HTMLElement | null = null;

function insets(): number[] {
  if (nativeInsets) return nativeInsets;
  if (!probe) {
    probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
    document.body.append(probe);
  }
  const s = getComputedStyle(probe);
  return [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft].map(parseFloat);
}

function hinge(): Hinge | null {
  if (nativeFold) return nativeFold;
  const seg = window.viewport?.segments;
  if (seg && seg.length === 2) {
    const [a, b] = seg, vertical = a.top === b.top;
    return { axis: vertical ? 'vertical' : 'horizontal', half: navigator.devicePosture?.type === 'folded', start: vertical ? a.right : a.bottom, end: vertical ? b.left : b.top };
  }
  return null;
}

const read = (): View => {
  const [t, r, b, l] = insets();
  return { w: window.innerWidth, h: window.innerHeight, t, r, b, l, hinge: hinge() };
};
let view: View | null = null;
const subs = new Set<() => void>();
const refresh = () => { view = read(); subs.forEach((f) => f()); };
window.addEventListener('resize', refresh);
navigator.devicePosture?.addEventListener?.('change', refresh);
window.__fold = (f) => { nativeFold = f; refresh(); };
window.__insets = (...i) => { nativeInsets = i; refresh(); };

export const useView = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => (view ??= read()));

export type Mode = 'cover' | 'open-tall' | 'open-wide' | 'tabletop' | 'book' | 'desk';
export interface Rect { x: number; y: number; w: number; h: number }
export interface Layout { mode: Mode; top: Rect; board: Rect; bottom: Rect; panel: Rect; tools: Rect }

const snap = (v: number) => { const d = window.devicePixelRatio || 1; return (Math.floor((v * d) / 8) * 8) / d; };

/**
 * Places the play regions so the crease never cuts through a square. `face`: two players sit opposite each other.
 * `wide`: the panel has something important to say and takes the whole band under the unfolded board.
 */
export function layout(v: View, face = false, wide = false): Layout {
  const X = v.l, Y = v.t, W = v.w - v.l - v.r, H = v.h - v.t - v.b, g = v.hinge;
  const R = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w: Math.max(0, w), h: Math.max(0, h) });
  const STRIP = 56, TOOLS = 56, PAD = 12;

  if (g?.half && g.axis === 'horizontal' && !face) {
    // Tabletop: board on the lower half lying flat, everything to read on the upright half.
    const lowH = v.h - g.end - v.b - PAD, S = snap(Math.min(W - 2 * PAD, lowH - 8));
    const upH = g.start - Y, half = W / 2;
    return {
      mode: 'tabletop', board: R(X + (W - S) / 2, g.end + 8, S, S),
      top: R(X + PAD, Y + PAD, half - 1.5 * PAD, STRIP), bottom: R(X + half + PAD / 2, Y + PAD, half - 1.5 * PAD, STRIP),
      panel: R(X + PAD, Y + PAD + STRIP + 8, W - 2 * PAD, upH - STRIP - TOOLS - 2 * PAD - 12), tools: R(X + PAD, g.start - TOOLS - 8, W - 2 * PAD, TOOLS),
    };
  }
  if (g?.half && g.axis === 'vertical' && !face) {
    // Book: board on the left page, notes on the right page.
    const lw = g.start - X, S = snap(Math.min(lw - 2 * PAD, H - 2 * STRIP - 2 * PAD));
    const x = X + (lw - S) / 2, y = Y + (H - S) / 2, rx = g.end + PAD, rw = v.w - v.r - rx - PAD;
    return {
      mode: 'book', board: R(x, y, S, S), top: R(x, y - STRIP - 6, S, STRIP), bottom: R(x, y + S + 6, S, STRIP),
      panel: R(rx, Y + PAD, rw, H - TOOLS - 3 * PAD), tools: R(rx, Y + H - TOOLS - PAD, rw, TOOLS),
    };
  }
  const near = Math.min(W, H) >= 560;
  // A taskbar can make the free area wider than tall; an upright hinge still wants the centred board.
  if (near && H >= W * (g?.axis === 'vertical' || (!g && v.h >= v.w) ? 0.8 : 0.98)) {
    // Unfolded, crease running top to bottom: board centred on it, the fold falls between the d and e files.
    const S = snap(Math.min(W - 2 * PAD, H - 2 * (H < W ? 76 : 100)));
    const mid = g?.axis === 'vertical' ? (g.start + g.end) / 2 : X + W / 2;
    const x = mid - S / 2, y = Y + (H - S) / 2, band = (H - S) / 2, h = Math.min(band - 10, 200), hw = S / 2 - 8;
    return {
      mode: 'open-tall', board: R(x, y, S, S), top: R(x, y - STRIP - 8, face ? S : hw, STRIP), tools: face ? R(x + S / 2 + 8, y + S + 8, hw, STRIP) : R(x + S / 2 + 8, y - STRIP - 8, hw, STRIP),
      bottom: R(x, y + S + 8, wide ? 0 : hw, STRIP), panel: face ? R(0, 0, 0, 0) : wide ? R(x, y + S + 8, S, h) : R(x + S / 2 + 8, y + S + 8, hw, h),
    };
  }
  if (near && W <= H * 1.35) {
    // Unfolded, crease running left to right: the fold falls between ranks 4 and 5.
    const mid = g?.axis === 'horizontal' ? (g.start + g.end) / 2 : Y + H / 2;
    const S = snap(Math.min(W - 260 - 2 * PAD, 2 * Math.min(mid - Y - 8, Y + H - mid - 8)));
    const free = W - S - 3 * PAD, side = Math.min(free, 420), x = X + PAD + (free - side) / 2, y = mid - S / 2, px = x + S + PAD;
    return {
      mode: 'open-wide', board: R(x, y, S, S), top: R(px, y, side, STRIP), bottom: R(px, y + S - STRIP - TOOLS - 8, side, STRIP),
      panel: R(px, y + STRIP + 8, side, S - 2 * STRIP - TOOLS - 24), tools: R(px, y + S - TOOLS, side, TOOLS),
    };
  }
  if (W > H) {
    const S = snap(Math.min(H - 2 * PAD, W * 0.62, 860)), side = Math.min(W - S - 4 * PAD, 420);
    const x = X + (W - S - side - 2 * PAD) / 2, y = Y + (H - S) / 2, px = x + S + 2 * PAD;
    return {
      mode: 'desk', board: R(x, y, S, S), top: R(px, y, side, STRIP), bottom: R(px, y + S - STRIP - TOOLS - 8, side, STRIP),
      panel: R(px, y + STRIP + 8, side, S - 2 * STRIP - TOOLS - 24), tools: R(px, y + S - TOOLS, side, TOOLS),
    };
  }
  // Cover screen and ordinary phones: board edge to edge.
  const S = snap(Math.min(W, H - 2 * STRIP - TOOLS - (face ? 24 : 96), 720)), x = X + (W - S) / 2, sw = Math.min(W, Math.max(S, 320)), sx = X + (W - sw) / 2;
  const y = face ? Y + (H - TOOLS - S) / 2 : Y + STRIP + 4 + Math.max(0, Math.min(40, (H - S - 2 * STRIP - TOOLS - 220) / 2));
  return {
    mode: 'cover', board: R(x, y, S, S), top: R(sx + PAD, y - STRIP - 2, sw - 2 * PAD, STRIP), bottom: R(sx + PAD, y + S + 2, sw - 2 * PAD, STRIP),
    panel: face ? R(0, 0, 0, 0) : R(sx + PAD, y + S + STRIP + 6, sw - 2 * PAD, Y + H - TOOLS - 6 - (y + S + STRIP + 6)), tools: R(sx + PAD, Y + H - TOOLS, sw - 2 * PAD, TOOLS),
  };
}
