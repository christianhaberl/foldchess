// Checks that the deployed app installs its service worker and plays level 10 with the network off.
import { chromium } from 'playwright';
import { readdirSync } from 'node:fs';
import { homedir } from 'node:os';
const url = process.argv[2];
const root = homedir() + '/.cache/ms-playwright/', dir = readdirSync(root).filter((d) => /^chromium-\d+$/.test(d)).sort().at(-1);
const b = await chromium.launch({ executablePath: `${root}${dir}/${readdirSync(root + dir).find((d) => d.startsWith('chrome-'))}/chrome` });
const c = await b.newContext({ viewport: { width: 749, height: 827 }, locale: 'en-GB' }), p = await c.newPage(), warn = [];
p.on('console', (m) => ['warning', 'error'].includes(m.type()) && warn.push(m.text()));
await p.goto(url); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(3000);
await p.evaluate(() => localStorage.setItem('foldchess.setup', JSON.stringify({ mode: 'cpu', level: 10, side: 'b', clock: '0', coach: false })));
await c.setOffline(true); await p.reload(); await p.click('.btn.big');
await p.waitForFunction(() => document.querySelectorAll('.moves button').length === 1, null, { timeout: 15000 });
console.log('offline, level 10 opens with', await p.textContent('.moves button'), '| Stockfish worker:', p.workers().some((w) => w.url().includes('stockfish')), '| warnings:', warn);
await b.close();
