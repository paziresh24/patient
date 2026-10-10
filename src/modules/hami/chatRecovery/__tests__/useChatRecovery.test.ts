import { recoveryReducer, initialRecoveryState, RecoveryAction } from '../reducer';

const candidate = {
  user_center_id: '9001',
  user_id: '7001',
  slug: 'دکتر-سارا-محمدی',
  profile_url: '/dr/دکتر-سارا-محمدی/',
  name: 'دکتر سارا محمدی',
  expertise: 'متخصص پوست',
  price_current: 385000,
  price_candidate: 300000,
  slot_from: 0,
  slot_text: 'امروز ۱۸:۴۵',
  wait_time_text: 'معمولاً زیر ۳۰ دقیقه',
};

const fetchOk: RecoveryAction = {
  type: 'FETCH_OK',
  book: { book_id: '111', ref_id: 'R1', center_id: '5532', from: 0 },
  doctor: { user_id: '500', name: 'دکتر علی رضایی' },
  candidate,
  minutesOverdue: 145,
};

describe('chat-recovery state machine', () => {
  it('idle → offered on FETCH_OK, with handoff url built from the payload', () => {
    const s = recoveryReducer(initialRecoveryState, fetchOk);
    expect(s.phase).toBe('offered');
    expect(s.data.bookId).toBe('111');
    expect(s.data.handoffUrl).toContain('centerId=5532&skipTimeSelectStep=true');
  });

  it('offered → confirming → back → offered (فعلاً نه returns, does not cancel)', () => {
    let s = recoveryReducer(initialRecoveryState, fetchOk);
    s = recoveryReducer(s, { type: 'OPEN_CONFIRM' });
    expect(s.phase).toBe('confirming');
    s = recoveryReducer(s, { type: 'CONFIRM_DISMISS' });
    expect(s.phase).toBe('offered');
  });

  it('confirming → cancelling path: cancel ok → waiting_refund → done', () => {
    let s = recoveryReducer(recoveryReducer(initialRecoveryState, fetchOk), { type: 'OPEN_CONFIRM' });
    s = recoveryReducer(s, { type: 'CANCEL_OK' });
    expect(s.phase).toBe('waiting_refund');
    s = recoveryReducer(s, { type: 'REFUND_OK' });
    expect(s.phase).toBe('done');
  });

  it('refund slow still completes — money is safe, katibe read lagged', () => {
    let s = recoveryReducer(recoveryReducer(initialRecoveryState, fetchOk), { type: 'OPEN_CONFIRM' });
    s = recoveryReducer(s, { type: 'CANCEL_OK' });
    s = recoveryReducer(s, { type: 'REFUND_SLOW' });
    expect(s.phase).toBe('done');
  });

  it('cancel failure returns to offered (dock stays usable), not dead-end', () => {
    let s = recoveryReducer(recoveryReducer(initialRecoveryState, fetchOk), { type: 'OPEN_CONFIRM' });
    s = recoveryReducer(s, { type: 'CANCEL_FAIL' });
    expect(s.phase).toBe('failed');
    s = recoveryReducer(s, { type: 'FAIL_BACK' });
    expect(s.phase).toBe('offered');
  });

  it('dismiss ends the journey — never re-offers on our own', () => {
    let s = recoveryReducer(initialRecoveryState, fetchOk);
    s = recoveryReducer(s, { type: 'DISMISS' });
    expect(s.phase).toBe('unavailable');
  });

  it('FETCH_EMPTY only moves idle forward — a void after offering does not clear the card', () => {
    const s = recoveryReducer(initialRecoveryState, { type: 'FETCH_EMPTY' });
    expect(s.phase).toBe('unavailable');
    const offered = recoveryReducer(initialRecoveryState, fetchOk);
    const stillOffered = recoveryReducer(offered, { type: 'FETCH_EMPTY' });
    expect(stillOffered.phase).toBe('offered');
  });
});
