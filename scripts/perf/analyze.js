// Aggregate a .cpuprofile's self time by ORIGINAL source (via production source maps).
const fs = require('fs');
const path = require('path');
const PATIENT = require('path').resolve(__dirname, '../..');
const { SourceMapConsumer } = require(path.join(PATIENT, 'node_modules/source-map-js'));

const prof = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const top = Number(process.argv[3] || 40);

// self time per node from samples/timeDeltas
const selfUs = new Map();
for (let i = 0; i < prof.samples.length; i++) {
  const id = prof.samples[i];
  selfUs.set(id, (selfUs.get(id) || 0) + (prof.timeDeltas[i] || 0));
}
const consumers = new Map();
const getConsumer = url => {
  if (consumers.has(url)) return consumers.get(url);
  let c = null;
  const m = url.match(/\/_next\/(static\/.*\.js)/);
  if (m) {
    const mapFile = path.join(PATIENT, '.next', m[1].split('?')[0] + '.map');
    if (fs.existsSync(mapFile)) c = new SourceMapConsumer(JSON.parse(fs.readFileSync(mapFile, 'utf8')));
  }
  consumers.set(url, c);
  return c;
};

const byFile = new Map();
const byFn = new Map();
let total = 0;
const norm = s =>
  (s || '?')
    .replace(/^webpack:\/\/_N_E\//, '')
    .replace(/^\.\//, '')
    .replace(/node_modules\/(\.pnpm\/)?/, 'nm:');
for (const node of prof.nodes) {
  const us = selfUs.get(node.id);
  if (!us) continue;
  total += us;
  const cf = node.callFrame;
  let file, fn;
  if (!cf.url) {
    file = `(${cf.functionName || 'program'})`;
    fn = file;
  } else {
    const c = getConsumer(cf.url);
    const pos = c && c.originalPositionFor({ line: cf.lineNumber + 1, column: cf.columnNumber });
    file = norm(pos && pos.source) || cf.url;
    fn = `${(pos && pos.name) || cf.functionName || '(anon)'} @ ${file}:${pos && pos.line}`;
  }
  byFile.set(file, (byFile.get(file) || 0) + us);
  byFn.set(fn, (byFn.get(fn) || 0) + us);
}
const print = (title, map, n) => {
  console.log(`\n=== ${title} (total ${(total / 1000).toFixed(0)}ms) ===`);
  [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .forEach(([k, v]) => console.log(`${(v / 1000).toFixed(0).padStart(6)}ms ${((100 * v) / total).toFixed(1).padStart(5)}%  ${k}`));
};
// Group files by top-level area
const byArea = new Map();
for (const [f, v] of byFile) {
  let area = f;
  if (f.startsWith('nm:')) area = 'nm:' + f.slice(3).split('/').slice(0, f.slice(3).startsWith('@') ? 2 : 1).join('/');
  else if (f.startsWith('.plasmic/plasmic/')) area = '.plasmic/plasmic/' + f.split('/')[2];
  else if (f.startsWith('src/')) area = f.split('/').slice(0, 3).join('/');
  byArea.set(area, (byArea.get(area) || 0) + v);
}
print('by area', byArea, 25);
print('by file', byFile, top);
print('by function', byFn, top);
