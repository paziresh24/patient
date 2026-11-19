import { NEAREST_SORT, nearestTurnsQuery, turnEmptyTitle, turnFilterOf } from './useNearestTurns';

jest.mock('@/common/apis/services/search/search', () => ({ useSearch: jest.fn() }));
jest.mock('./useSearchRouter', () => ({ useSearchRouter: jest.fn() }));
jest.mock('../store/search', () => ({ useSearchStore: jest.fn() }));
jest.mock('../components/filters/sort', () => ({
  freeturnItems: { all: 'هر زمان', today: 'امروز', tomorrow: 'تا فردا', nextThreeDays: 'تا سه روز آینده' },
}));

describe('nearest turns for an emptied «زمان نوبت»', () => {
  it('reads only a real, narrowing choice', () => {
    expect(turnFilterOf({ freeturn: 'today' })).toBe('today');
    expect(turnFilterOf({ freeturn: 'all' })).toBeUndefined();
    expect(turnFilterOf({})).toBeUndefined();
    expect(turnFilterOf({ freeturn: 'constructor' })).toBeUndefined();
    expect(turnFilterOf({ freeturn: ['today'] })).toBeUndefined();
  });

  it('asks the same search without the turn filter, the page and the sort, nearest turn first', () => {
    expect(nearestTurnsQuery({ freeturn: 'today', page: '3', sortBy: 'clinic_doctor_popular', gender: 'female', text: 'قلب' })).toEqual({
      gender: 'female',
      text: 'قلب',
      sortBy: NEAREST_SORT,
    });
  });

  it('speaks in the words of the chosen filter', () => {
    expect(turnEmptyTitle('today')).toBe('برای امروز نوبت خالی پیدا نشد');
    expect(turnEmptyTitle('tomorrow')).toBe('برای «تا فردا» نوبت خالی پیدا نشد');
  });
});
