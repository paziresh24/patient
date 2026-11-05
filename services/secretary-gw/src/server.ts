import http from 'http';
import { allow, clientIp, INVITE_LIMIT, IP_LIMIT, USER_LIMIT } from './rateLimit';
import { decide, pickFields } from './allowlist';
import { SecretaryConfigError } from './errors';
import { normalizeCell, resolveCaller } from './identity';
import { doctorBearer, forgetDoctorToken } from './doctorToken';
import { ALL_SCOPES, audit, doctorsFor, grantFor, invite, listForDoctor, revoke } from './store';
import { SecretaryScope } from './scopes';
import { timeoutSignal } from './timeout';

export const SECRETARY_DOCTOR_HEADER = 'x-secretary-doctor-id';
const MAX_BODY_BYTES = 1_000_000;
const FORWARDED_HEADERS = ['accept', 'accept-language', 'content-type'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const send = (res: http.ServerResponse, status: number, body: unknown) => {
  const payload = Buffer.from(JSON.stringify(body));
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'content-length': payload.length });
  res.end(payload);
};

const readBody = async (req: http.IncomingMessage): Promise<Buffer | undefined> => {
  if (req.method === 'GET' || req.method === 'HEAD') return undefined;
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new Error('body_too_large');
    chunks.push(chunk as Buffer);
  }
  return chunks.length ? Buffer.concat(chunks) : undefined;
};

const readJson = async (req: http.IncomingMessage): Promise<any> => {
  const body = await readBody(req);
  if (!body) return {};
  try {
    return JSON.parse(body.toString('utf8'));
  } catch {
    return {};
  }
};

type Caller = NonNullable<Awaited<ReturnType<typeof resolveCaller>>>;

/** whose secretary is the logged-in user? Anyone who is nobody's secretary just gets an empty list. */
const session = async (res: http.ServerResponse, caller: Caller) => {
  try {
    const rows = await doctorsFor(caller.userId, caller.cell);
    return send(res, 200, { doctors: rows.map(row => ({ id: row.doctor_user_id, name: null, scopes: row.scopes })) });
  } catch (error: any) {
    console.error('[secretary-gw] session failed', error?.message);
    // a gateway fault must never break the panel for doctors: «not a secretary» is the safe answer
    return send(res, 200, { doctors: [] });
  }
};

/** the doctor's own list of secretaries (GET) and an invitation (POST { cell, scopes? }). Always about the caller. */
const accessIndex = async (req: http.IncomingMessage, res: http.ServerResponse, caller: Caller) => {
  if (req.method === 'GET') return send(res, 200, { items: await listForDoctor(caller.userId) });
  if (req.method !== 'POST') return send(res, 405, { message: 'method_not_allowed' });

  if (!allow(`invite:${caller.userId}`, INVITE_LIMIT)) return send(res, 429, { message: 'too_many_requests' });
  const body = await readJson(req);
  const cell = normalizeCell(body?.cell);
  if (!cell) return send(res, 400, { message: 'invalid_cell' });
  const requested: unknown = body?.scopes;
  const scopes = Array.isArray(requested) && requested.length ? requested : ALL_SCOPES;
  if (!scopes.every((scope): scope is SecretaryScope => ALL_SCOPES.includes(scope as SecretaryScope))) return send(res, 400, { message: 'invalid_scopes' });

  const result = await invite(caller.userId, caller.cell, cell, scopes);
  if (!result.ok) return send(res, result.reason === 'limit' ? 409 : 400, { message: result.reason });
  return send(res, 201, { item: result.row });
};

/** the doctor cuts a secretary's access; takes effect on the next call (the grant is checked on every request) */
const accessRevoke = async (req: http.IncomingMessage, res: http.ServerResponse, caller: Caller, id: string) => {
  if (req.method !== 'DELETE') return send(res, 405, { message: 'method_not_allowed' });
  if (!UUID.test(id)) return send(res, 400, { message: 'invalid_id' });
  const revoked = await revoke(id, caller.userId);
  if (!revoked) return send(res, 404, { message: 'not_found' });
  forgetDoctorToken(caller.userId);
  return send(res, 200, { message: 'revoked' });
};

/**
 * /<service>/<upstream path> — a secretary's panel call, made on the doctor's behalf.
 * 1) the caller's own token says who they are (auth/me)  2) a live grant must exist for caller + doctor
 * 3) the call must be on the allow-list for the grant's scopes  4) the doctor's short-lived token is added here,
 * server-side  5) every decision is audited. Nothing else of the browser's request is forwarded.
 */
const proxy = async (req: http.IncomingMessage, res: http.ServerResponse, caller: Caller, pathname: string, search: string) => {
  const headerValue = req.headers[SECRETARY_DOCTOR_HEADER];
  const doctorId = String(Array.isArray(headerValue) ? headerValue[0] : headerValue ?? '');
  if (!/^\d+$/.test(doctorId)) return send(res, 400, { message: 'doctor_required' });

  const [service, ...rest] = pathname.split('/').filter((_, index) => index > 0);
  const path = `/${rest.join('/')}`;
  const method = (req.method ?? 'GET').toUpperCase();

  const grant = await grantFor(caller.userId, doctorId);
  if (!grant) return send(res, 403, { message: 'no_access' });

  const decision = decide({ service: service ?? '', method, path, search, doctorId, callerId: caller.userId, scopes: grant.scopes });
  if (!decision.ok) {
    void audit({ secretaryUserId: caller.userId, doctorId, method, path: `${service}${path}`, status: 403, allowed: false });
    return send(res, 403, { message: decision.reason });
  }

  const body = await readBody(req);
  const headers: Record<string, string> = { authorization: `Bearer ${await doctorBearer(doctorId, decision.token)}` };
  FORWARDED_HEADERS.forEach(name => {
    const value = req.headers[name];
    if (typeof value === 'string') headers[name] = value;
  });

  const upstream = await fetch(decision.url, { method, headers, body: body as unknown as BodyInit | undefined, redirect: 'manual', signal: timeoutSignal(20_000) });
  void audit({ secretaryUserId: caller.userId, doctorId, method, path: `${service}${path}`, status: upstream.status, allowed: true });

  // a 401 here would read as «your login expired» to the app's own interceptors and sign the secretary out: it is the doctor's side
  const status = upstream.status === 401 ? 502 : upstream.status;
  const contentType = upstream.headers.get('content-type');
  const answer = Buffer.from(await upstream.arrayBuffer());
  const reply = (payload: Buffer) => {
    res.writeHead(status, { ...(contentType ? { 'content-type': contentType } : {}), 'cache-control': 'no-store', 'content-length': payload.length });
    res.end(payload);
  };
  // some answers carry more about the doctor than a secretary needs (national code, mobile): keep only the allowed fields
  if (decision.pick && upstream.ok && /json/i.test(contentType ?? '')) {
    try {
      return reply(Buffer.from(JSON.stringify(pickFields(JSON.parse(answer.toString('utf8')), decision.pick))));
    } catch {
      return send(res, 502, { message: 'upstream_unreadable' });
    }
  }
  return reply(answer);
};

export const handle = async (req: http.IncomingMessage, res: http.ServerResponse) => {
  const url = new URL(req.url ?? '/', 'http://internal');
  // the raw (still encoded) path is what the allow-list judges: an encoded slash or dot-segment is refused, never decoded into something else
  const pathname = url.pathname.replace(/\/+$/, '') || '/';

  if (pathname === '/health') return send(res, 200, { ok: true });

  if (!allow(`ip:${clientIp(req)}`, IP_LIMIT)) return send(res, 429, { message: 'too_many_requests' });
  const caller = await resolveCaller(req);
  if (!caller) return send(res, 401, { message: 'unauthorized' });
  const bucket = pathname === '/session' ? 'session' : pathname.startsWith('/access') ? 'access' : 'proxy';
  if (!allow(`user:${caller.userId}:${bucket}`, USER_LIMIT)) return send(res, 429, { message: 'too_many_requests' });

  try {
    if (pathname === '/session') return req.method === 'GET' ? await session(res, caller) : send(res, 405, { message: 'method_not_allowed' });
    if (pathname === '/access') return await accessIndex(req, res, caller);
    if (pathname.startsWith('/access/')) return await accessRevoke(req, res, caller, pathname.slice('/access/'.length));
    return await proxy(req, res, caller, pathname, url.search);
  } catch (error: any) {
    if (res.headersSent) return res.end();
    if (error?.message === 'body_too_large') return send(res, 413, { message: 'body_too_large' });
    if (error instanceof SecretaryConfigError) {
      console.error('[secretary-gw] not configured:', error.message);
      return send(res, 503, { message: 'gateway_not_configured' });
    }
    console.error('[secretary-gw] request failed', error?.message);
    return send(res, pathname.startsWith('/access') ? 500 : 502, { message: pathname.startsWith('/access') ? 'internal_error' : 'upstream_failed' });
  }
};

export const createServer = () => http.createServer((req, res) => void handle(req, res));
