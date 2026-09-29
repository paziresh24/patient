// Inclusive (top-down) time per ORIGINAL function of a .cpuprofile, via production source maps.
// Each function is counted once per sample even if it appears several times on the stack (recursion).
// Usage: node inclusive.js profile.cpuprofile [top=40] [filterRegex]
const fs = require('fs');
const path = require('path');
const PATIENT = path.resolve(__dirname, '../..');
const { SourceMapConsumer } = require(path.join(PATIENT, 'node_modules/source-map-js'));

const prof = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const top = Number(process.argv[3] || 40);
const filter = process.argv[4] ? new RegExp(process.argv[4]) : null;

const byId = new Map(prof.nodes.map(n => [n.id, n]));
const parent = new Map();
prof.nodes.forEach(n => (n.children || []).forEach(c => parent.set(c, n.id)));

const consumers = new Map();
const getConsumer = url => {
  if (consumers.has(url)) return consumers.get(url);
  let c = null;
  const m = url.match(/\/_next\/(static\/.*\.js)/);
  if (m) {
    const f = path.join(PATIENT, '.next', m[1].split('?')[0] + '.map');
    if (fs.existsSync(f)) c = new SourceMapConsumer(JSON.parse(fs.readFileSync(f, 'utf8')));
  }
  consumers.set(url, c);
  return c;
};
const norm = s => (s || '?').replace(/^webpack:\/\/_N_E\//, '').replace(/^\.\//, '').replace(/node_modules\/(\.pnpm\/)?/, 'nm:');
const keyCache = new Map();
const keyOf = id => {
  if (keyCache.has(id)) return keyCache.get(id);
  const cf = byId.get(id).callFrame;
  let k;
  if (!cf.url) k = `(${cf.functionName || 'program'})`;
  else {
    const c = getConsumer(cf.url);
    const pos = c && c.originalPositionFor({ line: cf.lineNumber + 1, column: cf.columnNumber });
    k = `${(pos && pos.name) || cf.functionName || '(anon)'} @ ${norm(pos && pos.source)}:${pos && pos.line}`;
  }
  keyCache.set(id, k);
  return k;
};

const incl = new Map();
let total = 0;
for (let i = 0; i < prof.samples.length; i++) {
  const us = prof.timeDeltas[i] || 0;
  total += us;
  const seen = new Set();
  for (let id = prof.samples[i]; id !== undefined; id = parent.get(id)) {
    const k = keyOf(id);
    if (seen.has(k)) continue;
    seen.add(k);
    incl.set(k, (incl.get(k) || 0) + us);
  }
}
console.log(`total ${(total / 1000).toFixed(0)}ms`);
[...incl.entries()]
  .filter(([k]) => !filter || filter.test(k))
  .sort((a, b) => b[1] - a[1])
  .slice(0, top)
  .forEach(([k, v]) => console.log(`${(v / 1000).toFixed(0).padStart(6)}ms  ${k}`));
