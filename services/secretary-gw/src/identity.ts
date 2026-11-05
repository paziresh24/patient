import type { IncomingMessage } from 'http';
import { timeoutSignal } from './timeout';

const AUTH_ME_URL = `${process.env.SECRETARY_AUTH_BASE_URL ?? 'https://apigw.paziresh24.com'}/v1/auth/me`;
const CACHE_MS = 30_000;

export interface Caller {
  userId: string;
  /** national mobile format, 10 digits starting with 9 */
  cell: string | null;
}

/** 0912… / +98912… / 98912… / 912… → 912… ; anything else → null */
export const normalizeCell = (raw: unknown): string | null => {
  if (typeof raw !== 'string' && typeof raw !== 'number') return null;
  const digits = String(raw).replace(/\D/g, '');
  const national = digits.replace(/^(98|0)/, '');
  return /^9\d{9}$/.test(national) ? national : null;
};

/** The patient app forwards the caller's own login token as `Authorization: Bearer …`; nothing else of the browser's request reaches this service. */
export const readToken = (req: Pick<IncomingMessage, 'headers'>): string | null => {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) return header.slice(7).trim() || null;
  return null;
};

const cache = new Map<string, { at: number; caller: Caller | null }>();

/**
 * Who is calling, according to the platform itself: the caller's own token is checked by auth/me (we do not
 * verify JWTs here, so there is no key to keep in sync). Returns null for a missing or rejected token.
 */
export const resolveCaller = async (req: Pick<IncomingMessage, 'headers'>): Promise<Caller | null> => {
  const token = readToken(req);
  if (!token) return null;

  const hit = cache.get(token);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.caller;

  let caller: Caller | null = null;
  try {
    const response = await fetch(AUTH_ME_URL, { headers: { authorization: `Bearer ${token}`, accept: 'application/json' }, signal: timeoutSignal(5_000) });
    if (response.ok) {
      const body = await response.json();
      const user = body?.users?.[0] ?? body;
      if (user && user.id != null && user.success !== false) caller = { userId: String(user.id), cell: normalizeCell(user.cell ?? user.username) };
    }
  } catch (error: any) {
    console.error('[secretary-gw] auth/me failed', error?.message);
    return null; // do not cache a transport failure
  }

  if (cache.size > 2_000) cache.clear();
  cache.set(token, { at: Date.now(), caller });
  return caller;
};
