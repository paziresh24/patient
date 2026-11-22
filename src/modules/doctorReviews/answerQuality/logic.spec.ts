import { displayName, doctorRepliedAfter, filesLabel, groupFileMessages, statusLabel, summarize } from './logic';

const month = (n_books: number, answered_rate: number | null) => ({
  month: '2026-11',
  n_books,
  n_books_with_unanswered: 0,
  n_unanswered: 0,
  total_queries: 0,
  answered_queries: 0,
  answered_rate,
  queries_answered_rate: null,
});

describe('answer-quality logic (ported from ravi-front DoctorAnswerQualityPage)', () => {
  it('status bands', () => {
    expect(statusLabel(96)).toBe('پوشش کامل سوالات');
    expect(statusLabel(90)).toBe('خوب، با کمی جای بهبود');
    expect(statusLabel(60)).toBe('نیاز به توجه در پوشش کامل سوالات');
  });

  it('hides the rate under 5 visits and detects a perfect month', () => {
    expect(summarize({ doctor_slug: 'x', history: [], insight: null, current_month: month(4, 100) }).rate).toBeNull();
    expect(summarize({ doctor_slug: 'x', history: [], insight: null, current_month: month(8, 100) }).perfect).toBe(true);
    const withInsight = summarize({ doctor_slug: 'x', history: [], current_month: month(8, 100), insight: { id: 1 } as any });
    expect(withInsight.perfect).toBe(false);
    expect(withInsight.rate).toBe(100);
  });

  it('groups consecutive file-only patient messages', () => {
    const rows = groupFileMessages([
      { role: 'patient', text: '', at: null, attachment: 'image' },
      { role: 'patient', text: '', at: null, attachment: 'image', highlight: true },
      { role: 'doctor', text: 'سلام', at: null },
    ]);
    expect(rows).toHaveLength(2);
    expect(rows[0].files).toEqual(['image', 'image']);
    expect(rows[0].highlight).toBe(true);
    expect(filesLabel(rows[0].files!)).toBe('۲ تصویر');
    expect(filesLabel(['pdf'])).toBe('یک فایل PDF');
  });

  it('knows whether the doctor answered after the highlighted message', () => {
    expect(doctorRepliedAfter([{ role: 'patient', highlight: true }, { role: 'doctor' }])).toBe(true);
    expect(doctorRepliedAfter([{ role: 'doctor' }, { role: 'patient', highlight: true }])).toBe(false);
  });

  it('display name: full name wins, else the slug; no «دکتر» for experts', () => {
    expect(displayName('دکتر-علی-احمدی-12', { name: 'علی', family: 'احمدی' })).toBe('دکتر علی احمدی');
    expect(displayName('دکتر-علی-احمدی-12')).toBe('دکتر علی احمدی');
    expect(displayName('کارشناس-سارا-نوری')).toBe('سارا نوری');
  });
});
