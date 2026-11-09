import { userIdFromAuthMe } from './plusClient';

jest.mock('next/config', () => () => ({ publicRuntimeConfig: {} }));

describe('userIdFromAuthMe', () => {
  test('reads the real apigw shape: { users: [{ id }] }', () => {
    expect(userIdFromAuthMe({ users: [{ id: 3313319, name: 'علی' }] })).toBe('3313319');
  });

  test('still reads the flat shapes', () => {
    expect(userIdFromAuthMe({ id: 7 })).toBe('7');
    expect(userIdFromAuthMe({ user_id: '8' })).toBe('8');
    expect(userIdFromAuthMe({ user: { id: 9 } })).toBe('9');
  });

  test('a logged-out or empty answer has no user', () => {
    expect(userIdFromAuthMe({ users: [] })).toBeNull();
    expect(userIdFromAuthMe({})).toBeNull();
    expect(userIdFromAuthMe(null)).toBeNull();
    expect(userIdFromAuthMe({ users: [{ id: '' }] })).toBeNull();
  });
});
