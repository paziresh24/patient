// TRIAL ONLY (dev server): turns a short identifying text (e.g. a national code) into a tiny
// Widevine-encrypted video so the chat can show it on screen while Android screenshots get a black
// box. Uses Google's public widevine_test keys and tools that exist only on the Griffin dev box —
// not for production (that needs a real Widevine license service).
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import type { NextApiRequest, NextApiResponse } from 'next';

const OUT_ROOT = path.join(process.cwd(), 'public', 'hami-trial-drm');
const pending = new Map<string, Promise<void>>();

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const text = String(req.query.t ?? '');
  if (process.env.NODE_ENV === 'production' || !/^[0-9۰-۹]{5,16}$/.test(text)) return res.status(404).end();
  const id = createHash('sha256').update(`hami-drm-trial:${text}`).digest('hex').slice(0, 24);
  const dir = path.join(OUT_ROOT, id);
  if (!existsSync(path.join(dir, 'text.mpd'))) {
    if (!pending.has(id)) {
      pending.set(
        id,
        new Promise<void>((resolve, reject) =>
          execFile('node', ['/data/drm-tools/make.mjs', text, dir], { timeout: 60000 }, (err) => (err ? reject(err) : resolve())),
        ).finally(() => pending.delete(id)),
      );
    }
    try {
      await pending.get(id);
    } catch {
      return res.status(502).json({ error: 'drm build failed' });
    }
  }
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json({ mpd: `/hami-trial-drm/${id}/text.mpd`, license: 'https://cwip-shaka-proxy.appspot.com/no_auth' });
}
