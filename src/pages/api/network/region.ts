import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-expect-error geoip-country ships no types
import geoip from 'geoip-country';

// Iranian payment gateways reject non-Iranian IPs, so a foreign IP at checkout almost
// always means the user's VPN is on. Some Iranian mobile ranges are missing from GeoIP
// (e.g. newer MCI blocks) — those resolve to unknown (null) and must never trigger a hint.

const header = (req: NextApiRequest, name: string) => {
  const v = req.headers[name];
  return (Array.isArray(v) ? v[0] : v)?.split(',')[0]?.trim();
};

const clientIp = (req: NextApiRequest) =>
  (header(req, 'ar-real-ip') || header(req, 'x-real-ip') || header(req, 'x-forwarded-for') || req.socket.remoteAddress || '').replace(
    /^::ffff:/,
    '',
  );

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'private, no-store');
  const country: string | undefined = geoip.lookup(clientIp(req))?.country;
  res.status(200).json({ isIran: country ? country === 'IR' : null });
}
