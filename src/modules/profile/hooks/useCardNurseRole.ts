import { useEffect, useState } from 'react';
import { useRoleBadgePreview, type VerifiedProviderRole } from '@/modules/profile/utils/providerRolePreview';

/** One lookup per slug for the whole page (a list shows the same person once, but re-mounts on scroll). */
const cache = new Map<string, Promise<VerifiedProviderRole | null>>();

const lookup = (slug: string, firstName: string, lastName: string) => {
  const key = `${slug}|${firstName} ${lastName}`;
  let hit = cache.get(key);
  if (!hit) {
    hit = (async () => {
      const [{ getDoctorMedicalCode }, { fetchVerifiedProviderRole }, { isPlainCouncilNumber }] = await Promise.all([
        import('@/common/apis/services/doctor/getDoctorMedicalCode'),
        import('@/modules/profile/hooks/useVerifiedProviderRole'),
        import('@/modules/profile/utils/providerRolePreview'),
      ]);
      const code = String((await getDoctorMedicalCode(slug)).medical_code ?? '').trim();
      if (!isPlainCouncilNumber(code)) return null;
      return fetchVerifiedProviderRole(code, firstName, lastName);
    })().catch(() => null);
    cache.set(key, hit);
  }
  return hit;
};

/**
 * Search card, personal preview only (`?role_badge_navid=1`): is this card a registry-verified nurse?
 * Off for everyone else: no import, no request. The services load lazily, so the card itself stays light.
 * Mohr matches the whole name, so the title is split at its first word.
 */
export const useCardNurseRole = (slug?: string | null, title?: string | null): VerifiedProviderRole | null => {
  const preview = useRoleBadgePreview();
  const [role, setRole] = useState<VerifiedProviderRole | null>(null);
  const words = String(title ?? '')
    .replace(/^دکتر\s+/, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const firstName = words.length > 1 ? words[0] : '';
  const lastName = words.slice(1).join(' ');
  useEffect(() => {
    if (!preview || !slug || !firstName || !lastName) return setRole(null);
    let alive = true;
    void lookup(slug, firstName, lastName).then(r => alive && setRole(r));
    return () => {
      alive = false;
    };
  }, [preview, slug, firstName, lastName]);
  return role;
};
