import { useSyncExternalStore } from 'react';

export function load<T>(key: string, fallback: T): T {
  try { const v = localStorage.getItem('foldchess.' + key); return v ? { ...fallback, ...JSON.parse(v) } : fallback; } catch { return fallback; }
}
export function save(key: string, v: unknown) {
  try { localStorage.setItem('foldchess.' + key, JSON.stringify(v)); } catch { /* private mode: play on without saving */ }
}
export function drop(key: string) { try { localStorage.removeItem('foldchess.' + key); } catch { /* see save */ } }

export interface Settings { lang: 'en' | 'de'; theme: 'auto' | 'light' | 'dark'; sound: boolean; haptics: boolean; coords: boolean; dots: boolean; face: boolean }
export interface Progress {
  rating: number; solved: number; tried: number; streak: number; best: number; done: string[];
  endgames: string[]; openings: Record<string, number>; coords: number;
}
let settings = load<Settings>('settings', {
  lang: navigator.language.startsWith('de') ? 'de' : 'en', theme: 'auto', sound: true, haptics: true, coords: true, dots: true, face: true,
});
let progress = load<Progress>('progress', { rating: 1000, solved: 0, tried: 0, streak: 0, best: 0, done: [], endgames: [], openings: {}, coords: 0 });
const subs = new Set<() => void>();
const sub = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const getSettings = () => settings;
export const getProgress = () => progress;
export const setSettings = (p: Partial<Settings>) => { settings = { ...settings, ...p }; save('settings', settings); subs.forEach((f) => f()); };
export const setProgress = (p: Partial<Progress>) => { progress = { ...progress, ...p }; save('progress', progress); subs.forEach((f) => f()); };
export const useSettings = () => useSyncExternalStore(sub, getSettings);
export const useProgress = () => useSyncExternalStore(sub, getProgress);
