/**
 * Gate: patient doctor profile must render cheragh UI from Biko, not Hamdast data_endpoint.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('patient profile cheragh ← Biko gate', () => {
  const asideSrc = readFileSync(resolve(__dirname, '../views/aside.tsx'), 'utf8');

  it('aside renders Biko-backed cheragh widget id in center address card', () => {
    expect(asideSrc).toContain('centerFacilities');
    expect(asideSrc).toContain('CHERAGH_WIDGET_ID');
    expect(asideSrc).toContain('showBikoCheragh');
    expect(asideSrc).toContain('withoutHamdastCheraghWidgets');
  });
});
