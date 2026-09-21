/**
 * Gate: patient doctor profile must render office facilities UI from Biko, not Hamdast data_endpoint.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('patient profile office facilities ← Biko gate', () => {
  const asideSrc = readFileSync(resolve(__dirname, '../views/aside.tsx'), 'utf8');
  const widgetSrc = readFileSync(
    resolve(__dirname, '../components/officeFacilities/officeFacilitiesWidget.tsx'),
    'utf8',
  );

  it('aside renders the Biko-backed facilities widget in the center address card', () => {
    expect(asideSrc).toContain('centerFacilities');
    expect(asideSrc).toContain('OfficeFacilitiesWidget');
    expect(asideSrc).toContain('showBikoCheragh');
    expect(asideSrc).toContain('withoutHamdastCheraghWidgets');
    expect(asideSrc).not.toContain('CHERAGH_WIDGET_ID');
  });

  it('widget keeps overflow behind progressive disclosure (cap + more chip + sheet)', () => {
    expect(widgetSrc).toContain('MAX_INLINE_ITEMS');
    expect(widgetSrc).toContain('مورد دیگر');
    expect(widgetSrc).toContain('DsDrawer');
  });

  it('widget tracks view/click via doctor-profile splunk', () => {
    expect(widgetSrc).toContain("splunkInstance('doctor-profile')");
    expect(widgetSrc).toContain("'view'");
    expect(widgetSrc).toContain("'click'");
  });
});
