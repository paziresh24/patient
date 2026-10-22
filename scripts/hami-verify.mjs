// Sanity check for the ported messenger (src/modules/hami/app): every file parses, every relative or
// "@/" import resolves, every animate-[name] has its keyframes in tailwind.config.js.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const parser = require('@babel/parser');
const root = path.resolve('src/modules/hami/app');
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const files = walk(root).filter(f => /\.(jsx?|mjs)$/.test(f) && !f.endsWith('.test.mjs'));
const exts = ['', '.js', '.jsx', '.ts', '.tsx', '.json', '/index.js', '/index.jsx', '/index.ts', '/index.tsx'];
let problems = 0;
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8');
  try {
    parser.parse(src, { sourceType: 'module', plugins: ['jsx'] });
  } catch (e) {
    console.log('PARSE', path.relative(root, f), e.message);
    problems++;
    continue;
  }
  for (const m of src.matchAll(/(?:import|from)\s+["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g)) {
    const s = m[1] || m[2];
    if (!s || !(s.startsWith('.') || s.startsWith('@/'))) continue;
    const base = s.startsWith('.') ? path.resolve(path.dirname(f), s) : path.resolve('src', s.slice(2));
    if (!exts.some(x => fs.existsSync(base + x) && fs.statSync(base + x).isFile())) {
      console.log('MISSING', path.relative(root, f), '->', s);
      problems++;
    }
  }
}
const cfg = fs.readFileSync('tailwind.config.js', 'utf8');
const builtin = new Set(['spin', 'ping', 'pulse', 'bounce']);
const used = new Set();
for (const f of files) for (const m of fs.readFileSync(f, 'utf8').matchAll(/animate-\[([a-zA-Z0-9-]+)[_\]]/g)) used.add(m[1]);
for (const n of used) if (!builtin.has(n) && !new RegExp(`['"]?${n}['"]?\\s*:`).test(cfg)) { console.log('NO KEYFRAMES', n); problems++; }
console.log({ files: files.length, problems });
process.exit(problems ? 1 : 0);
