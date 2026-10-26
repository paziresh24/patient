import { buildOvFailedUrl, buildOvFinishUrl, buildOvStartUrl, isOvChatRolloutSlug, OV_CHAT_ROLLOUT_SLUGS, readOvRef, readOvReturn } from './rollout';

describe('ovChat rollout', () => {
  it('فقط پروفایل رول‌اوت، با نام رمزگذاری‌شده هم', () => {
    expect(isOvChatRolloutSlug(OV_CHAT_ROLLOUT_SLUGS[0])).toBe(true);
    expect(isOvChatRolloutSlug(encodeURIComponent(OV_CHAT_ROLLOUT_SLUGS[0]))).toBe(true);
    expect(isOvChatRolloutSlug('دکتر-دیگر-1')).toBe(false);
    expect(isOvChatRolloutSlug(undefined)).toBe(false);
  });

  it('آدرس‌ها به حامی می‌روند و مقدارها رمزگذاری می‌شوند', () => {
    expect(buildOvStartUrl('a b')).toBe('https://hami.paziresh24.com/chats/ov/start?slug=a%20b');
    expect(buildOvFinishUrl('ovpre:1:2', 'book-1')).toBe('https://hami.paziresh24.com/chats/ov/finish?ref=ovpre%3A1%3A2&book=book-1');
    expect(buildOvFailedUrl('ovpre:1:2')).toBe('https://hami.paziresh24.com/chats/ov/failed?ref=ovpre%3A1%3A2');
  });

  it('ov_ref فقط با شکل درست پذیرفته می‌شود', () => {
    expect(readOvRef('ovpre:12:34')).toBe('ovpre:12:34');
    expect(readOvRef('ovpre:12')).toBeUndefined();
    expect(readOvRef('https://evil.example')).toBeUndefined();
    expect(readOvRef(['ovpre:1:2'])).toBeUndefined();
    expect(readOvRef(undefined)).toBeUndefined();
  });

  it('آدرس بازگشت فقط گفتگوی خود حامی است', () => {
    expect(readOvReturn('https://hami.paziresh24.com/chats/123?x=1')).toBe('https://hami.paziresh24.com/chats/123');
    expect(readOvReturn('https://evil.example/chats/123')).toBeUndefined();
    expect(readOvReturn('https://hami.paziresh24.com/chats/ov/start')).toBeUndefined();
    expect(readOvReturn('javascript:alert(1)')).toBeUndefined();
    expect(readOvReturn(undefined)).toBeUndefined();
  });
});
