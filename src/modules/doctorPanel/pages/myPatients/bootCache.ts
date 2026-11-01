import type { BookListCenter } from './types';

/**
 * Last known centers of the doctor, kept on this device so the page frame can fetch the first day list at once
 * (the real centers request still runs and replaces it).
 */
type Boot = { centers: BookListCenter[]; multiPlatform: boolean; savedAt: number };

const key = (userId: string) => `p24-panel-mypatients-boot:${userId}`;

export const readBootCache = (userId: string): Boot | null => {
  try {
    const parsed = JSON.parse(localStorage.getItem(key(userId)) ?? 'null') as Boot | null;
    return parsed && Array.isArray(parsed.centers) && parsed.centers.length > 0 ? parsed : null;
  } catch {
    return null;
  }
};

export const writeBootCache = (userId: string, centers: BookListCenter[], multiPlatform: boolean) => {
  try {
    if (centers.length === 0) return;
    localStorage.setItem(key(userId), JSON.stringify({ centers, multiPlatform, savedAt: Date.now() }));
  } catch {
    // storage blocked / full
  }
};
