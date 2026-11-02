/**
 * Builds the Apple emoji atlas used by the messenger: ONE webp with every emoji in a grid, plus a small index.
 *   node scripts/build-emoji-atlas.mjs <dir with <codepoints>.webp files, 64px each (emoji-datasource-apple)>
 * Writes public/emoji/apple-atlas.webp and src/modules/hami/app/assets/emojiAtlas.json ({cols, size, cells: {key: [col,row]}}).
 * A key is the emoji's code points joined with "-", without U+FE0F (people type both forms; the lookup strips it too).
 * Skin tones are kept only for hands and pointing gestures, which are the ones people actually send.
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const dir = process.argv[2];
if (!dir) throw new Error('usage: node scripts/build-emoji-atlas.mjs <emoji dir>');
const SIZE = 64;
const COLS = 40;
const TONE = /1f3f[b-f]/;
const TONED_BASES = new Set(['1f44d', '1f44e', '1f44c', '1f64f', '1f448', '1f449', '1f446', '1f447', '1f44b', '270c', '1f91d', '1f44f', '1f4aa', '1f932', '270b', '1f590', '1f91e', '1f919', '1f64c', '1f91a', '261d', '270d', '1f90c', '1faf6']);

const keyOf = name => name.replace(/\.webp$/, '').split('-').filter(cp => cp !== 'fe0f').join('-');
const keep = new Map(); // key -> file name
for (const file of fs.readdirSync(dir).filter(f => f.endsWith('.webp')).sort()) {
  const key = keyOf(file);
  if (TONE.test(key) && !TONED_BASES.has(key.split('-')[0])) continue;
  if (!keep.has(key) || !file.includes('fe0f')) keep.set(key, file); // prefer the plain file name
}
const keys = [...keep.keys()].sort();
const rows = Math.ceil(keys.length / COLS);
const cells = {};
const tiles = keys.map((key, i) => {
  const col = i % COLS;
  const row = Math.floor(i / COLS);
  cells[key] = [col, row];
  return { input: path.join(dir, keep.get(key)), left: col * SIZE, top: row * SIZE };
});
const resized = await Promise.all(tiles.map(async t => ({ ...t, input: await sharp(t.input).resize(SIZE, SIZE, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer() })));
await sharp({ create: { width: COLS * SIZE, height: rows * SIZE, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite(resized)
  .webp({ quality: 88, alphaQuality: 90, effort: 6 })
  .toFile('public/emoji/apple-atlas.webp');
fs.writeFileSync('src/modules/hami/app/assets/emojiAtlas.json', JSON.stringify({ cols: COLS, rows, size: SIZE, cells }));
console.log(`${keys.length} emoji, ${COLS}x${rows} cells, ${COLS * SIZE}x${rows * SIZE}px`);
