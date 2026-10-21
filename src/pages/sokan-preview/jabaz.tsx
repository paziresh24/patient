/**
 * Sokan before/after preview — not a user page.
 *
 * «جاباز» screens that need a queue seat: the profile box (new / already in the queue) and the
 * «نوبت‌های من» card (in the queue / hold missed, moved to the end). Sample data only, seeded into the
 * real store. The released-appointment card is left out on purpose — its 15-minute countdown ticks and
 * would show up as a change on every screenshot; Jest and the flow checks cover it.
 *
 * 404 everywhere except inside the shot pod, which sets SOKAN_PREVIEW=1.
 */
import JabazEntry from '@/modules/jabaz/components/jabazEntry/jabazEntry';
import { SeatCard } from '@/modules/jabaz/components/myTurnsCard/jabazTurnCard';
import { useJabazStore } from '@/modules/jabaz/store/jabazStore';
import type { JabazDoctor, JabazMembership } from '@/modules/jabaz/types';
import JabazConfirmSheet from '@/modules/jabaz/components/confirmSheet/confirmSheet';
import JabazQueueSheet from '@/modules/jabaz/components/queueSheet/queueSheet';
import { useRouter } from 'next/router';
import { useState } from 'react';

const DAY = 864e5;
const releaseAt = () => {
  const at = new Date();
  at.setDate(at.getDate() + 1);
  at.setHours(7, 45, 0, 0);
  return at.toISOString();
};
const doctor = (slug: string): JabazDoctor => ({
  slug,
  name: 'پزشک نمونه',
  expertise: 'متخصص رادیولوژی',
  centerName: 'کلینیک تخصصی تصویربرداری نمونه، شعبهٔ خیابان ولیعصر',
  releaseAt: releaseAt(),
});
const seat = (slug: string, extra: Partial<JabazMembership> = {}): JabazMembership => ({
  doctor: doctor(slug),
  joinedAt: new Date(Date.now() - DAY).toISOString(),
  position: 13,
  trackingCode: '1234567',
  status: 'waiting',
  viaSubscription: false,
  ...extra,
});

const JabazPreview = () => {
  // seed the real store once, before the first render
  useState(() => {
    useJabazStore.setState({
      queueAhead: 12,
      subscription: { startedAt: new Date(Date.now() - 15 * DAY).toISOString(), endsAt: new Date(Date.now() + 15 * DAY).toISOString(), trackingCode: '4830261', pricePaid: 49000 },
      memberships: {
        'preview-member': seat('preview-member'),
        'preview-missed': seat('preview-missed', { status: 'missed' }),
        // a slot held for the patient: tomorrow 09:45, 18 minutes left to confirm
        'preview-offered': seat('preview-offered', {
          status: 'offered',
          position: 1,
          offer: {
            visitAt: (() => {
              const at = new Date(Date.now() + DAY);
              at.setHours(9, 45, 0, 0);
              return at.toISOString();
            })(),
            holdExpiresAt: new Date(Date.now() + 18 * 60_000).toISOString(),
          },
        }),
      },
    });
    return true;
  });
  const memberships = useJabazStore(state => state.memberships);
  // the two sheets behind login, opened over the page: ?sheet=queue (with &slug=preview-member for a member) or ?sheet=confirm
  const { query } = useRouter();

  return (
    <main className="flex flex-col min-h-screen gap-4 p-4 bg-slate-100">
      <section data-preview="entry" className="flex flex-col gap-2">
        <span className="text-xs font-medium text-slate-500">باکس پروفایل</span>
        <JabazEntry doctor={doctor('preview-new')} />
      </section>
      <section data-preview="entry-in-queue" className="flex flex-col gap-2">
        <span className="text-xs font-medium text-slate-500">باکس پروفایل، عضو صف</span>
        <JabazEntry doctor={doctor('preview-member')} />
      </section>
      {memberships['preview-member'] && (
        <section data-preview="card-waiting" className="flex flex-col gap-2">
          <span className="text-xs font-medium text-slate-500">نوبت‌های من، در صف</span>
          <SeatCard seat={memberships['preview-member']} />
        </section>
      )}
      {memberships['preview-offered'] && (
        <section data-preview="card-offered" className="flex flex-col gap-2">
          <span className="text-xs font-medium text-slate-500">نوبت‌های من، نوبت آزاد شد</span>
          <SeatCard seat={memberships['preview-offered']} />
        </section>
      )}
      {memberships['preview-missed'] && (
        <section data-preview="card-missed" className="flex flex-col gap-2">
          <span className="text-xs font-medium text-slate-500">نوبت‌های من، پایان مهلت تأیید</span>
          <SeatCard seat={memberships['preview-missed']} />
        </section>
      )}
      {query.sheet === 'queue' && <JabazQueueSheet isOpen onClose={() => undefined} doctor={doctor(String(query.slug ?? 'preview-new'))} />}
      {query.sheet === 'confirm' && memberships['preview-offered'] && (
        <JabazConfirmSheet
          isOpen
          onClose={() => undefined}
          seat={memberships['preview-offered']}
          countdown="۱۷:۵۲"
          busy={false}
          onConfirm={() => undefined}
          onOtherPerson={() => undefined}
        />
      )}
    </main>
  );
};

export const getServerSideProps = () => (process.env.SOKAN_PREVIEW === '1' ? { props: {} } : { notFound: true });

export default JabazPreview;
