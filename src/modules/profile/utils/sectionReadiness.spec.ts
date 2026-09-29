import { revealInOrder, sectionReady } from './sectionReadiness';
import { SECTION_SKELETON_HEIGHT } from '../components/ProfileSectionSkeleton';

describe('revealInOrder', () => {
  const order = ['head', 'booking', 'about', 'gallery'] as const;
  it('a ready section below a pending one stays pending', () => {
    const r = revealInOrder([...order], id => id !== 'booking');
    expect(r).toEqual({ head: 'decided', booking: 'pending', about: 'pending', gallery: 'pending' });
  });
  it('all ready → all decided', () => {
    expect(Object.values(revealInOrder([...order], () => true))).toEqual(['decided', 'decided', 'decided', 'decided']);
  });
  it('hidden sections collapse only at the boundary: decided prefix is contiguous', () => {
    const r = revealInOrder([...order], id => id === 'head' || id === 'gallery');
    expect(r.gallery).toBe('pending');
  });
});

describe('sectionReady', () => {
  it('head is ready from seed alone', () => {
    expect(sectionReady('head', {}, { display_name: 'الف' })).toBe(true);
    expect(sectionReady('head', {}, null)).toBe(false);
  });
  it('head without seed needs name, image and expertise settled (null counts as settled)', () => {
    expect(sectionReady('head', { fullName: { name: 'a' }, image: null, expertise: [] }, null)).toBe(true);
  });
  it('booking needs centers and, with a consult center, online services', () => {
    expect(sectionReady('booking', { centers: [{ id: 'c' }] }, null)).toBe(true);
    expect(sectionReady('booking', { centers: [{ id: '5532' }] }, null)).toBe(false);
    expect(sectionReady('booking', { centers: [{ id: '5532' }], onlineServices: [] }, null)).toBe(true);
  });
  it('reviews need rate details and (unless hidden) reviews', () => {
    expect(sectionReady('reviews', { rateDetails: { hide_rates: true }, reviews: null }, null)).toBe(true);
    expect(sectionReady('reviews', { rateDetails: { hide_rates: false } }, null)).toBe(false);
  });
});

it('every skeleton height is measured', () => {
  Object.entries(SECTION_SKELETON_HEIGHT).forEach(([id, h]) => expect([id, h > 0]).toEqual([id, true]));
});
