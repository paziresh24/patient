import { getImageUrl } from '@/common/utils/getImageUrl';
import { isPicUserImageUrl } from '@/common/utils/picUserImageUrl';
import { isDefaultDoctorProfileImage } from '@/modules/profile/utils/doctorProfileImageUrl';
import getConfig from 'next/config';
import { useEffect, useState } from 'react';
import { onlineFirstTurn } from '../productCard/firstTurn';

const ONLINE_VISIT_ACTION = 'ویزیت آنلاین';
const PHOTOS = 12;
const MARQUEE_MIN = 6;

const faNum = (n: number) => n.toLocaleString('fa-IR');

const toThumbImageUrl = (src: string, cdn?: string) => {
  const url = getImageUrl(src, cdn);
  if (!isPicUserImageUrl(url) || /[?&]p=thumb(?:&|$)/.test(url)) return url;
  return `${url}${url.includes('?') ? '&' : '?'}p=thumb`;
};

const readyCount = (result: unknown, nowMs: number): number =>
  Array.isArray(result)
    ? new Set(
        result
          .filter(
            (d: any) =>
              d?.type === 'doctor' &&
              Array.isArray(d?.actions) &&
              d.actions.some((a: any) => a?.title === ONLINE_VISIT_ACTION) &&
              onlineFirstTurn(d?.consult_freeturn, nowMs) === 'now',
          )
          .map((d: any) => String(d?._id ?? d?.url ?? '')),
      ).size
    : 0;

const collectPhotos = (result: unknown): { id: string; src: string }[] => {
  const photos: { id: string; src: string }[] = [];
  if (!Array.isArray(result)) return photos;
  const seen = new Set<string>();
  for (const item of result) {
    if (item?.type !== 'doctor') continue;
    const online = Array.isArray(item?.actions) && item.actions.some((a: any) => a?.title === ONLINE_VISIT_ACTION);
    if (!online) continue;
    const id = String(item?._id ?? item?.url ?? '');
    if (seen.has(id)) continue;
    seen.add(id);
    const image = typeof item?.image === 'string' ? item.image.trim() : '';
    if (photos.length < PHOTOS && image && !isDefaultDoctorProfileImage(image)) photos.push({ id, src: image });
  }
  return photos;
};

const Chevron = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M15 5l-7 7 7 7" />
  </svg>
);

const ChipIcon = ({ d }: { d: React.ReactNode }) => (
  <svg
    width="13"
    height="13"
    viewBox="0 0 24 24"
    fill="none"
    stroke="#94a3b8"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="shrink-0"
    aria-hidden="true"
  >
    {d}
  </svg>
);

export type ConsultBannerV3Props = {
  barRef?: React.Ref<HTMLDivElement>;
  testId?: string;
  category?: string;
  result: unknown;
  onBox: () => void;
  onButton: (e: React.MouseEvent) => void;
};

export const ConsultBannerV3 = ({ barRef, testId = 'consult-banner', category, result, onBox, onButton }: ConsultBannerV3Props) => {
  const photos = collectPhotos(result);
  const [ready, setReady] = useState(0);
  useEffect(() => {
    setReady(readyCount(result, Date.now()));
  }, [result]);
  const cdn = getConfig()?.publicRuntimeConfig?.CDN_BASE_URL;
  const title = category ? `ویزیت آنلاین ${category}` : 'همین الان با پزشک متخصص گفت‌وگو کنید';

  return (
    <div
      ref={barRef}
      data-testid={testId}
      onClick={onBox}
      className="relative mb-3 h-[140px] cursor-pointer overflow-hidden rounded-2xl border border-[#dbe4ff] bg-gradient-to-br from-[#eef3ff] via-[#f7f9ff] to-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_4px_14px_-6px_rgba(56,97,251,0.18)] md:hidden"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[15px] font-extrabold text-slate-800">{title}</span>
        {ready > 0 && (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50 px-2.5 py-0.5 text-[11.5px] font-bold text-emerald-700">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
            </span>
            {faNum(ready)} پزشک آماده
          </span>
        )}
      </div>

      <div className="mt-1.5 flex h-5 items-center gap-2 whitespace-nowrap text-xs text-slate-500">
        <span className="inline-flex items-center gap-1">
          <ChipIcon d={<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />} />
          گفت‌وگوی متنی
        </span>
        <span className="h-[3px] w-[3px] rounded-full bg-slate-300" aria-hidden="true" />
        <span className="inline-flex items-center gap-1">
          <ChipIcon d={<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" />} />
          تماس تلفنی
        </span>
      </div>

      <div className="mt-3 flex items-center justify-between gap-3">
        {photos.length >= MARQUEE_MIN ? (
          <div className="consult-v3-mq min-w-0 flex-1 overflow-hidden" dir="ltr" aria-hidden="true">
            <div className="consult-v3-mq-track flex w-max" style={{ animationDuration: `${photos.length * 2.4}s` }}>
              {[0, 1].map(k => (
                <div key={k} className="flex shrink-0">
                  {photos.map(p => (
                    <span key={p.id} className="relative -ms-3 h-[42px] w-[42px] shrink-0">
                      <img
                        src={toThumbImageUrl(p.src, cdn)}
                        alt=""
                        width={42}
                        height={42}
                        loading="eager"
                        decoding="sync"
                        fetchPriority={k === 0 ? 'high' : undefined}
                        className="h-[42px] w-[42px] rounded-full bg-slate-200 object-cover shadow-[0_0_0_2.5px_#ffffff]"
                      />
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex items-center" aria-hidden="true">
            {photos.slice(0, 3).map((p, i) => (
              <span key={p.id} className={`relative h-[34px] w-[34px] shrink-0${i ? ' -ms-2.5' : ''}`} style={{ zIndex: 5 - i }}>
                <img
                  src={toThumbImageUrl(p.src, cdn)}
                  alt=""
                  width={34}
                  height={34}
                  loading="eager"
                  decoding="sync"
                  fetchPriority="high"
                  className="h-[34px] w-[34px] rounded-full bg-slate-200 object-cover ring-2 ring-white"
                />
                <span className="absolute bottom-0 end-0 h-[9px] w-[9px] rounded-full bg-emerald-500 ring-2 ring-white" />
              </span>
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={onButton}
          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-primary pe-3.5 ps-[18px] text-sm font-bold text-white shadow-[0_6px_16px_-4px_rgba(56,97,251,0.55)] transition active:scale-[0.97]"
        >
          شروع گفت‌وگو
          <Chevron />
        </button>
      </div>

      <style>{`
        .consult-v3-mq {
          -webkit-mask-image: linear-gradient(90deg, transparent, #000 16%, #000 84%, transparent);
          mask-image: linear-gradient(90deg, transparent, #000 16%, #000 84%, transparent);
        }
        .consult-v3-mq-track {
          animation: consult-v3-mq linear infinite;
          will-change: transform;
        }
        .consult-v3-mq-track:hover,
        .consult-v3-mq:active .consult-v3-mq-track {
          animation-play-state: paused;
        }
        @keyframes consult-v3-mq {
          from { transform: translate3d(-50%, 0, 0); }
          to { transform: translate3d(0, 0, 0); }
        }
        @media (prefers-reduced-motion: reduce) {
          .consult-v3-mq-track { animation: none; }
        }
      `}</style>
    </div>
  );
};

export default ConsultBannerV3;
