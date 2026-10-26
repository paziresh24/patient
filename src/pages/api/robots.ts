import type { NextApiRequest, NextApiResponse } from 'next';
import config from 'next/config';

const { publicRuntimeConfig } = config();

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  const forwardedHost = req.headers['x-forwarded-host'];
  const host = (Array.isArray(forwardedHost) ? forwardedHost[0] : forwardedHost) ?? req.headers.host ?? '';
  const hostname = host.split(',')[0].trim().split(':')[0].toLowerCase();

  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  if (publicRuntimeConfig.NO_INDEX === 'true' || hostname !== 'www.paziresh24.com') {
    return res.send(`User-agent: *\nDisallow: /`);
  }
  return res.send(`User-agent: *\nDisallow: *utm_*\nDisallow: /index.php/user/*\n\nUser-agent: Googlebot-Image\nDisallow: /user_images/*.jpg\n\nSitemap: https://www.paziresh24.com/sitemap-areas.xml`);
}
