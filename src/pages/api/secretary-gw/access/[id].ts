import type { NextApiRequest, NextApiResponse } from 'next';
import { allow, clientIp, INVITE_LIMIT, IP_LIMIT, USER_LIMIT } from '@/modules/doctorPanel/secretary/server/rateLimit';
import { resolveCaller } from '@/modules/doctorPanel/secretary/server/identity';
import { forgetDoctorToken } from '@/modules/doctorPanel/secretary/server/doctorToken';
import { revoke } from '@/modules/doctorPanel/secretary/server/store';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The doctor cuts a secretary's access. Takes effect on the next call (the grant is checked on every request). */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'DELETE') return res.status(405).json({ message: 'method_not_allowed' });

  if (!allow(`ip:${clientIp(req)}`, IP_LIMIT)) return res.status(429).json({ message: 'too_many_requests' });
  const caller = await resolveCaller(req);
  if (!caller) return res.status(401).json({ message: 'unauthorized' });
  if (!allow(`user:${caller.userId}:access/[id].ts`, USER_LIMIT)) return res.status(429).json({ message: 'too_many_requests' });

  const id = String(req.query.id ?? '');
  if (!UUID.test(id)) return res.status(400).json({ message: 'invalid_id' });

  try {
    const revoked = await revoke(id, caller.userId);
    if (!revoked) return res.status(404).json({ message: 'not_found' });
    forgetDoctorToken(caller.userId);
    return res.status(200).json({ message: 'revoked' });
  } catch (error: any) {
    console.error('[secretary-gw] revoke failed', error?.message);
    return res.status(500).json({ message: 'internal_error' });
  }
}
