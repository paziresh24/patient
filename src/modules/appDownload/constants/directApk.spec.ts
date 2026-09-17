import fs from 'fs';
import path from 'path';
import { DIRECT_APK_PATH } from './stores';
import { readZip } from '../testing/readZip';

// The direct APK used to live only on the server, was wiped by a deploy, and the download button
// pointed at a 404 for weeks (2026-08). These checks fail the pipeline before a missing, broken,
// wrong-flavour or wrongly signed file can reach users.
const file = path.join(process.cwd(), 'public', DIRECT_APK_PATH);
const PACKAGE_ID = 'com.paziresh24.paziresh24';
// Subject of the upload key that signs every published build (SHA-256 A3:B9:8D:DC:…:74:8E:CF).
// A debug-signed or foreign-signed APK cannot update users' installed app.
const SIGNER_SUBJECT = 'nabz 24';

describe('direct-download APK shipped in public/', () => {
  it('exists and is a plausible size', () => {
    expect(fs.existsSync(file)).toBe(true);
    const { size } = fs.statSync(file);
    expect(size).toBeGreaterThan(500_000);
    expect(size).toBeLessThan(20_000_000);
  });

  const buf = fs.existsSync(file) ? fs.readFileSync(file) : Buffer.alloc(0);
  const entries = () => readZip(buf);

  it('is an Android package for our app, not an HTML page or another app', () => {
    const zip = entries();
    expect(zip.has('AndroidManifest.xml')).toBe(true);
    expect(zip.has('classes.dex')).toBe(true);
    expect(zip.get('AndroidManifest.xml')!.includes(Buffer.from(PACKAGE_ID, 'utf16le'))).toBe(true);
  });

  it('is the direct-download build, so its users are counted as download_source=direct', () => {
    const manifest = JSON.parse(entries().get('res/raw/web_app_manifest.json')!.toString('utf8'));
    expect(manifest.start_url).toMatch(/[?&]download_source=direct(&|$)/);
    expect(manifest.start_url).toMatch(/[?&]version_name=\d+\.\d+\.\d+-sd(&|$)/);
    expect(manifest.start_url).toMatch(/^\/apphome\//);
  });

  it('carries a v2 signature from our upload key', () => {
    const sigBlock = buf.indexOf('APK Sig Block 42');
    expect(sigBlock).toBeGreaterThan(0);
    const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    const centralDirectory = buf.readUInt32LE(eocd + 16);
    // the signing block sits immediately before the central directory
    expect(centralDirectory - sigBlock).toBeLessThan(64);
    const blockSize = Number(buf.readBigUInt64LE(centralDirectory - 24));
    const block = buf.subarray(centralDirectory - blockSize - 8, centralDirectory);
    expect(block.includes(Buffer.from(SIGNER_SUBJECT))).toBe(true);
  });
});
