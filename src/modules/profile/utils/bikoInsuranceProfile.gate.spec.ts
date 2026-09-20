/**
 * Gate: patient doctor profile must render bimehnama UI from Biko, not Hamdast data_endpoint.
 */
import { readFileSync } from 'fs';
import { resolve } from 'path';

describe('patient profile bimehnama ← Biko gate', () => {
  const sectionsSrc = readFileSync(resolve(__dirname, '../views/sections.tsx'), 'utf8');
  const apiSrc = readFileSync(
    resolve(__dirname, '../../../common/apis/services/biko/getDoctorInsurance.ts'),
    'utf8',
  );

  it('sections render Biko-backed HamdastBimehnama widget id', () => {
    expect(sectionsSrc).toContain('BIMEHNAMA_WIDGET_ID');
    expect(sectionsSrc).toContain('bikoInsurance');
    expect(sectionsSrc).toContain('showBikoBimehnama');
  });

  it('does not keep ProfileFallback hamdast install CTA for bimehnama', () => {
    expect(sectionsSrc).not.toMatch(/ProfileFallback[\s\S]*bimehnama/);
    expect(sectionsSrc).not.toContain("app='bimehnama'");
  });

  it('public GET hits Biko doctors insurance path', () => {
    expect(apiSrc).toContain('/v1/doctors/');
    expect(apiSrc).toContain('/insurance');
  });
});
