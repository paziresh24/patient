/* global globalThis */
/* One search field of the box: PlasmicSearchInput + PlasmicSearchTextInput (+ the `.plasmic/SearchInput` wrapper) in
 * plain React. Same elements, nesting, attributes and class names from the same CSS modules, same handlers.
 * docs/performance.md §۳.۲۷ — behaviour: plasmic-search-spec §2.3, §2.4, §5.3–§5.6. */
import { classNames, useTrigger } from '@plasmicapp/react-web';
import { KeyboardEvent, MouseEvent, ReactNode } from 'react';
import { useRouter } from 'next/router';
import Logo from '@/common/components/atom/logo';
import useAppSearchLayout, { SEARCH_APP_LAYOUT_CLASS } from '@/modules/search/hooks/useAppSearchLayout';
import { pushSearchHistory } from '@/modules/search/functions/searchHistory';
import { stripLegacySearchParams } from '@/modules/search/functions/searchBoxUrl';
import { _useGlobalVariants } from '.plasmic/plasmic/paziresh_24_search/plasmic';
import { _useStyleTokens } from '.plasmic/plasmic/paziresh_24_search/PlasmicStyleTokensProvider';
import projectcss from '.plasmic/plasmic/fragment_design_system/plasmic.module.css';
import sty from '.plasmic/plasmic/paziresh_24_search/PlasmicSearchInput.module.css';
import textSty from '.plasmic/plasmic/paziresh_24_search/PlasmicSearchTextInput.module.css';
import Icon46Icon from '.plasmic/plasmic/paziresh_24_search/icons/PlasmicIcon__Icon46';
import IconIcon from '.plasmic/plasmic/paziresh_24_search/icons/PlasmicIcon__Icon';
import SearchSvgIcon from '.plasmic/plasmic/paziresh_24_search/icons/PlasmicIcon__SearchSvg';
import Icon13Icon from '.plasmic/plasmic/paziresh_24_search/icons/PlasmicIcon__Icon13';
import Icon21Icon from '.plasmic/plasmic/paziresh_24_search/icons/PlasmicIcon__Icon21';
import Icon44Icon from '.plasmic/plasmic/paziresh_24_search/icons/PlasmicIcon__Icon44';
import ChevronDownIcon from '.plasmic/plasmic/fragment_icons/icons/PlasmicIcon__ChevronDown';
import '@plasmicapp/react-web/lib/plasmic.css';
import { goToPage, guard, tick, usePropResetState } from './boxState';

export const MOBILE_PLACEHOLDER = 'بیماری، تخصص، پزشک، بیمارستان و ...';
export const DESKTOP_PLACEHOLDER = 'نام بیماری، تخصص، پزشک، بیمارستان و ...';
/** PlasmicSearchInput's `cityName` default. */
const DEFAULT_CITY_NAME = 'همه شهرها';
/** Plasmic's style-carrying slot wrapper (`renderPlasmicSlot`). */
export const SLOT = '__wab_slot ρs';

/** `.plasmic/SearchInput.tsx`: «همه شهر ها» → «همه شهرها». */
const displayCityName = (name: unknown) => (typeof name === 'string' ? name.replace(/ ها(?=\s|$)/g, '‌ها') : name);

/** The classes every Plasmic component root carries. */
export const plasmicRootClasses = (styleTokens: string | string[]) =>
  classNames(projectcss.all, projectcss.root_reset, projectcss.plasmic_default_styles, projectcss.plasmic_mixins, styleTokens);

export interface SearchBoxInputProps {
  className?: string;
  placeholderText?: string;
  placeholderAnimated?: boolean;
  placeholderLeaving?: boolean;
  cityName?: unknown;
  citySlug?: string;
  inputId?: string;
  inputValue?: string;
  isAroundMe?: boolean;
  isFocused?: boolean;
  onChangeInput?: (value: string) => unknown;
  onClickCities?: () => unknown;
  onClickSearchIcon?: () => unknown;
  onFocuse?: (value?: boolean) => unknown;
}

export const SearchBoxInput = (props: SearchBoxInputProps) => {
  const {
    className,
    placeholderText,
    placeholderAnimated,
    placeholderLeaving,
    citySlug,
    inputId,
    inputValue,
    isFocused,
    onChangeInput,
    onClickCities,
    onClickSearchIcon,
    onFocuse,
  } = props;
  // Plasmic args: an `undefined` prop takes the component default
  const cityName = props.cityName === undefined ? DEFAULT_CITY_NAME : displayCityName(props.cityName);
  const isAroundMe = props.isAroundMe === undefined ? false : props.isAroundMe;
  const router = useRouter();
  const globalVariants = _useGlobalVariants();
  const isMobile = !!globalVariants.screen?.includes?.('mobileOnly');
  const styleTokens = _useStyleTokens();
  const appSearchLayout = useAppSearchLayout();
  // `textInput.value`: follows `inputValue` whenever the box changes it
  const [text, setText, textRef] = usePropResetState<string | undefined>(inputValue);
  // the generated components' focus-visible-within trigger (keyboard focus styles)
  const [isFocusVisible, focusProps] = useTrigger('useFocusVisibleWithin', { isTextInput: false });

  const onBack = async () => {
    await onFocuse?.();
    await onChangeInput?.('');
  };
  const onClear = async () => {
    setText('');
    await onChangeInput?.('');
  };
  const onTextAreaClick = async () => {
    await onFocuse?.(true);
  };
  const onKeyDown = async (event: KeyboardEvent) => {
    let query: string | undefined;
    if (event.key === 'Enter') {
      query = (() => {
        const params = new globalThis.URLSearchParams(globalThis.location.search);
        params.delete('text');
        params.append('text', textRef.current as string);
        params.delete('ref');
        params.append('ref', 'search_suggestion_box');
        stripLegacySearchParams(params);
        params.delete('page');
        return params.toString();
      })();
      await tick();
    }
    if (query && query.length > 0) {
      pushSearchHistory(textRef.current);
      await tick();
      goToPage(
        router,
        guard(() => `/s/${citySlug ? citySlug + '/' : ''}?${query?.toString() ?? ''}`, undefined),
      );
    }
  };
  const onChange = async (event: { target: { value: string } }) => {
    setText(event.target?.value);
    await onChangeInput?.(textRef.current as string);
  };

  const showEndIcon = !!text;
  const value = text ?? '';
  // Plasmic event handlers: nothing stops propagation (the × click also reaches the text area and opens the box)
  const fire = (handler: () => unknown) => (_event: MouseEvent) => void handler();

  return (
    <div
      className={classNames(
        plasmicRootClasses(styleTokens),
        sty.root,
        { [sty.rootisFocused]: !!isFocused },
        appSearchLayout && !isFocused && SEARCH_APP_LAYOUT_CLASS,
        className,
      )}
    >
      <div className={classNames(projectcss.all, sty.freeBox__xcgrP, { [sty.freeBoxisFocused__xcgrPo9DZj]: !!isFocused })}>
        {appSearchLayout && !isFocused && (
          <div className="apphome-search-brand">
            <Logo as="h1" width={32} home className="text-lg" />
          </div>
        )}
        <div className={classNames(projectcss.all, sty.freeBox__jzSpg, { [sty.freeBoxisFocused__jzSpgo9DZj]: !!isFocused })}>
          <Icon46Icon
            className={classNames(projectcss.all, sty.svg__l3Jw2, { [sty.svgisFocused__l3Jw2O9DZj]: !!isFocused })}
            onClick={fire(async () => {
              await onClickSearchIcon?.();
            })}
            role="img"
          />
          <IconIcon
            className={classNames(projectcss.all, sty.svg__wUsh, { [sty.svgisFocused__wUsHo9DZj]: !!isFocused })}
            onClick={fire(onBack)}
            role="img"
          />
          <div
            className={classNames(projectcss.all, sty.freeBox__mYtRl, {
              [sty.hintAnimated]: !!placeholderAnimated,
              [sty.freeBoxisFocused__mYtRlo9DZj]: !!isFocused,
            })}
            onClick={fire(onTextAreaClick)}
            onKeyDown={event => void onKeyDown(event)}
          >
            <div
              className={classNames(
                'patient-field-surface patient-field-surface-bare',
                plasmicRootClasses(styleTokens),
                textSty.root,
                { [textSty.root___focusVisibleWithin]: isFocusVisible },
                '__wab_instance',
                sty.textInput,
                { [sty.textInputisFocused]: !!isFocused },
              )}
              {...focusProps}
            >
              <div
                className={classNames(projectcss.all, textSty.startIconContainer, {
                  [textSty.startIconContainer___focusVisibleWithin]: isFocusVisible,
                })}
              >
                <span className={classNames(SLOT, textSty.slotTargetStartIcon)}>
                  <SearchSvgIcon className={classNames(projectcss.all, textSty.svg__ul14V)} role="img" />
                </span>
              </div>
              <input
                autoComplete="off"
                autoFocus={!!isFocused}
                className={classNames('patient-field-control patient-field-embedded', projectcss.all, projectcss.input, textSty.input, {
                  [textSty.input___focusVisibleWithin]: isFocusVisible,
                })}
                data-clarity-unmask="true"
                id={inputId}
                name="searchInput"
                placeholder={placeholderText ?? (isMobile ? MOBILE_PLACEHOLDER : DESKTOP_PLACEHOLDER)}
                value={value}
                onChange={event => void onChange(event)}
              />
              <div
                className={classNames(projectcss.all, textSty.endIconContainer, {
                  [textSty.endIconContainershowEndIcon]: showEndIcon,
                })}
              >
                {showEndIcon ? (
                  <span className={classNames(SLOT, textSty.slotTargetEndIcon, textSty.slotTargetEndIconshowEndIcon)}>
                    <Icon13Icon className={classNames(projectcss.all, sty.svg__iia8L)} onClick={fire(onClear)} role="img" />
                  </span>
                ) : null}
              </div>
            </div>
            {placeholderAnimated && placeholderText && !text ? (
              <span
                key={placeholderText}
                aria-hidden="true"
                className={classNames(sty.hintOverlay, { [sty.hintOverlayLeaving]: !!placeholderLeaving })}
              >
                <span className={sty.hintText}>{placeholderText}</span>
              </span>
            ) : null}
          </div>
        </div>
        <div className={classNames(projectcss.all, sty.freeBox___4GS1M)} />
        <div
          className={classNames(projectcss.all, sty.freeBox__gfDby, 'min-w-fit max-w-fit')}
          onClick={fire(async () => {
            await onClickCities?.();
          })}
        >
          {!isAroundMe ? (
            <div className={classNames(projectcss.all, projectcss.__wab_text, sty.text__msn1F)}>{cityName as ReactNode}</div>
          ) : null}
          {isAroundMe ? <div className={classNames(projectcss.all, projectcss.__wab_text, sty.text__mKZue)}>{'اطراف من'}</div> : null}
          {!isAroundMe ? <Icon21Icon className={classNames(projectcss.all, sty.svg__qSzR)} role="img" /> : null}
          {isAroundMe ? (
            appSearchLayout ? (
              // App home: a stroke icon from the same (lucide) family as the pin (as PlasmicSearchInput draws it)
              <svg
                className={classNames(projectcss.all, sty.svg__v0974)}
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
              <Icon44Icon className={classNames(projectcss.all, sty.svg__v0974)} role="img" />
            )
          ) : null}
          {appSearchLayout && !isFocused ? (
            <ChevronDownIcon className={classNames(projectcss.all, 'search-city-chevron')} role="img" />
          ) : null}
        </div>
      </div>
    </div>
  );
};

export default SearchBoxInput;
