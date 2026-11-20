import Card from '@/common/components/atom/card';
import Chips from '@/common/components/atom/chips';
import Modal from '@/common/components/atom/modal';
import Text from '@/common/components/atom/text';
import { ChevronIcon } from '@/common/components/icons/chevron';
import SearchIcon from '@/common/components/icons/search';
import TextField from '@/common/components/atom/textField';
import useModal from '@/common/hooks/useModal';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { MouseEvent as ReactMouseEvent, ReactNode, useEffect, useRef, useState } from 'react';
import { useLandingOwnDesign } from './landingDesign';
import dynamic from 'next/dynamic';
const LandingSiteSearch = dynamic(() => import('./landingSiteSearch'));
import { SEE_ALL } from './landingContent';
import { buildSearchBoxUrl, SEARCH_BOX_REF } from '../../functions/searchBoxUrl';

/** Chip size of every landing box: about 40px tall for a thumb (UX review 2026-10-29: 30px was too small). */
export const CHIP = '!py-2.5 !px-3.5 !text-sm';
/**
 * Our preview link only (mobile review 2026-11-11): a sideways row inside a white box runs to the box's own edge instead of
 * being cut in the middle of its padding (a chip sliced by a straight line 16px before the edge); snapping keeps the same
 * start. Desktop: as before (its arrows sit on the box edge).
 */
export const BLEED =
  '[&_[data-testid=landing-scroller]]:-mx-2 [&_[data-testid=landing-scroller]]:px-2 [&_[data-testid=landing-scroller]]:scroll-px-2 md:[&_[data-testid=landing-scroller]]:mx-0 md:[&_[data-testid=landing-scroller]]:px-0';
/**
 * Our design, thirteenth round (2026-11-20): one white canvas, no card around a section — a section is its title and its
 * content, apart from the next by space; only what is tapped keeps a frame (1px border, 8px corners). The sections sit
 * flush with the search box's edges (8px from the screen) on phones, so a sideways strip (BLEED) runs to the screen's edge.
 */
export const FLAT = '!p-0 !bg-transparent !rounded-none !shadow-none';
/** our design: the frame of a thing that is tapped (a doctor card, a row, a cell) */
export const TAP_FRAME = 'bg-white border border-slate-200 rounded-lg';
/** our design, the top's small chip (owner 2026-11-19, his mock): 32px, 13px, thin grey border, modest corners */
export const TOP_PILL =
  'flex items-center gap-1.5 h-8 px-2.5 shrink-0 whitespace-nowrap rounded-lg border border-slate-200 bg-white text-[13px] text-slate-700 md:hover:border-primary/40 md:hover:text-primary';
/**
 * Round 14 (owner 2026-11-20: «محله:» did not belong with the search box over it): the neighbourhood pills in the search box's
 * own tone — its 8px corners and #E5E5E5 line, 14px text, 36px tall.
 */
export const AREA_PILL =
  'flex items-center h-9 px-3 shrink-0 whitespace-nowrap rounded-lg border border-[#E5E5E5] bg-white text-sm text-slate-700 md:hover:border-primary/40 md:hover:text-primary';

const ALL_LINK = 'flex items-center gap-1 text-xs font-medium shrink-0 text-primary';
/** The sheet's closing slide; a page change after it is not undone by the sheet's scroll restore. */
export const SHEET_CLOSE_MS = 350;

/**
 * One box per block, its «مشاهدهٔ همه» inside the box's own header (owner, 2026-10-29: on desktop a bare «همه»
 * between two rows read as belonging to either).
 */
export const LandingBox = ({
  title,
  subtitle,
  allHref,
  onAll,
  testId,
  className = '',
  bare = false,
  titleIcon,
  allCount,
  children,
}: {
  title: string;
  subtitle?: string;
  /** Our link only: how many the «مشاهده همه» sheet holds, beside it (all on screen and a button still offering «all» read as a bug). */
  allCount?: number;
  allHref?: string;
  onAll?: () => void;
  testId?: string;
  className?: string;
  /** A part of a shared box (mobile services box): no card of its own, a smaller title. */
  bare?: boolean;
  /** A small mark before the title (our preview link only). */
  titleIcon?: ReactNode;
  children: ReactNode;
}) => {
  const Box = bare ? BareBox : Card;
  // our design (ninth round): one card treatment on the whole page — rounded-xl like the top's boxes
  const own = useLandingOwnDesign();
  return (
    <Box className={`${bare ? 'flex flex-col space-y-2.5' : 'space-y-3'} min-w-0 ${className}${own && !bare ? ` ${FLAT}` : ''}`} data-testid={testId}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col min-w-0">
          {titleIcon ? (
            <span className="flex items-center gap-1.5">
              {titleIcon}
              <Text as="h2" fontSize="sm" fontWeight="bold" className={bare ? 'text-slate-700' : undefined}>
                {title}
              </Text>
            </span>
          ) : (
            <Text as="h2" fontSize="sm" fontWeight="bold" className={bare ? 'text-slate-700' : undefined}>
              {title}
            </Text>
          )}
          {subtitle && (
            <Text fontSize="xs" className="text-slate-500">
              {subtitle}
            </Text>
          )}
        </div>
        {allHref ? (
          <Link href={allHref} shallow scroll className={ALL_LINK} onClick={onAll}>
            {SEE_ALL}
            <ChevronIcon dir="left" />
          </Link>
        ) : (
          onAll && (
            // no page of its own: «مشاهدهٔ همه» opens the whole list in a sheet (ItemsBox)
            <button type="button" className={ALL_LINK} onClick={onAll} aria-haspopup="dialog" data-testid="landing-see-all">
              {allCount ? `${SEE_ALL} (${String(allCount).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d])})` : SEE_ALL}
              <ChevronIcon dir="left" />
            </button>
          )
        )}
      </div>
      {children}
    </Box>
  );
};

const BareBox = ({ className, children, ...rest }: { className?: string; children: ReactNode } & Record<string, unknown>) => (
  <div className={className} {...rest}>
    {children}
  </div>
);

/** A horizontal row; on desktop (no touch swipe, often no horizontal wheel) with previous/next buttons. */
export const Scroller = ({ count, inner, children }: { count: number; inner?: string; children: ReactNode }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });
  const update = () => {
    const el = ref.current;
    if (!el) return;
    // RTL: scrollLeft runs from 0 down to negative values.
    const x = Math.abs(el.scrollLeft);
    const start = x < 4;
    const end = x + el.clientWidth >= el.scrollWidth - 4;
    setEdges(prev => (prev.start === start && prev.end === end ? prev : { start, end }));
  };
  useEffect(update, [count]);
  useEffect(() => {
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const go = (forward: boolean) => {
    const el = ref.current;
    if (!el) return;
    const rtl = getComputedStyle(el).direction === 'rtl';
    el.scrollBy({ left: (forward === rtl ? -1 : 1) * el.clientWidth * 0.85, behavior: 'smooth' });
  };
  const arrow =
    'absolute top-1/2 z-10 hidden -translate-y-1/2 items-center justify-center w-9 h-9 bg-white rounded-full shadow-card text-slate-700 md:flex';
  // Our link, desktop (owner 2026-11-16): drag the row sideways with the mouse, but only from a spot that does nothing
  // else (the gaps between cards, plain text): a hand cursor there and nowhere a click works. The row follows the
  // mouse one to one (no snap, no smooth scrolling while held) and a drag never ends as a click. Touch keeps its swipe.
  const preview = useLandingOwnDesign();
  const drag = useRef({ down: false, x: 0, left: 0, moved: false });
  const clickable = (target: EventTarget | null) => {
    const node = target as HTMLElement | null;
    if (!node || typeof node.closest !== 'function') return true;
    // inside a card that has anything to tap: the whole card is the card's, never a drag handle (owner 2026-11-16)
    const card = ref.current && node !== ref.current ? Array.from(ref.current.children).find(c => c.contains(node)) : undefined;
    if (card && card.querySelector('a,button,[role=button],[role=link]')) return true;
    if (node.closest('a,button,input,select,textarea,label,summary,[role=button],[role=link],[role=tab],[contenteditable=true]')) return true;
    // a card or a part with its own click handler shows the pointer (its own cursor, not ours)
    for (let n: HTMLElement | null = node; n && n !== ref.current; n = n.parentElement) {
      if (getComputedStyle(n).cursor === 'pointer') return true;
    }
    return false;
  };
  const onMouseMove = (event: ReactMouseEvent) => {
    const el = ref.current;
    if (!preview || !el || drag.current.down) return;
    if (window.matchMedia && !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const free = !clickable(event.target) && el.scrollWidth > el.clientWidth + 4;
    el.style.cursor = free ? 'grab' : '';
  };
  const onMouseDown = (event: ReactMouseEvent) => {
    const el = ref.current;
    if (!preview || !el || event.button !== 0 || clickable(event.target) || el.scrollWidth <= el.clientWidth + 4) return;
    event.preventDefault(); // no text selection, no native drag
    drag.current = { down: true, x: event.clientX, left: el.scrollLeft, moved: false };
    let frame = 0;
    let lastX = event.clientX;
    const move = (e: MouseEvent) => {
      if (!drag.current.down) return;
      lastX = e.clientX;
      const dx = lastX - drag.current.x;
      if (!drag.current.moved) {
        if (Math.abs(dx) < 3) return;
        drag.current.moved = true;
        el.style.scrollSnapType = 'none';
        el.style.scrollBehavior = 'auto';
        el.style.cursor = 'grabbing';
        document.body.style.cursor = 'grabbing';
        document.body.style.userSelect = 'none';
      }
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        el.scrollLeft = drag.current.left - (lastX - drag.current.x);
      });
    };
    const up = () => {
      drag.current.down = false;
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      if (frame) window.cancelAnimationFrame(frame);
      el.scrollLeft = drag.current.left - (lastX - drag.current.x);
      el.style.scrollBehavior = '';
      el.style.scrollSnapType = '';
      el.style.cursor = 'grab';
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      update();
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };
  return (
    <div className="relative">
      <div
        ref={ref}
        onScroll={update}
        onMouseDown={preview ? onMouseDown : undefined}
        onMouseMove={preview ? onMouseMove : undefined}
        onMouseLeave={preview ? () => ref.current && !drag.current.down && (ref.current.style.cursor = '') : undefined}
        onDragStart={preview ? event => event.preventDefault() : undefined}
        onClickCapture={
          preview
            ? event => {
                if (!drag.current.moved) return;
                drag.current.moved = false;
                event.preventDefault();
                event.stopPropagation();
              }
            : undefined
        }
        className={inner ?? 'flex items-stretch pb-1 overflow-x-auto no-scroll space-s-3 snap-x'}
        data-testid="landing-scroller"
      >
        {children}
      </div>
      {!edges.start && (
        <button type="button" aria-label="قبلی" onClick={() => go(false)} className={`${arrow} -right-3`} data-testid="landing-scroll-back">
          <ChevronIcon dir="right" />
        </button>
      )}
      {!edges.end && (
        <button type="button" aria-label="بعدی" onClick={() => go(true)} className={`${arrow} -left-3`} data-testid="landing-scroll-next">
          <ChevronIcon dir="left" />
        </button>
      )}
    </div>
  );
};

export type BoxItem = { id: string; label: string; href: string; icon?: string };
type ItemClick = (item: BoxItem, position: number, fromAll: boolean) => void;

/**
 * An icon in a soft square and the name under it, at most two lines (Snapp Doctor style, owner 2026-10-29). Sized so
 * a phone shows four and a part of the fifth: the cut tile is what says the strip scrolls.
 */
const Tile = ({ item, onClick }: { item: BoxItem; onClick: (event: { preventDefault: () => void }) => void }) => (
  <Link
    href={item.href}
    shallow
    scroll
    onClick={onClick}
    className="flex flex-col items-center w-[4.25rem] shrink-0 space-y-1.5 text-center snap-start"
    data-testid="landing-tile"
  >
    <span className="flex items-center justify-center border w-14 h-14 rounded-2xl bg-slate-50 border-slate-100">
      {item.icon ? (
        <img src={item.icon} alt="" width={40} height={40} loading="lazy" decoding="async" className="object-contain w-10 h-10" />
      ) : (
        <span className="text-lg font-bold text-primary">{item.label.slice(0, 1)}</span>
      )}
    </span>
    <Text fontSize="xs" fontWeight="medium" className="leading-4 line-clamp-2 text-slate-700">
      {item.label}
    </Text>
  </Link>
);

/**
 * A compact row (icon + name) in a two-column list: the specialty groups at the bottom of the page, so they do not look
 * like a copy of the tiles at the top and a long name is not broken under a small icon (mobile review 2026-11-11).
 */
const ListItem = ({ item, onClick }: { item: BoxItem; onClick: (event: { preventDefault: () => void }) => void }) => (
  <Link
    href={item.href}
    shallow
    scroll
    onClick={onClick}
    // one height for every cell, one line or two (mobile review 2026-11-11)
    className="flex items-center min-w-0 gap-2 px-2.5 py-2 min-h-[3.25rem] border rounded-xl border-slate-100 bg-slate-50/60 active:bg-slate-100"
    data-testid="landing-list-item"
  >
    <span className="flex items-center justify-center bg-white rounded-lg w-9 h-9 shrink-0">
      {item.icon ? (
        <img src={item.icon} alt="" width={28} height={28} loading="lazy" decoding="async" className="object-contain w-7 h-7" />
      ) : (
        <span className="text-sm font-bold text-primary">{item.label.slice(0, 1)}</span>
      )}
    </span>
    <Text fontSize="xs" fontWeight="medium" className="leading-4 line-clamp-2 text-slate-700">
      {item.label}
    </Text>
  </Link>
);

const Chip = ({
  item,
  onClick,
  chipClass,
  withIcon = false,
}: {
  item: BoxItem;
  onClick: (event: { preventDefault: () => void }) => void;
  chipClass: string;
  /** our design: the item's own icon, tiny, at the chip's start (the specialties) */
  withIcon?: boolean;
}) => (
  <Link href={item.href} shallow scroll onClick={onClick} className="shrink-0" data-testid="landing-chip">
    <Chips
      className={`${chipClass} ${CHIP}`}
      icon={
        withIcon && item.icon ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.icon} alt="" width={16} height={16} loading="lazy" decoding="async" className="object-contain w-4 h-4 shrink-0" />
        ) : undefined
      }
    >
      {item.label}
    </Chips>
  </Link>
);

type Kind = 'tiles' | 'chips' | 'list';
const DEFAULT_CHIP = '!bg-white !text-slate-700 border border-slate-200';
const one = (kind: Kind, chipClass: string, item: BoxItem, onClick: (event: { preventDefault: () => void }) => void, chipIcons = false) =>
  kind === 'tiles' ? (
    <Tile key={item.id} item={item} onClick={onClick} />
  ) : kind === 'list' ? (
    <ListItem key={item.id} item={item} onClick={onClick} />
  ) : (
    <Chip key={item.id} item={item} chipClass={chipClass} onClick={onClick} withIcon={chipIcons} />
  );

/**
 * The whole list in a sheet, opened each time `openSignal` grows (a box's «مشاهدهٔ همه», or a button elsewhere: the
 * nationwide «نوبت حضوری» opens the city list). A tap closes it and goes like a tap in the strip, marked `fromAll`.
 */
/** Persian-tolerant match for the sheets' search: ي/ی, ك/ک, ة/ه, zero-width and extra spaces do not matter. */
export const faKey = (text: string) =>
  String(text ?? '')
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/ة/g, 'ه')
    .replace(/[أإآ]/g, 'ا')
    .replace(/[\u200c\u200f\u200e]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

/** Our link: the search at the top of a «مشاهده همه» sheet, the same field as the site's city picker. */
export const SheetSearch = ({
  value,
  onChange,
  placeholder,
  onEnter,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  /** Enter: the sheet's own action (the symptoms sheet runs the site search for the text) */
  onEnter?: (v: string) => void;
}) => (
  <div className="sticky top-0 z-20 pt-3 pb-3 bg-white">
    <form
      className="relative"
      role="search"
      onSubmit={event => {
        event.preventDefault();
        if (onEnter && value.trim()) onEnter(value.trim());
      }}
    >
      <SearchIcon className="absolute z-10 w-5 h-5 -translate-y-1/2 pointer-events-none top-1/2 right-3" />
      <TextField
        size="small"
        type="search"
        enterKeyHint="search"
        placeholder={placeholder}
        value={value}
        onChange={e => onChange(e.target.value)}
        className="!pr-10 !pl-3 text-ellipsis placeholder:text-ellipsis"
        data-testid="landing-sheet-search"
      />
    </form>
  </div>
);

/** Our link: one row of a searched sheet (a long list reads better as rows than as a wall of chips). */
export const SheetRow = ({ label, icon, onClick, href }: { label: string; icon?: ReactNode; onClick: (event: { preventDefault: () => void }) => void; href?: string }) => {
  const inner = (
    <>
      <span className="flex items-center min-w-0 gap-3">
        {icon && <span className="flex items-center justify-center w-8 h-8 rounded-full shrink-0 bg-slate-50 text-slate-500">{icon}</span>}
        <span className="text-sm font-medium truncate text-slate-800">{label}</span>
      </span>
      <ChevronIcon dir="left" className="w-4 h-4 shrink-0 text-slate-400" />
    </>
  );
  const cls = 'flex items-center justify-between w-full gap-3 py-3 text-right border-b border-slate-100 min-h-[48px]';
  return href ? (
    <Link href={href} shallow scroll className={cls} onClick={onClick}>
      {inner}
    </Link>
  ) : (
    <button type="button" className={cls} onClick={onClick}>
      {inner}
    </button>
  );
};

export const ItemsSheet = ({
  title,
  items,
  kind,
  testId,
  openSignal,
  chipClass = DEFAULT_CHIP,
  onItem,
  siteSearch,
}: {
  title: string;
  items: BoxItem[];
  kind: Kind;
  testId: string;
  openSignal: number;
  chipClass?: string;
  onItem: ItemClick;
  /** our link: typing searches the whole site (the header's suggestion service), with this placeholder */
  siteSearch?: { cityId?: string; citySlug?: string; placeholder: string };
}) => {
  const { handleOpen, handleClose, modalProps } = useModal();
  const router = useRouter();
  // The sheet is mounted on its first opening only: a landing has six of them, and a closed vaul sheet with its
  // history hook is not free (sheetDialog.tsx does the same, docs/performance.md §3.8).
  const [opened, setOpened] = useState(false);
  // Only a signal that grows while the sheet is on screen opens it: a sheet mounted again (the landing is keyed on its
  // template) with an old signal stays shut (review 2026-10-31: the city list popped up on its own after a switch).
  const seen = useRef(openSignal);
  useEffect(() => {
    if (openSignal <= seen.current) return;
    seen.current = openSignal;
    setOpened(true);
    handleOpen();
  }, [openSignal]); // eslint-disable-line react-hooks/exhaustive-deps
  const preview = useLandingOwnDesign();
  const [query, setQuery] = useState('');
  if (!opened) return null;
  const tap = (item: BoxItem, position: number) => (event: { preventDefault: () => void }) => {
    onItem(item, position, true);
    // From the sheet: close it first, then go. On iOS the sheet puts the page back where it was when it closes, which
    // would scroll the results page down if the page had already changed (review 2026-10-29).
    event.preventDefault();
    handleClose();
    window.setTimeout(() => router?.push(item.href, undefined, { shallow: true, scroll: true }), SHEET_CLOSE_MS);
  };
  if (preview) {
    // our link: a long list (symptoms, …) searched like the site's city picker, one row each; the specialty lists too
    // (owner 2026-11-17: «گروه‌های تخصصی»'s «مشاهده همه» had no search), each row with its icon
    const key = faKey(query);
    const shown = items.map((item, i) => ({ item, i })).filter(({ item }) => !key || faKey(item.label).includes(key));
    return (
      <Modal title={title} {...modalProps} fullScreen bodyClassName="!pt-0" name={`dr56-${testId}`}>
        <SheetSearch
          value={query}
          onChange={setQuery}
          placeholder={siteSearch?.placeholder ?? `جستجو در ${items.length.toLocaleString('fa-IR')} مورد`}
          onEnter={
            siteSearch
              ? text => {
                  // Enter: the same results page the header search box opens for this text
                  handleClose();
                  window.setTimeout(
                    () =>
                      router?.push(
                        buildSearchBoxUrl({ text, ref: SEARCH_BOX_REF, citySlug: siteSearch.citySlug && siteSearch.citySlug !== 'ir' ? siteSearch.citySlug : undefined }),
                        undefined,
                        { shallow: true, scroll: true },
                      ),
                    SHEET_CLOSE_MS,
                  );
                }
              : undefined
          }
        />
        {siteSearch && key ? (
          <LandingSiteSearch query={query} citySlug={siteSearch.citySlug} cityId={siteSearch.cityId} onLeave={handleClose} />
        ) : (
        <div className="flex flex-col" data-testid={`${testId}-all`}>
          {shown.map(({ item, i }) => (
            <SheetRow
              key={item.id}
              label={item.label}
              href={item.href}
              onClick={tap(item, i + 1)}
              icon={
                kind === 'chips' ? undefined : item.icon ? (
                  <img src={item.icon} alt="" width={22} height={22} loading="lazy" decoding="async" className="object-contain w-[22px] h-[22px]" />
                ) : (
                  <span className="text-xs font-bold text-primary">{item.label.slice(0, 1)}</span>
                )
              }
            />
          ))}
          {!shown.length && <Text className="py-6 text-sm text-center text-slate-500">چیزی با «{query}» پیدا نشد</Text>}
        </div>
        )}
      </Modal>
    );
  }
  return (
    <Modal title={title} {...modalProps} name={`dr56-${testId}`}>
      <div
        className={
          kind === 'tiles'
            ? 'grid grid-cols-[repeat(auto-fill,minmax(4.25rem,1fr))] gap-x-1 gap-y-4 justify-items-center'
            : kind === 'list'
            ? 'grid grid-cols-2 gap-2'
            : 'flex flex-wrap gap-2'
        }
        data-testid={`${testId}-all`}
      >
        {items.map((item, i) => one(kind, chipClass, item, tap(item, i + 1)))}
      </div>
    </Modal>
  );
};

/**
 * A list box that keeps to a strip of the screen (owner, 2026-10-29: the chip walls put too much text in view): the
 * first items in a sideways scroll, as icon tiles or as one or two rows of chips, and «مشاهدهٔ همه» opens the whole
 * list in a sheet (`ItemsSheet`; `openSignal` opens it from elsewhere too).
 */
export const ItemsBox = ({
  title,
  items,
  kind,
  rows = 1,
  visible,
  testId,
  className,
  chipClass = DEFAULT_CHIP,
  openSignal = 0,
  bare = false,
  noAll = false,
  allChip = false,
  titleIcon,
  onTap,
  onItem,
  onOpenAll,
  siteSearch,
  chipIcons = false,
}: {
  siteSearch?: { cityId?: string; citySlug?: string; placeholder: string };
  /** our design: each chip with its item's tiny icon at the start */
  chipIcons?: boolean;
  title: string;
  items: BoxItem[];
  kind: Kind;
  bare?: boolean;
  /** A short list shown whole: no «مشاهده همه» (the sheet would repeat it). */
  noAll?: boolean;
  /** Our link: «مشاهده همه» as the last chip of the strip, not a header line of its own (a bare box with no title). */
  allChip?: boolean;
  titleIcon?: ReactNode;
  /** A tap on the strip handled on the page (true: the link is not followed; the href stays for crawlers). */
  onTap?: (item: BoxItem) => boolean;
  rows?: 1 | 2;
  /** How many the strip shows; the sheet always has them all. */
  visible?: number;
  testId: string;
  className?: string;
  chipClass?: string;
  openSignal?: number;
  onItem: ItemClick;
  onOpenAll?: () => void;
}) => {
  const [opens, setOpens] = useState(0);
  // Our link only (owner 2026-11-12: «اگر جایی داره کل اطلاعات رو نشون میده … ولی همچنان دکمه مشاهده بیشتر داره … اینطور باگ ها
  // نداشته باشیم»): a chip strip that shows every chip without scrolling (desktop) has no «مشاهده همه», and a sheet that
  // holds more than the strip says how many.
  const preview = useLandingOwnDesign();
  const [fits, setFits] = useState(false);
  useEffect(() => {
    if (!preview || kind !== 'chips') return;
    const measure = () => {
      const el = document.querySelector<HTMLElement>(`[data-testid="${testId}"] [data-testid=landing-scroller]`);
      setFits(!!el && el.scrollWidth <= el.clientWidth + 4);
    };
    measure();
    // again once the web font is in (chips grow a little)
    const later = window.setTimeout(measure, 800);
    document.fonts?.ready.then(measure).catch(() => undefined);
    window.addEventListener('resize', measure);
    return () => {
      window.clearTimeout(later);
      window.removeEventListener('resize', measure);
    };
  }, [preview, kind, items.length, testId]);
  if (!items.length) return null;
  const strip = items.slice(0, visible ?? items.length);
  // Every chip strip has «مشاهده همه» (owner, 2026-10-30: all the list boxes like the specialty box); a tile strip
  // has it when the sheet holds more than the strip.
  const hasMore = !noAll && (items.length > strip.length || (kind === 'chips' && !(preview && fits)));
  return (
    <LandingBox
      title={title}
      testId={testId}
      className={className}
      bare={bare}
      titleIcon={titleIcon}
      {...(preview && items.length > strip.length ? { allCount: items.length } : {})}
      onAll={
        hasMore && !allChip
          ? () => {
              onOpenAll?.();
              setOpens(n => n + 1);
            }
          : undefined
      }
    >
      {kind === 'list' ? (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {strip.map((item, i) =>
            one(kind, chipClass, item, event => {
              onItem(item, i + 1, false);
              if (onTap?.(item)) event.preventDefault();
            }),
          )}
        </div>
      ) : (
        <Scroller
          count={strip.length}
          inner={
            kind === 'tiles'
              ? 'flex items-start pb-1 overflow-x-auto no-scroll space-s-2 snap-x'
              : rows === 2
              ? 'grid grid-flow-col grid-rows-2 auto-cols-max gap-2 pb-1 overflow-x-auto no-scroll'
              : 'flex pb-1 overflow-x-auto no-scroll space-s-2'
          }
        >
          {strip.map((item, i) =>
            one(
              kind,
              chipClass,
              item,
              event => {
                onItem(item, i + 1, false);
                if (onTap?.(item)) event.preventDefault();
              },
              chipIcons,
            ),
          )}
          {allChip && hasMore && (
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => {
                onOpenAll?.();
                setOpens(n => n + 1);
              }}
              className="shrink-0"
              data-testid="landing-see-all"
            >
              <Chips className={`!bg-primary/10 !text-primary border border-primary/30 ${CHIP}`}>
                <span className="flex items-center gap-1">
                  {SEE_ALL}
                  <ChevronIcon dir="left" className="w-3 h-3" />
                </span>
              </Chips>
            </button>
          )}
        </Scroller>
      )}
      <ItemsSheet
        title={title}
        items={items}
        kind={kind}
        testId={testId}
        chipClass={chipClass}
        openSignal={opens + openSignal}
        onItem={onItem}
        siteSearch={siteSearch}
      />
    </LandingBox>
  );
};
