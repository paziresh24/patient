import type { NextApiRequest, NextApiResponse } from 'next';
import { allow, clientIp, INVITE_LIMIT, IP_LIMIT, USER_LIMIT } from '@/modules/doctorPanel/secretary/server/rateLimit';
import { resolveCaller } from '@/modules/doctorPanel/secretary/server/identity';
import { doctorsFor } from '@/modules/doctorPanel/secretary/server/store';

/** Whose secretary is the logged-in user? Anyone who is nobody's secretary just gets an empty list. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ message: 'method_not_allowed' });

  if (!allow(`ip:${clientIp(req)}`, IP_LIMIT)) return res.status(429).json({ message: 'too_many_requests' });
  const caller = await resolveCaller(req);
  if (!caller) return res.status(401).json({ message: 'unauthorized' });
  if (!allow(`user:${caller.userId}:session.ts`, USER_LIMIT)) return res.status(429).json({ message: 'too_many_requests' });

  try {
    const rows = await doctorsFor(caller.userId, caller.cell);
    return res.status(200).json({ doctors: rows.map(row => ({ id: row.doctor_user_id, name: null, scopes: row.scopes })) });
  } catch (error: any) {
    console.error('[secretary-gw] session failed', error?.message);
    // a gateway fault must never break the panel for doctors: «not a secretary» is the safe answer
    return res.status(200).json({ doctors: [] });
  }
}
