// TRIAL ONLY (dev server): draws the identifying bits of one chat bubble (patient name, national
// code, tracking code…) into a tiny Widevine-encrypted video so the chat shows them on screen while
// Android screenshots get black boxes. Uses Google's public widevine_test keys and tools that exist
// only on the Griffin dev box — not for production (that needs a real Widevine license service).
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import type { NextApiRequest, NextApiResponse } from 'next';

const OUT_ROOT = path.join(process.cwd(), 'public', 'hami-trial-drm');
const pending = new Map<string, Promise<void>>();

const COLOR = /^(#[0-9a-f]{6}|rgba?\(\d{1,3}, ?\d{1,3}, ?\d{1,3}(, ?[\d.]+)?\))$/i;
// a number (digits with spaces or dashes), or one name word (Persian letters, ZWNJ)
const TEXT = /^([0-9۰-۹٠-٩][0-9۰-۹٠-٩  \-–]{3,30}|[؀-ۿ‌]{2,30})$/;
const num = (v: unknown, min: number, max: number, def: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? n : def;
};
const round = (n: number) => Math.round(n * 100) / 100;

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (process.env.NODE_ENV === 'production' || req.method !== 'POST') return res.status(404).end();
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  const w = num(body.w, 1, 600, 0), h = num(body.h, 1, 400, 0);
  const items = Array.isArray(body.items) ? body.items.slice(0, 12) : [];
  if (!w || !h || !items.length || !items.every((i: any) => TEXT.test(String(i?.t ?? '')))) return res.status(400).end();
  const spec = {
    w: round(w),
    h: round(h),
    fg: COLOR.test(String(body.fg)) ? String(body.fg) : '#171717',
    bg: COLOR.test(String(body.bg)) ? String(body.bg) : '#ffffff',
    size: num(body.size, 8, 40, 14),
    wght: num(body.wght, 100, 900, 400),
    scale: num(body.scale, 1, 4, 3),
    items: items.map((i: any) => ({ t: String(i.t), x: round(num(i.x, -10, 600, 0)), b: round(num(i.b, -10, 400, 0)) })),
  };
  const id = createHash('sha256').update(`hami-drm-trial:${JSON.stringify(spec)}`).digest('hex').slice(0, 24);
  const dir = path.join(OUT_ROOT, id);
  if (!existsSync(path.join(dir, 'text.mpd'))) {
    if (!pending.has(id)) {
      pending.set(
        id,
        new Promise<void>((resolve, reject) =>
          execFile('node', ['/data/drm-tools/make.mjs', JSON.stringify(spec), dir], { timeout: 60000 }, (err) =>
            err ? reject(err) : resolve(),
          ),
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
