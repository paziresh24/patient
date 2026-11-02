/**
 * Builds the Apple emoji atlases used by the messenger, in two tiers so the common case stays small:
 *   hot  = the few hundred emoji people actually send, 64px (public/emoji/apple-hot.webp, loaded at idle)
 *   full = everything else, 40px (public/emoji/apple-full.webp, downloaded only when a message uses one of them)
 *   node scripts/build-emoji-atlas.mjs <dir with <codepoints>.webp files, 64px each (emoji-datasource-apple)>
 * Writes src/modules/hami/app/assets/emojiAtlas.json ({hot|full: {cols, rows, size, cells: {key: [col,row]}}}).
 * A key is the emoji's code points joined with "-", without U+FE0F (people type both forms; the lookup strips it too).
 * Skin tones are kept only for hands and pointing gestures, which are the ones people actually send.
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const dir = process.argv[2];
if (!dir) throw new Error('usage: node scripts/build-emoji-atlas.mjs <emoji dir>');
const TONE = /1f3f[b-f]/;
const TONED_BASES = new Set(['1f44d', '1f44e', '1f44c', '1f64f', '1f448', '1f449', '1f446', '1f447', '1f44b', '270c', '1f91d', '1f44f', '1f4aa', '1f932', '270b', '1f590', '1f91e', '1f919', '1f64c', '1f91a', '261d', '270d', '1f90c', '1faf6']);
const HOT_TONED = new Set(['1f44d', '1f44c', '1f64f', '1f448', '1f449', '1f44f']); // the gestures people send with a skin tone
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => (a + i).toString(16));
const HOT = new Set([
  ...range(0x1f600, 0x1f64f), ...range(0x1f910, 0x1f925), ...range(0x1f970, 0x1f97a), '1f929', '1f92a', '1f92d', '1f92f', '1f973', '1f9d0',
  '2764', ...range(0x1f493, 0x1f49f), '1f9e1', '1f90d', '1f90e', '1f5a4', '1f494', '1f495',
  ...TONED_BASES, '1f44a', '1f44b', '1f4aa', '1f64b', '1f937', '1f926', '1f9d8', '1f440', '1f445', '1f444', '1f9e0',
  '2705', '274c', '2b50', '1f31f', '2728', '1f525', '1f4af', '1f389', '1f38a', '1f381', '2757', '2753', '26a0', '1f4a5', '1f4a6', '1f4a4', '1f4ab', '1f4a2', '1f6ab', '2b55', '2714', '2716', '27a1', '2b05', '2b06', '2b07', '1f51d',
  '1f48a', '1f489', '1fa7a', '1fa7b', '1f3e5', '1f321', '1f9ec', '1f9a0', '1f637', '1f912', '1f915',
  '1f339', '1f33a', '1f338', '1f337', '1f340', '2600', '1f319', '2614', '2744', '1f308', '1f30d', '26a1',
  '1f4de', '1f4f1', '1f4f7', '1f4c5', '1f4c6', '23f0', '23f3', '231a', '1f4cd', '1f4cc', '1f4ce', '1f4dd', '1f4cb', '1f4c4', '1f4b0', '1f4b3', '1f4b5', '1f4e9', '1f4e8', '1f517', '1f512', '1f511', '1f50d', '1f4a1', '1f514', '1f4e2',
  '1f697', '1f3e0', '1f3e2', '1f6a9', '1f3c1', '1f3c6', '1f947', '26bd', '1f3b6', '1f3a4', '1f3a7',
  '2615', '1f35c', '1f34e', '1f355', '1f382', '1f36b', '1f349', '1f34a', '1f351',
  '1f436', '1f431', '1f98b', '1f41d', '1f984', '1f4a9', '1f47b', '1f648', '1f649', '1f64a', '1f47d', '1f916', '1f480', '2639', '263a',
]);

const keyOf = name => name.replace(/\.webp$/, '').split('-').filter(cp => cp !== 'fe0f').join('-');
const keep = new Map(); // key -> file name
for (const file of fs.readdirSync(dir).filter(f => f.endsWith('.webp')).sort()) {
  const key = keyOf(file);
  if (TONE.test(key) && !TONED_BASES.has(key.split('-')[0])) continue;
  if (!keep.has(key) || !file.includes('fe0f')) keep.set(key, file); // prefer the plain file name
}
const hotKeyOk = key => {
  const first = key.split('-')[0];
  if (TONE.test(key)) return HOT_TONED.has(first) && key.split('-').length === 2;
  return HOT.has(key);
};
const allKeys = [...keep.keys()].sort();
const tiers = {
  hot: { size: 64, cols: 20, quality: 86, keys: allKeys.filter(hotKeyOk), file: 'public/emoji/apple-hot.webp' },
  full: { size: 40, cols: 40, quality: 72, keys: allKeys.filter(k => !hotKeyOk(k)), file: 'public/emoji/apple-full.webp' },
};
const index = {};
for (const [name, t] of Object.entries(tiers)) {
  const rows = Math.ceil(t.keys.length / t.cols);
  const cells = {};
  const tiles = await Promise.all(
    t.keys.map(async (key, i) => {
      const col = i % t.cols;
      const row = Math.floor(i / t.cols);
      cells[key] = [col, row];
      const input = await sharp(path.join(dir, keep.get(key))).resize(t.size, t.size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
      return { input, left: col * t.size, top: row * t.size };
    })
  );
  await sharp({ create: { width: t.cols * t.size, height: rows * t.size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(tiles)
    .webp({ quality: t.quality, alphaQuality: 75, effort: 6, smartSubsample: true })
    .toFile(t.file);
  index[name] = { cols: t.cols, rows, size: t.size, cells };
  console.log(`${name}: ${t.keys.length} emoji, ${t.cols}x${rows} cells, ${fs.statSync(t.file).size} bytes`);
}
fs.writeFileSync('src/modules/hami/app/assets/emojiAtlas.json', JSON.stringify(index));
