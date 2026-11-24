import { DEFAULT_FILTERS, type ReviewV2 } from '../types';
import { applyFilters, countUnanswered } from './filters';

const review = (id: string, over: Partial<ReviewV2> = {}): ReviewV2 => ({
  id,
  rating: 5,
  description: 'متن',
  isOnline: true,
  isPrivate: false,
  isLowRating: false,
  scores: {},
  ...over,
});

const reviews = [
  review('1'),
  review('2', { isOnline: false }),
  review('3', { isLowRating: true, isPrivate: true, rating: 2 }),
  review('4', { description: '', isPrivate: true }),
];
const none = new Set<string>();
const all = new Set(['1', '2', '3', '4']);
const ids = (list: ReviewV2[]) => list.map(r => r.id);

describe('applyFilters', () => {
  it('default shows everything', () => {
    expect(ids(applyFilters(reviews, DEFAULT_FILTERS, none, none))).toEqual(['1', '2', '3', '4']);
  });

  it('unanswered: only resolved reviews without a reply', () => {
    const filters = { ...DEFAULT_FILTERS, answer: 'unanswered' as const };
    expect(ids(applyFilters(reviews, filters, new Set(['1']), new Set(['1', '2', '3'])))).toEqual(['2', '3']);
    expect(applyFilters(reviews, filters, none, none)).toEqual([]);
  });

  it('visit type: one picked narrows, both picked = all', () => {
    expect(ids(applyFilters(reviews, { ...DEFAULT_FILTERS, online: true }, none, all))).toEqual(['1', '3', '4']);
    expect(ids(applyFilters(reviews, { ...DEFAULT_FILTERS, inPerson: true }, none, all))).toEqual(['2']);
    expect(ids(applyFilters(reviews, { ...DEFAULT_FILTERS, online: true, inPerson: true }, none, all))).toHaveLength(4);
  });

  it('low rating and with-text, combined', () => {
    expect(ids(applyFilters(reviews, { ...DEFAULT_FILTERS, lowRating: true }, none, all))).toEqual(['3']);
    expect(ids(applyFilters(reviews, { ...DEFAULT_FILTERS, withText: true }, none, all))).toEqual(['1', '2', '3']);
    expect(ids(applyFilters(reviews, { ...DEFAULT_FILTERS, withText: true, inPerson: true }, none, all))).toEqual(['2']);
  });
});

describe('countUnanswered', () => {
  it('counts resolved reviews without a reply', () => {
    expect(countUnanswered(reviews, new Set(['1']), new Set(['1', '2', '3']))).toBe(2);
  });
});
