/* The CLOSED Plasmic search box (PlasmicSearch → SearchInput → SearchTextInput), in plain React.
 *
 * The home pages used to load the whole PlasmicSearch tree (suggestion list, instant results, city
 * picker, dialog …) before their first paint only to show this closed box. This component draws the
 * same box — the same elements, in the same nesting, with the class names of the same Plasmic CSS
 * modules, so the page's DOM-depth selectors (`[&>div>div>div]…`, homePageBody) and every style
 * apply unchanged — and tells its owner (`Suggestion`) when the visitor reaches for it. `Suggestion`
 * then loads the real box, mounts it in this slot and replays the gesture on it, so everything after
 * that (open, Splunk/Clarity, typing, URLs) is the Plasmic box itself. docs/performance.md §۳.۲۳
 *
 * Kept in step with the generated files by `searchBoxFacade.parity.spec.tsx`, which renders both and
 * compares the markup. If Plasmic regenerates the box, that test says what changed here.
 */
import { classNames } from '@plasmicapp/react-web';
import '@plasmicapp/react-web/lib/plasmic.css';
import { ChangeEvent, KeyboardEvent, MouseEvent, ReactNode, useEffect, useRef, useState } from 'react';
import Logo from '@/common/components/atom/logo';
import useAppSearchLayout, { SEARCH_APP_LAYOUT_CLASS } from '@/modules/search/hooks/useAppSearchLayout';
import { _useGlobalVariants } from '.plasmic/plasmic/paziresh_24_search/plasmic';
import { _useStyleTokens } from '.plasmic/plasmic/paziresh_24_search/PlasmicStyleTokensProvider';
import projectcss from '.plasmic/plasmic/fragment_design_system/plasmic.module.css';
import sty from '.plasmic/plasmic/paziresh_24_search/PlasmicSearch.module.css';
import inputSty from '.plasmic/plasmic/paziresh_24_search/PlasmicSearchInput.module.css';
import textSty from '.plasmic/plasmic/paziresh_24_search/PlasmicSearchTextInput.module.css';
import Icon46Icon from '.plasmic/plasmic/paziresh_24_search/icons/PlasmicIcon__Icon46';
import IconIcon from '.plasmic/plasmic/paziresh_24_search/icons/PlasmicIcon__Icon';
import SearchSvgIcon from '.plasmic/plasmic/paziresh_24_search/icons/PlasmicIcon__SearchSvg';
import Icon13Icon from '.plasmic/plasmic/paziresh_24_search/icons/PlasmicIcon__Icon13';
import Icon21Icon from '.plasmic/plasmic/paziresh_24_search/icons/PlasmicIcon__Icon21';
import Icon44Icon from '.plasmic/plasmic/paziresh_24_search/icons/PlasmicIcon__Icon44';
import ChevronDownIcon from '.plasmic/plasmic/fragment_icons/icons/PlasmicIcon__ChevronDown';

/** What the visitor reached for. `text`/`clear`/`searchIcon`/`city` are clicks on that element; `focus` = keyboard focus or a key. */
export type FacadeIntentTarget = 'text' | 'clear' | 'searchIcon' | 'city' | 'focus' | 'enter';
export type FacadeIntent = { target: FacadeIntentTarget; /** text typed into the facade, `null` = untouched */ typed: string | null };

export interface SearchBoxFacadeProps {
  'selectedCity'?: { name?: string; en_slug?: string } | null;
  'isAroundMe'?: boolean;
  'defaultValue'?: string;
  'searchPlaceholder'?: string;
  'searchPlaceholderAnimated'?: boolean;
  'searchPlaceholderLeaving'?: boolean;
  'hasOverlay'?: boolean;
  /** The first pointer contact: start downloading the real box. */
  'onWarm': () => void;
  'onIntent': (intent: FacadeIntent) => void;
  'data-fragment-component-id'?: string;
  'data-fragment-project-id'?: string;
  'data-fragment-component'?: string;
}

const MOBILE_PLACEHOLDER = 'بیماری، تخصص، پزشک، بیمارستان و ...';
const DESKTOP_PLACEHOLDER = 'نام بیماری، تخصص، پزشک، بیمارستان و ...';
/** Plasmic's style-less slot wrapper (`renderPlasmicSlot`). */
const SLOT = '__wab_slot ρs';
/** A pointer contact focuses the input before its click; within this window the click decides, not the focus. */
const POINTER_WINDOW_MS = 1500;

/** `.plasmic/SearchInput.tsx`: «همه شهر ها» → «همه شهرها». */
const displayCityName = (name: unknown) => (typeof name === 'string' ? name.replace(/ ها(?=\s|$)/g, '‌ها') : name);

const rootClasses = (styleTokens: ReturnType<typeof _useStyleTokens>) =>
  classNames(projectcss.all, projectcss.root_reset, projectcss.plasmic_default_styles, projectcss.plasmic_mixins, styleTokens);

export const SearchBoxFacade = (props: SearchBoxFacadeProps) => {
  const {
    selectedCity,
    isAroundMe = false,
    defaultValue,
    searchPlaceholder,
    searchPlaceholderAnimated,
    searchPlaceholderLeaving,
    hasOverlay,
    onWarm,
    onIntent,
  } = props;
  const globalVariants = _useGlobalVariants();
  const styleTokens = _useStyleTokens();
  const appSearchLayout = useAppSearchLayout();
  const isMobile = !!globalVariants.screen?.includes?.('mobileOnly');
  const [typed, setTyped] = useState<string | null>(null);
  const pointerAt = useRef(0);
  // The Plasmic box shows `defaultValue` once it is non-empty (its SideEffect); it never clears it.
  const [shownDefault, setShownDefault] = useState(defaultValue || '');
  useEffect(() => {
    if (defaultValue) setShownDefault(defaultValue);
  }, [defaultValue]);
  const value = typed ?? shownDefault;

  const intent = (target: FacadeIntentTarget, typedNow: string | null = typed) => onIntent({ target, typed: typedNow });
  const warm = () => {
    pointerAt.current = Date.now();
    onWarm();
  };
  const click = (target: FacadeIntentTarget) => (event: MouseEvent) => {
    // the × sits inside the text area: one intent, the innermost element
    event.stopPropagation();
    intent(target);
  };
  const onChange = (event: ChangeEvent<HTMLInputElement>) => {
    setTyped(event.target.value);
    intent('focus', event.target.value);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Enter') return intent('enter');
    intent('focus');
  };
  const onFocus = () => {
    // A tap/click focuses the input on its way to the click; the click (open) is the intent then.
    if (Date.now() - pointerAt.current < POINTER_WINDOW_MS) return;
    intent('focus');
  };

  const cityName = displayCityName(selectedCity?.name) as ReactNode;
  const placeholderText = searchPlaceholder;
  const searchInput = (
    <div
      className={classNames(
        rootClasses(styleTokens),
        inputSty.root,
        appSearchLayout && SEARCH_APP_LAYOUT_CLASS,
        '__wab_instance',
        isMobile ? sty.searchInput__lnXWz : sty.searchInput__cXqko,
        {
          [sty.searchInputhasOverlay__cXqkoyy9Si]: !isMobile && hasOverlay,
        },
      )}
    >
      <div className={classNames(projectcss.all, inputSty.freeBox__xcgrP)}>
        {appSearchLayout && (
          <div className="apphome-search-brand">
            <Logo as="h1" width={32} home className="text-lg" />
          </div>
        )}
        <div className={classNames(projectcss.all, inputSty.freeBox__jzSpg)}>
          <Icon46Icon className={classNames(projectcss.all, inputSty.svg__l3Jw2)} role="img" onClick={click('searchIcon')} />
          <IconIcon className={classNames(projectcss.all, inputSty.svg__wUsh)} role="img" />
          <div
            className={classNames(projectcss.all, inputSty.freeBox__mYtRl, { [inputSty.hintAnimated]: !!searchPlaceholderAnimated })}
            onClick={click('text')}
          >
            <div
              className={classNames(
                'patient-field-surface patient-field-surface-bare',
                rootClasses(styleTokens),
                textSty.root,
                '__wab_instance',
                inputSty.textInput,
              )}
            >
              <div className={classNames(projectcss.all, textSty.startIconContainer)}>
                <span className={classNames(SLOT, textSty.slotTargetStartIcon)}>
                  <SearchSvgIcon className={classNames(projectcss.all, textSty.svg__ul14V)} role="img" />
                </span>
              </div>
              <input
                autoComplete="off"
                className={classNames('patient-field-control patient-field-embedded', projectcss.all, projectcss.input, textSty.input)}
                data-clarity-unmask="true"
                id={isMobile ? 'searchInput23' : 'searchInput'}
                name="searchInput"
                placeholder={placeholderText ?? (isMobile ? MOBILE_PLACEHOLDER : DESKTOP_PLACEHOLDER)}
                value={value}
                onChange={onChange}
                onKeyDown={onKeyDown}
                onFocus={onFocus}
              />
              <div className={classNames(projectcss.all, textSty.endIconContainer, { [textSty.endIconContainershowEndIcon]: !!value })}>
                {value ? (
                  <span className={classNames(SLOT, textSty.slotTargetEndIcon, textSty.slotTargetEndIconshowEndIcon)}>
                    <Icon13Icon className={classNames(projectcss.all, inputSty.svg__iia8L)} role="img" onClick={click('clear')} />
                  </span>
                ) : null}
              </div>
            </div>
            {searchPlaceholderAnimated && placeholderText && !value ? (
              <span
                key={placeholderText}
                aria-hidden="true"
                className={classNames(inputSty.hintOverlay, { [inputSty.hintOverlayLeaving]: !!searchPlaceholderLeaving })}
              >
                <span className={inputSty.hintText}>{placeholderText}</span>
              </span>
            ) : null}
          </div>
        </div>
        <div className={classNames(projectcss.all, inputSty.freeBox___4GS1M)} />
        <div className={classNames(projectcss.all, inputSty.freeBox__gfDby, 'min-w-fit max-w-fit')} onClick={click('city')}>
          {!isAroundMe ? <div className={classNames(projectcss.all, projectcss.__wab_text, inputSty.text__msn1F)}>{cityName}</div> : null}
          {isAroundMe ? <div className={classNames(projectcss.all, projectcss.__wab_text, inputSty.text__mKZue)}>{'اطراف من'}</div> : null}
          {!isAroundMe ? <Icon21Icon className={classNames(projectcss.all, inputSty.svg__qSzR)} role="img" /> : null}
          {isAroundMe ? (
            appSearchLayout ? (
              <svg
                className={classNames(projectcss.all, inputSty.svg__v0974)}
                role="img"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polygon points="3 11 22 2 13 21 11 13 3 11" />
              </svg>
            ) : (
              <Icon44Icon className={classNames(projectcss.all, inputSty.svg__v0974)} role="img" />
            )
          ) : null}
          {appSearchLayout ? <ChevronDownIcon className={classNames(projectcss.all, 'search-city-chevron')} role="img" /> : null}
        </div>
      </div>
    </div>
  );

  return (
    <div
      className={classNames(rootClasses(styleTokens), sty.root, { [sty.roothasOverlay]: !!hasOverlay })}
      data-fragment-component-id={props['data-fragment-component-id']}
      data-fragment-project-id={props['data-fragment-project-id']}
      data-fragment-component={props['data-fragment-component']}
      // marks the stand-in (e2e/debugging); no style reads it
      data-search-facade=""
      onPointerDown={warm}
      onTouchStart={warm}
    >
      {isMobile ? (
        <div className={classNames(projectcss.all, sty.freeBox__qUu1)}>{searchInput}</div>
      ) : (
        <div className={classNames(projectcss.all, sty.freeBox__rWaf)}>
          <div className={classNames(projectcss.all, sty.freeBox__qeT0)}>
            <div className={classNames(projectcss.all, sty.freeBox__g5VPh)}>{searchInput}</div>
          </div>
        </div>
      )}
      <div className={classNames(projectcss.all, sty.freeBox__cK3Z)} />
      <div className={classNames(projectcss.all, projectcss.__wab_text, sty.text)} />
    </div>
  );
};

export default SearchBoxFacade;
