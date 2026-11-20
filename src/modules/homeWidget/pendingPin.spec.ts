jest.mock('next/config', () => () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }));
import { rememberPin, takePin } from './pendingPin';

describe('the widget the user just asked to add lands with their choice', () => {
  beforeEach(() => window.localStorage.clear());

  it('gives the kind and settings back once', () => {
    rememberPin('main', { theme: 'dark', patient_name: false });
    expect(takePin()).toMatchObject({ kind: 'main', values: { theme: 'dark', patient_name: false } });
    expect(takePin()).toBeNull();
  });

  it('never applies an old choice', () => {
    rememberPin('chats', {});
    expect(takePin(Date.now() + 4 * 60 * 1000)).toBeNull();
  });

  it('ignores a kind that is not one', () => {
    window.localStorage.setItem('p24-widget-pin', JSON.stringify({ kind: '../x', values: {}, at: Date.now() }));
    expect(takePin()).toBeNull();
  });
});
