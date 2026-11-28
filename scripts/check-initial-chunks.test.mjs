import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';

// The script is CommonJS and runs its main() only when started directly, so requiring it exposes the guards.
const require = createRequire(import.meta.url);
const { findLogicalAssignment, loadAcorn, scanClientChunkSyntax } = require('./check-initial-chunks.js');

/**
 * A client chunk the way webpack emits it (array-push format), with `body` as the module code. The module is
 * strict and its parameters are e, t and n, so bodies declare other names.
 */
const chunk = body =>
  `(self.webpackChunk_N_E=self.webpackChunk_N_E||[]).push([[917],{99:function(e,t,n){"use strict";${body}}}]);`;

test('accepts the syntax of the declared browser floor (ES2020 and older)', () => {
  const body = 'let x=o?.key??null,r=y||(y=1),i=y&&y.b;!x&&(x=u()),n.z(x,r,i,y=1)';
  assert.equal(findLogicalAssignment(chunk(body)), null);
});

test('finds each logical assignment operator', () => {
  for (const operator of ['||=', '&&=', '??=']) {
    const code = chunk(`let x=n();x${operator}u(x);`);
    const hit = findLogicalAssignment(code);
    assert.ok(hit, operator);
    assert.equal(hit.operator, operator);
    assert.equal(hit.line, 1);
    assert.equal(hit.column, code.indexOf(operator));
    assert.equal(hit.snippet.includes(`x${operator}u(x)`), true);
  }
});

test('an operator that is only text is not a hit', () => {
  const body = 'let s="a||=b",u="x&&=y",y=/\\?\\?=/;/* ??= */n.z(s,u,y,`a${"??="}b`)';
  assert.equal(findLogicalAssignment(chunk(body)), null);
});

test('other ES2021 syntax is not what this guard is for', () => {
  // A numeric separator also fails a parser pinned to ES2020. Only the operators break the browsers of
  // PATIENT-C3, so a failure elsewhere must not be reported as one.
  assert.equal(findLogicalAssignment(chunk('let s=1_000,u="a||=b";n.z(s,u)')), null);
});

test('still finds the operator when a newer construct comes before it', () => {
  const code = chunk('let s=1_000,u=n();u||=s;');
  const hit = findLogicalAssignment(code);
  assert.ok(hit);
  assert.equal(hit.operator, '||=');
  assert.equal(hit.column, code.indexOf('||='));
});

test('reads ESM chunks too', () => {
  const hit = findLogicalAssignment('import{a as b}from"./x.js";let c=1;export default c??=b,0;');
  assert.ok(hit);
  assert.equal(hit.operator, '??=');
});

test('counts lines and columns from the start of the file', () => {
  const code = `!(function(){var a=1;\n  a &&= 2;})();`;
  const hit = findLogicalAssignment(code);
  assert.ok(hit);
  assert.equal(hit.line, 2);
  assert.equal(hit.column, 4);
  assert.equal(hit.snippet.includes('a &&= 2'), true);
});

test('code it cannot parse is reported, not passed', () => {
  // Decorators are not JavaScript the parser knows, so this stays unparsable at every grammar version.
  const confirmed = findLogicalAssignment('let a=1;a||=2; class X { @dec m(){} }');
  assert.equal(confirmed.unparsable, true);
  assert.equal(confirmed.operator, '||=');
  // The same text inside a string: no operator to report, and not a clean parse either.
  const text = findLogicalAssignment('let a="??="; class X { @dec m(){} }');
  assert.equal(text.unparsable, true);
  assert.equal(text.operator, null);
});

test('scans every client chunk and reports only the offending files', () => {
  const dir = mkdtempSync(join(tmpdir(), 'chunks-syntax-'));
  try {
    mkdirSync(join(dir, 'static', 'chunks', 'app'), { recursive: true });
    writeFileSync(join(dir, 'static', 'chunks', 'lib-react-aria-abc.js'), chunk('let x=n();x&&=t(x);'));
    writeFileSync(join(dir, 'static', 'chunks', 'app', 'late-def.js'), chunk('let x=n();x??=t(x);'));
    writeFileSync(join(dir, 'static', 'chunks', 'main-123.js'), chunk('n.z("||=")'));
    writeFileSync(join(dir, 'static', 'chunks', 'polyfills-1.js'), '!function(){var e=1;e=e||2}();');
    writeFileSync(join(dir, 'static', 'chunks', 'notes.txt'), 'a||=b');
    writeFileSync(join(dir, 'static', 'chunks', 'webpack-1.js'), 'self.webpackChunk_N_E.push([[1],{},function(e){}]);');
    writeFileSync(join(dir, 'static', 'chunks', 'odd.js'), 'let a="??="; class X { @dec m(){} }');

    const result = scanClientChunkSyntax(dir);
    assert.equal(result.files, 6);
    assert.deepEqual(
      result.violations.map(v => v.file),
      ['static/chunks/app/late-def.js', 'static/chunks/lib-react-aria-abc.js']
    );
    assert.deepEqual(result.violations.map(v => v.operator), ['??=', '&&=']);
    assert.equal(result.warnings.length, 1);
    assert.match(result.warnings[0], /odd\.js/);
    assert.deepEqual(result.problems, []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a confirmed operator is reported even when the file cannot be fully parsed', () => {
  const dir = mkdtempSync(join(tmpdir(), 'chunks-syntax-'));
  try {
    mkdirSync(join(dir, 'static', 'chunks'), { recursive: true });
    writeFileSync(join(dir, 'static', 'chunks', 'odd.js'), 'let a=1;a||=2; class X { @dec m(){} }');
    const result = scanClientChunkSyntax(dir);
    assert.equal(result.violations.length, 1);
    assert.equal(result.violations[0].unparsable, true);
    assert.equal(result.violations[0].operator, '||=');
    assert.deepEqual(result.warnings, []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('an ineffective guard is a problem, never a pass', () => {
  const dir = mkdtempSync(join(tmpdir(), 'chunks-syntax-'));
  try {
    mkdirSync(join(dir, 'static', 'chunks'), { recursive: true });
    writeFileSync(join(dir, 'static', 'chunks', 'lib-x.js'), chunk('let x=n();x||=t(x);'));

    const noParser = scanClientChunkSyntax(dir, { acorn: null });
    assert.equal(noParser.violations.length, 1);
    assert.equal(noParser.violations[0].unparsable, true);
    assert.equal(noParser.violations[0].operator, '||=');
    assert.match(noParser.problems[0], /parser/);

    const noChunks = scanClientChunkSyntax(join(dir, 'nowhere'), { acorn: {} });
    assert.deepEqual(noChunks.violations, []);
    assert.match(noChunks.problems[0], /not found/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('finds the parser next to the build directory when the script runs from a checkout without node_modules', () => {
  // The initial-chunks job is the image: the app (and its node_modules) under /app, while the script itself is
  // the GitLab checkout, which has no node_modules. Without this lookup the guard reported itself ineffective.
  const dir = mkdtempSync(join(tmpdir(), 'acorn-lookup-'));
  try {
    const pkg = join(dir, 'app', 'node_modules', 'next', 'dist', 'compiled', 'acorn');
    mkdirSync(pkg, { recursive: true });
    writeFileSync(join(pkg, 'package.json'), '{"main":"index.js"}');
    writeFileSync(join(pkg, 'index.js'), 'module.exports = { parse: () => ({ type: "Program" }) };');

    const found = loadAcorn([join(dir, 'app')]);
    assert.equal(found.parse().type, 'Program');
    assert.equal(loadAcorn([join(dir, 'nowhere')]), null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
