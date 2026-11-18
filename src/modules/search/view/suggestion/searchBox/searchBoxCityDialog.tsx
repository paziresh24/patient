/* global globalThis */
/* The city picker of the search box: PlasmicSearch's «انتخاب شهر» dialog body (the city/province request) with
 * PlasmicLocationView, PlasmicLocationList, PlasmicListItem and the two design-system leaves they use (factor
 * TextInput, Button color=text) in plain React — the same elements, classes (same CSS modules) and handlers.
 * The dialog shell stays the site's `.plasmic/Dialog` (Radix on desktop, the bottom sheet on phones).
 *
 * A separate chunk: nothing of it is visible until the city is first clicked (the dialog renders nothing while it has
 * never been opened), so the box loads it on the first contact with the box and mounts it on the first open.
 * docs/performance.md §۳.۲۷ — behaviour: plasmic-search-spec §2.6, §3.2, §5.9. */
import { classNames, useTrigger } from '@plasmicapp/react-web';
import { forwardRef, ReactNode, useCallback, useEffect, useRef } from 'react';
import Dialog from '.plasmic/Dialog';
import { ApiRequest } from '@/common/fragment/components/api-request';
import { _useStyleTokens } from '.plasmic/plasmic/paziresh_24_search/PlasmicStyleTokensProvider';
import { _useStyleTokens as _useDesignSystemStyleTokens } from '.plasmic/plasmic/fragment_design_system/PlasmicStyleTokensProvider';
import projectcss from '.plasmic/plasmic/fragment_design_system/plasmic.module.css';
import searchSty from '.plasmic/plasmic/paziresh_24_search/PlasmicSearch.module.css';
import viewSty from '.plasmic/plasmic/paziresh_24_search/PlasmicLocationView.module.css';
import listSty from '.plasmic/plasmic/paziresh_24_search/PlasmicLocationList.module.css';
import itemSty from '.plasmic/plasmic/paziresh_24_search/PlasmicListItem.module.css';
import factorcss from '.plasmic/plasmic/paziresh_24_factor/plasmic.module.css';
import antdcss from '.plasmic/plasmic/antd_5_hostless/plasmic.module.css';
import launchercss from '.plasmic/plasmic/launcher/plasmic.module.css';
import textInputSty from '.plasmic/plasmic/paziresh_24_factor/PlasmicTextInput.module.css';
import buttonSty from '.plasmic/plasmic/fragment_design_system/PlasmicButton.module.css';
import Icon14Icon from '.plasmic/plasmic/paziresh_24_search/icons/PlasmicIcon__Icon14';
import Icon44Icon from '.plasmic/plasmic/paziresh_24_search/icons/PlasmicIcon__Icon44';
import CheckSvgIcon from '.plasmic/plasmic/paziresh_24_factor/icons/PlasmicIcon__CheckSvg';
import ChevronRightIcon from '.plasmic/plasmic/fragment_icons/icons/PlasmicIcon__ChevronRight';
import ChevronLeftIcon from '.plasmic/plasmic/fragment_icons/icons/PlasmicIcon__ChevronLeft';
import '@plasmicapp/react-web/lib/plasmic.css';
import { guard, runHandler, useMutableState } from './boxState';
import { plasmicRootClasses, SLOT } from './searchBoxInput';

const toList = (value: unknown): any[] => (!value ? [] : Array.isArray(value) ? value : [value]);
const CITY_LIST_URL = 'https://apigw.paziresh24.com/clinic/v2/baseinfo?table=["city","province"]';

/* ── ListItem ─────────────────────────────────────────────────────────────────────────────────────────────── */

interface ListItemProps {
  className?: string;
  title?: ReactNode;
  subtitle?: ReactNode;
  value?: unknown;
  hasIcon?: boolean;
  isBold?: unknown;
  isSelected?: unknown;
  onClick?: (value: unknown) => unknown;
}

/** Plasmic boolean variant: `[]` (an expression's fallback) counts as off. */
const on = (variant: unknown) => (Array.isArray(variant) ? variant.includes(true) : !!variant);

const ListItem = ({ className, title, subtitle, value, hasIcon, isBold, isSelected, onClick }: ListItemProps) => {
  const styleTokens = _useStyleTokens();
  const selected = on(isSelected);
  const bold = on(isBold);
  return (
    <div
      className={classNames(
        plasmicRootClasses(styleTokens),
        itemSty.root,
        { [itemSty.roothasIcon]: !!hasIcon, [itemSty.rootisSelected]: selected },
        className,
      )}
    >
      <div
        className={classNames(projectcss.all, itemSty.freeBox__lz0M0, {
          [itemSty.freeBoxhasIcon__lz0M0Gmzs6]: !!hasIcon,
          [itemSty.freeBoxisSelected__lz0M0McItP]: selected,
        })}
        onClick={() => void runHandler(onClick, value)}
      >
        <div className={classNames(projectcss.all, itemSty.freeBox__gDtgE)}>
          <div
            className={classNames(projectcss.all, projectcss.__wab_text, itemSty.text__v4Lld, {
              [itemSty.textisBold__v4LldyzQl6]: bold,
              [itemSty.textisSelected__v4LldmcItP]: selected,
            })}
          >
            {title}
          </div>
          {subtitle ? (
            <div
              className={classNames(projectcss.all, projectcss.__wab_text, itemSty.text__uvmar, {
                [itemSty.textisBold__uvmaRyzQl6]: bold,
                [itemSty.textisSelected__uvmaRmcItP]: selected,
              })}
            >
              {subtitle}
            </div>
          ) : null}
        </div>
        <ChevronLeftIcon className={classNames(projectcss.all, itemSty.svg, { [itemSty.svghasIcon]: !!hasIcon })} role="img" />
      </div>
    </div>
  );
};

/* ── LocationList ─────────────────────────────────────────────────────────────────────────────────────────── */

interface LocationListProps {
  className?: string;
  locations?: any;
  searchTerm?: string;
  selectedProvinceId?: unknown;
  onClick?: (city: unknown) => unknown;
}

const LocationList = ({ className, locations, searchTerm, selectedProvinceId, onClick }: LocationListProps) => {
  const styleTokens = _useStyleTokens();
  const [selectedId, setSelectedId] = useMutableState<unknown>('');
  // `searchCity` follows the `searchTerm` prop and is never written by the list itself
  const searchCity = searchTerm;
  const runOnClick = (city: unknown) => () => runHandler(onClick, city);
  return (
    <div className={classNames(plasmicRootClasses(styleTokens), listSty.root, className)}>
      {!selectedId && !searchCity ? (
        <div className={classNames(projectcss.all, listSty.freeBox__mbin)}>
          {toList(guard(() => locations.province, [])).map((province, index) => (
            <ListItem
              key={index}
              className={classNames('__wab_instance', listSty.listItem__wPEw3)}
              hasIcon
              isSelected={guard(() => province.id == selectedProvinceId, [])}
              onClick={async value => setSelectedId(value)}
              title={guard(() => province.name, undefined)}
              value={guard(() => province.id, undefined)}
            />
          ))}
        </div>
      ) : null}
      {!!selectedId && !searchCity ? (
        <div className={classNames(projectcss.all, listSty.freeBox__mnUkq)}>
          <div className={classNames(projectcss.all, listSty.freeBox__vAodt)} onClick={() => setSelectedId(undefined)}>
            <ChevronRightIcon className={classNames(projectcss.all, listSty.svg)} role="img" />
            <div className={classNames(projectcss.all, projectcss.__wab_text, listSty.text)}>{'برگشت به لیست استان ها'}</div>
          </div>
          {toList(guard(() => locations.city.filter((city: any) => city.province_id == selectedId), [])).map((city, index) => (
            <ListItem
              key={index}
              className={classNames('__wab_instance', listSty.listItem__ekTkz)}
              hasIcon
              isBold={guard(() => city.is_capital == '1', [])}
              isSelected={guard(() => city.id == selectedProvinceId, [])}
              onClick={runOnClick(guard(() => city, undefined))}
              title={guard(() => city.name, undefined)}
              value={guard(() => city.id, undefined)}
            />
          ))}
        </div>
      ) : null}
      {searchCity ? (
        <div className={classNames(projectcss.all, listSty.freeBox__i4YPb)}>
          {toList(guard(() => locations.city.filter((city: any) => city.name.includes(searchCity)), [])).map((city, index) => (
            <ListItem
              key={index}
              className={classNames('__wab_instance', listSty.listItem__ua9D6)}
              hasIcon
              onClick={runOnClick(guard(() => city, undefined))}
              subtitle={guard(() => locations.province.find((item: any) => item.id == city.province_id).name, undefined)}
              title={guard(() => city.name, undefined)}
              value={guard(() => city.id, undefined)}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
};

/* ── Design-system leaves (paziresh_24_factor TextInput, fragment_design_system Button) ───────────────────────── */

const CitySearchInput = ({ className, value, onChange }: { className?: string; value: string; onChange: (event: any) => void }) => {
  // the generated components' focus-visible-within trigger (keyboard focus styles)
  const [isFocusVisible, focusProps] = useTrigger('useFocusVisibleWithin', { isTextInput: false });
  return (
    <div
      className={classNames(
        'patient-field-surface',
        factorcss.all,
        factorcss.root_reset,
        factorcss.plasmic_default_styles,
        factorcss.plasmic_mixins,
        factorcss.plasmic_tokens,
        projectcss.plasmic_tokens,
        antdcss.plasmic_tokens,
        launchercss.plasmic_tokens,
        textInputSty.root,
        { [textInputSty.root___focusVisibleWithin]: isFocusVisible },
        className,
      )}
      {...focusProps}
    >
      <div
        className={classNames(factorcss.all, textInputSty.startIconContainer, {
          [textInputSty.startIconContainer___focusVisibleWithin]: isFocusVisible,
        })}
      >
        <span className={classNames(SLOT, textInputSty.slotTargetStartIcon)}>
          <svg className={classNames(factorcss.all, textInputSty.svg__qq2Il)} role="img" />
        </span>
      </div>
      <input
        className={classNames('patient-field-control patient-field-embedded', factorcss.all, factorcss.input, textInputSty.input, {
          [textInputSty.input___focusVisibleWithin]: isFocusVisible,
        })}
        name="search"
        placeholder={'جستجو در شهر ها'}
        type="text"
        value={value}
        onChange={onChange}
      />
      <div className={classNames(factorcss.all, textInputSty.endIconContainer)}>
        <span className={classNames(SLOT, textInputSty.slotTargetEndIcon)}>
          <CheckSvgIcon className={classNames(factorcss.all, textInputSty.svg__bnooe)} role="img" />
        </span>
      </div>
    </div>
  );
};

const AroundMeButton = ({ className, onClick, startIcon }: { className?: string; onClick: () => void; startIcon: ReactNode }) => {
  const styleTokens = _useDesignSystemStyleTokens();
  // the generated components' focus-visible-within trigger (keyboard focus styles)
  const [isFocusVisible, focusProps] = useTrigger('useFocusVisibleWithin', { isTextInput: false });
  return (
    <button
      className={classNames(
        projectcss.all,
        projectcss.button,
        projectcss.root_reset,
        projectcss.plasmic_default_styles,
        projectcss.plasmic_mixins,
        styleTokens,
        buttonSty.root,
        {
          [buttonSty.root___focusVisibleWithin]: isFocusVisible,
          [buttonSty.root___focusVisibleWithin_color_text]: isFocusVisible,
          [buttonSty.rootcolor_text]: true,
          [buttonSty.rootshowStartIcon]: true,
        },
        className,
      )}
      type="button"
      onClick={onClick}
      {...focusProps}
    >
      <div className={classNames(projectcss.all, buttonSty.startIconContainer, buttonSty.startIconContainershowStartIcon)}>
        <span className={classNames(SLOT, buttonSty.slotTargetStartIcon, buttonSty.slotTargetStartIconshowStartIcon)}>{startIcon}</span>
      </div>
      <div
        className={classNames(projectcss.all, buttonSty.contentContainer, {
          [buttonSty.contentContainer___focusVisibleWithin]: isFocusVisible,
        })}
      >
        <span
          className={classNames(SLOT, buttonSty.slotTargetChildren2, {
            [buttonSty.slotTargetChildren2___focusVisibleWithin]: isFocusVisible,
            [buttonSty.slotTargetChildren2color_text]: true,
            [buttonSty.slotTargetChildren2showStartIcon]: true,
          })}
        >
          <span className="__wab_slot-string-wrapper ρsw">{'اطراف من'}</span>
        </span>
      </div>
    </button>
  );
};

/* ── LocationView (+ the `.plasmic/LocationView` wrapper's scroll reset) ─────────────────────────────────── */

interface LocationViewProps {
  className?: string;
  locations?: any;
  selectedCity?: any;
  selectedProvinceId?: unknown;
  onClickAllCities?: () => unknown;
  onClickCity?: (city: unknown) => unknown;
  onFocusInput?: (value: boolean) => unknown;
}

const LocationView = forwardRef<HTMLDivElement, LocationViewProps>(function LocationView(props, ref) {
  const { className, locations, selectedCity, selectedProvinceId, onClickAllCities, onClickCity, onFocusInput } = props;
  const styleTokens = _useStyleTokens();
  const [search, setSearch] = useMutableState<string | undefined>('');

  // A list swap (province → its cities, «برگشت», a search) used to leave `#cities-list` scrolled to where the old list
  // ended. Whenever the list's first row changes, the list goes back to its top (`.plasmic/LocationView.tsx`).
  const rootRef = useRef<HTMLDivElement | null>(null);
  const setRoot = useCallback(
    (el: HTMLDivElement | null) => {
      rootRef.current = el;
      if (typeof ref === 'function') ref(el);
      else if (ref) ref.current = el;
    },
    [ref],
  );
  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof MutationObserver === 'undefined') return;
    const firstRow = () => root.querySelector('#cities-list')?.textContent?.slice(0, 40) ?? '';
    let seen = firstRow();
    const observer = new MutationObserver(() => {
      const now = firstRow();
      if (now === seen) return;
      seen = now;
      const list = root.querySelector<HTMLElement>('#cities-list');
      const dialog = list?.closest<HTMLElement>('[role="dialog"]') ?? list;
      for (let el = list; el; el = el.parentElement) {
        if (el.scrollTop) el.scrollTop = 0;
        if (el === dialog) break;
      }
    });
    observer.observe(root, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={setRoot} className={classNames(plasmicRootClasses(styleTokens), viewSty.root, 'locations-container', className)}>
      <div className={classNames(projectcss.all, viewSty.freeBox__gvQGw)} onClick={() => void runHandler(onFocusInput, true)}>
        <CitySearchInput
          className={classNames('__wab_instance', viewSty.textInput)}
          value={search ?? ''}
          onChange={async (event: any) => {
            setSearch(event.target?.value);
            const list = globalThis.document.getElementById('cities-list');
            if (list && list.scrollTop > 0) list.scrollTop = 0;
          }}
        />
      </div>
      <div className={classNames(projectcss.all, viewSty.freeBox___3K4Wv)}>
        <div className={classNames(projectcss.all, viewSty.freeBox__urbAk)} onClick={() => void runHandler(onClickAllCities)}>
          <div className={classNames(projectcss.all, projectcss.__wab_text, viewSty.text)}>{'همه شهرها'}</div>
        </div>
        <AroundMeButton
          className={classNames('__wab_instance', viewSty.button)}
          onClick={() =>
            void runHandler(
              onClickCity,
              guard(
                () => ({
                  id: selectedCity.id,
                  name: selectedCity.name,
                  en_slug: selectedCity.en_slug,
                  province_id: selectedCity.province_id || '-1',
                  is_aroundme: true,
                }),
                undefined,
              ),
            )
          }
          startIcon={<Icon44Icon className={classNames(projectcss.all, viewSty.svg)} role="img" />}
        />
      </div>
      <div className={classNames(projectcss.all, viewSty.freeBox__hlKod)} id="cities-list">
        <LocationList
          className={classNames('__wab_instance', viewSty.locationList)}
          locations={locations}
          onClick={value => runHandler(onClickCity, value)}
          searchTerm={search}
          selectedProvinceId={selectedProvinceId}
        />
      </div>
    </div>
  );
});

/* ── The dialog ───────────────────────────────────────────────────────────────────────────────────────────── */

export interface SearchBoxCityDialogProps {
  open?: boolean;
  onOpenChange: (open: boolean) => void;
  fullScreen?: boolean;
  hasOverlay?: boolean;
  isFocus?: boolean;
  selectedCity?: any;
  onClickCity?: (city: unknown) => unknown;
}

export const SearchBoxCityDialog = ({
  open,
  onOpenChange,
  fullScreen,
  hasOverlay,
  isFocus,
  selectedCity,
  onClickCity,
}: SearchBoxCityDialogProps) => {
  // `getLocationList.data`: what the request's callbacks report (null while a request is on its way)
  const [data, setData] = useMutableState<any>(undefined);
  const close = () => onOpenChange(false);
  return (
    <Dialog
      body={
        <div className={classNames(projectcss.all, searchSty.freeBox___8CERd, 'no-scroll')}>
          <ApiRequest
            body={guard(
              () => {
                const formData = new globalThis.FormData();
                formData.append('table', JSON.stringify(['city', 'province']));
                return formData as any;
              },
              { table: ['city', 'province'] },
            )}
            errorDisplay={null}
            loadingDisplay={
              <div className={classNames(projectcss.all, searchSty.freeBox__iKi06)}>
                <Icon14Icon className={classNames(projectcss.all, searchSty.svg)} role="img" />
              </div>
            }
            method="GET"
            onSuccess={setData}
            params={undefined as any}
            url={CITY_LIST_URL}
          >
            <LocationView
              className={classNames('__wab_instance', searchSty.locationView, { [searchSty.locationViewhasOverlay]: !!hasOverlay })}
              locations={guard(() => data.result, undefined)}
              onClickAllCities={async () => {
                const step = runHandler(onClickCity, { id: -1, name: 'همه شهر ها', en_slug: 'ir' });
                if (step) await step;
                close();
              }}
              onClickCity={async (value: unknown) => {
                const step = runHandler(onClickCity, value);
                if (step) await step;
                close();
              }}
              selectedCity={selectedCity}
              selectedProvinceId={guard(() => selectedCity.id, undefined)}
            />
          </ApiRequest>
        </div>
      }
      className={classNames('__wab_instance', searchSty.selectCityDialog, {
        [searchSty.selectCityDialoghasOverlay]: !!hasOverlay,
        [searchSty.selectCityDialogisFocus]: !!isFocus,
      })}
      fullScreen={fullScreen}
      noTrigger
      onOpenChange={onOpenChange}
      open={open}
      title={'انتخاب شهر'}
    />
  );
};

export default SearchBoxCityDialog;
