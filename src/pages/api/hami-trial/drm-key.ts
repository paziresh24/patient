// TRIAL ONLY (dev server): the content key the chat's live DRM layer encrypts with
// (hooks/useDrmLiveLayer). It is a test key from Google's public widevine_test service, kept on the
// Griffin dev box only; production needs a real Widevine license service.
import { readFileSync } from 'node:fs';
import type { NextApiRequest, NextApiResponse } from 'next';

export default function handler(_req: NextApiRequest, res: NextApiResponse) {
  if (process.env.NODE_ENV === 'production') return res.status(404).end();
  try {
    const { keyId, key, pssh } = JSON.parse(readFileSync('/data/drm-tools/live/key.json', 'utf8'));
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({ keyId, key, pssh });
  } catch {
    return res.status(404).end();
  }
}
