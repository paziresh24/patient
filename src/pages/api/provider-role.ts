import type { NextApiRequest, NextApiResponse } from 'next';
import { getDoctorMedicalCode } from '@/common/apis/services/doctor/getDoctorMedicalCode';
import { getProviderRoleServer } from '@/modules/profile/functions/getProviderRoleServer';

/**
 * Booking page: one call to our own server instead of two from the browser (drprofile code, then Mohr).
 * The server reads the code by slug and answers from the shared per-pod cache (getProviderRoleServer).
 * Answer: `{ resolved, role }`; resolved=false → unknown → the page shows no badge (never a guess).
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ resolved: false, role: null });
  }
  const one = (v: unknown) => String(Array.isArray(v) ? v[0] : v ?? '').trim().slice(0, 200);
  const slug = one(req.query.slug);
  const firstName = one(req.query.first_name);
  const lastName = one(req.query.last_name);
  if (!slug || !firstName || !lastName) {
    res.setHeader('Cache-Control', 'public, max-age=300');
    return res.status(200).json({ resolved: true, role: null });
  }
  try {
    const { medical_code } = await getDoctorMedicalCode(slug);
    const answer = await getProviderRoleServer({ code: medical_code, firstName, lastName }, { timeoutMs: 2500 });
    // Definite answers are shared (CDN + browser); an unknown one is not kept, so the next visit asks again.
    res.setHeader('Cache-Control', answer.resolved ? 'public, max-age=3600, s-maxage=86400' : 'no-store');
    return res.status(200).json(answer);
  } catch {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({ resolved: false, role: null });
  }
}
