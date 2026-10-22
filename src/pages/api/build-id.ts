import { readFileSync } from 'fs';
import { join } from 'path';
import type { NextApiRequest, NextApiResponse } from 'next';

let buildId: string | undefined;

/** The id of the build this server is running; clients compare it with their own to know they are outdated. */
export default function handler(_req: NextApiRequest, res: NextApiResponse) {
  try {
    buildId ??= readFileSync(join(process.cwd(), '.next', 'BUILD_ID'), 'utf8').trim();
  } catch {
    // dev server or unexpected layout: report unknown, clients then skip warming
  }
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ buildId: buildId ?? null });
}
