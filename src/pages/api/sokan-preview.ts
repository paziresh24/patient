import { SOKAN_PREVIEWS, sokanPreviewEnabled } from '@/modules/sokanPreview/registry';
import type { NextApiRequest, NextApiResponse } from 'next';

/** Lets the Sokan shot pod discover every preview page of this build (404 elsewhere). */
export default function handler(_req: NextApiRequest, res: NextApiResponse) {
  if (!sokanPreviewEnabled()) return res.status(404).end();
  return res.status(200).json(SOKAN_PREVIEWS);
}
