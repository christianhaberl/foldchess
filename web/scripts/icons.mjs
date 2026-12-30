// Renders the web icons and the Android launcher layers from one drawing.
import { chromium } from 'playwright';
import { readdirSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
const root = homedir() + '/.cache/ms-playwright/', dir = readdirSync(root).filter((d) => /^chromium-\d+$/.test(d)).sort().at(-1);
const sub = readdirSync(root + dir).find((d) => d.startsWith('chrome-'));
const knight = `<g fill="#8a2438" stroke="#fcfbf8" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><path d="M14 33c-.4-6.5 5.6-8.4 6.700-13.600-2 1.900-4.200 2.200-5.900 3.900-1.300 1.300-3.300 1.500-4.400.200-1.100-1.200-.9-2.700-.1-4 2.100-3.300 3.200-6.900 6.400-9.300L16.500 6l4.600 2.600C29 9 33.600 15.200 33.600 24c0 3.300-.5 6.300-1.200 9z"/><path d="M11.500 38.500v-2.600c0-1.700 1.200-2.900 2.900-2.900h16.200c1.700 0 2.900 1.200 2.900 2.900v2.600z"/><path d="M25.200 12.600c3.300 2.400 4.700 6.600 4.600 11.900" fill="none"/><circle cx="17.700" cy="15.200" r="1.300" fill="#fcfbf8" stroke="none"/></g>`;
const bg = '<rect width="50" height="100" fill="#e9edee"/><rect x="50" width="50" height="100" fill="#7d95a5"/>';
const svg = (size, scale, r, back = true, front = true) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100"><defs><clipPath id="c"><rect width="100" height="100" rx="${r}"/></clipPath></defs><g clip-path="url(#c)">${back ? bg : ''}${front ? `<g transform="translate(50 50) scale(${scale}) translate(-22.500 -22.300)">${knight}</g>` : ''}</g></svg>`;
const res = '../android/app/src/main/res/mipmap-xxxhdpi'; mkdirSync(res, { recursive: true });
const jobs = [['public/icons/icon-192.png', 192, 2.1, 20], ['public/icons/icon-512.png', 512, 2.1, 20], ['public/icons/maskable-512.png', 512, 1.6, 0], ['public/icons/apple-touch-icon-180.png', 180, 1.95, 0],
  [`${res}/ic_launcher_bg.png`, 432, 1, 0, true, false], [`${res}/ic_launcher_fg.png`, 432, 1.35, 0, false, true]];
const b = await chromium.launch({ executablePath: `${root}${dir}/${sub}/chrome` });
for (const [path, size, ...a] of jobs) { const p = await b.newPage({ viewport: { width: size, height: size } }); await p.setContent(`<style>body{margin:0}svg{display:block}</style>${svg(size, ...a)}`); await p.screenshot({ path, omitBackground: true }); await p.close(); }
await b.close();
