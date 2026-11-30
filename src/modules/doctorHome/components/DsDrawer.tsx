'use client';
import ClientOnlyPortal from '@/common/components/layouts/clientOnlyPortal';
import useResponsive from '@/common/hooks/useResponsive';
import classNames from '@/common/utils/classNames';
import { X } from 'lucide-react';
import { ReactNode, createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Drawer, type DialogProps, type WithFadeFromProps, type WithoutFadeFromProps } from 'vaul';
import { ds } from '../designSystem/tokens';
import { prefersReducedMotion } from '../utils/a11y';
import { originTransformOrigin, type OriginRect } from '../utils/sharedElement';
import { SharedElementFlight } from './sharedElementFlight';
import { armDismissClickShield } from '../utils/dismissClickShield';

/** growOnScroll: first stop high enough that the list below is clearly there, then the full sheet. */
const GROW_SNAP_POINTS = [0.86, 1];

/**
 * A growOnScroll sheet hands this to the sheets nested in it. vaul replaces the parent's snap offset with its own
 * transform while a nested sheet is open, so after the child closes the parent sits at full height; the parent
 * then switches its snap state to full too, or the list would stay locked as if it were still at the first stop.
 */
const NestedClosedContext = createContext<(() => void) | null>(null);

/**
 * بالاتر از هدر/ناوبری (z-40/50) و پایین‌تر از `z-infinity` (999) —
 * تا مودال پرداخت و لاگین روی شیت اپ دیده شوند، نه زیر آن.
 */
const DRAWER_BASE_Z = 900;
const DESKTOP_EXIT_MS = 200;
const MOBILE_CLICK_SHIELD_MS = 900;

interface DsDrawerProps {
  /** Mobile: lift the sheet above the on-screen keyboard (vaul repositionInputs). Default off. */
  repositionInputs?: boolean;
  dismissible?: boolean;
  trigger?: ReactNode;
  title?: string;
  description?: string;
  children: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
  /** مودال‌های روی‌هم (stacked): level بالاتر = z-index بالاتر تا overlay روی مودال قبلی بیفته */
  level?: number;
  /** شیت رو ثابت روی ۹۰٪ باز می‌کنه (بدون اندازه‌گیری محتوا — مناسب iframe و محتوای بلند) */
  fullHeight?: boolean;
  /** وقتی این شیت داخل یک شیت دیگر باز میشه (nested) — از Drawer.NestedRoot وال استفاده می‌کنه */
  nested?: boolean;
  /**
   * فقط دسکتاپ: پنل تقریبا تمام‌صفحه می‌شود (اجرای فول‌اسکرین ابزارک) —
   * لبه‌ها به‌خاطر padding دور پنل دیده می‌شوند و کلیک روی پس‌زمینه می‌بندد.
   */
  expanded?: boolean;
  /** کارت مبدأ برای shared-element و origin-aware دسکتاپ */
  originRect?: OriginRect | null;
  /** محتوا خودش `Drawer.Title` قابل‌دیدن دارد (مثل هدر Modal) — عنوان sr-only تکراری ساخته نشود */
  hasVisibleTitle?: boolean;
  /** Panel colour; `grey` for content laid out on the panel's #F2F2F2 page colour (e.g. the reviews page). */
  surface?: 'white' | 'grey';
  /**
   * Mobile: open at ~86% height and grow to full height as the user scrolls/drags the content up
   * (vaul snap points). For long scrolling content such as the reviews page.
   */
  growOnScroll?: boolean;
}

const DesktopDrawerPanel = ({
  title,
  description,
  children,
  className,
  fullHeight,
  expanded,
  level,
  closing,
  onClose,
  originRect,
  surface,
}: {
  title?: string;
  description?: string;
  children: ReactNode;
  className?: string;
  fullHeight?: boolean;
  expanded?: boolean;
  level: number;
  closing: boolean;
  onClose: () => void;
  originRect?: OriginRect | null;
  surface?: 'white' | 'grey';
}) => {
  const isFlush = className?.includes('!p-0');
  const accessibleLabel = title ?? description ?? 'پنجره';
  const overlayZ = DRAWER_BASE_Z + level * 10;
  const panelZ = DRAWER_BASE_Z + 1 + level * 10;
  const panelRef = useRef<HTMLDivElement>(null);
  const [transformOrigin, setTransformOrigin] = useState('50% 40%');
  const useOriginPop = !!originRect && !prefersReducedMotion();

  useLayoutEffect(() => {
    if (!originRect || !panelRef.current) return;
    const r = panelRef.current.getBoundingClientRect();
    setTransformOrigin(
      originTransformOrigin(originRect, { x: r.left, y: r.top, width: r.width, height: r.height }),
    );
  }, [originRect]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0" style={{ zIndex: overlayZ }} dir="rtl">
      <button
        type="button"
        aria-label="بستن"
        className={classNames(
          'absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]',
          closing ? ds.motion.backdropExit : ds.motion.backdropEnter,
        )}
        onPointerDownCapture={() => armDismissClickShield()}
        onClick={onClose}
      />
      <div
        className="pointer-events-none absolute inset-0 flex items-center justify-center p-4 sm:p-5"
        style={{ zIndex: panelZ }}
      >
        <div
          ref={panelRef}
          className={classNames(
            'pointer-events-auto flex w-full items-start gap-3 transition-[max-width] duration-300',
            useOriginPop
              ? closing ? ds.motion.originExit : ds.motion.originEnter
              : closing ? ds.motion.sheetExit : ds.motion.sheetEnter,
            expanded ? 'max-w-[calc(100vw_-_2.5rem)]'
            : fullHeight ? 'max-w-[min(42rem,calc(100vw_-_2.5rem))]'
            : 'max-w-md',
          )}
          style={useOriginPop ? { transformOrigin } : undefined}
          dir="rtl"
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className={classNames(
              'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-slate-600 shadow-md ring-1 ring-slate-200/80 hover:bg-slate-50 hover:text-slate-900',
              ds.motion.surface,
              ds.motion.press,
            )}
          >
            <X className="h-5 w-5" strokeWidth={2} aria-hidden />
          </button>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={accessibleLabel}
            className={classNames(
              'flex min-w-0 flex-1 flex-col overflow-hidden outline-none',
              surface === 'grey' ? 'bg-slate-100' : 'bg-white',
              'rounded-2xl ring-1 ring-slate-200/80 shadow-[0_24px_64px_rgba(23,23,23,0.14)]',
              'transition-[height] duration-300',
              // پشتیبانی مرورگرهای قدیمی (Chrome/WebView <108): بدون @supports، کل قاعده dvh نادیده گرفته می‌شود
              expanded
                ? 'h-[calc(100vh_-_2.5rem)] supports-[height:100dvh]:h-[calc(100dvh_-_2.5rem)]'
                : fullHeight
                ? 'h-[min(88vh,calc(100vh_-_2.5rem))] supports-[height:100dvh]:h-[min(88dvh,calc(100dvh_-_2.5rem))]'
                : 'max-h-[min(85vh,36rem)]',
            )}
          >
            <div
              className={classNames(
                'no-scroll flex min-h-0 flex-col overscroll-contain',
                fullHeight ? 'flex-1 overflow-hidden' : 'overflow-y-auto',
                '[&_*]:[-ms-overflow-style:none] [&_*]:[scrollbar-width:none] [&_*::-webkit-scrollbar]:hidden',
                !isFlush && 'p-4',
                className,
              )}
            >
              {children}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const MobileDrawerPanel = ({
  dismissible,
  title,
  description,
  children,
  className,
  fullHeight,
  level,
  nested,
  trigger,
  mobileOpen,
  onMobileOpenChange,
  onAnimationEnd,
  hasVisibleTitle,
  surface,
  growOnScroll,
  repositionInputs = false,
}: {
  dismissible?: boolean;
  hasVisibleTitle?: boolean;
  surface?: 'white' | 'grey';
  growOnScroll?: boolean;
  repositionInputs?: boolean;
  title?: string;
  description?: string;
  children: ReactNode;
  className?: string;
  fullHeight?: boolean;
  level: number;
  nested?: boolean;
  trigger?: ReactNode;
  mobileOpen: boolean;
  onMobileOpenChange: (open: boolean) => void;
  onAnimationEnd: (open: boolean) => void;
}) => {
  const Root = nested ? Drawer.NestedRoot : Drawer.Root;
  const isFlush = className?.includes('!p-0');
  const accessibleLabel = title ?? description ?? 'پنجره';
  const [snap, setSnap] = useState<number | string | null>(GROW_SNAP_POINTS[0]);
  useEffect(() => {
    if (mobileOpen) setSnap(GROW_SNAP_POINTS[0]);
  }, [mobileOpen]);
  const onNestedClosed = useCallback(() => setSnap(GROW_SNAP_POINTS[GROW_SNAP_POINTS.length - 1]), []);
  const snapProps: (WithFadeFromProps | WithoutFadeFromProps) & Pick<DialogProps, 'activeSnapPoint' | 'setActiveSnapPoint'> = growOnScroll
    ? { snapPoints: GROW_SNAP_POINTS, fadeFromIndex: 0, activeSnapPoint: snap, setActiveSnapPoint: setSnap }
    : {};

  return (
    <Root
      dismissible={dismissible}
      open={mobileOpen}
      onOpenChange={onMobileOpenChange}
      onAnimationEnd={onAnimationEnd}
      handleOnly={false}
      modal
      repositionInputs={repositionInputs}
      {...snapProps}
    >
      {trigger && <Drawer.Trigger asChild>{trigger}</Drawer.Trigger>}
      <Drawer.Portal>
        <Drawer.Overlay
          className="fixed inset-0 bg-black/50"
          style={{ zIndex: DRAWER_BASE_Z + level * 10 }}
          onPointerDownCapture={() => armDismissClickShield()}
        />
        <Drawer.Content
          className={classNames(
            'fixed inset-x-0 bottom-0 flex flex-col rounded-t-[24px] outline-none focus:outline-none focus-visible:outline-none',
            surface === 'grey' ? 'bg-slate-100' : 'bg-white',
            // پیش‌فرض vh + ارتقا با @supports به dvh: اگر هم‌زمان هر دو کلاس ساده می‌آمدند، تیلویند vh را بعد از dvh می‌چید و در مرورگرهای جدید اولویت dvh را خراب می‌کرد.
            // در مرورگرهای قدیمی (< Chrome 108، مثل Huawei Y7 2019 به‌روزنشده) بلوک @supports نادیده گرفته می‌شود و vh ارتفاع را نگه می‌دارد تا لیست اسکرول بماند.
            growOnScroll
              ? 'h-[94vh] max-h-[94vh] supports-[height:100dvh]:h-[94dvh] supports-[height:100dvh]:max-h-[94dvh]'
              : fullHeight
              ? 'h-[90vh] max-h-[90vh] supports-[height:100dvh]:h-[90dvh] supports-[height:100dvh]:max-h-[90dvh]'
              : 'max-h-[90vh] supports-[height:100dvh]:max-h-[90dvh]',
          )}
          style={{ zIndex: DRAWER_BASE_Z + 1 + level * 10 }}
          dir="rtl"
        >
          <div className="flex shrink-0 cursor-grab justify-center pt-3.5 pb-2 active:cursor-grabbing">
            <Drawer.Handle disabled={!dismissible} className={classNames('!h-1 !w-10 !rounded-full transition-transform duration-200 active:scale-95', surface === 'grey' ? '!bg-slate-400' : '!bg-slate-200')} />
          </div>
          <NestedClosedContext.Provider value={growOnScroll ? onNestedClosed : null}>
          <div
            className={classNames(
              'no-scroll flex min-h-0 flex-col overscroll-contain',
              fullHeight ? 'flex-1 overflow-hidden' : 'overflow-y-auto',
              // growOnScroll: until the sheet is at full height the inner list must not scroll, so a swipe up
              // moves the sheet (vaul) instead of the list; at full height the list scrolls as usual.
              growOnScroll && snap !== GROW_SNAP_POINTS[GROW_SNAP_POINTS.length - 1] && '[&_[data-sheet-scroll]]:!overflow-hidden [&_[data-sheet-scroll]]:touch-none',
              '[&_*]:[-ms-overflow-style:none] [&_*]:[scrollbar-width:none] [&_*::-webkit-scrollbar]:hidden',
              !isFlush && 'pb-[max(1rem,env(safe-area-inset-bottom))]',
              className,
            )}
          >
            {children}
          </div>
          </NestedClosedContext.Provider>
          {!hasVisibleTitle && <Drawer.Title className="sr-only">{accessibleLabel}</Drawer.Title>}
          {description ? <Drawer.Description className="sr-only">{description}</Drawer.Description> : null}
        </Drawer.Content>
      </Drawer.Portal>
    </Root>
  );
};

export const DsDrawer = ({
  dismissible = true,
  trigger,
  title,
  description,
  children,
  open = false,
  onOpenChange,
  className,
  level = 0,
  fullHeight = false,
  nested = false,
  expanded = false,
  originRect = null,
  hasVisibleTitle = false,
  surface = 'white',
  growOnScroll = false,
  repositionInputs = false,
}: DsDrawerProps) => {
  const { isDesktop } = useResponsive();
  const parentNestedClosed = useContext(NestedClosedContext);
  const wasOpenRef = useRef(open);
  useEffect(() => {
    if (nested && wasOpenRef.current && !open) parentNestedClosed?.();
    wasOpenRef.current = open;
  }, [nested, open, parentNestedClosed]);
  const [desktopVisible, setDesktopVisible] = useState(false);
  const [desktopClosing, setDesktopClosing] = useState(false);
  const [mobileMounted, setMobileMounted] = useState(open);
  const [mobileOpen, setMobileOpen] = useState(open);
  const [clickShield, setClickShield] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout>>();
  const shieldTimer = useRef<ReturnType<typeof setTimeout>>();
  const isClosingRef = useRef(false);
  const dismissPendingRef = useRef(false);
  const dismissSafetyTimer = useRef<ReturnType<typeof setTimeout>>();
  const openRef = useRef(open);
  const originRef = useRef<OriginRect | null>(originRect);
  const [flightActive, setFlightActive] = useState(false);
  const [flightClosing, setFlightClosing] = useState(false);

  if (originRect) originRef.current = originRect;

  openRef.current = open;
  // Parents pass an inline callback: it must not re-run the open/close effect below, or a parent
  // re-render during the close animation would reopen the sheet.
  const onOpenChangeRef = useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;

  const activateClickShield = useCallback(() => {
    armDismissClickShield(MOBILE_CLICK_SHIELD_MS);
    setClickShield(true);
    clearTimeout(shieldTimer.current);
    shieldTimer.current = setTimeout(() => setClickShield(false), MOBILE_CLICK_SHIELD_MS);
  }, []);

  const finishMobileClose = useCallback(() => {
    if (!dismissPendingRef.current) return;
    const shouldNotifyParent = openRef.current;
    dismissPendingRef.current = false;
    isClosingRef.current = false;
    clearTimeout(dismissSafetyTimer.current);
    if (shouldNotifyParent) {
      activateClickShield();
      onOpenChangeRef.current?.(false);
    }
  }, [activateClickShield]);

  const scheduleDismissSafety = useCallback(() => {
    clearTimeout(dismissSafetyTimer.current);
    dismissSafetyTimer.current = setTimeout(() => finishMobileClose(), 700);
  }, [finishMobileClose]);

  const requestClose = useCallback(() => {
    if (!onOpenChange || !open) return;
    activateClickShield();
    onOpenChange(false);
  }, [activateClickShield, onOpenChange, open]);

  const beginMobileDismiss = useCallback(() => {
    if (!mobileOpen || isClosingRef.current) return;
    isClosingRef.current = true;
    dismissPendingRef.current = true;
    activateClickShield();
    setMobileOpen(false);
    scheduleDismissSafety();
  }, [activateClickShield, mobileOpen, scheduleDismissSafety]);

  const handleMobileOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (nextOpen) {
        if (isClosingRef.current || dismissPendingRef.current || !openRef.current) return;
        setMobileOpen(true);
        return;
      }
      beginMobileDismiss();
    },
    [beginMobileDismiss],
  );

  const handleMobileAnimationEnd = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) {
        finishMobileClose();
        return;
      }
      if (!openRef.current) {
        setMobileOpen(false);
      }
    },
    [finishMobileClose],
  );

  useEffect(() => {
    if (!isDesktop) return;

    if (open) {
      clearTimeout(closeTimer.current);
      setDesktopClosing(false);
      setDesktopVisible(true);
      return;
    }

    if (!desktopVisible) return;

    setDesktopClosing(true);
    closeTimer.current = setTimeout(() => {
      setDesktopVisible(false);
      setDesktopClosing(false);
    }, DESKTOP_EXIT_MS);
  }, [open, isDesktop, desktopVisible]);

  useEffect(() => {
    if (isDesktop) return;

    if (open) {
      // حتی وسط انیمیشن بسته‌شدن، اگر store دوباره open شد باید باز شود
      clearTimeout(dismissSafetyTimer.current);
      dismissPendingRef.current = false;
      isClosingRef.current = false;
      setMobileMounted(true);
      setMobileOpen(true);
      return;
    }

    if (!mobileMounted) return;

    if (!isClosingRef.current) {
      dismissPendingRef.current = true;
      isClosingRef.current = true;
      setMobileOpen(false);
      scheduleDismissSafety();
    }
  }, [open, isDesktop, mobileMounted, scheduleDismissSafety]);

  useEffect(() => {
    if (isDesktop) return;
    if (mobileOpen || !mobileMounted) return;

    const timer = setTimeout(() => {
      setMobileMounted(false);
      dismissPendingRef.current = false;
      isClosingRef.current = false;
    }, 600);

    return () => clearTimeout(timer);
  }, [isDesktop, mobileMounted, mobileOpen]);

  useEffect(() => {
    if (!originRef.current || prefersReducedMotion()) return;
    if (open) {
      setFlightClosing(false);
      setFlightActive(true);
      return;
    }
    if (flightActive) setFlightClosing(true);
  }, [open, flightActive]);

  useEffect(
    () => () => {
      clearTimeout(closeTimer.current);
      clearTimeout(shieldTimer.current);
      clearTimeout(dismissSafetyTimer.current);
    },
    [],
  );

  if (isDesktop) {
    return (
      <>
        {trigger}
        {desktopVisible ? (
          <ClientOnlyPortal selector="body">
            <DesktopDrawerPanel
              title={title}
              description={description}
              className={className}
              fullHeight={fullHeight}
              expanded={expanded}
              level={level}
              closing={desktopClosing}
              originRect={originRef.current}
              onClose={requestClose}
              surface={surface}
            >
              {children}
            </DesktopDrawerPanel>
          </ClientOnlyPortal>
        ) : null}
        {clickShield ? (
          <ClientOnlyPortal selector="body">
            <div className="fixed inset-0 touch-none" style={{ zIndex: 10000 }} aria-hidden />
          </ClientOnlyPortal>
        ) : null}
        <SharedElementFlight
          active={flightActive}
          closing={flightClosing}
          origin={originRef.current}
          isDesktop
          fullHeight={fullHeight}
          onSettled={() => {
            if (flightClosing) {
              setFlightActive(false);
              setFlightClosing(false);
            }
          }}
        />
      </>
    );
  }

  if (!mobileMounted) {
    return <>{trigger}</>;
  }

  return (
    <>
      <ClientOnlyPortal selector="body">
        <MobileDrawerPanel
          dismissible={dismissible}
          title={title}
          description={description}
          className={className}
          fullHeight={fullHeight}
          level={level}
          nested={nested}
          trigger={trigger}
          mobileOpen={mobileOpen}
          onMobileOpenChange={handleMobileOpenChange}
          onAnimationEnd={handleMobileAnimationEnd}
          hasVisibleTitle={hasVisibleTitle}
          surface={surface}
          growOnScroll={growOnScroll}
          repositionInputs={repositionInputs}
        >
          {children}
        </MobileDrawerPanel>
      </ClientOnlyPortal>
      {clickShield ? (
        <ClientOnlyPortal selector="body">
          <div
            className="fixed inset-0 touch-none"
            style={{ zIndex: 10000 }}
            aria-hidden
          />
        </ClientOnlyPortal>
      ) : null}
      <SharedElementFlight
        active={flightActive}
        closing={flightClosing}
        origin={originRef.current}
        isDesktop={false}
        fullHeight={fullHeight}
        onSettled={() => {
          if (flightClosing) {
            setFlightActive(false);
            setFlightClosing(false);
          }
        }}
      />
    </>
  );
};
