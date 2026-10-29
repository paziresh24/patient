// TRIAL ONLY (dev server): turns a short identifying text (e.g. a national code) into a tiny
// Widevine-encrypted video so the chat can show it on screen while Android screenshots get a black
// box. Uses Google's public widevine_test keys and tools that exist only on the Griffin dev box —
// not for production (that needs a real Widevine license service).
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { NextApiRequest, NextApiResponse } from 'next';

const OUT_ROOT = path.join(process.cwd(), 'public', 'hami-trial-drm');
const pending = new Map<string, Promise<void>>();
const readSize = (dir: string) => {
  try {
    return JSON.parse(readFileSync(path.join(dir, 'size.json'), 'utf8'));
  } catch {
    return {};
  }
};

const COLOR = /^(#[0-9a-f]{6}|rgba?\(\d{1,3}, ?\d{1,3}, ?\d{1,3}(, ?[\d.]+)?\))$/i;
const num = (v: unknown, min: number, max: number, def: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? n : def;
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const text = String(req.query.t ?? '');
  // a number, or one name word (Persian letters, ZWNJ)
  const ok = /^[0-9۰-۹]{5,16}$/.test(text) || /^[\u0600-\u06FF\u200C]{2,30}$/.test(text);
  if (process.env.NODE_ENV === 'production' || !ok) return res.status(404).end();
  const fg = String(req.query.fg ?? ''), bg = String(req.query.bg ?? '');
  const spec = {
    text,
    fg: COLOR.test(fg) ? fg : '#171717',
    bg: COLOR.test(bg) ? bg : '#ffffff',
    size: num(req.query.size, 8, 40, 14),
    lh: num(req.query.lh, 8, 60, 18.75),
    wght: num(req.query.wght, 100, 900, 400),
    scale: num(req.query.scale, 1, 4, 3),
  };
  const id = createHash('sha256').update(`hami-drm-trial:${JSON.stringify(spec)}`).digest('hex').slice(0, 24);
  const dir = path.join(OUT_ROOT, id);
  if (!existsSync(path.join(dir, 'text.mpd'))) {
    if (!pending.has(id)) {
      pending.set(
        id,
        new Promise<void>((resolve, reject) =>
          execFile('node', ['/data/drm-tools/make.mjs', JSON.stringify(spec), dir], { timeout: 60000 }, (err, stdout) => {
            if (err) return reject(err);
            const { w, h, cssW } = JSON.parse(stdout.trim().split('\n').pop() || '{}');
            writeFileSync(path.join(dir, 'size.json'), JSON.stringify({ w, h, cssW, cssH: spec.lh }));
            return resolve();
          }),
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
  return res.status(200).json({ mpd: `/hami-trial-drm/${id}/text.mpd`, license: 'https://cwip-shaka-proxy.appspot.com/no_auth', ...readSize(dir) });
}
