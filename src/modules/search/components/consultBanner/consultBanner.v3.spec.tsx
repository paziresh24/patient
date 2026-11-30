import { fireEvent, render, screen } from '@testing-library/react';

jest.mock('next/config', () => () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }));

import ConsultBannerV3 from './consultBannerV3';

const doc = (id: string, image = `https://pic.paziresh24.com/api/image/${id}`) => ({
  _id: id,
  type: 'doctor',
  title: `دکتر ${id}`,
  image,
  actions: [{ title: 'ویزیت آنلاین', url: '/x' }],
});

describe('ConsultBannerV3', () => {
  it('rewrites pic.paziresh24.com image URLs to ?p=thumb and loads marquee photos eagerly with sync decoding', () => {
    const result = [
      doc('101'),
      doc('102', 'https://pic.paziresh24.com/api/image/102?p=thumb'),
      doc('103', 'https://pic.paziresh24.com/api/image/103?foo=1'),
      doc('104'),
      doc('105'),
      doc('106', 'https://example.com/doctor-106.jpg'),
    ];

    const { container } = render(
      <ConsultBannerV3 category="اطفال، کودکان و نوزادان" result={result} onBox={jest.fn()} onButton={jest.fn()} />,
    );

    const imgs = [...container.querySelectorAll('img')];
    expect(imgs).toHaveLength(12); // two copies of 6 photos for the seamless marquee loop
    expect(imgs[0].getAttribute('src')).toBe('https://pic.paziresh24.com/api/image/101?p=thumb');
    expect(imgs[1].getAttribute('src')).toBe('https://pic.paziresh24.com/api/image/102?p=thumb');
    expect(imgs[2].getAttribute('src')).toBe('https://pic.paziresh24.com/api/image/103?foo=1&p=thumb');
    expect(imgs[5].getAttribute('src')).toBe('https://example.com/doctor-106.jpg');

    for (const img of imgs) {
      expect(img.getAttribute('loading')).toBe('eager');
      expect(img.getAttribute('decoding')).toBe('sync');
    }
    expect(imgs[0].getAttribute('fetchpriority')).toBe('high');
  });

  it('uses thumbnail URLs and eager/sync loading in the static fallback (< 6 photos) too', () => {
    const result = [doc('201'), doc('202'), doc('203')];
    const { container } = render(
      <ConsultBannerV3 category="پوست و مو" result={result} onBox={jest.fn()} onButton={jest.fn()} />,
    );

    const imgs = [...container.querySelectorAll('img')];
    expect(imgs).toHaveLength(3);
    for (const img of imgs) {
      expect(img.getAttribute('src')).toContain('?p=thumb');
      expect(img.getAttribute('loading')).toBe('eager');
      expect(img.getAttribute('decoding')).toBe('sync');
      expect(img.getAttribute('fetchpriority')).toBe('high');
    }
  });

  it('keeps 140px height and handles card vs CTA clicks cleanly', () => {
    const onBox = jest.fn();
    const onButton = jest.fn(e => e.stopPropagation());
    render(
      <ConsultBannerV3 category="داخلی" result={[doc('301'), doc('302')]} onBox={onBox} onButton={onButton} />,
    );

    const banner = screen.getByTestId('consult-banner');
    expect(banner.className).toContain('h-[140px]');

    fireEvent.click(screen.getByRole('button', { name: /شروع گفت‌وگو/ }));
    expect(onButton).toHaveBeenCalledTimes(1);
    expect(onBox).not.toHaveBeenCalled();

    fireEvent.click(banner);
    expect(onBox).toHaveBeenCalledTimes(1);
  });
});
