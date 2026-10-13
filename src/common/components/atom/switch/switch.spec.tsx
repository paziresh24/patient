/**
 * اتم Switch — در حالت controlled نمایشِ ظاهر باید همیشه از پروپ checked بیاید.
 * باگ گزارش مالک ۲۰۲۶-۱۰-۱۳ (گارد ویزیت آنلاین، خانهٔ دکتر): کلیک روی تاگل
 * state داخلیِ label را فوری فلیپ می‌کرد و تنها نقطهٔ همگام‌سازی useEffect([checked])
 * بود که فقط با «تغییر مقدار» پروپ اجرا می‌شود. در فعال‌سازیِ بلاک‌شده (allowed:false)
 * isActive والد قبل و بعد false می‌ماند → پروپ عوض نمی‌شود → سوییچ روشنِ دروغین
 * می‌ماند، در حالی که اینپوتِ مخفیِ React-controlled همیشه false است.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';

import { Switch } from './switch';

beforeAll(() => {
  // Switch → haptics → isPWA زنجیرهٔ matchMedia را بدون گارد صدا می‌زند
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: jest.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: jest.fn(),
      removeListener: jest.fn(),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      dispatchEvent: jest.fn(),
    })),
  });
});

const getSwitchParts = (label: string) => {
  const input = screen.getByRole('checkbox', { name: label }) as HTMLInputElement;
  // ساختار DOM: <div><input class="sr-only"/><label><div thumb/></label></div>
  const track = input.nextElementSibling as HTMLLabelElement;
  return { input, track, thumb: track.firstElementChild as HTMLDivElement };
};

/** ظاهرِ روشن = رنگ ترک (!bg-primary) یا جابه‌جایی دسته (translate-x-4) */
const isVisuallyOn = (parts: { track: HTMLElement; thumb: HTMLElement }) =>
  parts.track.className.includes('!bg-primary') || parts.thumb.className.includes('translate-x-4');

describe('Switch — نمایش در حالت controlled', () => {
  it('والد checked را false نگه می‌دارد → بعد از کلیک هم ظاهر خاموش می‌ماند', () => {
    const onChange = jest.fn();
    render(<Switch checked={false} onChange={onChange} aria-label="سوییچ تستی" />);

    const parts = getSwitchParts('سوییچ تستی');
    expect(isVisuallyOn(parts)).toBe(false);

    fireEvent.click(parts.track); // کاربر روی خودِ تاگل کلیک می‌کند، نه اینپوت مخفی

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(isVisuallyOn(parts)).toBe(false);
  });

  it('والد checked={true} می‌دهد → ظاهر روشن است', () => {
    render(<Switch checked onChange={() => {}} aria-label="سوییچ تستی" />);
    expect(isVisuallyOn(getSwitchParts('سوییچ تستی'))).toBe(true);
  });

  it('uncontrolled (defaultChecked): ظاهر اولیه از defaultChecked و کلیک جابه‌جایش می‌کند — مثل قبل', () => {
    render(<Switch defaultChecked onChange={() => {}} aria-label="سوییچ تستی" />);

    const parts = getSwitchParts('سوییچ تستی');
    // افکت mount نباید defaultChecked را پاک کند (نقد ریویو ۲۰۲۶-۱۰-۱۳)
    expect(isVisuallyOn(parts)).toBe(true);

    fireEvent.click(parts.track);
    expect(isVisuallyOn(parts)).toBe(false);
  });
});
