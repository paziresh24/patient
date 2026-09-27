const fs = require('fs'), path = require('path');
const PATIENT = require('path').resolve(__dirname, '../..');
const { SourceMapConsumer } = require(path.join(PATIENT, 'node_modules/source-map-js'));
const prof = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const target = process.argv[3];
const self = new Map(); prof.samples.forEach((id, i) => self.set(id, (self.get(id) || 0) + (prof.timeDeltas[i] || 0)));
const parent = new Map(); for (const n of prof.nodes) for (const c of n.children || []) parent.set(c, n.id);
const byId = new Map(prof.nodes.map(n => [n.id, n]));
const cons = new Map();
const name = n => { const cf = n.callFrame; if (!cf.url) return cf.functionName || '(root)'; const m = cf.url.match(/\/_next\/(static\/.*\.js)/); let c = null; if (m) { if (!cons.has(m[1])) { const f = path.join(PATIENT, '.next', m[1] + '.map'); cons.set(m[1], fs.existsSync(f) ? new SourceMapConsumer(JSON.parse(fs.readFileSync(f, 'utf8'))) : null); } c = cons.get(m[1]); } const p = c && c.originalPositionFor({ line: cf.lineNumber + 1, column: cf.columnNumber }); const src = ((p && p.source) || cf.url).replace(/^webpack:\/\/_N_E\//, '').replace(/^\.\//, ''); return `${(p && p.name) || cf.functionName || '(anon)'} @ ${src.replace(/node_modules\//, 'nm:')}:${p && p.line}`; };
const stacks = new Map();
for (const n of prof.nodes) {
  if (n.callFrame.functionName !== target) continue;
  const t = self.get(n.id) || 0; if (!t) continue;
  const chain = []; let id = parent.get(n.id);
  while (id !== undefined && chain.length < 7) { const pn = byId.get(id); if (pn.callFrame.url) chain.push(name(pn)); id = parent.get(id); }
  const k = chain.join('\n      <- ');
  stacks.set(k, (stacks.get(k) || 0) + t);
}
[...stacks.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).forEach(([k, t]) => console.log(`${(t / 1000).toFixed(0)}ms\n      <- ${k}\n`));
