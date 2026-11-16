// Dr. Noorbala's online visit lives on his own site. The external-site card is only a fallback:
// once he enables online visit on Paziresh24, the original online-visit card replaces it.
export const EXTERNAL_ONLINE_VISIT_SLUG = 'دکتر-پروفسور-نور-بالا';

export const showExternalOnlineVisit = (slug: string, hasPlatformOnlineVisit: boolean) =>
  slug === EXTERNAL_ONLINE_VISIT_SLUG && !hasPlatformOnlineVisit;
