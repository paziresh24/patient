/**
 * Sokan before/after preview — not a user page.
 *
 * «دبّه» screens that need a queue seat: the profile box (new / already in the queue) and the
 * «نوبت‌های من» card (in the queue / hold missed, moved to the end). Sample data only, seeded into the
 * real store; the profile box skips the service check (`preview`: the sample doctors have no queue). The
 * released-appointment card is left out on purpose — its countdown ticks and would show up as a change on
 * every screenshot; Jest and the flow checks cover it. (Its seat stays in the store for `?sheet=confirm`.)
 *
 * 404 everywhere except inside the shot pod, which sets SOKAN_PREVIEW=1.
 */
import DabbehEntry from '@/modules/dabbeh/components/dabbehEntry/dabbehEntry';
import { SeatCard } from '@/modules/dabbeh/components/myTurnsCard/dabbehTurnCard';
import { useDabbehStore } from '@/modules/dabbeh/store/dabbehStore';
import type { DabbehDoctor, DabbehMembership } from '@/modules/dabbeh/types';
import DabbehConfirmSheet from '@/modules/dabbeh/components/confirmSheet/confirmSheet';
import DabbehQueueSheet from '@/modules/dabbeh/components/queueSheet/queueSheet';
import { useRouter } from 'next/router';
import { useState } from 'react';

const DAY = 864e5;
const releaseAt = () => {
  const at = new Date();
  at.setDate(at.getDate() + 1);
  at.setHours(7, 45, 0, 0);
  return at.toISOString();
};
const doctor = (slug: string): DabbehDoctor => ({
  slug,
  name: 'پزشک نمونه',
  expertise: 'متخصص رادیولوژی',
  centerName: 'کلینیک تخصصی تصویربرداری نمونه، شعبهٔ خیابان ولیعصر',
  releaseAt: releaseAt(),
});
const seat = (slug: string, extra: Partial<DabbehMembership> = {}): DabbehMembership => ({
  doctor: doctor(slug),
  joinedAt: new Date(Date.now() - DAY).toISOString(),
  position: 13,
  trackingCode: '1234567',
  status: 'waiting',
  viaSubscription: false,
  ...extra,
});

const DabbehPreview = () => {
  // seed the real store once, before the first render
  useState(() => {
    useDabbehStore.setState({
      queueAhead: 12,
      subscription: { startedAt: new Date(Date.now() - 15 * DAY).toISOString(), endsAt: new Date(Date.now() + 15 * DAY).toISOString(), trackingCode: '4830261', pricePaid: 49000 },
      memberships: {
        'preview-member': seat('preview-member'),
        'preview-missed': seat('preview-missed', { status: 'missed' }),
        // a slot held for the patient: tomorrow 09:45 Tehran time (+03:30, as the screens show it), 18 minutes left
        'preview-offered': seat('preview-offered', {
          status: 'offered',
          position: 1,
          // «نوبت به نام», locked when joining (the confirm sheet only shows it)
          patient: { id: 'preview-patient', name: 'بیمار نمونه' },
          offer: {
            visitAt: (() => {
              const at = new Date(Date.now() + DAY);
              return new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate(), 6, 15)).toISOString();
            })(),
            holdExpiresAt: new Date(Date.now() + 18 * 60_000).toISOString(),
          },
        }),
      },
    });
    return true;
  });
  const memberships = useDabbehStore(state => state.memberships);
  // the two sheets behind login, opened over the page: ?sheet=queue (with &slug=preview-member for a member) or ?sheet=confirm
  const { query } = useRouter();

  return (
    <main className="flex flex-col min-h-screen gap-4 p-4 bg-slate-100">
      <section data-preview="entry" className="flex flex-col gap-2">
        <span className="text-xs font-medium text-slate-500">باکس پروفایل</span>
        <DabbehEntry doctor={doctor('preview-new')} preview />
      </section>
      <section data-preview="entry-in-queue" className="flex flex-col gap-2">
        <span className="text-xs font-medium text-slate-500">باکس پروفایل، در صف</span>
        <DabbehEntry doctor={doctor('preview-member')} preview />
      </section>
      {memberships['preview-member'] && (
        <section data-preview="card-waiting" className="flex flex-col gap-2">
          <span className="text-xs font-medium text-slate-500">نوبت‌های من، در صف</span>
          <SeatCard seat={memberships['preview-member']} />
        </section>
      )}
      {memberships['preview-missed'] && (
        <section data-preview="card-missed" className="flex flex-col gap-2">
          <span className="text-xs font-medium text-slate-500">نوبت‌های من، پایان مهلت تأیید</span>
          <SeatCard seat={memberships['preview-missed']} />
        </section>
      )}
      {query.sheet === 'queue' && <DabbehQueueSheet isOpen onClose={() => undefined} doctor={doctor(String(query.slug ?? 'preview-new'))} />}
      {query.sheet === 'confirm' && memberships['preview-offered'] && (
        <DabbehConfirmSheet
          isOpen
          onClose={() => undefined}
          seat={memberships['preview-offered']}
          countdown="۱۷ دقیقه و ۵۲ ثانیه"
          busy={false}
          onConfirm={() => undefined}
          onOtherPerson={() => undefined}
        />
      )}
    </main>
  );
};

export const getServerSideProps = () => (process.env.SOKAN_PREVIEW === '1' ? { props: {} } : { notFound: true });

export default DabbehPreview;
