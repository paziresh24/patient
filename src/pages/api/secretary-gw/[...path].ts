import type { NextApiRequest, NextApiResponse } from 'next';
import { SECRETARY_DOCTOR_HEADER } from '@/modules/doctorPanel/secretary/gateway';

export const config = { api: { bodyParser: false, responseLimit: false } };

/**
 * Thin door to the secretary gateway service (the secretary-gw project, paziresh24/secretary-gw), which runs inside the cluster with no public address
 * and alone holds the access database and the token-exchange credentials. This app keeps none of them: it only passes
 * the caller's own login token (as a Bearer), the chosen doctor and the request on. The service decides everything.
 * The address is not a secret (cluster-internal DNS); SECRETARY_GW_URL overrides it for other environments.
 */
const GATEWAY_URL = (process.env.SECRETARY_GW_URL || 'http://secretary-gw.amirhossein-beigi.svc.cluster.local').replace(/\/+$/, '');
const PREFIX = /^.*?\/api\/secretary-gw/;
const MAX_BODY_BYTES = 1_000_000;
const FORWARDED_HEADERS = ['accept', 'accept-language', 'content-type', SECRETARY_DOCTOR_HEADER];

const callerToken = (req: NextApiRequest): string | null => {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) return header.slice(7).trim() || null;
  return req.cookies?.token || null;
};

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

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'no-store');
  const target = (req.url ?? '').replace(PREFIX, '') || '/';
  // the path must stay a path on the gateway: never «@host» or «//host» glued onto its address
  if (!target.startsWith('/') || target.startsWith('//')) return res.status(400).json({ message: 'bad_path' });

  try {
    const headers: Record<string, string> = {};
    FORWARDED_HEADERS.forEach(name => {
      const value = req.headers[name];
      if (typeof value === 'string') headers[name] = value;
    });
    const token = callerToken(req);
    if (token) headers.authorization = `Bearer ${token}`;
    const forwarded = req.headers['x-forwarded-for'];
    headers['x-forwarded-for'] = (Array.isArray(forwarded) ? forwarded[0] : forwarded) || req.socket?.remoteAddress || '';

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25_000);
    const upstream = await fetch(`${GATEWAY_URL}${target}`, { method: req.method, headers, body: (await readBody(req)) as BodyInit | undefined, redirect: 'manual', signal: controller.signal }).finally(() => clearTimeout(timer));

    res.status(upstream.status);
    const contentType = upstream.headers.get('content-type');
    if (contentType) res.setHeader('content-type', contentType);
    return res.send(Buffer.from(await upstream.arrayBuffer()));
  } catch (error: any) {
    if (error?.message === 'body_too_large') return res.status(413).json({ message: 'body_too_large' });
    // loud on purpose: a silent «not a secretary» answer would hide a gateway that is down
    console.error('[secretary-gw] gateway unreachable', error?.message);
    // a gateway fault must never break the panel for doctors: «not a secretary» is the safe answer
    res.setHeader('x-secretary-gw', 'unavailable');
    if (target.split('?')[0] === '/session') return res.status(200).json({ doctors: [] });
    return res.status(502).json({ message: 'upstream_failed' });
  }
}
