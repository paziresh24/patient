import getConfig from 'next/config';

/**
 * Who sees «دستیار» in the doctor's bottom bar (owner, 2026-11-22: «فقط برای یه سری کاربران فعال باشه»).
 * Not a GrowthBook flag: a plain list of user ids, here or in the DOCTOR_ASSISTANT_USER_IDS env
 * (comma separated, read at server start through publicRuntimeConfig — a restart, not a rebuild).
 */
export const DOCTOR_ASSISTANT_USER_IDS: ReadonlyArray<string> = [
  '3313319', // Amirhossein Beigi
  '8978093', // Ghazaleh Motaharinia (her support admin id; owner, 2026-11-22: «برای من و خانم غزاله مطهرنیا رول اوتش کن»)
];

const fromEnv = (): string[] => {
  const raw = String(getConfig()?.publicRuntimeConfig?.DOCTOR_ASSISTANT_USER_IDS ?? '');
  return raw
    .split(',')
    .map(id => id.trim())
    .filter(Boolean);
};

export const isDoctorAssistantUser = (userId?: string | number | null): boolean => {
  if (userId === undefined || userId === null || userId === '') return false;
  const id = String(userId);
  return DOCTOR_ASSISTANT_USER_IDS.includes(id) || fromEnv().includes(id);
};
