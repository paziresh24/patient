import type { NextApiRequest, NextApiResponse } from 'next';
import { normalizeCell, resolveCaller } from '@/modules/doctorPanel/secretary/server/identity';
import { ALL_SCOPES, invite, listForDoctor } from '@/modules/doctorPanel/secretary/server/store';
import { SecretaryScope } from '@/modules/doctorPanel/secretary/scopes';

/** The doctor's own list of secretaries (GET) and an invitation (POST { cell, scopes? }). Always about the caller. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'no-store');
  const caller = await resolveCaller(req);
  if (!caller) return res.status(401).json({ message: 'unauthorized' });

  try {
    if (req.method === 'GET') return res.status(200).json({ items: await listForDoctor(caller.userId) });

    if (req.method === 'POST') {
      const cell = normalizeCell(req.body?.cell);
      if (!cell) return res.status(400).json({ message: 'invalid_cell' });
      const requested: unknown = req.body?.scopes;
      const scopes = Array.isArray(requested) && requested.length ? requested : ALL_SCOPES;
      if (!scopes.every((scope): scope is SecretaryScope => ALL_SCOPES.includes(scope as SecretaryScope))) return res.status(400).json({ message: 'invalid_scopes' });

      const result = await invite(caller.userId, caller.cell, cell, scopes);
      if (!result.ok) return res.status(result.reason === 'limit' ? 409 : 400).json({ message: result.reason });
      return res.status(201).json({ item: result.row });
    }
    return res.status(405).json({ message: 'method_not_allowed' });
  } catch (error: any) {
    console.error('[secretary-gw] access failed', error?.message);
    return res.status(500).json({ message: 'internal_error' });
  }
}
