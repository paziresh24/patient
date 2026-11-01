import { secretaryDb } from './db';
import { SecretaryScope } from '../scopes';

export const ALL_SCOPES: SecretaryScope[] = ['appointments', 'schedule', 'vacation'];
const MAX_ACTIVE_PER_DOCTOR = 5;

export interface AccessRow {
  id: string;
  secretary_cell: string;
  secretary_user_id: string | null;
  doctor_user_id: string;
  scopes: SecretaryScope[];
  status: 'invited' | 'active' | 'revoked';
  created_at: string;
  accepted_at: string | null;
}

const COLUMNS = 'id, secretary_cell, secretary_user_id::text, doctor_user_id::text, scopes, status, created_at, accepted_at';
const LIVE = `status <> 'revoked' AND (expires_at IS NULL OR expires_at > now())`;

/**
 * The doctors this logged-in user may act for. Logging in with the invited number is the acceptance: the OTP proves
 * the person owns it, and the doctor already chose to invite it. The first sight binds the row to the user id.
 */
export const doctorsFor = async (userId: string, cell: string | null): Promise<AccessRow[]> => {
  const db = secretaryDb();
  if (cell) {
    await db.query(
      `UPDATE secretary_access SET secretary_user_id = $1::bigint, status = 'active', accepted_at = COALESCE(accepted_at, now())
       WHERE status = 'invited' AND secretary_cell = $2 AND (expires_at IS NULL OR expires_at > now())`,
      [userId, cell],
    );
  }
  const { rows } = await db.query<AccessRow>(`SELECT ${COLUMNS} FROM secretary_access WHERE secretary_user_id = $1::bigint AND status = 'active' AND (expires_at IS NULL OR expires_at > now()) ORDER BY created_at`, [userId]);
  return rows;
};

/** a live grant for exactly this pair, or null */
export const grantFor = async (secretaryUserId: string, doctorId: string): Promise<AccessRow | null> => {
  const { rows } = await secretaryDb().query<AccessRow>(
    `SELECT ${COLUMNS} FROM secretary_access WHERE secretary_user_id = $1::bigint AND doctor_user_id = $2::bigint AND status = 'active' AND (expires_at IS NULL OR expires_at > now()) LIMIT 1`,
    [secretaryUserId, doctorId],
  );
  return rows[0] ?? null;
};

export const listForDoctor = async (doctorId: string): Promise<AccessRow[]> =>
  (await secretaryDb().query<AccessRow>(`SELECT ${COLUMNS} FROM secretary_access WHERE doctor_user_id = $1::bigint AND ${LIVE} ORDER BY created_at DESC`, [doctorId])).rows;

export type InviteResult = { ok: true; row: AccessRow } | { ok: false; reason: 'limit' | 'self' };

export const invite = async (doctorId: string, doctorCell: string | null, cell: string, scopes: SecretaryScope[]): Promise<InviteResult> => {
  if (doctorCell && doctorCell === cell) return { ok: false, reason: 'self' };
  const db = secretaryDb();
  const live = await db.query(`SELECT count(*)::int AS n FROM secretary_access WHERE doctor_user_id = $1::bigint AND ${LIVE}`, [doctorId]);
  if (live.rows[0].n >= MAX_ACTIVE_PER_DOCTOR) return { ok: false, reason: 'limit' };

  const inserted = await db.query<AccessRow>(
    `INSERT INTO secretary_access (secretary_cell, doctor_user_id, scopes, invited_by) VALUES ($1, $2::bigint, $3::text[], $2::bigint)
     ON CONFLICT (secretary_cell, doctor_user_id) WHERE status <> 'revoked' DO UPDATE SET scopes = EXCLUDED.scopes
     RETURNING ${COLUMNS}`,
    [cell, doctorId, scopes],
  );
  return { ok: true, row: inserted.rows[0] };
};

/** only the doctor who owns the row can revoke it; returns false when nothing matched */
export const revoke = async (id: string, doctorId: string): Promise<boolean> => {
  const { rowCount } = await secretaryDb().query(
    `UPDATE secretary_access SET status = 'revoked', revoked_at = now(), revoked_by = $2::bigint WHERE id = $1::uuid AND doctor_user_id = $2::bigint AND status <> 'revoked'`,
    [id, doctorId],
  );
  return (rowCount ?? 0) > 0;
};

export const audit = (entry: { secretaryUserId: string; doctorId: string; method: string; path: string; status: number | null; allowed: boolean }) =>
  secretaryDb()
    .query(`INSERT INTO secretary_audit (secretary_user_id, doctor_user_id, method, path, status, allowed) VALUES ($1::bigint, $2::bigint, $3, $4, $5, $6)`, [
      entry.secretaryUserId,
      entry.doctorId,
      entry.method,
      entry.path.slice(0, 300),
      entry.status,
      entry.allowed,
    ])
    .catch(error => console.error('[secretary-gw] audit failed', error.message));
