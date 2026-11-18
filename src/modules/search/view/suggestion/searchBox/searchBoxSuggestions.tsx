/* global globalThis */
/* The query-suggestion list of the open box: PlasmicSearchResultQs + PlasmicSearchContentSuggestion in plain React.
 * The request goes through the same `ApiRequest` code component with the same props, so the URL, headers, partner
 * `university` param, react-query key and loading/error behaviour are the ones the Plasmic list had.
 * docs/performance.md §۳.۲۷ — behaviour: plasmic-search-spec §2.5, §3.1, §5.8, §5.12. */
import { classNames } from '@plasmicapp/react-web';
import { useDataEnv, useGlobalActions } from '@plasmicapp/react-web/lib/host';
import { useRouter } from 'next/router';
import { useEffect } from 'react';
import { ApiRequest } from '@/common/fragment/components/api-request';
import { pushSearchHistory } from '@/modules/search/functions/searchHistory';
import { SEARCH_BOX_QS_REF, buildSearchBoxUrl } from '@/modules/search/functions/searchBoxUrl';
import { _useStyleTokens } from '.plasmic/plasmic/paziresh_24_search/PlasmicStyleTokensProvider';
import projectcss from '.plasmic/plasmic/fragment_design_system/plasmic.module.css';
import sty from '.plasmic/plasmic/paziresh_24_search/PlasmicSearchResultQs.module.css';
import rowSty from '.plasmic/plasmic/paziresh_24_search/PlasmicSearchContentSuggestion.module.css';
import Icon14Icon from '.plasmic/plasmic/paziresh_24_search/icons/PlasmicIcon__Icon14';
import Icon32Icon from '.plasmic/plasmic/paziresh_24_search/icons/PlasmicIcon__Icon32';
import { goToPage, guard, terminalIdFromCookie, tick, useMutableState } from './boxState';
import { plasmicRootClasses } from './searchBoxInput';

/** The searchia gateway key the Plasmic list sent (a public, browser-side key). */
const SEARCHIA_API_KEY = 'gwiuATzYDmeayT7eqmbHG2obv6lGpqJa';
/** The Splunk HEC key the Plasmic list's `suggestion_view` event used. */
const SUGGESTION_VIEW_SPLUNK_KEY = '2ba8b09a-1f2d-4051-ad04-358636bf70f8';

const toList = (value: unknown): unknown[] => (!value ? [] : Array.isArray(value) ? value : [value]);

/** Plasmic `SideEffect` without deps: runs once when its place in the tree mounts. */
const OnMount = ({ run }: { run: () => unknown }) => {
  useEffect(() => {
    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
};

export interface SearchBoxSuggestionsProps {
  className?: string;
  terms?: string;
  citySlug?: string;
  onClick?: (value: unknown) => unknown;
}

export const SearchBoxSuggestions = (props: SearchBoxSuggestionsProps) => {
  const { className, citySlug, onClick } = props;
  const terms = props.terms === undefined ? '' : props.terms;
  const router = useRouter();
  const $ctx: any = useDataEnv?.() || {};
  const globalActions: any = useGlobalActions?.();
  const styleTokens = _useStyleTokens();
  // `serchiaSuggestion.data`: what the request's callbacks report (null while a request is on its way). The list renders
  // the state; the `suggestion_view` step reads it live when it runs, as Plasmic's $state is read.
  const [data, setData, dataRef] = useMutableState<any>(undefined);

  const onRowClick = async (value: unknown) => {
    pushSearchHistory(value);
    await tick();
    goToPage(
      router,
      guard(() => buildSearchBoxUrl({ text: value as string, ref: SEARCH_BOX_QS_REF, citySlug }), undefined),
    );
    await onClick?.(value);
  };

  const sendSuggestionView = () => {
    const data = dataRef.current;
    let entity: unknown;
    try {
      entity = data.entity;
    } catch {
      return; // the Plasmic step threw here: no event
    }
    if (!entity) return;
    globalActions['Splunk.sendLog']?.apply(null, [
      {
        event_group: 'search_metrics',
        event_type: 'suggestion_view',
        current_url: window.location.href,
        terminal_id: terminalIdFromCookie(),
        user_input: (function () {
          try {
            return terms || '';
          } catch (e) {
            return '';
          }
        })(),
        suggestions: (function () {
          try {
            const rawSuggestions = data.entity.topQuerySuggestions;
            if (!rawSuggestions) return [];
            if (typeof rawSuggestions === 'string') return JSON.parse(rawSuggestions);
            return rawSuggestions;
          } catch (e) {
            return [];
          }
        })(),
        suggestion_count: (function () {
          try {
            const raw = data.entity.topQuerySuggestions;
            if (!raw) return 0;
            const list = typeof raw === 'string' ? JSON.parse(raw) : raw;
            return list.length;
          } catch (e) {
            return 0;
          }
        })(),
        // The Plasmic list read `selectedCity`/`searchOptionalFilters` props it never received: always -1.
        city_id: -1,
        userAgent: globalThis.navigator.userAgent ? globalThis.navigator.userAgent : '',
        url: (function () {
          const url: { href: string; query: Record<string, string>; pathname: string; host: string } = {
            href: window.location.href,
            query: {},
            pathname: window.location.pathname,
            host: window.location.host,
          };
          try {
            const urlParams = new URLSearchParams(window.location.search);
            urlParams.forEach((value, key) => {
              url.query[key] = value;
            });
          } catch (e) {
            // as the Plasmic step: a malformed URL leaves the query empty
          }
          return url;
        })(),
      },
      undefined,
      SUGGESTION_VIEW_SPLUNK_KEY,
    ]);
  };

  const suggestions = toList(
    guard(() => (data.entity.topQuerySuggestions.length > 0 ? data.entity.topQuerySuggestions : [terms]), undefined),
  );

  return (
    <div className={classNames(plasmicRootClasses(styleTokens), sty.root, className)}>
      <ApiRequest
        config={guard(() => ({ ...$ctx.Fragment.apiConfig, headers: { apikey: SEARCHIA_API_KEY } }), undefined)}
        errorDisplay={null}
        loadingDisplay={
          <div className={classNames(projectcss.all, sty.freeBox)}>
            <Icon14Icon className={classNames(projectcss.all, sty.svg)} role="img" />
          </div>
        }
        method="GET"
        onSuccess={setData}
        url={
          guard(
            () =>
              `https://apigw.paziresh24.com/v1/searchia-api/v2/qs/index/slim_clinic_query_su?query=${
                terms || ''
              }&inContent=true&spellCheckEnabled=true`,
            undefined,
          ) as string
        }
        params={undefined as any}
      >
        <div className={classNames(plasmicRootClasses(styleTokens), rowSty.suggest, '__wab_instance', sty.searchContentSuggestion)}>
          {suggestions.map((item, index) => (
            <div key={index} className={classNames(projectcss.all, rowSty.freeBox)} onClick={() => void onRowClick(item)}>
              <Icon32Icon className={classNames(projectcss.all, rowSty.svg)} role="img" />
              <div className={classNames(projectcss.all, projectcss.__wab_text, rowSty.text)}>
                <div className={projectcss.__wab_expr_html_text} dangerouslySetInnerHTML={{ __html: guard(() => item, '') as string }} />
              </div>
            </div>
          ))}
        </div>
        <OnMount run={sendSuggestionView} />
      </ApiRequest>
    </div>
  );
};

export default SearchBoxSuggestions;
