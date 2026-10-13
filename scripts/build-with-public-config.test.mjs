import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { publicBuildEnvironment } from './build-with-public-config.mjs';

const source = `serverRuntimeConfig: { PRIVATE: process.env.PRIVATE },
publicRuntimeConfig: {
 GROWTHBOOK_API_HOST: process.env.GROWTHBOOK_API_HOST,
 GROWTHBOOK_CLIENT_KEY: process.env.GROWTHBOOK_CLIENT_KEY,
 CLINIC_BASE_URL: process.env.CLINIC_BASE_URL,
 SEARCH_BASE_URL: process.env.SEARCH_BASE_URL,
 FIREBASE_API_KEY: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
},`;
const snapshot = { GROWTHBOOK_API_HOST: 'https://flags.test', GROWTHBOOK_CLIENT_KEY: 'sdk-test', CLINIC_BASE_URL: 'https://clinic.test', SEARCH_BASE_URL: 'https://search.test' };

test('maps public aliases without importing private or undeclared snapshot fields', () => {
  const { environment } = publicBuildEnvironment({ ...snapshot, FIREBASE_API_KEY: 'public-sdk', PRIVATE: 'private', UNKNOWN: 'unknown' }, source);
  assert.equal(environment.NEXT_PUBLIC_FIREBASE_API_KEY, 'public-sdk');
  assert.equal(environment.PRIVATE, undefined);
  assert.equal(environment.UNKNOWN, undefined);
});

test('keeps explicit deployment overrides and preserves literal characters', () => {
  const literal = 'sdk-$literal-"quote"\nline';
  const { environment } = publicBuildEnvironment({ ...snapshot, FIREBASE_API_KEY: literal }, source, { GROWTHBOOK_API_HOST: 'https://staging.test' });
  assert.equal(environment.GROWTHBOOK_API_HOST, 'https://staging.test');
  assert.equal(environment.NEXT_PUBLIC_FIREBASE_API_KEY, literal);
});

test('fails closed on malformed snapshots and missing required configuration', () => {
  assert.throws(() => publicBuildEnvironment({}, source), /Missing required/);
  assert.throws(() => publicBuildEnvironment({ ...snapshot, FIREBASE_API_KEY: { secret: true } }, source), /Invalid public config type/);
  assert.throws(() => publicBuildEnvironment(null, source), /Invalid public config snapshot/);
});

test('the build command respects production dotenv settings before snapshot defaults', () => {
  const folder = mkdtempSync(join(tmpdir(), 'p24-public-config-test-'));
  try {
    writeFileSync(join(folder, 'next.config.js'), source);
    writeFileSync(join(folder, '.env.production'), 'GROWTHBOOK_API_HOST=https://explicit.test\n');
    writeFileSync(join(folder, 'snapshot.json'), JSON.stringify({ ...snapshot, FIREBASE_API_KEY: 'sdk-$literal-"quote"\nline', PRIVATE: 'private' }));
    mkdirSync(join(folder, 'node_modules/next/dist/bin'), { recursive: true });
    writeFileSync(join(folder, 'node_modules/next/dist/bin/next'), `
      const assert = require('node:assert/strict');
      assert.equal(process.env.GROWTHBOOK_API_HOST, 'https://explicit.test');
      assert.equal(process.env.NEXT_PUBLIC_FIREBASE_API_KEY, 'sdk-$literal-"quote"\\nline');
      assert.equal(process.env.PRIVATE, undefined);
    `);
    const environment = { ...process.env, PUBLIC_BUILD_CONFIG_FILE: join(folder, 'snapshot.json') };
    for (const name of ['GROWTHBOOK_API_HOST', 'GROWTHBOOK_CLIENT_KEY', 'CLINIC_BASE_URL', 'SEARCH_BASE_URL', 'NEXT_PUBLIC_FIREBASE_API_KEY', 'PRIVATE']) delete environment[name];
    const result = spawnSync(process.execPath, [fileURLToPath(new URL('./build-with-public-config.mjs', import.meta.url))], { cwd: folder, env: environment, encoding: 'utf8' });
    assert.equal(result.status, 0, 'The child build must preserve the explicit dotenv override and literal public values');
  } finally {
    if (realpathSync(folder) === resolve(folder) && resolve(folder).startsWith(resolve(tmpdir()) + '\\p24-public-config-test-')) rmSync(folder, { recursive: true });
  }
});
