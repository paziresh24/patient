import type { NextApiRequest, NextApiResponse } from 'next';

// Current time from this server's clock, in unix seconds (same unit as a book's `from`).
// no-store: the CDN in front of www must never cache it.
export default function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  return res.status(200).json({ data: { timestamp: Math.floor(Date.now() / 1000) } });
}
