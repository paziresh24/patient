import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { fetchAnswerQualityAvailable } from '@/modules/doctorReviews/answerQuality/api';
import { useCenterName } from '@/modules/doctorReviews/hooks';
import { BottomSheet } from './BottomSheet';
import { BuildingIcon, ChevronDownIcon, MessageIcon, StarIcon, VideoIcon } from './icons';
import { CAPTION, CARD, TITLE, TONAL } from './styles';
import type { CenterWait } from '../types';
import { ONLINE_CENTER_ID } from '../utils/reviews';
import { formatMinutes, isLongWait, toFaDigits } from '../utils/format';

export const ANSWER_QUALITY_URL = 'https://ravi-front-ravi.p24cloud.ir/ravi/v2/doctor/answer-quality';

/** Average stars + review count. */
export const StatsCard = ({ rating, count }: { rating?: number | null; count?: number | null }) => (
  <section className={CARD} aria-label="خلاصه امتیاز">
    <div className="grid grid-cols-2 gap-2 text-center">
      <div className="flex flex-col items-center gap-1">
        <span className="inline-flex items-center gap-1 text-xl font-bold leading-[1.4] text-brand">
          <span className="flex-none text-[#f59e0b]">
            <StarIcon size={18} />
          </span>
          {rating != null ? toFaDigits(rating.toFixed(1)) : '—'}
        </span>
        <span className={CAPTION}>میانگین</span>
      </div>
      <div className="flex flex-col items-center gap-1">
        <span className="text-xl font-bold leading-[1.4] text-brand">{count != null ? toFaDigits(count.toLocaleString('en-US')) : '—'}</span>
        <span className={CAPTION}>تعداد</span>
      </div>
    </div>
  </section>
);

/** White card with a single link to the answer-quality analysis.
 * Only for doctors inside the ravi-docside-pasokhgoei flag — the backend `/answer-quality/available`
 * checks the flag; anything but `true` hides the card (owner decision 2026-11-25). */
export const QualityCard = () => {
  const [open, setOpen] = useState(false);
  const available = useQuery(['doctorReviews', 'qualityCardAvailable'], fetchAnswerQualityAvailable, {
    retry: 0,
    refetchOnWindowFocus: false,
    staleTime: 0,
  });
  if (!available.isSuccess || available.data !== true) return null;
  return (
  <section className="flex w-full flex-col gap-4 rounded-xl bg-white p-4 text-[#2b2f33] shadow-sm" aria-labelledby="rv2-quality-title">
    <div className="flex items-center justify-between gap-3">
      <span className="grid h-10 w-10 flex-none place-items-center rounded-lg bg-white text-[#008a8a]" aria-hidden>
        <MessageIcon />
      </span>
      <div className="flex min-w-0 flex-1 flex-col items-start justify-center text-start">
        <h3 className={TITLE} id="rv2-quality-title">
          کیفیت پاسخ‌گویی در ویزیت آنلاین
        </h3>
      </div>
    </div>
    <button type="button" onClick={() => setOpen(true)} className={`flex min-h-[44px] w-full items-center justify-center rounded-xl px-4 text-sm font-bold ${TONAL}`}>
      مشاهده تحلیل
    </button>
    <BottomSheet open={open} onClose={() => setOpen(false)} label="کیفیت پاسخ‌گویی در ویزیت آنلاین" tall>
      <iframe src={ANSWER_QUALITY_URL} title="کیفیت پاسخ‌گویی در ویزیت آنلاین" className="block h-[calc(90vh-3rem)] w-full border-0" />
    </BottomSheet>
  </section>
  );
};

/** Center name from the doctor's profile; falls back to ravi's center lookup. */
const CenterName = ({ id }: { id: string }) => {
  const centers = useUserInfoStore(state => state.info?.provider?.centers) as Array<{ id?: string; name?: string }> | undefined;
  const known = id === ONLINE_CENTER_ID ? 'ویزیت آنلاین' : centers?.find(center => String(center.id) === id)?.name;
  const lookup = useCenterName(known ? undefined : id);
  return <>{known ?? lookup.data ?? `مرکز ${toFaDigits(id)}`}</>;
};

const COLLAPSED_ROWS = 2;

/** Average waiting time per center; first two rows, the rest behind the chevron; > 30 min in the warning colour. */
export const WaitingCard = ({ waits }: { waits: CenterWait[] }) => {
  const [expanded, setExpanded] = useState(false);
  if (!waits.length) return null;
  const rows = expanded ? waits : waits.slice(0, COLLAPSED_ROWS);
  return (
    <section className={CARD} aria-labelledby="rv2-wait-title">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className={TITLE} id="rv2-wait-title">
          میانگین زمان انتظار
        </h3>
      </div>
      <ul className="m-0 flex list-none flex-col p-0" aria-label="مراکز">
        {rows.map(row => (
          <li key={row.centerId} className="flex min-h-[48px] items-center gap-3">
            <span className="grid h-8 w-8 flex-none place-items-center rounded-md bg-[#eff4ff] text-primary" aria-hidden>
              {row.centerId === ONLINE_CENTER_ID ? <VideoIcon /> : <BuildingIcon />}
            </span>
            <span className="min-w-0 flex-1 text-sm font-semibold leading-[1.7]">
              <CenterName id={row.centerId} />
            </span>
            <span className={`text-base font-bold ${isLongWait(row.minutes) ? 'text-[#b45309]' : 'text-brand'}`} data-long={isLongWait(row.minutes)}>
              {formatMinutes(row.minutes)}
            </span>
          </li>
        ))}
      </ul>
      {waits.length > COLLAPSED_ROWS && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-label={expanded ? 'نمایش مراکز کمتر' : 'نمایش مراکز بیشتر'}
          onClick={() => setExpanded(value => !value)}
          className="-my-2 grid h-8 w-10 flex-none place-items-center self-center rounded-full bg-transparent text-[#6c757d]"
        >
          <span className={`transition-transform duration-150 ${expanded ? 'rotate-180' : ''}`}>
            <ChevronDownIcon />
          </span>
        </button>
      )}
    </section>
  );
};
