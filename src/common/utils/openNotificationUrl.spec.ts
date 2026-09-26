import { openNotificationUrl } from './openNotificationUrl';

describe('openNotificationUrl', () => {
  it('pushes internal paths through the router', () => {
    const push = jest.fn();
    openNotificationUrl('/dashboard/appointments', { push });
    expect(push).toHaveBeenCalledWith('/dashboard/appointments');
  });

  it('scrolls to an in-page anchor', () => {
    const push = jest.fn();
    const target = document.createElement('div');
    target.id = 'feed';
    target.scrollIntoView = jest.fn();
    document.body.appendChild(target);

    openNotificationUrl('#feed', { push });
    expect(target.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth' });
    expect(push).not.toHaveBeenCalled();
    target.remove();
  });

  it('loads absolute URLs as a full navigation', () => {
    const push = jest.fn();
    const assign = jest.fn();
    const original = window.location;
    Object.defineProperty(window, 'location', { configurable: true, value: { ...original, assign } });

    openNotificationUrl('https://providers.paziresh24.com/app/notifications/', { push });
    expect(assign).toHaveBeenCalledWith('https://providers.paziresh24.com/app/notifications/');
    expect(push).not.toHaveBeenCalled();
    Object.defineProperty(window, 'location', { configurable: true, value: original });
  });
});
