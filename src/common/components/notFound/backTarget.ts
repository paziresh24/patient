/** Where the 404 page's «صفحه اصلی» button and the fallback of «بازگشت به صفحه قبل» lead. */
export const NOT_FOUND_HOME = '/s/';

export type BackInput = {
  /** 'client' = this page was reached by a Next.js navigation inside the site. */
  navType?: string;
  /** Path before that client navigation ('' on a hard load). */
  prevPath?: string;
  /** document.referrer of this document. */
  referrer?: string;
  /** window.location.host */
  host: string;
  /** window.history.length */
  historyLength: number;
};

/** True for our own site: the same host or any paziresh24.com host. */
export const isOwnSite = (referrer: string | undefined, host: string): boolean => {
  if (!referrer) return false;
  try {
    const refHost = new URL(referrer).host.toLowerCase();
    const own = host.toLowerCase();
    return refHost === own || refHost === 'paziresh24.com' || refHost.endsWith('.paziresh24.com');
  } catch {
    return false;
  }
};

/**
 * «بازگشت به صفحه قبل»: go back only when the previous entry of this tab is a page of our own site;
 * a visitor from Google, another site, a new tab or a typed address goes to the search page instead.
 */
export const backTarget = ({ navType, prevPath, referrer, host, historyLength }: BackInput): 'history' | 'search' => {
  if (historyLength <= 1) return 'search';
  if (navType === 'client' && !!prevPath) return 'history';
  if (navType !== 'client' && isOwnSite(referrer, host)) return 'history';
  return 'search';
};
