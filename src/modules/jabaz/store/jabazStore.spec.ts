jest.mock('@/modules/login/store/userInfo', () => ({ useUserInfoStore: jest.fn() }));

import { JABAZ_QUEUE_AHEAD, JABAZ_SUBSCRIPTION_DAYS } from '../constants';
import { isJabazRolloutSlug, JABAZ_ROLLOUT_SLUGS } from '../rollout';
import { buildJabazFullSaman } from '../functions/buildJabazFullSaman';
import { isSubscriptionActive, useJabazStore } from './jabazStore';

const doctor = { slug: JABAZ_ROLLOUT_SLUGS[0], name: 'محمد محمدی', releaseAt: null };
const store = () => useJabazStore.getState();

describe('jabaz store', () => {
  beforeEach(() => store().reset());

  it('buys a one-month subscription and seats the patient at the end of the line', () => {
    store().setDraft(doctor);
    const seat = store().purchase();
    expect(seat?.position).toBe(JABAZ_QUEUE_AHEAD + 1);
    expect(seat?.status).toBe('waiting');
    expect(seat?.viaSubscription).toBe(false);
    const days = (new Date(store().subscription!.endsAt).getTime() - Date.now()) / 86_400_000;
    expect(Math.round(days)).toBe(JABAZ_SUBSCRIPTION_DAYS);
    expect(isSubscriptionActive(store().subscription)).toBe(true);
  });

  it('joins another queue for free only with an active subscription', () => {
    expect(store().joinWithSubscription(doctor)).toBeNull();
    store().setDraft(doctor);
    store().purchase();
    const other = { ...doctor, slug: 'other-doctor' };
    expect(store().joinWithSubscription(other)?.viaSubscription).toBe(true);
  });

  it('a passed or missed hold sends the patient to the end of the line', () => {
    store().setDraft(doctor);
    store().purchase();
    store().setState(doctor.slug, 'offered');
    expect(store().memberships[doctor.slug].position).toBe(1);
    expect(store().memberships[doctor.slug].offer).toBeDefined();
    store().passOffer(doctor.slug);
    expect(store().memberships[doctor.slug]).toMatchObject({ status: 'missed', position: JABAZ_QUEUE_AHEAD + 1 });
  });

  it('an ended subscription keeps the seat but is no longer active; renewing reactivates it', () => {
    store().setDraft(doctor);
    store().purchase();
    store().setState(doctor.slug, 'expired');
    expect(isSubscriptionActive(store().subscription)).toBe(false);
    store().setDraft(doctor);
    store().purchase();
    expect(isSubscriptionActive(store().subscription)).toBe(true);
    expect(store().memberships[doctor.slug].status).toBe('waiting');
  });

  it('an empty queue puts the patient first', () => {
    store().setQueueAhead(0);
    store().setDraft(doctor);
    expect(store().purchase()?.position).toBe(1);
  });

  it('never keeps the subscription on the device: only seats are saved, Plus decides on every page', () => {
    store().setDraft(doctor);
    store().purchase();
    const saved = JSON.parse(window.localStorage.getItem('jabaz-state') ?? '{}');
    expect(saved.state.memberships[doctor.slug]).toBeDefined();
    expect(saved.state).not.toHaveProperty('subscription');
    expect(saved.state).not.toHaveProperty('plusAnswer');
  });

  it('drops a subscription an older version saved', async () => {
    window.localStorage.setItem(
      'jabaz-state',
      JSON.stringify({ version: 1, state: { memberships: {}, subscription: { startedAt: '', endsAt: '2099-01-01T00:00:00Z', trackingCode: '1', pricePaid: 1 } } }),
    );
    await useJabazStore.persist.rehydrate();
    expect(store().subscription).toBeNull();
  });

  it('records what Plus answered: active, or none (keeping dates seen on this page)', () => {
    store().setDraft(doctor);
    store().purchase();
    store().setSubscription(store().subscription!);
    expect(store().plusAnswer).toBe('active');
    store().endSubscription();
    expect(store().plusAnswer).toBe('none');
    expect(isSubscriptionActive(store().subscription)).toBe(false);
    expect(store().subscription?.endsAt).toBeDefined();
  });

  it('leaving removes the seat', () => {
    store().setDraft(doctor);
    store().purchase();
    store().leave(doctor.slug);
    expect(store().memberships[doctor.slug]).toBeUndefined();
  });
});

describe('jabaz rollout', () => {
  it('is on for the rollout profile only, encoded or not', () => {
    expect(isJabazRolloutSlug('دکتر-محمد-محمدی-125')).toBe(true);
    expect(isJabazRolloutSlug(encodeURIComponent('دکتر-محمد-محمدی-125'))).toBe(true);
    expect(isJabazRolloutSlug('دکتر-محمد-محمدی-12')).toBe(false);
    expect(isJabazRolloutSlug('دکتر-عبدالمجید-طاهری-0')).toBe(false);
    expect(isJabazRolloutSlug(undefined)).toBe(false);
  });

  it('builds a full-capacity answer that opens tomorrow at the doctor’s own clock', () => {
    const saman = buildJabazFullSaman([{ id: '1' }, { id: '5532' }], '2026-10-10T07:45:00');
    expect(saman.in_person_availability.booking_available).toBe(false);
    const at = new Date(saman.in_person_availability.nearest_available_time!);
    expect([at.getHours(), at.getMinutes()]).toEqual([7, 45]);
    expect(at.getTime()).toBeGreaterThan(Date.now());
  });
});
