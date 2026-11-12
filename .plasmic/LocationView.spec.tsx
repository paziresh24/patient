import React from 'react';
import { act, render, screen } from '@testing-library/react';
import LocationView from './LocationView';

// لیستِ شهر (`#cities-list`) بعد از عوض‌شدنِ محتوا (انتخابِ استان، «برگشت») همان‌جا که لیستِ قبلی اسکرول شده بود می‌ماند و
// لیستِ تازه از ردیف‌های آخرش باز می‌شد. این تست قفل می‌کند که با عوض‌شدنِ لیست، خودِ لیست و جعبه‌های دورش تا دیالوگِ خودش
// به بالا برمی‌گردند و هیچ چیزِ بیرون از آن دیالوگ (صفحه) دست نمی‌خورد.

jest.mock('./plasmic/paziresh_24_search/PlasmicLocationView', () => {
  const React = require('react');
  return {
    __esModule: true,
    PlasmicLocationView: ({ root, rows }: { root: { ref: React.Ref<HTMLDivElement> }; rows: string[] }) => (
      <div ref={root.ref} data-testid="root">
        <div id="cities-list" data-testid="list">
          {rows.map(row => (
            <span key={row}>{row}</span>
          ))}
        </div>
      </div>
    ),
  };
});

const View = LocationView as unknown as React.ComponentType<{ rows: string[] }>;
const PROVINCES = ['آذربایجان شرقی', 'اصفهان', 'تهران', 'یزد'];
const CITIES = ['اردکان', 'بافق', 'میبد', 'یزد'];

const flush = () => act(async () => void (await Promise.resolve()));

const mount = (wrap: (view: React.ReactElement) => React.ReactElement) => {
  const view = (rows: string[]) => wrap(<View rows={rows} />);
  const { rerender } = render(view(PROVINCES));
  return (rows: string[]) => rerender(view(rows));
};

describe('LocationView — لیست شهر بعد از عوض‌شدن از بالا باز می‌شود', () => {
  it('خودِ لیست و جعبهٔ اسکرول‌شوندهٔ دورش تا دیالوگ به بالا برمی‌گردند؛ بیرونِ دیالوگ دست نمی‌خورد', async () => {
    const show = mount(view => (
      <div data-testid="page">
        <div role="dialog" data-testid="dialog">
          <div data-testid="box">{view}</div>
        </div>
      </div>
    ));
    screen.getByTestId('list').scrollTop = 700;
    screen.getByTestId('box').scrollTop = 900;
    screen.getByTestId('dialog').scrollTop = 40;
    screen.getByTestId('page').scrollTop = 1200;

    show(CITIES);
    await flush();

    expect(screen.getByTestId('list').scrollTop).toBe(0);
    expect(screen.getByTestId('box').scrollTop).toBe(0);
    expect(screen.getByTestId('dialog').scrollTop).toBe(0);
    expect(screen.getByTestId('page').scrollTop).toBe(1200);
  });

  it('بیرون از دیالوگ فقط خودِ لیست برمی‌گردد', async () => {
    const show = mount(view => <div data-testid="page">{view}</div>);
    screen.getByTestId('list').scrollTop = 700;
    screen.getByTestId('page').scrollTop = 1200;

    show(CITIES);
    await flush();

    expect(screen.getByTestId('list').scrollTop).toBe(0);
    expect(screen.getByTestId('page').scrollTop).toBe(1200);
  });

  it('وقتی لیست عوض نشده (رندرِ دوباره با همان ردیف‌ها) اسکرولِ کاربر سرِ جایش می‌ماند', async () => {
    const show = mount(view => <div role="dialog">{view}</div>);
    screen.getByTestId('list').scrollTop = 700;

    show([...PROVINCES]);
    await flush();

    expect(screen.getByTestId('list').scrollTop).toBe(700);
  });

  it('ref بیرونی هنوز به ریشهٔ همین جزء می‌رسد', () => {
    const ref = React.createRef<HTMLDivElement>();
    const Forwarded = LocationView as unknown as React.ComponentType<{ rows: string[]; ref: React.Ref<HTMLDivElement> }>;
    render(<Forwarded rows={PROVINCES} ref={ref} />);
    expect(ref.current).toBe(screen.getByTestId('root'));
  });
});
