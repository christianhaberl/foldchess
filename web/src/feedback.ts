import { native } from './fold.ts';
import { getSettings } from './store.ts';

let ctx: AudioContext | null = null;
/** Short wooden knock, synthesised so no audio files are needed. */
function knock(freq: number, gain: number, at = 0) {
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'triangle';
  o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 0.45, t + 0.07);
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.12);
}
export type Cue = 'move' | 'capture' | 'check' | 'good' | 'bad' | 'end';
export function cue(c: Cue) {
  const s = getSettings();
  if (s.sound) {
    try {
      if (c === 'move') knock(320, 0.3);
      else if (c === 'capture') { knock(420, 0.4); knock(240, 0.3, 0.035); }
      else if (c === 'check') { knock(520, 0.35); knock(520, 0.3, 0.09); }
      else if (c === 'good') { knock(520, 0.25); knock(780, 0.25, 0.08); }
      else if (c === 'bad') knock(150, 0.45);
      else { knock(390, 0.3); knock(520, 0.3, 0.12); knock(780, 0.3, 0.24); }
    } catch { /* audio is optional */ }
  }
  if (s.haptics) {
    if (native) native.haptic(c);
    else navigator.vibrate?.(c === 'move' ? 8 : c === 'bad' ? [20, 40, 20] : 16);
  }
}
