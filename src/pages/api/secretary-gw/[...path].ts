import type { NextApiRequest, NextApiResponse } from 'next';
import { allow, clientIp, INVITE_LIMIT, IP_LIMIT, USER_LIMIT } from '@/modules/doctorPanel/secretary/server/rateLimit';
import { decide, pickFields } from '@/modules/doctorPanel/secretary/server/allowlist';
import { SecretaryConfigError } from '@/modules/doctorPanel/secretary/server/errors';
import { resolveCaller } from '@/modules/doctorPanel/secretary/server/identity';
import { doctorBearer } from '@/modules/doctorPanel/secretary/server/doctorToken';
import { audit, grantFor } from '@/modules/doctorPanel/secretary/server/store';
import { SECRETARY_DOCTOR_HEADER } from '@/modules/doctorPanel/secretary/gateway';
import { timeoutSignal } from '@/modules/doctorPanel/secretary/server/timeout';

export const config = { api: { bodyParser: false, responseLimit: false } };

const MAX_BODY_BYTES = 1_000_000;
const FORWARDED_HEADERS = ['accept', 'accept-language', 'content-type'];

const readBody = async (req: NextApiRequest): Promise<Buffer | undefined> => {
  if (req.method === 'GET' || req.method === 'HEAD') return undefined;
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new Error('body_too_large');
    chunks.push(chunk);
  }
  return chunks.length ? Buffer.concat(chunks) : undefined;
};

/**
 * /api/secretary-gw/<service>/<upstream path> — a secretary's panel call, made on the doctor's behalf.
 * 1) the caller's own token says who they are (auth/me)  2) a live grant must exist for caller + doctor
 * 3) the call must be on the allow-list for the grant's scopes  4) the doctor's short-lived token is added here,
 * server-side  5) every decision is audited. Nothing else of the browser's request is forwarded.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'no-store');

  if (!allow(`ip:${clientIp(req)}`, IP_LIMIT)) return res.status(429).json({ message: 'too_many_requests' });
  const caller = await resolveCaller(req);
  if (!caller) return res.status(401).json({ message: 'unauthorized' });
  if (!allow(`user:${caller.userId}:[...path].ts`, USER_LIMIT)) return res.status(429).json({ message: 'too_many_requests' });

  const doctorId = String(req.headers[SECRETARY_DOCTOR_HEADER] ?? '');
  if (!/^\d+$/.test(doctorId)) return res.status(400).json({ message: 'doctor_required' });

  const segments = ([] as string[]).concat(req.query.path ?? []);
  const [service, ...rest] = segments;
  const path = `/${rest.join('/')}`;
  const search = req.url?.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
  const method = (req.method ?? 'GET').toUpperCase();

  try {
    const grant = await grantFor(caller.userId, doctorId);
    if (!grant) return res.status(403).json({ message: 'no_access' });

    const decision = decide({ service: service ?? '', method, path, search, doctorId, callerId: caller.userId, scopes: grant.scopes });
    if (!decision.ok) {
      void audit({ secretaryUserId: caller.userId, doctorId, method, path: `${service}${path}`, status: 403, allowed: false });
      return res.status(403).json({ message: decision.reason });
    }

    const body = await readBody(req);
    const headers: Record<string, string> = { authorization: `Bearer ${await doctorBearer(doctorId, decision.token)}` };
    FORWARDED_HEADERS.forEach(name => {
      const value = req.headers[name];
      if (typeof value === 'string') headers[name] = value;
    });

    const upstream = await fetch(decision.url, { method, headers, body, redirect: 'manual', signal: timeoutSignal(20_000) });
    void audit({ secretaryUserId: caller.userId, doctorId, method, path: `${service}${path}`, status: upstream.status, allowed: true });

    // a 401 here would read as «your login expired» to the app's own interceptors and sign the secretary out: it is the doctor's side
    res.status(upstream.status === 401 ? 502 : upstream.status);
    const contentType = upstream.headers.get('content-type');
    if (contentType) res.setHeader('content-type', contentType);
    const answer = Buffer.from(await upstream.arrayBuffer());
    // some answers carry more about the doctor than a secretary needs (national code, mobile): keep only the allowed fields
    if (decision.pick && upstream.ok && /json/i.test(contentType ?? '')) {
      try {
        return res.send(JSON.stringify(pickFields(JSON.parse(answer.toString('utf8')), decision.pick)));
      } catch {
        return res.status(502).json({ message: 'upstream_unreadable' });
      }
    }
    return res.send(answer);
  } catch (error: any) {
    if (error?.message === 'body_too_large') return res.status(413).json({ message: 'body_too_large' });
    if (error instanceof SecretaryConfigError) {
      console.error('[secretary-gw] not configured:', error.message);
      return res.status(503).json({ message: 'gateway_not_configured' });
    }
    console.error('[secretary-gw] proxy failed', error?.message);
    return res.status(502).json({ message: 'upstream_failed' });
  }
}
