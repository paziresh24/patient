import { chatIneligibleReason, chatRouteAllowed } from './chatEligibility';

/**
 * These lock in the fix for a trap that would have shipped the feature
 * permanently dark: the client-side flag used to be `NEXT_PUBLIC_CHAT_MVP_ENABLED`,
 * but the Dockerfile runs `npm run build` with no build args, so any NEXT_PUBLIC_*
 * read from the browser bundle inlines as `undefined` in production.
 */
describe('DR-11 — کلیدِ رول‌اوت باید runtime باشد نه build-time', () => {
  it('گیتِ روتِ /chat روی env سرور کار می‌کند و نامِ قدیمی را هم می‌پذیرد', () => {
    expect(chatRouteAllowed({ CHAT_MVP_ENABLED: 'true' }, undefined)).toBe(true);
    // نامِ قدیمی نباید یک‌شبه بشکند
    expect(chatRouteAllowed({ NEXT_PUBLIC_CHAT_MVP_ENABLED: 'true' }, undefined)).toBe(true);
    expect(chatRouteAllowed({}, undefined)).toBe(false);
  });

  it('کلیدِ preview فقط با مقدارِ درست باز می‌کند', () => {
    expect(chatRouteAllowed({ CHAT_MVP_PREVIEW_KEY: 'k1' }, 'k1')).toBe(true);
    expect(chatRouteAllowed({ CHAT_MVP_PREVIEW_KEY: 'k1' }, 'wrong')).toBe(false);
    // کلیدِ خالی نباید همه را راه بدهد
    expect(chatRouteAllowed({ CHAT_MVP_PREVIEW_KEY: '' }, '')).toBe(false);
    expect(chatRouteAllowed({}, undefined)).toBe(false);
  });
});

describe('دو سطح — صفحه همیشه، دعوت فقط با کلیدِ خودش (owner 2026-09-27)', () => {
  // ترکیبی که useChatGate می‌سازد: featureEnabled = master && (surface === 'page' || inviteFlag)
  const gate = (o: { master: boolean; page: boolean; inviteFlag: boolean; host?: string; partnerKey?: string }) =>
    chatIneligibleReason({
      host: o.host ?? 'paziresh24.com',
      partnerKey: o.partnerKey ?? '',
      featureEnabled: o.master && (o.page || o.inviteFlag),
      isProduction: true,
    });

  it('صفحهٔ /yara بدونِ کلیدِ دعوت باز است', () => {
    expect(gate({ master: true, page: true, inviteFlag: false })).toBeNull();
  });

  it('دعوت بدونِ کلیدِ خودش نمایش داده نمی‌شود', () => {
    expect(gate({ master: true, page: false, inviteFlag: false })).toBe('feature_off');
    expect(gate({ master: true, page: false, inviteFlag: true })).toBeNull();
  });

  it('هیچ‌کدام روی سایتِ دانشگاه یا پارتنر باز نمی‌شوند', () => {
    expect(gate({ master: true, page: true, inviteFlag: true, host: 'nobat.tums.ac.ir' })).toBe('host_not_allowed');
    expect(gate({ master: true, page: true, inviteFlag: true, partnerKey: 'tums' })).toBe('partner_site');
  });

  it('کلیدِ masterِ خاموش بر همه‌چیز مقدم است', () => {
    expect(gate({ master: false, page: true, inviteFlag: true })).toBe('feature_off');
  });
});
