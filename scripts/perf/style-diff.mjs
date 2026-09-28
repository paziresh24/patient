// Diff two style-snapshot.mjs outputs. Usage: node scripts/perf/style-diff.mjs a.json b.json [noise.json]
// Elements/properties that already differ between two runs of the same build (noise.json vs a)
// are ignored.
import fs from 'fs';

const [aFile, bFile, noiseFile] = process.argv.slice(2);
const a = JSON.parse(fs.readFileSync(aFile, 'utf8'));
const b = JSON.parse(fs.readFileSync(bFile, 'utf8'));
const n = noiseFile ? JSON.parse(fs.readFileSync(noiseFile, 'utf8')) : null;
let total = 0;
for (const page of Object.keys(a)) {
  const A = a[page], B = b[page] || {}, N = n?.[page] || {};
  const diffs = [];
  for (const el of Object.keys(A)) {
    if (!B[el]) { if (!n || N[el]) diffs.push(`missing ${el}`); continue; }
    for (const k of Object.keys(A[el])) {
      if (A[el][k] === B[el][k]) continue;
      if (n && (!N[el] || N[el][k] !== A[el][k])) continue; // noisy in baseline itself
      diffs.push(`${el} ${k}: ${A[el][k]} -> ${B[el][k]}`);
    }
  }
  const extra = Object.keys(B).filter((el) => !A[el]).length;
  total += diffs.length;
  console.log(`${page.slice(0, 40)}  elements ${Object.keys(A).length}/${Object.keys(B).length}  diffs ${diffs.length}  new ${extra}`);
  diffs.slice(0, 8).forEach((d) => console.log('   ', d.slice(0, 200)));
}
console.log('TOTAL', total);
