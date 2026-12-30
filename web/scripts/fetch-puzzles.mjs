// Downloads the first blocks of the Lichess puzzle database (CC0) as CSV.
// The file is pzstd: a 12-byte skippable frame holding the size of the next frame, then that frame.
// Usage: node scripts/fetch-puzzles.mjs <out.csv> [blocks]
import { writeFileSync } from 'node:fs';
import { zstdDecompressSync } from 'node:zlib';
const URL = 'https://database.lichess.org/lichess_db_puzzle.csv.zst';
const [out, blocks = '3'] = process.argv.slice(2);
const range = async (a, b) => {
  const r = await fetch(URL, { headers: { Range: `bytes=${a}-${b}` } });
  if (r.status !== 206) throw new Error('HTTP ' + r.status);
  return Buffer.from(await r.arrayBuffer());
};
let at = 0;
const parts = [];
for (let i = 0; i < +blocks; i++) {
  const h = await range(at, at + 11);
  if (h.readUInt32LE(0) !== 0x184d2a50) throw new Error('unexpected block header');
  const size = h.readUInt32LE(8);
  parts.push(zstdDecompressSync(await range(at + 12, at + 11 + size)));
  at += 12 + size;
}
const text = Buffer.concat(parts).toString('utf8');
writeFileSync(out, text.slice(0, text.lastIndexOf('\n') + 1));
console.log(text.split('\n').length - 1, 'rows');
