import { useSelectedCenterStore } from '@/modules/doctorHome/store/selectedCenter';
import { useSelectedDateStore } from '@/modules/doctorHome/store/selectedDate';
import { shouldShowPrescriptionInsuranceUi } from '@/modules/doctorHome/apis/prescriptionInsurances';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/router';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { isOfflineNow } from '@/modules/offline/mutationGuard';
import { useAppOffline } from '@/modules/offline/useAppOffline';
import {
  completeBookVisit,
  fetchAppointmentsForDay,
  fetchDoctorCentersBookingStatus,
  getBookListCenters,
  getBookSafeCall,
  getDoctorProfile,
  getHamdastWidgets,
  getHolidaysNextYear,
  getInsurances,
  getOnlineVisitCanBooking,
  getOtherAccounts,
  getUserCenterServices,
  getVisitChannels,
  markBookCame,
  VISIT_COMPLETE_DESCRIPTION,
} from '../../apis/myPatients';
import { readBootCache, writeBootCache } from './bootCache';
import { t } from './messages';
import { ONLINE_VISIT_CENTER_ID } from './types';
import type {
  AppointmentBook,
  BookListCenter,
  ExternalPrescriptionLink,
  HamdastWidget,
  Holiday,
  OtherAccountsResponse,
  VisitChannel,
} from './types';
import {
  findOnlineCenter,
  hasAnyInsurance,
  hasMultiPlatformWidget,
  hasPrescriptionsWidget,
  isOnlineCenterSelected,
  parseExternalPrescriptions,
  resolveBookApiId,
  resolveBookCenterId,
  resolveBookSafeCallOutcome,
} from './utils/books';
import type { CenterWithBookingStatus } from './utils/centerStatus';
import { getCalendarViewDayStarts } from './utils/calendar';
import type { CalendarViewMode } from './utils/calendar';
import {
  BookDeepLinkTarget,
  findAppointmentByDeepLink,
  hasBookDeepLinkTarget,
  isValidCenterSelection,
  readBookDeepLinkTarget,
  readSavedCenter,
  resolveCenterKey,
  resolveCenterSelectionByDeepLink,
  writeSavedCenter,
} from './utils/deepLink';
import { getTodayStart, holidayDateToDayStart, isoDateToTs, tsToIsoDate } from './utils/dates';
import { useDoctorGrowthBookAttributes, usePrescriptionV2Enabled } from './utils/growthbookFlags';
import { isActiveOfficeCenter, isBookNotCame, isBookVisitInProgress, listActiveOfficeCenters } from './utils/status';
import { useScreens } from './useScreens';

export type AddPatientCalendarSlot = { dayTimestamp: number; fromTime: string; toTime: string };
export type PageViewMode = 'list' | 'calendar';

export type MyPatientsContextValue = {
  userId: string | null;
  userName?: string;
  userLoading: boolean;
  centersReady: boolean;
  centersError: boolean;
  reloadCenters: () => void;
  centers: BookListCenter[];
  centersWithStatus: CenterWithBookingStatus[];
  refreshCentersStatus: () => void;
  selectedCenter: string | number | 'all';
  setSelectedCenter: (value: string | number | 'all') => void;
  selectedCenterObj: BookListCenter | null;
  selectedDate: number;
  setSelectedDate: (ts: number) => void;
  appointments: AppointmentBook[];
  /** nothing to show yet (first load of this day) */
  loadingBooks: boolean;
  /** showing the previous day while the new one loads */
  booksTransition: boolean;
  booksError: boolean;
  loadAppointments: () => void;
  multiPlatform: boolean;
  showPrescriptions: boolean;
  otherAccounts: OtherAccountsResponse | null;
  canBooking: number;
  updateCanBooking: (value: number) => void;
  onlineServicesLoading: boolean;
  showOnlineToggle: boolean;
  onlineCenter: BookListCenter | null | undefined;
  doctorProfileId: number | string | undefined;
  visitChannels: VisitChannel[];
  externalPrescriptions: ExternalPrescriptionLink[];
  hasInsurances: boolean;
  /** null until the profile medical_code is known */
  prescriptionInsuranceEligible: boolean | null;
  prescriptionV2Enabled: boolean;
  holidays: Holiday[];
  holidayTitleByDay: ReadonlyMap<number, string>;
  isViewingToday: boolean;
  showAddBookButton: boolean;
  canAddBookFromCalendar: boolean;
  emptyListMessage: string;
  pendingVisitIds: ReadonlySet<string>;
  pendingSecureCallIds: ReadonlySet<string>;
  // calendar view
  pageViewMode: PageViewMode;
  setPageViewMode: (mode: PageViewMode) => void;
  calendarView: CalendarViewMode;
  setCalendarView: (view: CalendarViewMode) => void;
  calendarAnchor: number;
  setCalendarAnchor: (ts: number) => void;
  calendarAppointments: AppointmentBook[];
  calendarLoadingDays: ReadonlySet<number>;
  calendarFailedDays: ReadonlySet<number>;
  retryCalendarDay: (dayTs: number) => void;
  handleCalendarSelectDay: (dayTs: number) => void;
  // screens (URL based)
  screen: string | null;
  screenParam: string | null;
  openScreen: (id: string, param?: string | number) => void;
  replaceScreen: (id: string | null, param?: string | number) => void;
  closeScreen: () => void;
  closeAllScreens: () => void;
  // patient / chat / add flow
  selectedBook: AppointmentBook | null;
  hamiChatBook: AppointmentBook | null;
  addPatientCenter: BookListCenter | null;
  addPatientOfficeChoices: BookListCenter[] | null;
  addPatientCalendarSlot: AddPatientCalendarSlot | null;
  handleVisitToggle: (book: AppointmentBook, nextVisiting: boolean) => Promise<void>;
  handleSecureCall: (book: AppointmentBook) => Promise<void>;
  handleOpenPatient: (book: AppointmentBook) => void;
  handleClosePatient: () => void;
  openHamiChat: (book: AppointmentBook) => void;
  closeHamiChat: () => void;
  handleOpenAddPatient: () => void;
  handleOpenAddPatientFromCalendarSlot: (slot: AddPatientCalendarSlot) => void;
  /** an empty calendar slot was tapped: the +New chooser opens first (nelson), the slot waits here */
  pendingCalendarSlot: AddPatientCalendarSlot | null;
  pickCalendarSlot: (slot: AddPatientCalendarSlot) => void;
  /** +New chooser without a slot */
  openAddChooser: () => void;
  clearPendingCalendarSlot: () => void;
  handleCloseAddPatient: () => void;
  handleAddPatientSuccess: (center: BookListCenter) => void;
  patchBook: (bookId: string | number, patch: Partial<AppointmentBook>) => void;
  refreshBookData: () => void;
  statsRefreshKey: number;
};

const MyPatientsContext = createContext<MyPatientsContextValue | null>(null);

export const useMyPatients = (): MyPatientsContextValue => {
  const ctx = useContext(MyPatientsContext);
  if (!ctx) throw new Error('useMyPatients must be used within MyPatientsProvider');
  return ctx;
};

const NOTICE_MODAL_KEY = 'notice-modal';
const BOOKS_ROOT = 'panelMyPatients';
const BOOKS_STALE_MS = 30_000;
const LONG_STALE_MS = 10 * 60_000;
const EMPTY_BOOKS: AppointmentBook[] = [];
const EMPTY_CENTERS: BookListCenter[] = [];
const EMPTY_WIDGETS: HamdastWidget[] = [];
const EMPTY_CHANNELS: VisitChannel[] = [];
const EMPTY_HOLIDAYS: Holiday[] = [];
const EMPTY_STATUS: CenterWithBookingStatus[] = [];

const parseHolidays = (data: unknown): Holiday[] => {
  const raw = data as Holiday[] | { data?: Holiday[]; holidays?: Holiday[] } | null | undefined;
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw?.data)) return raw!.data!;
  if (Array.isArray(raw?.holidays)) return raw!.holidays!;
  return EMPTY_HOLIDAYS;
};

export const MyPatientsProvider = ({ children }: { children: ReactNode }) => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const userInfo = useUserInfoStore(s => s.info);
  const userPending = useUserInfoStore(s => s.pending);
  const storeDate = useSelectedDateStore(s => s.selectedDate);
  const setStoreDate = useSelectedDateStore(s => s.setSelectedDate);
  const storeCenterId = useSelectedCenterStore(s => s.selectedCenterId);
  const setStoreCenter = useSelectedCenterStore(s => s.setSelectedCenterId);

  const userId = userInfo?.id != null ? String(userInfo.id) : null;
  const userLoading = userPending && !userId;

  useDoctorGrowthBookAttributes(userInfo?.id);
  const prescriptionV2Enabled = usePrescriptionV2Enabled();

  const { screen, screenParam, openScreen, replaceScreen, closeScreen, closeAllScreens } = useScreens();

  // ---- bootstrap: widgets, centers (start together; the cached centers of the last visit show at once) ----

  const [boot, setBoot] = useState<ReturnType<typeof readBootCache>>(null);
  useEffect(() => {
    setBoot(userId ? readBootCache(userId) : null);
  }, [userId]);

  const widgetsQuery = useQuery(
    [BOOKS_ROOT, 'widgets', userId],
    () => getHamdastWidgets(userId as string).catch((): HamdastWidget[] => EMPTY_WIDGETS),
    { enabled: !!userId, staleTime: LONG_STALE_MS },
  );
  const widgets = widgetsQuery.data ?? EMPTY_WIDGETS;
  const multiPlatform = widgetsQuery.data ? hasMultiPlatformWidget(widgetsQuery.data) : boot?.multiPlatform ?? false;
  const showPrescriptions = hasPrescriptionsWidget(widgets);
  const externalPrescriptions = useMemo(() => parseExternalPrescriptions(widgets), [widgets]);

  const centersQuery = useQuery(
    [BOOKS_ROOT, 'centers', userId, multiPlatform],
    () => getBookListCenters(userId as string, multiPlatform),
    {
      enabled: !!userId,
      staleTime: 60_000,
      keepPreviousData: true,
      placeholderData: boot && boot.multiPlatform === multiPlatform ? boot.centers : undefined,
      retry: 1,
    },
  );
  const centers = centersQuery.data ?? EMPTY_CENTERS;
  const centersReady = centersQuery.isSuccess || centersQuery.isError;
  const centersError = centersQuery.isError && centersQuery.data == null;
  const centersSig = useMemo(() => centers.map(c => `${c.id}:${resolveCenterKey(c)}`).join(','), [centers]);

  useEffect(() => {
    if (userId && centersQuery.isSuccess && !centersQuery.isPlaceholderData) writeBootCache(userId, centers, multiPlatform);
  }, [userId, centersQuery.isSuccess, centersQuery.isPlaceholderData, centers, multiPlatform]);

  useEffect(() => {
    // offline: the page shows the «بدون اینترنت» state instead of an error toast
    if (centersQuery.isError && !isOfflineNow()) toast.error(t('page', 'centersLoadError'), { id: 'mp-centers-error' });
  }, [centersQuery.isError]);

  // ---- selected center / date -----------------------------------------------------------------

  const initialDeepLink = useRef<BookDeepLinkTarget | null>(null);
  if (initialDeepLink.current == null && router.isReady) initialDeepLink.current = readBookDeepLinkTarget(router.query);
  const deepLinkRef = initialDeepLink;

  const [chosenCenter, setChosenCenter] = useState<string | number | 'all' | null>(null);
  const selectedCenter = useMemo((): string | number | 'all' => {
    if (centers.length === 0) return 'all';
    if (chosenCenter != null && isValidCenterSelection(chosenCenter, centers)) return chosenCenter;
    const linked = resolveCenterSelectionByDeepLink(centers, deepLinkRef.current?.centerId ?? null);
    if (linked != null && isValidCenterSelection(linked, centers)) return linked;
    if (userId) {
      const saved = readSavedCenter(userId);
      if (saved != null && isValidCenterSelection(saved, centers)) return saved;
    }
    // last center of the doctor home (instant default)
    const fromHome = storeCenterId ? centers.find(c => String(c.id) === String(storeCenterId)) : undefined;
    if (fromHome) return resolveCenterKey(fromHome);
    if (centers.length === 1) return resolveCenterKey(centers[0]);
    return 'all';
  }, [centers, chosenCenter, storeCenterId, userId, deepLinkRef]);

  const setSelectedCenter = useCallback(
    (value: string | number | 'all') => {
      setChosenCenter(value);
      if (userId) writeSavedCenter(userId, value);
    },
    [userId],
  );

  const selectedCenterObj = useMemo(
    () => (selectedCenter === 'all' ? null : centers.find(c => String(resolveCenterKey(c)) === String(selectedCenter)) ?? null),
    [centers, selectedCenter],
  );

  // keep the doctor home center store (vacation / holiday marks) in step with the page selection
  useEffect(() => {
    if (!centersReady || centers.length === 0) return;
    setStoreCenter(selectedCenterObj ? String(selectedCenterObj.id) : null);
  }, [centersReady, centers.length, selectedCenterObj, setStoreCenter]);

  const selectedDate = useMemo(() => isoDateToTs(storeDate), [storeDate]);
  const setSelectedDate = useCallback((ts: number) => setStoreDate(tsToIsoDate(ts)), [setStoreDate]);
  const deepDateAppliedRef = useRef(false);
  useEffect(() => {
    if (!router.isReady || deepDateAppliedRef.current) return;
    deepDateAppliedRef.current = true;
    const dateTs = deepLinkRef.current?.dateTs;
    if (dateTs != null) setStoreDate(tsToIsoDate(dateTs));
  }, [router.isReady, deepLinkRef, setStoreDate]);

  const todayStart = getTodayStart();
  const isViewingToday = selectedDate === todayStart;

  // ---- background data (independent, cached) --------------------------------------------------------

  const profileQuery = useQuery([BOOKS_ROOT, 'profile'], getDoctorProfile, { enabled: !!userId, staleTime: LONG_STALE_MS, retry: 1 });
  const prescriptionInsuranceEligible: boolean | null = profileQuery.isSuccess
    ? shouldShowPrescriptionInsuranceUi(String(profileQuery.data?.medical_code ?? '').trim())
    : profileQuery.isError
    ? true
    : null;
  const doctorProfileId = (profileQuery.data as { id?: number | string } | undefined)?.id || undefined;

  const insurancesQuery = useQuery([BOOKS_ROOT, 'insurances'], () => getInsurances().then(hasAnyInsurance), {
    enabled: !!userId && prescriptionInsuranceEligible === true,
    staleTime: LONG_STALE_MS,
    retry: 0,
  });
  const hasInsurances = prescriptionInsuranceEligible === true && insurancesQuery.data === true;

  const otherAccountsQuery = useQuery([BOOKS_ROOT, 'otherAccounts'], () => getOtherAccounts().catch(() => null), {
    enabled: !!userId && centersReady,
    staleTime: LONG_STALE_MS,
  });
  const otherAccounts = otherAccountsQuery.data ?? null;

  const visitChannelsQuery = useQuery([BOOKS_ROOT, 'visitChannels'], () => getVisitChannels().catch(() => EMPTY_CHANNELS), {
    enabled: !!userId && centersReady,
    staleTime: LONG_STALE_MS,
  });
  const visitChannels = visitChannelsQuery.data ?? EMPTY_CHANNELS;

  const holidaysQuery = useQuery([BOOKS_ROOT, 'holidays'], () => getHolidaysNextYear().then(parseHolidays).catch(() => EMPTY_HOLIDAYS), {
    enabled: !!userId,
    staleTime: 60 * 60_000,
  });
  const holidays = holidaysQuery.data ?? EMPTY_HOLIDAYS;
  const holidayTitleByDay = useMemo(() => {
    const map = new Map<number, string>();
    for (const h of holidays) {
      const day = holidayDateToDayStart(h.date);
      if (day == null || map.has(day)) continue;
      map.set(day, typeof h.title === 'string' ? h.title.trim() : '');
    }
    return map;
  }, [holidays]);

  const centerStatusQuery = useQuery(
    [BOOKS_ROOT, 'centerStatus', userId, centersSig],
    () => fetchDoctorCentersBookingStatus(centers),
    { enabled: !!userId && centersReady && centers.length > 0 && !centersQuery.isPlaceholderData, staleTime: 5 * 60_000, retry: 0 },
  );
  const centersWithStatus = centerStatusQuery.data ?? EMPTY_STATUS;
  const refreshCentersStatus = useCallback(() => {
    void queryClient.invalidateQueries([BOOKS_ROOT, 'centerStatus']);
    void queryClient.invalidateQueries([BOOKS_ROOT, 'centers']);
    void queryClient.invalidateQueries([BOOKS_ROOT, 'ucs']);
  }, [queryClient]);

  // first-time notice (online visit with bookable services)
  const noticeCheckedRef = useRef(false);
  useEffect(() => {
    if (noticeCheckedRef.current || !centersReady || centersQuery.isPlaceholderData || centers.length === 0) return;
    noticeCheckedRef.current = true;
    try {
      if (localStorage.getItem(NOTICE_MODAL_KEY)) return;
      localStorage.setItem(NOTICE_MODAL_KEY, 'true');
      if (centers.some(c => String(c.id) === ONLINE_VISIT_CENTER_ID && c.has_bookable_services === true)) {
        replaceScreen('rules');
      }
    } catch {
      // storage blocked
    }
  }, [centersReady, centersQuery.isPlaceholderData, centers, replaceScreen]);

  // ---- online visit status ---------------------------------------------------------------------------

  const onlineCenter = findOnlineCenter(centers);
  const onlineUserCenterId = onlineCenter?.user_center_id;
  const ucsId = onlineUserCenterId != null ? String(onlineUserCenterId) : null;
  const ucsKey = useMemo(() => [BOOKS_ROOT, 'ucs', ucsId], [ucsId]);
  const ucsQuery = useQuery(
    ucsKey,
    async () => {
      try {
        return getOnlineVisitCanBooking(await getUserCenterServices(onlineUserCenterId as string | number));
      } catch {
        return 0;
      }
    },
    { enabled: onlineUserCenterId != null, staleTime: 60_000 },
  );
  const canBooking = ucsQuery.data ?? 0;
  const updateCanBooking = useCallback((value: number) => queryClient.setQueryData(ucsKey, value), [queryClient, ucsKey]);
  const showOnlineToggle = Boolean(isOnlineCenterSelected(selectedCenter, centers) && onlineUserCenterId);
  const onlineServicesLoading = Boolean(showOnlineToggle && ucsQuery.data == null);

  // ---- appointments of a day (shared by the list, the calendar and the stats) --------------------------

  const booksEnabled = !!userId && centersReady && centers.length > 0;
  const dayQuery = useCallback(
    (dayTs: number) => ({
      queryKey: [BOOKS_ROOT, 'books', userId, String(selectedCenter), multiPlatform, centersSig, dayTs],
      queryFn: () => fetchAppointmentsForDay(centers, selectedCenter, dayTs, multiPlatform),
      staleTime: BOOKS_STALE_MS,
    }),
    [userId, selectedCenter, multiPlatform, centersSig, centers],
  );

  const booksQuery = useQuery({ ...dayQuery(selectedDate), enabled: booksEnabled, keepPreviousData: true });
  const appointments = booksQuery.data ?? EMPTY_BOOKS;
  const loadingBooks = booksEnabled ? booksQuery.isLoading : !centersReady;
  const booksTransition = booksQuery.isPreviousData;
  const booksError = booksQuery.isError && booksQuery.data == null;
  const loadAppointments = useCallback(() => void booksQuery.refetch(), [booksQuery]);

  // back online after an offline stretch: reload what failed without waiting for the user to press retry
  const appOffline = useAppOffline();
  const wasOffline = useRef(false);
  useEffect(() => {
    if (appOffline) {
      wasOffline.current = true;
      return;
    }
    if (!wasOffline.current) return;
    wasOffline.current = false;
    if (centersQuery.isError) void centersQuery.refetch();
    if (booksQuery.isError) void booksQuery.refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appOffline]);

  // neighbouring days are fetched while the doctor reads, so day switching feels instant
  useEffect(() => {
    if (!booksEnabled || !booksQuery.isSuccess || booksQuery.isPreviousData) return undefined;
    const timer = window.setTimeout(() => {
      [selectedDate + 86400, selectedDate - 86400].forEach(dayTs => void queryClient.prefetchQuery(dayQuery(dayTs)));
    }, 600);
    return () => window.clearTimeout(timer);
  }, [booksEnabled, booksQuery.isSuccess, booksQuery.isPreviousData, selectedDate, dayQuery, queryClient]);

  // ---- calendar view ---------------------------------------------------------------------------------

  const [pageViewMode, setPageViewMode] = useState<PageViewMode>('list');
  const [calendarView, setCalendarView] = useState<CalendarViewMode>('week');
  const [calendarAnchor, setCalendarAnchor] = useState(getTodayStart());

  const calendarDays = useMemo(
    () => (pageViewMode === 'calendar' ? Array.from(new Set(getCalendarViewDayStarts(calendarAnchor, calendarView))) : []),
    [pageViewMode, calendarAnchor, calendarView],
  );
  const calendarQueries = useQueries({
    queries: calendarDays.map(dayTs => ({ ...dayQuery(dayTs), enabled: booksEnabled })),
  });
  const calendarSignature = calendarQueries.map(q => `${q.dataUpdatedAt}${q.status}`).join('|');
  const calendarAppointments = useMemo(() => {
    const all = calendarQueries.flatMap(q => q.data ?? EMPTY_BOOKS);
    return all.sort((a, b) => (a.from ?? 0) - (b.from ?? 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calendarSignature]);
  const calendarLoadingDays = useMemo(() => {
    const set = new Set<number>();
    calendarQueries.forEach((q, i) => {
      if (!centersReady || (booksEnabled && q.isLoading)) set.add(calendarDays[i]);
    });
    return set;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calendarSignature, calendarDays, centersReady, booksEnabled]);
  const calendarFailedDays = useMemo(() => {
    const set = new Set<number>();
    calendarQueries.forEach((q, i) => {
      if (q.isError && q.data == null) set.add(calendarDays[i]);
    });
    return set;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calendarSignature, calendarDays]);
  const retryCalendarDay = useCallback(
    (dayTs: number) => {
      const index = calendarDays.indexOf(dayTs);
      if (index >= 0) void calendarQueries[index]?.refetch();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [calendarDays, calendarSignature],
  );

  const handlePageViewModeChange = useCallback(
    (mode: PageViewMode) => {
      if (mode === 'calendar') setCalendarAnchor(selectedDate);
      setPageViewMode(mode);
    },
    [selectedDate],
  );
  const handleCalendarSelectDay = useCallback(
    (dayTs: number) => {
      setCalendarAnchor(dayTs);
      setSelectedDate(dayTs);
    },
    [setSelectedDate],
  );

  // ---- books: optimistic patches, refresh ------------------------------------------------------------

  const openedBooks = useRef(new Map<string, AppointmentBook>());
  const [statsRefreshKey, setStatsRefreshKey] = useState(0);

  const patchBook = useCallback(
    (bookId: string | number, patch: Partial<AppointmentBook>) => {
      const id = String(bookId);
      queryClient.setQueriesData<AppointmentBook[]>([BOOKS_ROOT, 'books'], old =>
        old ? old.map(b => (String(b.id) === id ? { ...b, ...patch } : b)) : old,
      );
      const opened = openedBooks.current.get(id);
      if (opened) openedBooks.current.set(id, { ...opened, ...patch });
    },
    [queryClient],
  );

  const refreshBookData = useCallback(() => {
    void queryClient.invalidateQueries([BOOKS_ROOT, 'books']);
    setStatsRefreshKey(k => k + 1);
  }, [queryClient]);

  // ---- visit start / end, secure call --------------------------------------------------------------------

  const [pendingVisitIds, setPendingVisitIds] = useState<ReadonlySet<string>>(() => new Set());
  const [pendingSecureCallIds, setPendingSecureCallIds] = useState<ReadonlySet<string>>(() => new Set());

  const setIdPending = (setter: typeof setPendingVisitIds) => (bookId: string | number, pending: boolean) => {
    const id = String(bookId);
    setter(prev => {
      const next = new Set(prev);
      if (pending) next.add(id);
      else next.delete(id);
      return next;
    });
  };
  const setVisitPending = useMemo(() => setIdPending(setPendingVisitIds), []);
  const setSecureCallPending = useMemo(() => setIdPending(setPendingSecureCallIds), []);

  const handleVisitToggle = useCallback(
    async (book: AppointmentBook, nextVisiting: boolean) => {
      if (pendingVisitIds.has(String(book.id))) return;
      const prevStatus = book.book_status;
      const prevDescription = book.description;
      const prevCenterId = book.center_id;
      setVisitPending(book.id, true);

      if (nextVisiting) {
        if (!isBookNotCame(book)) {
          setVisitPending(book.id, false);
          return;
        }
        patchBook(book.id, { book_status: 'not_visited' });
        try {
          await markBookCame(book.id);
          toast.success(t('page', 'visitStartSuccess'));
        } catch {
          patchBook(book.id, { book_status: prevStatus });
          toast.error(t('page', 'visitStartError'));
        } finally {
          setVisitPending(book.id, false);
        }
        return;
      }

      if (!isBookVisitInProgress(book)) {
        setVisitPending(book.id, false);
        return;
      }

      const centerId = resolveBookCenterId(book, centers) ?? (book.center_id != null ? String(book.center_id) : null);
      const bookId = resolveBookApiId(book);
      if (!centerId) {
        setVisitPending(book.id, false);
        toast.error(t('page', 'centerIdMissing'));
        return;
      }
      if (!bookId) {
        setVisitPending(book.id, false);
        toast.error(t('page', 'bookIdMissing'));
        return;
      }

      patchBook(book.id, { book_status: 'visited', description: VISIT_COMPLETE_DESCRIPTION, center_id: centerId });
      try {
        await completeBookVisit(centerId, bookId);
        toast.success(t('page', 'visitEndSuccess'));
      } catch {
        patchBook(book.id, { book_status: prevStatus, description: prevDescription, center_id: prevCenterId });
        toast.error(t('page', 'visitEndError'));
      } finally {
        setVisitPending(book.id, false);
      }
    },
    [patchBook, centers, pendingVisitIds, setVisitPending],
  );

  const handleSecureCall = useCallback(
    async (book: AppointmentBook) => {
      if (pendingSecureCallIds.has(String(book.id))) return;
      setSecureCallPending(book.id, true);
      try {
        const outcome = resolveBookSafeCallOutcome(await getBookSafeCall(book.id));
        if (outcome.type === 'dial') {
          window.location.href = `tel:${outcome.phone}`;
        } else if (outcome.type === 'success') {
          toast.success(outcome.message || t('patient', 'secureCallStarted'));
        } else if (outcome.type === 'failure') {
          toast.error(outcome.message || t('patient', 'secureCallError'));
        } else {
          toast(t('patient', 'secureCallUnavailable'));
        }
      } catch {
        toast.error(t('patient', 'secureCallError'));
      } finally {
        setSecureCallPending(book.id, false);
      }
    },
    [pendingSecureCallIds, setSecureCallPending],
  );

  // ---- patient screen / chat screen ---------------------------------------------------------------------

  const findBook = useCallback(
    (id: string | null): AppointmentBook | null => {
      if (!id) return null;
      return (
        appointments.find(b => String(b.id) === id) ??
        calendarAppointments.find(b => String(b.id) === id) ??
        openedBooks.current.get(id) ??
        null
      );
    },
    [appointments, calendarAppointments],
  );

  const selectedBook = screen === 'patient' || screen === 'block' || screen === 'insurance' || screen === 'nationalCode' || screen === 'otp' ? findBook(screenParam) : null;
  const hamiChatBook = screen === 'chat' ? findBook(screenParam) : null;

  const handleOpenPatient = useCallback(
    (book: AppointmentBook) => {
      openedBooks.current.set(String(book.id), book);
      openScreen('patient', book.id);
    },
    [openScreen],
  );
  const handleClosePatient = useCallback(() => closeAllScreens(), [closeAllScreens]);
  const openHamiChat = useCallback(
    (book: AppointmentBook) => {
      openedBooks.current.set(String(book.id), book);
      openScreen('chat', book.id);
    },
    [openScreen],
  );
  const closeHamiChat = useCallback(() => closeScreen(), [closeScreen]);

  // ?book_id= / ?ref_id= deep link opens the patient screen once the day list is loaded
  const deepLinkHandledRef = useRef(false);
  useEffect(() => {
    const target = deepLinkRef.current;
    if (!target || !centersReady || loadingBooks || deepLinkHandledRef.current || !hasBookDeepLinkTarget(target)) return;
    deepLinkHandledRef.current = true;
    const book = findAppointmentByDeepLink(appointments, target);
    if (book) handleOpenPatient(book);
  }, [appointments, centersReady, loadingBooks, handleOpenPatient, deepLinkRef]);

  // ---- add appointment ----------------------------------------------------------------------------------

  const [addPatientCenter, setAddPatientCenter] = useState<BookListCenter | null>(null);
  const [addPatientOfficeChoices, setAddPatientOfficeChoices] = useState<BookListCenter[] | null>(null);
  const [addPatientCalendarSlot, setAddPatientCalendarSlot] = useState<AddPatientCalendarSlot | null>(null);

  const showAddBookButton = useMemo(
    () => selectedCenter !== 'all' && !!selectedCenterObj && isActiveOfficeCenter(selectedCenterObj),
    [selectedCenter, selectedCenterObj],
  );
  const canAddBookFromCalendar = useMemo(() => {
    const offices = listActiveOfficeCenters(centers);
    if (offices.length === 0) return false;
    if (selectedCenter !== 'all' && selectedCenterObj) return isActiveOfficeCenter(selectedCenterObj);
    return true;
  }, [centers, selectedCenter, selectedCenterObj]);

  const handleOpenAddPatient = useCallback(() => {
    if (!selectedCenterObj || !isActiveOfficeCenter(selectedCenterObj)) return;
    setAddPatientCalendarSlot(null);
    setAddPatientCenter(selectedCenterObj);
    setAddPatientOfficeChoices(null);
    if (screen === 'addNew') replaceScreen('add');
    else openScreen('add');
  }, [selectedCenterObj, screen, openScreen, replaceScreen]);

  const [pendingCalendarSlot, setPendingCalendarSlot] = useState<AddPatientCalendarSlot | null>(null);
  const pickCalendarSlot = useCallback(
    (slot: AddPatientCalendarSlot) => {
      setPendingCalendarSlot(slot);
      openScreen('addNew');
    },
    [openScreen],
  );
  const clearPendingCalendarSlot = useCallback(() => setPendingCalendarSlot(null), []);
  const openAddChooser = useCallback(() => {
    setPendingCalendarSlot(null);
    openScreen('addNew');
  }, [openScreen]);

  const handleOpenAddPatientFromCalendarSlot = useCallback(
    (slot: AddPatientCalendarSlot) => {
      setPendingCalendarSlot(null);
      const offices = listActiveOfficeCenters(centers);
      if (offices.length === 0) return;
      setAddPatientCalendarSlot(slot);
      if (selectedCenter !== 'all' && selectedCenterObj && isActiveOfficeCenter(selectedCenterObj)) {
        setAddPatientCenter(selectedCenterObj);
        setAddPatientOfficeChoices(null);
      } else if (offices.length === 1) {
        setAddPatientCenter(offices[0]);
        setAddPatientOfficeChoices(null);
      } else {
        setAddPatientCenter(null);
        setAddPatientOfficeChoices(offices);
      }
      if (screen === 'addNew') replaceScreen('add');
      else openScreen('add');
    },
    [centers, selectedCenter, selectedCenterObj, screen, openScreen, replaceScreen],
  );

  const handleCloseAddPatient = useCallback(() => {
    closeAllScreens();
    setAddPatientCalendarSlot(null);
    setAddPatientCenter(null);
    setAddPatientOfficeChoices(null);
  }, [closeAllScreens]);

  const handleAddPatientSuccess = useCallback(
    (center: BookListCenter) => {
      const key = resolveCenterKey(center);
      setChosenCenter(key);
      if (userId) writeSavedCenter(userId, key);
      refreshBookData();
    },
    [userId, refreshBookData],
  );

  const emptyListMessage = useMemo(() => {
    if (isOnlineCenterSelected(selectedCenter, centers)) return t('page', 'emptyOnline');
    if (selectedCenter === 'all') return t('page', 'emptyAll');
    return t('page', 'emptyCenter');
  }, [selectedCenter, centers]);

  const value: MyPatientsContextValue = {
    userId,
    userName: userInfo?.name,
    userLoading,
    centersReady,
    centersError,
    reloadCenters: () => void centersQuery.refetch(),
    centers,
    centersWithStatus,
    refreshCentersStatus,
    selectedCenter,
    setSelectedCenter,
    selectedCenterObj,
    selectedDate,
    setSelectedDate,
    appointments,
    loadingBooks,
    booksTransition,
    booksError,
    loadAppointments,
    multiPlatform,
    showPrescriptions,
    otherAccounts,
    canBooking,
    updateCanBooking,
    onlineServicesLoading,
    showOnlineToggle,
    onlineCenter,
    doctorProfileId,
    visitChannels,
    externalPrescriptions,
    hasInsurances,
    prescriptionInsuranceEligible,
    prescriptionV2Enabled,
    holidays,
    holidayTitleByDay,
    isViewingToday,
    showAddBookButton,
    canAddBookFromCalendar,
    emptyListMessage,
    pendingVisitIds,
    pendingSecureCallIds,
    pageViewMode,
    setPageViewMode: handlePageViewModeChange,
    calendarView,
    setCalendarView,
    calendarAnchor,
    setCalendarAnchor,
    calendarAppointments,
    calendarLoadingDays,
    calendarFailedDays,
    retryCalendarDay,
    handleCalendarSelectDay,
    screen,
    screenParam,
    openScreen,
    replaceScreen,
    closeScreen,
    closeAllScreens,
    selectedBook,
    hamiChatBook,
    addPatientCenter,
    addPatientOfficeChoices,
    addPatientCalendarSlot,
    handleVisitToggle,
    handleSecureCall,
    handleOpenPatient,
    handleClosePatient,
    openHamiChat,
    closeHamiChat,
    handleOpenAddPatient,
    handleOpenAddPatientFromCalendarSlot,
    pendingCalendarSlot,
    pickCalendarSlot,
    openAddChooser,
    clearPendingCalendarSlot,
    handleCloseAddPatient,
    handleAddPatientSuccess,
    patchBook,
    refreshBookData,
    statsRefreshKey,
  };

  return <MyPatientsContext.Provider value={value}>{children}</MyPatientsContext.Provider>;
};
