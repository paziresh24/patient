import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import path from 'path';
import type { NextApiRequest, NextApiResponse } from 'next';

// Dev-only inbox for the on-phone comment tool (src/common/devtools/DevCommentTool.tsx). Never answers outside `next dev`.
const DIR = path.join(process.cwd(), '.dev-comments');
const FILE = path.join(DIR, 'comments.jsonl');

const readAll = () =>
  existsSync(FILE)
    ? readFileSync(FILE, 'utf8')
        .split('\n')
        .filter(Boolean)
        .map(line => JSON.parse(line))
    : [];

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (process.env.NODE_ENV !== 'development') return res.status(404).end();
  res.setHeader('Cache-Control', 'no-store');
  if (!existsSync(DIR)) mkdirSync(DIR, { recursive: true });

  if (req.method === 'GET') return res.status(200).json({ comments: readAll() });

  if (req.method === 'POST') {
    const body = req.body ?? {};
    if (typeof body.comment !== 'string' || !body.comment.trim()) return res.status(400).json({ error: 'empty comment' });
    const entry = { id: `c${Date.now().toString(36)}`, status: 'open', createdAt: new Date().toISOString(), ...body };
    appendFileSync(FILE, `${JSON.stringify(entry)}\n`);
    return res.status(200).json({ comment: entry });
  }

  if (req.method === 'DELETE') {
    const id = String(req.query.id ?? '');
    writeFileSync(
      FILE,
      readAll()
        .filter(c => c.id !== id)
        .map(c => JSON.stringify(c))
        .join('\n') + '\n',
    );
    return res.status(200).json({ ok: true });
  }

  return res.status(405).end();
}
