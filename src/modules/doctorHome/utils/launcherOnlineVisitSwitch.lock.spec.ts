import fs from 'fs';
import path from 'path';

/** قفل: ویجت Plasmic لانچر سوییچ را از همین helper می‌زند و وضعیت واقعی سرور را در سوییچ می‌نشاند */
describe('PlasmicLauncherBlocksWidgetsNelson — سوییچ از helper با وضعیت واقعی سرور', () => {
  const src = fs.readFileSync(
    path.join(process.cwd(), '.plasmic/plasmic/launcher/PlasmicLauncherBlocksWidgetsNelson.tsx'),
    'utf8',
  );

  it('helper را صدا می‌زند و نتیجه را در $state._switch.checked می‌گذارد', () => {
    expect(src).toContain('toggleOnlineVisitFromLauncher(');
    expect(src).toMatch(/\$state\._switch\.checked\s*=\s*serverChecked/);
  });

  it('دیگر PATCH مستقیمِ بی‌بازخوانی ندارد', () => {
    expect(src).not.toContain('https://apigw.paziresh24.com/v1/canbookingon&off');
  });
});
