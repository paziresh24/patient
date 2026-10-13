import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { parseEnv } from 'node:util';
import nextEnv from '@next/env';

function declarations(source) {
  const block = source.match(/publicRuntimeConfig:\s*\{([\s\S]*?)\n\s*\},/);
  if (!block) throw new Error('Public config declarations not found');
  return [...block[1].matchAll(/\b(\w+)\s*:\s*process\.env\.(\w+)/g)];
}

// Only values already declared browser-public in Next config may enter this input.
export function publicBuildEnvironment(snapshot, source, environment = {}) {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) throw new Error('Invalid public config snapshot');
  const result = { ...environment };
  let count = 0;
  for (const [, key, variable] of declarations(source)) {
    if (!(key in snapshot)) continue; // Optional unset values stay unset.
    const value = snapshot[key];
    if (!['string', 'boolean', 'number'].includes(typeof value)) throw new Error(`Invalid public config type: ${key}`);
    if (typeof value === 'number' && !Number.isFinite(value)) throw new Error(`Invalid public config number: ${key}`);
    if (result[variable] === undefined) result[variable] = String(value);
    count++;
  }
  for (const key of ['GROWTHBOOK_API_HOST', 'GROWTHBOOK_CLIENT_KEY', 'CLINIC_BASE_URL', 'SEARCH_BASE_URL']) {
    if (!result[key]) throw new Error(`Missing required public build config: ${key}`);
  }
  return { environment: result, count };
}

export async function readPublicSnapshot(environment = process.env) {
  if (environment.PUBLIC_BUILD_CONFIG_FILE) return JSON.parse(await readFile(environment.PUBLIC_BUILD_CONFIG_FILE, 'utf8'));
  if (environment.PUBLIC_BUILD_ENV_FILE) {
    const input = parseEnv(await readFile(environment.PUBLIC_BUILD_ENV_FILE, 'utf8'));
    const source = await readFile('next.config.js', 'utf8');
    return Object.fromEntries(declarations(source).filter(([, , variable]) => variable in input).map(([, key, variable]) => [key, input[variable]]));
  }
  const url = new URL(environment.PUBLIC_BUILD_CONFIG_URL || 'https://www.paziresh24.com/apphome/');
  if (url.protocol !== 'https:') throw new Error('Public config source must use HTTPS');
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000), redirect: 'error' });
  if (!response.ok) throw new Error(`Public config source HTTP ${response.status}`);
  const html = await response.text();
  const data = html.match(/<script[^>]*\bid="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s);
  if (!data) throw new Error('Public config source is missing Next page data');
  return JSON.parse(data[1]).runtimeConfig;
}

async function build() {
  // Match Next's env-file precedence before applying fallback public values.
  nextEnv.loadEnvConfig(process.cwd(), false);
  const snapshot = await readPublicSnapshot();
  const source = await readFile('next.config.js', 'utf8');
  const { environment, count } = publicBuildEnvironment(snapshot, source, process.env);
  console.log(`Build configuration: ${count} browser-public settings; explicit environment overrides preserved.`);
  // No dotenv serialization/expansion; literal $, quotes and newlines stay intact.
  const child = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'build'], { env: environment, stdio: 'inherit' });
  child.on('error', () => { console.error('Could not start Next build'); process.exitCode = 1; });
  child.on('exit', code => { process.exitCode = code ?? 1; });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  build().catch(error => { console.error(error.message); process.exitCode = 1; });
}
