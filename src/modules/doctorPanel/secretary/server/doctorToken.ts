import { SecretaryConfigError } from './errors';
import { timeoutSignal } from './timeout';

/**
 * Upper bound for reuse. Short on purpose: a leaked token dies fast and a revoked secretary is cut off within this
 * window at most. The exchange's own `expires_in` (hamdast's gives 120 s) always wins when it is shorter.
 */
const CACHE_SECONDS = Number(process.env.SECRETARY_TOKEN_TTL_SECONDS ?? 1_500);
/** never hand out a token that is about to expire mid-request */
const EXPIRY_MARGIN_SECONDS = 20;

/** what the platform's gateway checks differs by service: apigw's luthuli/n8n routes want the RS256 «gozargah» token, the legacy V1 API the HS256 one */
const UPGRADE_URL = process.env.SECRETARY_UPGRADE_URL ?? 'https://apigw.paziresh24.com/gozargah/v1/token/upgrade';

const tokens = new Map<string, { hs: string; rs?: string; expiresAt: number }>();

interface Issued {
  token: string;
  /** seconds the issuer says the token lives, when it says */
  ttlSeconds?: number;
}
type Exchange = { kind: 'auth-service' | 'impersonate'; run: (doctorId: string) => Promise<Issued> };

/**
 * Preferred: the same internal token-exchange service hamdast uses (`/api/v1/exchange`):
 * POST { user_id, client_id, client_secret } → { token | access_token }.
 */
const exchangeViaAuthService = (url: string, clientId: string, clientSecret: string): Exchange => ({ kind: 'auth-service', run: async doctorId => {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ user_id: doctorId, client_id: clientId, client_secret: clientSecret }),
    signal: timeoutSignal(8_000),
  });
  const body = await response.json().catch(() => null);
  const token = String(body?.token ?? body?.access_token ?? body?.data?.token ?? body?.data?.access_token ?? '').trim();
  if (!response.ok || !token) throw new Error(`token exchange failed (${response.status})`);
  const ttl = Number(body?.expires_in ?? body?.data?.expires_in);
  return { token, ttlSeconds: Number.isFinite(ttl) && ttl > 0 ? ttl : undefined };
} });

/** Fallback: impersonate-v2 machine API (api-key + client credentials + absolute expiry). */
const exchangeViaImpersonate = (url: string, apiKey: string, clientId: string, clientSecret: string): Exchange => ({ kind: 'impersonate', run: async doctorId => {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'api-key': apiKey, 'content-type': 'application/json' },
    body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, user_id: doctorId, expire_time: Math.floor(Date.now() / 1000) + CACHE_SECONDS }),
    signal: timeoutSignal(8_000),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.token) throw new Error(`impersonate failed (${response.status})`);
  return { token: String(body.token), ttlSeconds: CACHE_SECONDS };
} });

const pickExchange = (): Exchange => {
  const url = process.env.SECRETARY_EXCHANGE_URL;
  const clientId = process.env.SECRETARY_EXCHANGE_CLIENT_ID;
  const clientSecret = process.env.SECRETARY_EXCHANGE_CLIENT_SECRET;
  if (url && clientId && clientSecret) return exchangeViaAuthService(url, clientId, clientSecret);

  const apiKey = process.env.SECRETARY_IMPERSONATE_API_KEY;
  const impersonateClientId = process.env.SECRETARY_IMPERSONATE_CLIENT_ID;
  const impersonateSecret = process.env.SECRETARY_IMPERSONATE_CLIENT_SECRET;
  if (apiKey && impersonateClientId && impersonateSecret) {
    return exchangeViaImpersonate(process.env.SECRETARY_IMPERSONATE_URL ?? 'https://impersonate.paziresh24.com/api/v2/impersonate', apiKey, impersonateClientId, impersonateSecret);
  }
  throw new SecretaryConfigError('no token exchange is configured');
};

/**
 * hamdast's exchange token carries `aud: hamdast`, which apigw's luthuli/n8n routes refuse. The login service's own
 * silent-upgrade endpoint re-signs the same identity as an RS256 gozargah token without `aud` (the token we send is the
 * doctor's, for the doctor's own id — nothing is widened). Server-side only, and not kept longer than the HS token.
 */
const upgradeToGozargah = async (hs: string): Promise<string> => {
  const response = await fetch(UPGRADE_URL, { method: 'POST', headers: { cookie: `token=${hs}`, accept: 'application/json' }, signal: timeoutSignal(8_000) });
  const cookies: string[] = (response.headers as any).getSetCookie?.() ?? [];
  const gozargah = cookies.map(cookie => cookie.split(';')[0]).find(cookie => cookie.startsWith('gozargah_token='));
  if (!response.ok || !gozargah) throw new Error(`token upgrade failed (${response.status})`);
  return gozargah.slice('gozargah_token='.length);
};

/**
 * A bearer token for the doctor, taken server-side only (the secretary's browser never sees it). It is cached in memory
 * for a short window and dropped the moment the doctor revokes a secretary.
 */
export const doctorBearer = async (doctorId: string, kind: 'hs' | 'rs'): Promise<string> => {
  const exchange = pickExchange();
  // impersonate-v2 issues the plain login-shaped token, accepted everywhere; only hamdast's exchange needs the upgrade for the routes that want the RS256 token
  const needsUpgrade = kind === 'rs' && exchange.kind === 'auth-service';

  let entry = tokens.get(doctorId);
  if (!entry || entry.expiresAt <= Date.now()) {
    const { token, ttlSeconds } = await exchange.run(doctorId);
    const reuseSeconds = Math.min(CACHE_SECONDS, (ttlSeconds ?? CACHE_SECONDS) - EXPIRY_MARGIN_SECONDS);
    entry = { hs: token, expiresAt: Date.now() + Math.max(reuseSeconds, 0) * 1000 };
    if (reuseSeconds > 0) tokens.set(doctorId, entry);
  }
  if (!needsUpgrade) return entry.hs;
  if (!entry.rs) entry.rs = await upgradeToGozargah(entry.hs);
  return entry.rs;
};

export const forgetDoctorToken = (doctorId: string) => tokens.delete(doctorId);
