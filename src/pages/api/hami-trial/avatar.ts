// TRIAL ONLY (dev server): a person's thumbnail from pic.paziresh24.com on our own origin, because
// that host sends no CORS header and the chat's live DRM layer (hooks/useDrmLiveLayer) can only draw
// an image it may read. Takes an image id, never a URL, so it cannot fetch anything else.
import type { NextApiRequest, NextApiResponse } from 'next';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (process.env.NODE_ENV === 'production') return res.status(404).end();
  const id = String(req.query.id ?? '');
  if (!/^[\w-]{1,64}$/.test(id)) return res.status(400).end();
  try {
    const pic = await fetch(`https://pic.paziresh24.com/api/image/${id}?p=thumb`, { signal: AbortSignal.timeout(5000) });
    const type = pic.headers.get('content-type') ?? '';
    if (!pic.ok || !type.startsWith('image/')) return res.status(404).end();
    res.setHeader('Content-Type', type);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    return res.status(200).send(Buffer.from(await pic.arrayBuffer()));
  } catch {
    return res.status(502).end();
  }
}
