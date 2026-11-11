import Modal from '@/common/components/atom/modal';
import Text from '@/common/components/atom/text';
import { ChevronIcon } from '@/common/components/icons/chevron';
import useModal from '@/common/hooks/useModal';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect } from 'react';
import { SHEET_CLOSE_MS } from './landingTiles';
import { LandingCtx, track } from './landingTrack';
import { LANDING_REF } from './landingVariant';

const toFa = (s: string | number) => String(s).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d]);

type Category = { title?: string; url?: string; count?: number };
type Doctor = {
  id?: string;
  title?: string;
  display_expertise?: string;
  url?: string;
  image?: string;
  expertises?: { expertise_groups?: { name?: string }[] }[];
};

/**
 * Which specialty groups the doctors of one symptom search belong to, largest first, each with its share of those
 * doctors: measured live from the doctors the search itself shows first for that symptom (each doctor's own first group),
 * never a guess (Mohammad 2026-11-11: «میتونیم اندازش بگیریم و بزاریم»). Not `categories[].count`: that is a whole
 * group's size (neurology 1445 for «سردرد» and for «کمردرد» alike), not the symptom's.
 * A group links to its own page when the search names one with the same title, else to the symptom's result list.
 */
export const triageShares = (doctors: Doctor[] | undefined, categories: Category[] | undefined, fallback: string, top = 3) => {
  const shown = (doctors ?? []).filter(d => String(d.url ?? '').startsWith('/dr/'));
  const counts = new Map<string, number>();
  shown.forEach(d => {
    const group = d.expertises?.[0]?.expertise_groups?.[0]?.name?.trim();
    if (group) counts.set(group, (counts.get(group) ?? 0) + 1);
  });
  const total = shown.length;
  if (!total) return { total: 0, shares: [] };
  const urlOf = (title: string) => (categories ?? []).find(c => c.title?.trim() === title && c.url)?.url;
  const shares = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, top)
    .map(([title, count]) => ({ title, count, url: urlOf(title) ?? fallback, percent: Math.round((count * 100) / total) }));
  return { total, shares };
};

/**
 * Our preview link only (review 2026-11-11): a tap on a symptom opens this sheet instead of a bare result list — which
 * kinds of specialists take this problem here and in what share, the first three doctors of that same search, and the
 * whole list one tap away. The symptom chip keeps its href for crawlers and a long-press.
 */
export const TriageSheet = ({
  symptom,
  href,
  route,
  cityName,
  ctx,
  online = false,
  onClosed,
}: {
  symptom: string;
  href: string;
  route: string;
  cityName: string;
  ctx: LandingCtx;
  /** the online landing: the same search with turn_type=consult */
  online?: boolean;
  onClosed: () => void;
}) => {
  const { handleOpen, handleClose, modalProps } = useModal({ onClose: onClosed });
  useEffect(() => {
    handleOpen();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const { data, isLoading } = useQuery(
    ['dr56-triage', route, symptom, online],
    () =>
      // loaded on the first opening only (the API client is not needed for a page that never opens the sheet)
      import('@/common/apis/services/search/search').then(({ search }) =>
        search({ route, query: { text: symptom, ...(online ? { turn_type: 'consult' } : {}), ref: LANDING_REF } }),
      ),
    {
      staleTime: 10 * 60 * 1000,
      refetchOnWindowFocus: false,
    },
  );
  const { total, shares } = triageShares(data?.search?.result, data?.categories, href);
  const doctors = ((data?.search?.result ?? []) as Doctor[]).filter(d => d.url?.startsWith('/dr/')).slice(0, 3);
  const close = () => {
    handleClose();
    onClosed();
  };
  const router = useRouter();
  // close first, then go (the same order as the «مشاهده همه» sheets: on iOS a sheet closing after the page changed scrolls
  // the new page; review 2026-10-29)
  const go =
    (itemType: string, itemId: string, target: string, shallow = true) =>
    (event: { preventDefault: () => void }) => {
      track('landing_item_click', { ...ctx, block_id: 'symptom_triage', item_type: itemType, item_id: itemId, target_url: target });
      event.preventDefault();
      close();
      window.setTimeout(() => router.push(target, undefined, { shallow, scroll: true }), SHEET_CLOSE_MS);
    };
  return (
    <Modal title={`«${symptom}»${cityName ? ` در ${cityName}` : ''}`} {...modalProps} onClose={close} name="dr56-triage">
      <div className="flex flex-col space-y-4" data-testid="landing-triage">
        {isLoading ? (
          <div className="space-y-2" aria-hidden>
            {[0, 1, 2].map(i => (
              <div key={i} className="h-10 rounded-lg bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : (
          <>
            {shares.length > 0 && (
              <div className="space-y-2">
                <Text fontSize="sm" fontWeight="bold">
                  پزشکانِ این مشکل بیشتر از این تخصص‌ها هستند
                </Text>
                {shares.map(share => {
                  const target =
                    share.url === href ? href : `${share.url}${share.url.includes('?') ? '&' : '?'}ref=${LANDING_REF}&lb=symptom_triage`;
                  return (
                    <Link
                      key={share.title}
                      href={target}
                      shallow
                      scroll
                      onClick={go('group', share.title, target)}
                      className="block p-2.5 border rounded-lg border-slate-200 active:bg-slate-50"
                      data-testid="landing-triage-group"
                    >
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-medium text-slate-800">{share.title}</span>
                        <span className="font-bold text-primary">{toFa(share.percent)}٪</span>
                      </div>
                      <div className="h-1.5 mt-1.5 overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(4, share.percent)}%` }} />
                      </div>
                    </Link>
                  );
                })}
                <Text fontSize="xs" className="block text-slate-500">
                  {`از ${toFa(total)} پزشکِ اولی که جستجوی «${symptom}»${cityName ? ` در ${cityName}` : ''} در پذیرش۲۴ نشان می‌دهد.`}
                </Text>
              </div>
            )}
            {doctors.length > 0 && (
              <div className="space-y-2">
                <Text fontSize="sm" fontWeight="bold">
                  پزشکانِ پیشنهادی
                </Text>
                {doctors.map(doctor => (
                  <Link
                    key={String(doctor.id ?? doctor.url)}
                    href={String(doctor.url)}
                    onClick={go('doctor', String(doctor.id ?? ''), String(doctor.url), false)}
                    className="flex items-center gap-3 py-1.5"
                  >
                    {doctor.image ? (
                      <img
                        src={doctor.image}
                        alt=""
                        width={40}
                        height={40}
                        loading="lazy"
                        className="object-cover w-10 h-10 rounded-full shrink-0"
                      />
                    ) : (
                      <span className="w-10 h-10 rounded-full shrink-0 bg-slate-100" />
                    )}
                    <span className="flex flex-col flex-1 min-w-0">
                      <span className="text-sm font-medium truncate text-slate-800">{doctor.title}</span>
                      <span className="text-xs truncate text-slate-500">{doctor.display_expertise}</span>
                    </span>
                    <ChevronIcon dir="left" className="shrink-0 text-slate-400" />
                  </Link>
                ))}
              </div>
            )}
            <Link
              href={href}
              shallow
              scroll
              onClick={go('all', symptom, href)}
              className="flex items-center justify-center w-full py-2.5 text-sm font-bold text-white rounded-lg bg-primary"
              data-testid="landing-triage-all"
            >
              {`همه‌ی پزشکانِ «${symptom}»`}
            </Link>
          </>
        )}
      </div>
    </Modal>
  );
};
