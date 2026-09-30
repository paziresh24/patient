import type { QueryClient } from '@tanstack/react-query';
import Section from '@/common/components/atom/section/section';
import { ServerStateKeysEnum } from '@/common/apis/serverStateKeysEnum';
import { assembleProfile } from '@/modules/profile/functions/assembleProfile';
import { findConsultCenter } from '@/modules/profile/functions/profilePieces';
import { BASE_OPTIONS } from '@/modules/profile/hooks/useProgressiveProfile';
import { findSearchDoctor, seedPiecesFromSearchDoctor } from '@/modules/profile/utils/seedPiecesFromSearch';
import { Aside } from '@/modules/profile/views/aside';

/**
 * The profile's booking card, drawn in the search → profile navigation preview from the data a
 * pause/tap already prefetched (centers, online services, Saman) — the same `assembleProfile` +
 * `Aside` path the profile page uses, so it is the same card at the same size. `Services` runs in
 * `preview` mode: no analytics, no GrowthBook writes, no requests of its own (docs/performance.md
 * §۳.۱۸). Null when any of that data is not in the cache yet: the preview keeps its skeleton then.
 *
 * Loaded lazily with the aside chunks (`preloadProfileAsideCode`), so the search bundle stays as is.
 */
export function buildPreviewBookingSection(qc: QueryClient, slug: string, customize: Record<string, any> | null | undefined): any | null {
  const university = customize?.partnerKey || undefined;
  const key = (piece: string) => ['profilePiece', piece, slug, university ?? null, slug];
  const centers = qc.getQueryData<any[] | null>(key('centers'));
  if (!Array.isArray(centers) || !centers.length) return null;
  if (qc.getQueryData([ServerStateKeysEnum.SamanDoctorAvailabilityStatus, slug]) === undefined) return null;
  const consult = findConsultCenter({ centers } as any);
  const online = consult ? qc.getQueryData<{ services: any[] | null; channels: string[] }>(key('online')) : null;
  if (consult && online === undefined) return null;

  // The doctor's identity (name, expertise) comes from the tapped search card, as for the header.
  const doctor = findSearchDoctor(qc, slug);
  if (!doctor) return null;
  const pieces: any = {
    ...seedPiecesFromSearchDoctor(doctor),
    validatedSlug: slug,
    centers,
    onlineServices: consult ? online?.services ?? null : null,
    onlineChannels: consult ? online?.channels ?? [] : [],
  };
  const props: any = assembleProfile(pieces, {
    university,
    isServer: false,
    options: { ...BASE_OPTIONS, fetchExpertiseKeywordTags: true },
  }).props;
  if (!props.information) return null;
  // Search results carry expertise group names but no ids, so group_expertises comes out empty and
  // the online-visit card would take its "no group" branch (a chat-duration row the real card does
  // not show). Named groups without ids render the common branch; only the two duration-row groups
  // (ids 21/47) then swap one line of text when the profile commits.
  const groups = (pieces.expertise ?? []).flatMap((e: any) => e?.groups ?? []).filter((g: any) => g?.name);
  const expertises =
    props.expertises?.group_expertises?.length || !groups.length
      ? props.expertises
      : { ...props.expertises, group_expertises: groups.map((g: any) => ({ id: null, name: g.name })) };
  const section = Aside({
    ...props,
    expertises,
    information: { ...(props.information ?? {}) },
    seo: { ...(props.seo ?? {}), slug },
    hamdastWidgets: [],
    hamdastWidgetsData: {},
    customize: customize ?? {},
    hamdast: { ga: false },
    bookingPreview: true,
  }).find((s: any) => s.sectionId === 'booking');
  return section?.isShow ? section : null;
}

export const PreviewBooking = ({ section }: { section: any }) => (
  <Section {...section} id={undefined} dataAttributes={{ 'data-section-id': 'booking' }}>
    {section.children(section.function())}
  </Section>
);
