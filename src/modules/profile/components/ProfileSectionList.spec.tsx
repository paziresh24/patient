import { render, screen } from '@testing-library/react';
import { ProfileSectionList } from './ProfileSectionList';

const sections = [
  { sectionId: 'booking', id: 'book-me', isShow: true, children: () => <div>نوبت</div> },
  {
    sectionId: 'about',
    isShow: false,
    isShowFallback: true,
    children: () => <div>بیو</div>,
    fallback: () => <div>افزودن</div>,
  },
  { sectionId: 'reviews', id: 'reviews', isShow: false, children: () => <div>نظرات</div> },
  {
    sectionId: 'recommend',
    isShow: true,
    dataAttributes: { 'data-nosnippet': 'true' },
    children: () => <div>پیشنهاد</div>,
  },
];

describe('ProfileSectionList', () => {
  it('legacy (no states): aside shows only isShow sections, keeps ids, adds data-section-id', () => {
    const { container } = render(<ProfileSectionList sections={sections} allowFallback={false} />);
    expect(screen.getByText('نوبت')).toBeInTheDocument();
    expect(screen.queryByText('افزودن')).toBeNull();
    expect(screen.queryByText('نظرات')).toBeNull();
    const book = container.querySelector('#book-me');
    expect(book?.getAttribute('data-section-id')).toBe('booking');
    const rec = container.querySelector('[data-section-id="recommend"]');
    expect(rec?.getAttribute('data-nosnippet')).toBe('true');
    expect(container.querySelectorAll('[aria-busy="true"]').length).toBe(0);
  });

  it('decided noWrapper section carries data-section-id', () => {
    const { container } = render(
      <ProfileSectionList
        sections={[{ sectionId: 'insurance', noWrapper: true, isShow: true, children: () => <p>بیمه</p> }]}
        allowFallback
      />,
    );
    const el = container.querySelector('[data-section-id="insurance"]');
    expect(el?.className).toBe('contents');
    expect(el?.textContent).toBe('بیمه');
  });

  it('legacy main: renders fallback for isShowFallback', () => {
    render(<ProfileSectionList sections={sections} allowFallback />);
    expect(screen.getByText('افزودن')).toBeInTheDocument();
  });

  it('progressive: pending sections render a skeleton (even when isShow is false); decided ones render content', () => {
    const { container } = render(
      <ProfileSectionList sections={sections} allowFallback states={['decided', 'pending', 'pending', 'pending']} />,
    );
    expect(screen.getByText('نوبت')).toBeInTheDocument();
    expect(screen.queryByText('افزودن')).toBeNull();
    expect(screen.queryByText('پیشنهاد')).toBeNull();
    const busy = container.querySelectorAll('[data-section-id] [aria-busy="true"]');
    expect(busy.length).toBe(3);
    expect(container.querySelector('[data-section-id="reviews"] [aria-busy="true"]')).not.toBeNull();
  });

  it('progressive: a new pendingKey mounts fresh skeleton nodes (moved nodes would count as layout shift)', () => {
    const states: any = ['decided', 'pending', 'pending', 'pending'];
    const { container, rerender } = render(
      <ProfileSectionList sections={sections} allowFallback states={states} pendingKey={1} />,
    );
    const before = container.querySelector('[data-section-id="reviews"]');
    rerender(<ProfileSectionList sections={sections} allowFallback states={states} pendingKey={1} />);
    expect(container.querySelector('[data-section-id="reviews"]')).toBe(before);
    rerender(<ProfileSectionList sections={sections} allowFallback states={states} pendingKey={2} />);
    expect(container.querySelector('[data-section-id="reviews"]')).not.toBe(before);
    expect(screen.getByText('نوبت')).toBeInTheDocument();
  });
});
