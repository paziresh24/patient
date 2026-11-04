import { useEffect, useRef, useState } from 'react';
import { getCachedInsuranceType } from '../../../../apis/myPatients';
import {
  fetchPrescriptionV2Button,
  fetchPrescriptionV2PatientButton,
  parsePatientInsuranceType,
  toPrescriptionTrackingEntry,
} from '../../../../apis/myPatientsPrescription';
import type { PatientInsuranceType, PrescriptionTrackingEntry } from '../../../../apis/myPatientsPrescription';
import type { AppointmentBook, BookListCenter } from '../../types';
import {
  prescriptionV2ButtonCacheKey,
  readPrescriptionV2ButtonCache,
  resolvePrescriptionV2LoadGate,
  writePrescriptionV2ButtonCache,
} from './utils';

export type { PrescriptionTrackingEntry };
export type PrescriptionTrackingByBook = ReadonlyMap<string, PrescriptionTrackingEntry>;

const CONCURRENCY = 4;
const PREFETCH_IDLE_MS = 400;

/**
 * کد رهگیری نسخهٔ هر نوبت (برای نشان کنار ردیف) — پیش‌واکشی دکمهٔ نسخه با ۴ درخواست هم‌زمان در زمان بیکاری.
 * Port of nelson's usePrescriptionTrackingByBook. `enabled=false` (e.g. psychologist) → empty map, no requests.
 */
export function usePrescriptionTrackingByBook(
  books: AppointmentBook[],
  centers: BookListCenter[],
  selectedCenter: string | number | 'all' | null = null,
  enabled = true,
): PrescriptionTrackingByBook {
  const [map, setMap] = useState<Map<string, PrescriptionTrackingEntry>>(() => new Map());
  const mapRef = useRef<PrescriptionTrackingByBook>(new Map());
  mapRef.current = map;
  const genRef = useRef(0);

  useEffect(() => {
    if (!enabled || books.length === 0 || centers.length === 0) {
      setMap(prev => (prev.size === 0 ? prev : new Map()));
      return undefined;
    }

    const gen = ++genRef.current;
    const publish = (m: Map<string, PrescriptionTrackingEntry>) => {
      mapRef.current = m;
      setMap(m);
    };
    const next = new Map<string, PrescriptionTrackingEntry>();

    const jobs = books
      .map(book => {
        const gate = resolvePrescriptionV2LoadGate({ book, centers, selectedCenterId: selectedCenter });
        if (!gate.canLoad || !gate.centerId || !gate.fetchMode) return null;
        const bookId = String(book.id);
        const cacheKey = prescriptionV2ButtonCacheKey({
          mode: gate.fetchMode,
          id: gate.fetchMode === 'patient' ? `${gate.nationalCode}:${bookId}` : bookId,
          centerId: String(gate.centerId),
        });
        return { book, gate, bookId, cacheKey };
      })
      .filter((j): j is NonNullable<typeof j> => j != null);

    const bookIds = new Set(jobs.map(j => j.bookId));
    // کدهای قبلاً نشان‌داده‌شدهٔ همین نوبت‌ها تا نفی صریح API می‌مانند
    for (const [id, entry] of Array.from(mapRef.current.entries())) {
      if (bookIds.has(id)) next.set(id, entry);
    }
    for (const job of jobs) {
      const cached = readPrescriptionV2ButtonCache(job.cacheKey);
      const entry = cached ? toPrescriptionTrackingEntry(cached) : null;
      if (entry) next.set(job.bookId, entry);
    }
    if (next.size > 0) publish(new Map(next));

    let cancelled = false;
    let idleTimer: ReturnType<typeof setTimeout> | null = null;
    let idleHandle: number | null = null;

    const runPrefetch = () => {
      if (cancelled || gen !== genRef.current) return;
      let cursor = 0;

      const runOne = async (job: (typeof jobs)[number]): Promise<void> => {
        // بیمهٔ بیمار اول — تا درخواست دکمه با insuranceType درست زده شود
        let insuranceType: PatientInsuranceType | null = null;
        if (job.gate.nationalCode) {
          try {
            const ins = (await getCachedInsuranceType(job.gate.nationalCode)) as { Insurance?: unknown; name?: unknown } | null;
            insuranceType = parsePatientInsuranceType(String(ins?.Insurance ?? ins?.name ?? ''));
          } catch {
            /* بدون insuranceType ادامه بده */
          }
        }
        const already = readPrescriptionV2ButtonCache(job.cacheKey);
        const cachedEntry = already ? toPrescriptionTrackingEntry(already) : null;
        if (cachedEntry) {
          if (cancelled || gen !== genRef.current) return;
          next.set(job.bookId, cachedEntry);
          publish(new Map(next));
          return;
        }
        try {
          const button =
            job.gate.fetchMode === 'patient'
              ? await fetchPrescriptionV2PatientButton({
                  nationalCode: job.gate.nationalCode,
                  centerId: job.gate.centerId!,
                  externalVisitId: job.book.id,
                  insuranceType,
                })
              : await fetchPrescriptionV2Button({
                  bookingId: job.book.id,
                  patientNationalCode: job.gate.nationalCode,
                  centerId: job.gate.centerId!,
                  insuranceType,
                });
          writePrescriptionV2ButtonCache(job.cacheKey, button);
          // کلید شیت جزئیات پسوند type دارد — با همان جواب گرم می‌شود
          writePrescriptionV2ButtonCache(`${job.cacheKey}:${insuranceType ?? 'any'}`, button);
          const entry = toPrescriptionTrackingEntry(button);
          if (gen !== genRef.current) return;
          if (entry) {
            next.set(job.bookId, entry);
            publish(new Map(next));
          } else if (next.has(job.bookId)) {
            next.delete(job.bookId);
            publish(new Map(next));
          }
        } catch {
          /* silent */
        }
      };

      const worker = async () => {
        while (cursor < jobs.length && gen === genRef.current && !cancelled) {
          const job = jobs[cursor++];
          await runOne(job);
        }
      };

      void Promise.all(Array.from({ length: Math.min(CONCURRENCY, jobs.length) }, () => worker()));
    };

    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      idleHandle = w.requestIdleCallback(() => runPrefetch(), { timeout: PREFETCH_IDLE_MS + 800 });
    } else {
      idleTimer = setTimeout(runPrefetch, PREFETCH_IDLE_MS);
    }

    return () => {
      cancelled = true;
      genRef.current += 1;
      if (idleTimer) clearTimeout(idleTimer);
      if (idleHandle != null && typeof w.cancelIdleCallback === 'function') w.cancelIdleCallback(idleHandle);
    };
  }, [books, centers, selectedCenter, enabled]);

  return map;
}
