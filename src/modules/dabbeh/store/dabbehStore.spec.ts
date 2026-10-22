jest.mock('@/modules/login/store/userInfo', () => ({ useUserInfoStore: jest.fn() }));

import { DABBEH_QUEUE_AHEAD, DABBEH_SUBSCRIPTION_DAYS } from '../constants';
import { isDabbehRolloutSlug, DABBEH_ROLLOUT_SLUGS } from '../rollout';
import { buildDabbehFullSaman } from '../functions/buildDabbehFullSaman';
import { isSubscriptionActive, useDabbehStore } from './dabbehStore';

const doctor = { slug: DABBEH_ROLLOUT_SLUGS[0], name: 'محمد محمدی', releaseAt: null };
const store = () => useDabbehStore.getState();

describe('dabbeh store', () => {
  beforeEach(() => store().reset());

  it('buys a one-month subscription and seats the patient at the end of the line', () => {
    store().setDraft(doctor);
    const seat = store().purchase();
    expect(seat?.position).toBe(DABBEH_QUEUE_AHEAD + 1);
    expect(seat?.status).toBe('waiting');
    expect(seat?.viaSubscription).toBe(false);
    const days = (new Date(store().subscription!.endsAt!).getTime() - Date.now()) / 86_400_000;
    expect(Math.round(days)).toBe(DABBEH_SUBSCRIPTION_DAYS);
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
    expect(store().memberships[doctor.slug]).toMatchObject({ status: 'missed', position: DABBEH_QUEUE_AHEAD + 1 });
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
    const saved = JSON.parse(window.localStorage.getItem('dabbeh-state') ?? '{}');
    expect(saved.state.memberships[doctor.slug]).toBeDefined();
    expect(saved.state).not.toHaveProperty('subscription');
    expect(saved.state).not.toHaveProperty('plusAnswer');
  });

  it('drops a subscription an older version saved', async () => {
    window.localStorage.setItem(
      'dabbeh-state',
      JSON.stringify({ version: 1, state: { memberships: {}, subscription: { startedAt: '', endsAt: '2099-01-01T00:00:00Z', trackingCode: '1', pricePaid: 1 } } }),
    );
    await useDabbehStore.persist.rehydrate();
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

  it('with the queue service on, a missed hold keeps the last place the service gave (never made up)', () => {
    store().setDraft(doctor);
    store().purchase();
    store().setState(doctor.slug, 'offered');
    store().passOffer(doctor.slug, true);
    expect(store().memberships[doctor.slug]).toMatchObject({ status: 'missed', position: 1, offer: undefined });
  });

  it('a subscription without dates from Plus is active; ended, it keeps no made-up date', () => {
    store().setSubscription({ trackingCode: 't', pricePaid: 49000 });
    expect(isSubscriptionActive(store().subscription)).toBe(true);
    expect(store().plusAnswer).toBe('active');
    store().endSubscription();
    expect(store().plusAnswer).toBe('none');
    expect(store().subscription).toBeNull();
  });

  it('a shared phone: seats leave once signed out, or when another account signs in', () => {
    const seat = { doctor, joinedAt: '', position: 3, trackingCode: '1', status: 'waiting' as const, viaSubscription: false };
    store().syncSeats([seat], 'u1');
    expect(store().ownerId).toBe('u1');
    // the same account: kept
    expect(store().forgetOtherAccount('u1')).toBe(false);
    expect(store().memberships[doctor.slug]).toBeDefined();
    // another account
    expect(store().forgetOtherAccount('u2')).toBe(true);
    expect(store().memberships).toEqual({});
    expect(store().ownerId).toBe('u2');
    // signed out
    store().syncSeats([seat], 'u2');
    expect(store().forgetOtherAccount(null)).toBe(true);
    expect(store().memberships).toEqual({});
    expect(store().ownerId).toBeNull();
    // seats saved before the owner was kept: left alone for a signed-in account, gone once signed out
    useDabbehStore.setState({ memberships: { [doctor.slug]: seat }, ownerId: null });
    expect(store().forgetOtherAccount('u3')).toBe(false);
    expect(store().forgetOtherAccount(null)).toBe(true);
  });

  it('leaving removes the seat', () => {
    store().setDraft(doctor);
    store().purchase();
    store().leave(doctor.slug);
    expect(store().memberships[doctor.slug]).toBeUndefined();
  });
});

describe('dabbeh rollout', () => {
  it('is on for the rollout profile only, encoded or not', () => {
    expect(isDabbehRolloutSlug('دکتر-محمد-محمدی-125')).toBe(true);
    expect(isDabbehRolloutSlug(encodeURIComponent('دکتر-محمد-محمدی-125'))).toBe(true);
    expect(isDabbehRolloutSlug('دکتر-محمد-محمدی-12')).toBe(false);
    expect(isDabbehRolloutSlug('دکتر-عبدالمجید-طاهری-0')).toBe(false);
    expect(isDabbehRolloutSlug(undefined)).toBe(false);
  });

  it('builds a full-capacity answer that opens tomorrow at the doctor’s own clock', () => {
    const saman = buildDabbehFullSaman([{ id: '1' }, { id: '5532' }], '2026-10-10T07:45:00');
    expect(saman.in_person_availability.booking_available).toBe(false);
    const at = new Date(saman.in_person_availability.nearest_available_time!);
    expect([at.getHours(), at.getMinutes()]).toEqual([7, 45]);
    expect(at.getTime()).toBeGreaterThan(Date.now());
  });
});
