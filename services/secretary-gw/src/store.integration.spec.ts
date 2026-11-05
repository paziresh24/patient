/** @jest-environment node */
import { secretaryDb } from './db';
import { audit, doctorsFor, grantFor, invite, listForDoctor, revoke } from './store';

/** Runs against the dev secretary database only when SECRETARY_DB_URL is set; it uses its own ids and cleans up after itself. */
const run = process.env.SECRETARY_DB_URL ? describe : describe.skip;

const DOCTOR = '990000001';
const OTHER_DOCTOR = '990000002';
const SECRETARY = '990000011';
const CELL = '9990000001';

run('secretary store (database)', () => {
  const cleanup = async () => {
    await secretaryDb().query('DELETE FROM secretary_access WHERE doctor_user_id = ANY($1::bigint[])', [[DOCTOR, OTHER_DOCTOR]]);
    await secretaryDb().query('DELETE FROM secretary_audit WHERE doctor_user_id = ANY($1::bigint[])', [[DOCTOR, OTHER_DOCTOR]]);
  };
  beforeEach(cleanup);
  afterAll(async () => {
    await cleanup();
    await secretaryDb().end();
  });

  it('an invitation is not access until the invited number logs in, and a second invite of the same pair is one row', async () => {
    const first = await invite(DOCTOR, null, CELL, ['appointments']);
    const second = await invite(DOCTOR, null, CELL, ['appointments', 'vacation']);
    expect(first.ok && second.ok).toBe(true);
    expect((await listForDoctor(DOCTOR)).length).toBe(1);

    expect(await grantFor(SECRETARY, DOCTOR)).toBeNull();
    const doctors = await doctorsFor(SECRETARY, CELL);
    expect(doctors.map(d => [d.doctor_user_id, d.scopes])).toEqual([[DOCTOR, ['appointments', 'vacation']]]);
    expect((await grantFor(SECRETARY, DOCTOR))?.status).toBe('active');
  });

  it('a different number or a different doctor gets nothing', async () => {
    await invite(DOCTOR, null, CELL, ['schedule']);
    expect(await doctorsFor('990000012', '9990000002')).toEqual([]);
    await doctorsFor(SECRETARY, CELL);
    expect(await grantFor(SECRETARY, OTHER_DOCTOR)).toBeNull();
  });

  it('only the doctor who owns the row can revoke it, and revoking cuts access at once', async () => {
    const result = await invite(DOCTOR, null, CELL, ['appointments']);
    if (!result.ok) throw new Error('invite failed');
    await doctorsFor(SECRETARY, CELL);

    expect(await revoke(result.row.id, OTHER_DOCTOR)).toBe(false);
    expect(await grantFor(SECRETARY, DOCTOR)).not.toBeNull();
    expect(await revoke(result.row.id, DOCTOR)).toBe(true);
    expect(await grantFor(SECRETARY, DOCTOR)).toBeNull();
    expect(await doctorsFor(SECRETARY, CELL)).toEqual([]);
  });

  it('refuses an invitation to oneself, stops at five secretaries, and lets a revoked pair be invited again', async () => {
    expect(await invite(DOCTOR, CELL, CELL, ['appointments'])).toEqual({ ok: false, reason: 'self' });
    for (let i = 0; i < 5; i++) expect((await invite(DOCTOR, null, `99900001${i}0`.slice(0, 10), ['appointments'])).ok).toBe(true);
    expect(await invite(DOCTOR, null, '9990000999', ['appointments'])).toEqual({ ok: false, reason: 'limit' });

    const [one] = await listForDoctor(DOCTOR);
    await revoke(one.id, DOCTOR);
    expect((await invite(DOCTOR, null, '9990000999', ['appointments'])).ok).toBe(true);
    expect((await invite(DOCTOR, null, one.secretary_cell, ['schedule'])).ok).toBe(false); // 5 live again
  });

  it('writes an audit row for allowed and refused calls', async () => {
    await audit({ secretaryUserId: SECRETARY, doctorId: DOCTOR, method: 'GET', path: 'v1/doctor/profile', status: 200, allowed: true });
    await audit({ secretaryUserId: SECRETARY, doctorId: DOCTOR, method: 'GET', path: 'gw/v1/luthuli/n8n-nelson/webhook/get-payment-info', status: 403, allowed: false });
    await new Promise(resolve => setTimeout(resolve, 500));
    const { rows } = await secretaryDb().query('SELECT allowed FROM secretary_audit WHERE doctor_user_id = $1::bigint ORDER BY id', [DOCTOR]);
    expect(rows.map(row => row.allowed)).toEqual([true, false]);
  });
});
