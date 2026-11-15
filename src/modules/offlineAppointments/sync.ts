import { getBooks } from '@/common/apis/services/booking/getBooks';
import { getDoctorExpertise } from '@/common/apis/services/doctor/getDoctorExpertise';
import getDisplayDoctorExpertise from '@/common/utils/getDisplayDoctorExpertise';
import { getAppointmentDoctor } from '@/common/apis/services/booking/getAppointmentDoctor';
import { picUserImageUrl } from '@/common/utils/picUserImageUrl';
import { readOfflineAppointments, saveOfflineAppointments, toOfflineAppointment } from './storage';

const MAX_PAGES = 3;
const MIN_INTERVAL_MS = 60 * 1000;

const blobToDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

/** Doctor photo as a data URL (the thumbs are ~2 KB). Undefined when it cannot be fetched. */
const fetchAvatar = async (userId: string): Promise<string | undefined> => {
  try {
    const response = await fetch(picUserImageUrl(userId), { mode: 'cors' });
    if (!response.ok) return undefined;
    return await blobToDataUrl(await response.blob());
  } catch {
    return undefined;
  }
};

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

    // Doctor photos: reuse the ones already on the device, fetch only the missing ones.
    const previous = readOfflineAppointments();
    const avatarByUser = new Map<string, string>();
    previous?.appointments.forEach(a => a.doctorUserId && a.avatar && avatarByUser.set(a.doctorUserId, a.avatar));
    const userIdByBook = new Map<string, string>();
    await Promise.all(
      books.map(async book => {
        try {
          const doctor = await getAppointmentDoctor(String(book.book_id));
          if (doctor?.user_id != null && doctor.user_id !== '') userIdByBook.set(String(book.book_id), String(doctor.user_id));
        } catch {
          // no photo for this one
        }
      }),
    );
    await Promise.all(
      Array.from(new Set(userIdByBook.values()))
        .filter(uid => !avatarByUser.has(uid))
        .map(async uid => {
          const avatar = await fetchAvatar(uid);
          if (avatar) avatarByUser.set(uid, avatar);
        }),
    );

    saveOfflineAppointments({
      userId,
      savedAt: Date.now(),
      appointments: books.map(book => {
        const uid = userIdByBook.get(String(book.book_id));
        return toOfflineAppointment(book, expertiseBySlug.get(book?.doctor_info?.slug) ?? '', uid ? { userId: uid, avatar: avatarByUser.get(uid) } : undefined);
      }),
    });
    lastSyncAt = Date.now();
  })()
    .catch(() => undefined)
    .finally(() => {
      inFlight = null;
    });

  return inFlight;
};
