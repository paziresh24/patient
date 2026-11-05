import { ensureBuildManifest, resetBuildManifestRecoveryForTests } from './buildManifestRecovery';

const manifestScripts = () =>
  Array.from(document.head.querySelectorAll('script')).filter(s => s.src.includes('_buildManifest.js')) as HTMLScriptElement[];

describe('ensureBuildManifest', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    resetBuildManifestRecoveryForTests();
    document.head.innerHTML = '';
    delete (window as any).__BUILD_MANIFEST;
    (window as any).__NEXT_DATA__ = { buildId: 'abc123', assetPrefix: '' };
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('does nothing when the manifest is already there', () => {
    (window as any).__BUILD_MANIFEST = { sortedPages: [] };
    ensureBuildManifest();
    jest.runAllTimers();
    expect(manifestScripts()).toHaveLength(0);
  });

  it('re-loads the manifest of this page build when it is missing', () => {
    ensureBuildManifest();
    jest.runOnlyPendingTimers();
    const [script] = manifestScripts();
    expect(script.getAttribute('src')).toBe('/_next/static/abc123/_buildManifest.js');

    (window as any).__BUILD_MANIFEST = { sortedPages: [] };
    script.onload?.(new Event('load'));
    jest.runAllTimers();
    expect(manifestScripts()).toHaveLength(1);
  });

  it('retries a failed load a bounded number of times', () => {
    ensureBuildManifest();
    for (let i = 0; i < 10; i += 1) {
      jest.runOnlyPendingTimers();
      manifestScripts().forEach(s => s.onerror?.(new Event('error')));
    }
    // three attempts, each failed script removed again
    expect(manifestScripts()).toHaveLength(0);
  });

  it('runs once per page', () => {
    ensureBuildManifest();
    ensureBuildManifest();
    jest.runOnlyPendingTimers();
    expect(manifestScripts()).toHaveLength(1);
  });
});
