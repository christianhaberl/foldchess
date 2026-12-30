# Foldchess

Chess for unfolded foldables, built around the OPPO Find N6 (inner display 2480 × 2248). One codebase, shipped as a web app (PWA) and as an Android APK. No account, no server, no tracking; the APK asks for no permissions.

Play in the browser: https://webapps.haberl.wien/foldchess/  
Android app: https://github.com/christianhaberl/foldchess/releases/latest (tested on an OPPO Find N6)

## Features

- **Two players** on one device. "Face to face" turns Black's pieces and clock towards the other side.
- **Against the computer** in 10 levels, with clocks, hints, take back and a coach that warns before a mistake counts.
- **Training:** 1407 rated puzzles by theme, 12 endgames, 14 opening lines, coordinates.
- **Game review** with accuracy, mistakes, better moves and an evaluation graph. PGN sharing.
- **Follows the fold:** the board is centred on the hinge, so the crease falls between two files. Half folded, the board and the notes take one side each. Folding never interrupts a game.
- English and German, light and dark, works offline.

## Engine

| Levels | Engine | Strength |
|---|---|---|
| 1–5 | own small TypeScript engine (`web/src/engine/search.ts`) | below or around 1400 |
| 6–9 | Stockfish 19 with `UCI_Elo` | 1600, 1900, 2250, 2700 |
| 10, coach, hints, review | Stockfish 19 | unlimited |

Stockfish cannot be limited below 1320, hence the small engine for beginners. Elo figures are Stockfish's own scale at short thinking times, not human ratings.

- **APK:** the official `arm64-universal` build with the full neural network (about 100 MB), run as a process on several cores.
- **Browser:** `stockfish-19-lite-single` (about 1.8 MB, small network, one core). It is also the fallback in the APK.

Without Stockfish, the small engine takes over.

## Build

```bash
cd web && npm install
npm run dev                # development
npm test                   # rules and engine
npm run build              # web app in web/dist, runs under any path (HTTPS needed for install and offline use)
npm run preview &          # then: node scripts/e2e.mjs  (plays through all modes)

cd ../android              # needs JDK 21 and the Android SDK (local.properties)
./gradlew assembleRelease  # packs web/dist; fetches Stockfish and checks its checksum
```

Release signing reads `~/.config/foldchess/signing.properties` (`storeFile`, `password`); without it the APK is unsigned.

## Layout of the code

- `web/src/engine/` rules, small engine, Stockfish connection (`stockfish.ts`), `client.ts` decides who plays
- `web/src/fold.ts` hinge, insets and the placement of all regions
- `web/src/ui/` screens; `web/src/data/` puzzles, endgames, openings
- `android/` WebView shell in Kotlin: hinge, insets, haptics, back gesture, Stockfish process
- `web/scripts/` data builders, strength measurements, screenshots, `device.mjs` for the debug APK

## Versions

- **1.1.0** Stockfish 19 for levels 6–10 and all analysis; centred board also with a taskbar; GPL-3.0
- **1.0.0** First version

## Licence

GPL-3.0-or-later, see `LICENSE`. Contains [Stockfish](https://github.com/official-stockfish/Stockfish) (tag `sf_19`) and [stockfish.js](https://github.com/nmrugg/stockfish.js) (19.0.2), both GPL-3.0. Puzzles from the [Lichess database](https://database.lichess.org) (CC0). Typeface Archivo (SIL OFL).
