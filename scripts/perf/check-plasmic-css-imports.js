// Fails if any source file imports a Plasmic plasmic.css / plasmic.module.css that does not
// exist (e.g. after merging project base files, docs/performance.md §۳.۱۲).
// Usage: node scripts/perf/check-plasmic-css-imports.js
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
let bad = 0;
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '.next') continue;
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f);
    else if (/\.(tsx?|jsx?|css)$/.test(e.name)) {
      for (const m of fs.readFileSync(f, 'utf8').matchAll(/["']([^"'\n]*plasmic(?:\.module)?\.css)["']/g)) {
        const spec = m[1];
        if (spec.includes('@plasmicapp')) continue;
        const target = spec.startsWith('.plasmic/') ? path.join(ROOT, spec) : path.resolve(path.dirname(f), spec);
        if (!fs.existsSync(target)) {
          bad++;
          console.log('missing:', path.relative(ROOT, f), '->', spec);
        }
      }
    }
  }
};
walk(path.join(ROOT, 'src'));
walk(path.join(ROOT, '.plasmic'));
console.log(bad ? `${bad} broken Plasmic CSS import(s)` : 'all Plasmic CSS imports resolve');
process.exit(bad ? 1 : 0);
