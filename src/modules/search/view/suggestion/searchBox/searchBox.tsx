/* global globalThis */
/* The search box (suggestions + city picker) in plain React — what PlasmicSearch drew and did, without loading the
 * Plasmic tree. Same props as PlasmicSearch, same elements and nesting (the pages style it by DOM depth), the same CSS
 * modules and icons, the same ids, and the same handlers step by step: three fields with their own behaviour (desktop
 * #searchInput, phone inline #searchInput23, phone full-screen #searchInput22), the same Splunk/Clarity/GrowthBook
 * calls, URLs, debounce and requests. docs/performance.md §۳.۲۷; behaviour spec: perf-ref/plasmic-search-spec.md.
 *
 * `searchBox.parity.spec.tsx` runs every gesture on this box and on PlasmicSearch and compares DOM, events, requests,
 * store, URLs and focus; if Plasmic regenerates the box, that spec says what changed here.
 */
import classNames from 'classnames';
import { useRouter } from 'next/router';
import { ReactNode, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useHydrated } from '@/common/hooks/useHydrated';
import { stripLegacySearchParams } from '@/modules/search/functions/searchBoxUrl';
import { shouldShowInstantResults } from '@/modules/search/functions/shouldShowInstantResults';
import projectcss from '.plasmic/plasmic/fragment_design_system/plasmic.module.css';
import sty from '.plasmic/plasmic/paziresh_24_search/PlasmicSearch.module.css';
import {
  goToPage,
  guard,
  runHandler,
  terminalIdFromCookie,
  tick,
  useIsomorphicLayoutEffect,
  useMutableState,
  usePropResetState,
} from './boxState';
import { hasVariant, useSearchBoxRuntime } from './runtime';
import { plasmicRootClasses, SearchBoxInput } from './searchBoxInput';
import { SearchBoxSuggestions } from './searchBoxSuggestions';

/* The city picker (nothing of it is on screen before the first click on the city, §۳.۲۷) and the instant results
 * («نتایج», doctor cards, only while GrowthBook `is_instant_search_enabled` is on — off for everyone today; still the
 * Plasmic subtree SearchResultSimple → SearchRequest → ProductCard) come from the runtime: both are lazy chunks. */

const SEARCH_RECOVERY_KEY = 'p24_search_recovery_text';

export interface SearchBoxProps {
  'onClickCity'?: (value: any) => void;
  'selectedCity'?: any;
  /** what the page passes (a URL `text` can be a string array) */
  'defaultValue'?: string | string[];
  'onClickOverlay'?: () => void;
  'onFocusChange'?: (value?: boolean) => void;
  'isAroundMe'?: boolean;
  'searchPlaceholder'?: string;
  'searchPlaceholderAnimated'?: boolean;
  'searchPlaceholderLeaving'?: boolean;
  'hasOverlay'?: boolean;
  'isFocus'?: boolean;
  'className'?: string;
  'data-fragment-component-id'?: string;
  'data-fragment-project-id'?: string;
  'data-fragment-component'?: string;
}

/** Plasmic `SideEffect`: runs `run` on mount and whenever `deps` change (no deps: once). */
const SideEffect = ({ deps, run }: { deps?: unknown[]; run: () => unknown }) => {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => void run(), deps ?? []);
  return null;
};

const citySlugOf = (selectedCity: any) =>
  guard(() => (selectedCity.en_slug != 'ir' && selectedCity.en_slug ? selectedCity.en_slug : ''), undefined);

/** The box itself; the page renders it through `fullSearchBox.tsx` (or the lean island runtime), which supplies the runtime. */
export const SearchBoxView = (props: SearchBoxProps) => {
  const {
    onClickCity,
    selectedCity,
    defaultValue,
    onClickOverlay,
    onFocusChange,
    searchPlaceholder,
    searchPlaceholderAnimated,
    searchPlaceholderLeaving,
    hasOverlay,
    className,
  } = props;
  const isAroundMe = props.isAroundMe === undefined ? false : props.isAroundMe;
  const runtime = useSearchBoxRuntime();
  const { CityDialog: SearchBoxCityDialog, preloadCityDialog, InstantResults: SearchResultSimple } = runtime;
  const router = useRouter();
  const $ctx: any = runtime.useDataEnv() || {};
  const globalActions: any = runtime.useGlobalActions();
  const globalVariants = runtime.useGlobalVariants();
  const isMobile = hasVariant(globalVariants, 'screen', 'mobileOnly');
  const styleTokens = runtime.useStyleTokens();

  // PlasmicSearch $state (plasmic-search-spec §4.1)
  const [isFocusState, setIsFocus, isFocusRef] = usePropResetState<boolean | undefined>(props.isFocus);
  const isFocus = !!isFocusState;
  const [inputValue, setInputValue, inputValueRef] = useMutableState<string | undefined>('');
  const [terms, setTerms] = useMutableState<string | undefined>('');
  const [cityDialogOpen, setCityDialogOpen, cityDialogOpenRef] = useMutableState<boolean | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | number>(0);
  // the dialog renders nothing until it is first opened; from then on it stays mounted (as in the Plasmic box)
  const [cityDialogUsed, setCityDialogUsed] = useState(false);
  if (cityDialogOpen && !cityDialogUsed) setCityDialogUsed(true);

  const citySlug = citySlugOf(selectedCity);
  const cityName = guard(() => selectedCity.name, undefined);

  const setSearchQueryAttribute = () => {
    const step = globalActions['GrowthbookGlobalContext.setAttributes']?.apply(null, [
      guard(() => ({ ...$ctx.Growthbook.attributes, search_query: inputValueRef.current || '' }), undefined),
    ]);
    return step;
  };

  /** Typing: the text now, the suggestions after `delay` ms, GrowthBook `search_query` (spec §5.2). */
  const changeInput = (delay: number, opens: boolean) => async (value: string) => {
    setInputValue(value);
    clearTimeout(timer.current as number);
    timer.current = setTimeout(() => {
      setTerms(value);
    }, delay);
    await tick();
    if (opens) setIsFocus(true);
    await setSearchQueryAttribute();
  };
  const toggleCityDialog = async () => {
    preloadCityDialog().catch(() => undefined);
    setCityDialogOpen(!cityDialogOpenRef.current);
  };

  // ── desktop field #searchInput (spec §5.1–§5.5)
  const desktopFocuse = async () => {
    setIsFocus(true);
    const step = runHandler(onClickOverlay);
    if (step) await step;
    // (its Splunk `suggestion_open` step is guarded by a step that never runs: never sent)
    setTimeout(function () {
      const clarity = (globalThis as any).clarity;
      if (typeof clarity === 'function') {
        clarity('set', 'searchBoxOpen', 'opened');
      } else {
        console.error('Clarity is not defined. Make sure Clarity is loaded before this script.');
      }
    }, 500);
  };
  const desktopSearchIcon = async () => {
    const destination = guard(() => {
      const params = new globalThis.URLSearchParams(globalThis.window.location.search);
      if (inputValueRef.current) {
        params.delete('text');
        params.append('text', inputValueRef.current);
      }
      params.delete('ref');
      params.append('ref', 'search_suggestion_box');
      const slug = selectedCity.en_slug && selectedCity.en_slug != 'ir' ? selectedCity.en_slug + '/' : '';
      stripLegacySearchParams(params);
      params.delete('page');
      return `/s/${slug}?${params.toString()}`;
    }, '/s');
    goToPage(router, destination);
  };

  // ── phone inline field #searchInput23
  const inlineFocuse = async (value?: boolean) => {
    const isOpen = await (async () => !!(value && !isFocusRef.current))();
    await (async () => setIsFocus(value))();
    if (isOpen) {
      const step = globalActions['Splunk.sendLog']?.apply(null, [
        guard(
          () => ({
            event_group: 'suggestion_events',
            event_type: 'suggestion_open',
            current_url: globalThis.window.location.href,
            terminal_id: terminalIdFromCookie(),
            is_application: true,
            data: {
              city: selectedCity.name,
              current_url: globalThis.window.location.href,
              terminal_id: terminalIdFromCookie(),
            },
          }),
          undefined,
        ),
      ]);
      if (step) await step;
    }
  };
  const inlineSearchIcon = async () => {
    const destination = guard(() => {
      const params = new globalThis.URLSearchParams(globalThis.window.location.search);
      if (inputValueRef.current) {
        params.delete('text');
        params.append('text', inputValueRef.current);
      }
      const slug = selectedCity.en_slug && selectedCity.en_slug != 'ir' ? selectedCity.en_slug + '/' : '';
      return `/s/${slug}?${params.toString()}`;
    }, '/s');
    goToPage(router, destination);
  };

  // ── phone full-screen field #searchInput22
  const layerFocuse = async (value?: boolean) => {
    await (async () => setIsFocus(value))();
    if (!value) {
      const step = runHandler(onClickOverlay);
      if (step) await step;
    }
  };
  const layerSearchIcon = async () => goToPage(router, '/s');

  /** A suggestion row was chosen (spec §5.8): the list already stored it and navigated. */
  const onSuggestionChosen = async () => {
    setIsFocus(false);
    const step = runHandler(onFocusChange);
    if (step) await step;
  };
  const onOverlayClick = async () => {
    setIsFocus(false);
    const step = runHandler(onClickOverlay);
    if (step) await step;
  };

  const onCityChosen = (city: unknown) => onClickCity?.(city);

  // ── Text typed into the server-drawn field before the island hydrated (runtime.adoptServerInput, home only):
  // React keeps the DOM value on hydration but its state is empty, and on a phone the hydrated desktop field is swapped
  // for the phone one right after. So read what is there (text, focus, caret) while the hydrated field is still in the
  // DOM, and once the screen variant has settled replay it through the box's own handlers — as if the tap and the typing
  // had happened now: the same state, events (`suggestion_open` on a phone, Clarity on desktop, GrowthBook
  // `search_query`) and requests.
  const rootRef = useRef<HTMLDivElement>(null);
  const pendingAdopt = useRef<{ value: string; focused: boolean; start: number | null; end: number | null } | null>(null);
  useIsomorphicLayoutEffect(() => {
    if (!runtime.adoptServerInput) return;
    const input = rootRef.current?.querySelector('input');
    if (!input) return;
    const focused = input.ownerDocument.activeElement === input;
    if (!input.value && !focused) return;
    pendingAdopt.current = { value: input.value, focused, start: input.selectionStart, end: input.selectionEnd };
  }, []);
  useIsomorphicLayoutEffect(() => {
    const pending = pendingAdopt.current;
    if (!pending || runtime.screenSettled?.(isMobile) === false) return;
    pendingAdopt.current = null;
    void (async () => {
      if (pending.focused) await (isMobile ? inlineFocuse(true) : desktopFocuse());
      if (pending.value) await changeInput(isMobile ? 900 : 600, !isMobile)(pending.value);
      if (!pending.focused) return;
      // after the fields took the text: the caret where it was (a phone moves focus to the full-screen field)
      requestAnimationFrame(() => {
        const field = document.getElementById(isMobile ? 'searchInput22' : 'searchInput') as HTMLInputElement | null;
        if (!field) return;
        if (document.activeElement !== field) field.focus();
        const end = field.value.length;
        try {
          field.setSelectionRange(Math.min(pending.start ?? end, end), Math.min(pending.end ?? end, end));
        } catch {
          // a field type without a selection
        }
      });
    })();
  });

  // ── SideEffects (spec §5.11)
  const applyDefaultValue = async () => {
    if ((defaultValue as string)?.length > 0) setInputValue(defaultValue as string);
    if ((defaultValue as string)?.length > 0) setTerms(defaultValue as string);
  };
  const recoverSearch = async () => {
    if (globalThis.sessionStorage.getItem(SEARCH_RECOVERY_KEY)) setIsFocus(true);
    if (globalThis.sessionStorage.getItem(SEARCH_RECOVERY_KEY)) {
      await (async () => {
        const savedSearch = globalThis.sessionStorage.getItem(SEARCH_RECOVERY_KEY);
        const data = JSON.parse(savedSearch as string);
        setInputValue(data.text);
        setTerms(data.text);
        return data.text;
      })();
    }
    if (globalThis.sessionStorage.getItem(SEARCH_RECOVERY_KEY)) {
      await (async () => sessionStorage.removeItem(SEARCH_RECOVERY_KEY))();
    }
  };
  const setGrowthbookAttributes = async () => {
    if ($ctx.Growthbook.isReady) {
      const step = globalActions['GrowthbookGlobalContext.setAttributes']?.apply(null, [
        guard(
          () => ({
            ...(Intl.DateTimeFormat().resolvedOptions().timeZone && {
              timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone + ',',
            }),
            user_id: $ctx.auth?.info?.id,
            url: globalThis.location.href,
            id: globalThis.document?.cookie
              ?.split?.('; ')
              ?.find?.((row: string) => row.startsWith('terminal_id='))
              ?.split('=')[1],
          }),
          undefined,
        ),
      ]);
      if (step) await step;
    }
  };

  // the hidden `.text` element: the URL's `text=` — empty on the server and in the hydration render
  // (same as the server HTML, else React #418/#423 on every /s/?text=… page), the term right after
  const urlTextReady = useHydrated();
  const urlText = guard(
    () =>
      !urlTextReady
        ? ''
        : globalThis.location.href.includes('text=')
        ? decodeURIComponent(globalThis.location.href.split('text=')[1].split('&')[0])
        : null,
    '',
  );

  const fieldProps = {
    placeholderText: searchPlaceholder,
    placeholderAnimated: searchPlaceholderAnimated,
    placeholderLeaving: searchPlaceholderLeaving,
  };
  const showInstantResults = guard(() => shouldShowInstantResults(terms, $ctx.Growthbook), false);
  const portalContainer = guard(() => globalThis.document.body, undefined);

  return (
    <div
      ref={rootRef}
      className={classNames(
        plasmicRootClasses(styleTokens),
        sty.root,
        ``,
        { [sty.roothasOverlay]: !!hasOverlay, [sty.rootisFocus]: isFocus },
        className,
      )}
      data-fragment-component-id={props['data-fragment-component-id']}
      data-fragment-project-id={props['data-fragment-project-id']}
      data-fragment-component={props['data-fragment-component']}
      onPointerDown={() => void preloadCityDialog().catch(() => undefined)}
    >
      {!isMobile ? (
        <div className={classNames(projectcss.all, sty.freeBox__rWaf, { [sty.freeBoxisFocus__rWafMexBq]: isFocus })}>
          <div className={classNames(projectcss.all, sty.freeBox__qeT0, { [sty.freeBoxisFocus__qeT0MexBq]: isFocus })}>
            <div className={classNames(projectcss.all, sty.freeBox__g5VPh)}>
              <SearchBoxInput
                {...fieldProps}
                cityName={cityName}
                citySlug={citySlug}
                className={classNames('__wab_instance', sty.searchInput__cXqko, {
                  [sty.searchInputhasOverlay__cXqkoyy9Si]: !!hasOverlay,
                  [sty.searchInputisFocus__cXqkoMexBq]: isFocus,
                })}
                inputId="searchInput"
                inputValue={inputValue}
                isAroundMe={isAroundMe}
                isFocused={isFocus}
                onChangeInput={changeInput(600, true)}
                onClickCities={toggleCityDialog}
                onClickSearchIcon={desktopSearchIcon}
                onFocuse={desktopFocuse}
              />
            </div>
          </div>
          {isFocus ? (
            <div
              className={classNames(projectcss.all, sty.freeBox__vKSpO, { [sty.freeBoxisFocus__vKSpOmexBq]: isFocus })}
              id="suggestionContent"
            >
              <SearchBoxSuggestions
                citySlug={citySlug}
                className={classNames('__wab_instance', sty.searchResultQs__mz2G7, {
                  [sty.searchResultQshasOverlay__mz2G7Yy9Si]: !!hasOverlay,
                  [sty.searchResultQsisFocus__mz2G7MexBq]: isFocus,
                })}
                onClick={onSuggestionChosen}
                terms={terms}
              />
              {showInstantResults ? (
                <SearchResultSimple
                  cityEnSlug={guard(() => selectedCity.en_slug, undefined)}
                  cityId={guard(() => selectedCity.id, undefined)}
                  className={classNames('__wab_instance', sty.searchResultSimple__ipciO, {
                    [sty.searchResultSimpleisFocus__ipciOmexBq]: isFocus,
                  })}
                  inputValue={terms}
                />
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
      {isFocus ? (
        <div
          className={classNames(projectcss.all, sty.overlay, { [sty.overlayhasOverlay]: !!hasOverlay, [sty.overlayisFocus]: isFocus })}
          onClick={() => void onOverlayClick()}
        />
      ) : null}
      {isMobile ? (
        <div className={classNames(projectcss.all, sty.freeBox__qUu1, { [sty.freeBoxisFocus__qUu1MexBq]: isFocus })}>
          <SearchBoxInput
            {...fieldProps}
            cityName={cityName}
            className={classNames('__wab_instance', sty.searchInput__lnXWz, { [sty.searchInputisFocus__lnXWzMexBq]: isFocus })}
            inputId="searchInput23"
            inputValue={inputValue}
            isAroundMe={isAroundMe}
            isFocused={isFocus}
            onChangeInput={changeInput(900, false)}
            onClickCities={toggleCityDialog}
            onClickSearchIcon={inlineSearchIcon}
            onFocuse={inlineFocuse}
          />
        </div>
      ) : null}
      <div className={classNames(projectcss.all, sty.freeBox__cK3Z)}>
        {cityDialogUsed ? (
          <SearchBoxCityDialog
            fullScreen={isMobile ? true : undefined}
            hasOverlay={!!hasOverlay}
            isFocus={isFocus}
            onClickCity={onCityChosen}
            onOpenChange={(open: boolean) => setCityDialogOpen(open)}
            open={cityDialogOpen}
            selectedCity={selectedCity}
          />
        ) : null}
      </div>
      {isMobile && portalContainer
        ? createPortal(
            isFocus ? (
              <div className={classNames(projectcss.all, sty.freeBox__vDoMn, { [sty.freeBoxisFocus__vDoMnMexBq]: isFocus })}>
                <div className={classNames(projectcss.all, sty.freeBox__njZqc, { [sty.freeBoxisFocus__njZqcmexBq]: isFocus })}>
                  <SearchBoxInput
                    {...fieldProps}
                    cityName={cityName}
                    citySlug={citySlug}
                    className={classNames('__wab_instance', sty.searchInput___9QpFr, { [sty.searchInputisFocus___9QpFrmexBq]: isFocus })}
                    inputId="searchInput22"
                    inputValue={inputValue}
                    isAroundMe={isAroundMe}
                    isFocused={isFocus}
                    onChangeInput={changeInput(900, false)}
                    onClickCities={toggleCityDialog}
                    onClickSearchIcon={layerSearchIcon}
                    onFocuse={layerFocuse}
                  />
                </div>
                {isFocus ? (
                  <div
                    className={classNames(projectcss.all, sty.freeBox__pmx5R, 'no-scroll', { [sty.freeBoxisFocus__pmx5RMexBq]: isFocus })}
                    id="suggestionContent"
                  >
                    <SearchBoxSuggestions
                      citySlug={citySlug}
                      className={classNames('__wab_instance', sty.searchResultQs__sn1YQ)}
                      onClick={onSuggestionChosen}
                      terms={terms}
                    />
                    {showInstantResults ? (
                      <SearchResultSimple
                        cityEnSlug={guard(() => selectedCity.en_slug, undefined)}
                        cityId={guard(() => selectedCity.id, undefined)}
                        className={classNames('__wab_instance', sty.searchResultSimple__zvKe)}
                        inputValue={terms}
                      />
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null,
            portalContainer,
          )
        : null}
      <SideEffect deps={[defaultValue]} run={applyDefaultValue} />
      <SideEffect run={recoverSearch} />
      <div className={classNames(projectcss.all, projectcss.__wab_text, sty.text)}>{urlText as ReactNode}</div>
      <SideEffect deps={guard(() => [$ctx.Growthbook.isReady, $ctx.auth.info.id], undefined)} run={setGrowthbookAttributes} />
    </div>
  );
};

export default SearchBoxView;
