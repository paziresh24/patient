import { getBooks } from '@/common/apis/services/booking/getBooks';
import { getDoctorExpertise } from '@/common/apis/services/doctor/getDoctorExpertise';
import getDisplayDoctorExpertise from '@/common/utils/getDisplayDoctorExpertise';
import { saveOfflineAppointments, toOfflineAppointment } from './storage';

const MAX_PAGES = 3;
const MIN_INTERVAL_MS = 60 * 1000;

let lastSyncAt = 0;
let inFlight: Promise<void> | null = null;

const fetchAllBooks = async () => {
  const books: any[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const response = await getBooks({ page, return_type: 'book' });
    const items = response.status === 204 ? [] : response.data;
    if (!Array.isArray(items) || items.length === 0) break;
    books.push(...items);
  }
  return books;
};

const expertiseOf = async (doctorInfo: any): Promise<string> => {
  if (doctorInfo?.display_expertise) return doctorInfo.display_expertise;
  const first = doctorInfo?.expertises?.[0] ?? (doctorInfo?.slug ? (await getDoctorExpertise(doctorInfo.slug))?.[0] : undefined);
  if (!first) return '';
  return getDisplayDoctorExpertise({
    aliasTitle: first.alias_title!,
    degree: first.degree?.name!,
    expertise: first.expertise?.name!,
  });
};

/**
 * Keeps an on-device copy of the latest appointments so the app can show them with no internet.
 * Silent and best-effort: a failed sync leaves the previous copy untouched.
 */
export const syncOfflineAppointments = (userId: string, { force = false } = {}) => {
  if (inFlight) return inFlight;
  if (!force && Date.now() - lastSyncAt < MIN_INTERVAL_MS) return Promise.resolve();

  inFlight = (async () => {
    const books = await fetchAllBooks();
    const slugs = new Map<string, any>();
    books.forEach(book => book?.doctor_info?.slug && slugs.set(book.doctor_info.slug, book.doctor_info));
    const expertiseBySlug = new Map<string, string>();
    await Promise.all(
      Array.from(slugs.entries()).map(async ([slug, info]) => {
        try {
          expertiseBySlug.set(slug, await expertiseOf(info));
        } catch {
          expertiseBySlug.set(slug, '');
        }
      }),
    );
    saveOfflineAppointments({
      userId,
      savedAt: Date.now(),
      appointments: books.map(book => toOfflineAppointment(book, expertiseBySlug.get(book?.doctor_info?.slug) ?? '')),
    });
    lastSyncAt = Date.now();
  })()
    .catch(() => undefined)
    .finally(() => {
      inFlight = null;
    });

  return inFlight;
};
