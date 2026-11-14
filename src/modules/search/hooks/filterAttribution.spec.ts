const sent: any[] = [];
jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent: (e: any) => sent.push(e) }) }));
import { setCurrentFilterArm, trackCardTap, trackFilter, trackResultTap } from './filterRollout';

const card = (html: string) => {
  document.body.innerHTML = `<article>${html}</article>`;
  return document.body.querySelector('[data-t]')!;
};

describe('filter attribution (CTR / CTA after a filter)', () => {
  beforeEach(() => {
    sent.length = 0;
    window.sessionStorage.clear();
  });

  it('sends nothing outside the rollout', () => {
    setCurrentFilterArm(null);
    trackResultTap(card('<a data-t href="/dr/ali/">x</a>'));
    expect(sent).toHaveLength(0);
  });

  it('a profile tap before any filter is not «after_filter»; a booking button after a filter is a CTA helped by it', () => {
    setCurrentFilterArm({ arm: 'new', device: 'mobile' });
    trackResultTap(card('<a data-t href="/dr/ali/">دکتر علی</a>'));
    expect(sent[0].type).toBe('result_tap');
    expect(sent[0].event).toMatchObject({ kind: 'profile', slug: 'ali', after_filter: false });

    trackFilter('filter_apply', { name: 'gender', value: '1' });
    trackResultTap(card('<a href="/dr/ali/"><button data-t>نوبت بگیرید</button></a>'));
    const tap = sent.find(e => e.type === 'result_tap' && e.event.kind === 'cta');
    expect(tap.event).toMatchObject({ slug: 'ali', after_filter: true, user_filters: 'gender', filter_arm: 'new' });
    expect(JSON.parse(window.sessionStorage.getItem('p24_filter_attr')!).names).toEqual(['gender']);
  });

  it('a tap on the card body (no /dr/ link) is counted from the card handler, and a tap already counted is not sent twice', () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-11-15T06:00:00Z'));
    setCurrentFilterArm({ arm: 'new', device: 'mobile' });
    trackFilter('filter_apply', { name: 'gender', value: '1' });
    jest.advanceTimersByTime(5000);
    trackCardTap('/dr/%D8%B9%D9%84%DB%8C-1/', 'title', 'دکتر علی');
    const tap = sent.find(e => e.type === 'result_tap');
    expect(tap.event).toMatchObject({ kind: 'profile', slug: 'علی-1', source: 'card', after_filter: true, user_filters: 'gender' });

    jest.advanceTimersByTime(5000);
    sent.length = 0;
    trackResultTap(card('<a data-t href="/dr/ali/">دکتر علی</a>'));
    trackCardTap('/dr/ali/', 'action-button', 'مشاهده صفحه');
    expect(sent.filter(e => e.type === 'result_tap')).toHaveLength(1);

    jest.advanceTimersByTime(5000);
    sent.length = 0;
    trackCardTap('/dr/ali/', 'action-button', 'نوبت بگیرید');
    expect(sent[0].event).toMatchObject({ kind: 'cta', slug: 'ali' });
    jest.useRealTimers();
  });
});
