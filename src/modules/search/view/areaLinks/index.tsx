import Text from '@/common/components/atom/text';
import useIsNewAppShell from '@/common/hooks/useIsNewAppShell';
import { useRouter } from 'next/router';
import { cleanListingPath, hasUserQuery, listingNames, parentListingHref, parentListingPath, specialtyWithCity, usableAreaLinks } from '../../functions/areaPages';
import { useSearch } from '../../hooks/useSearch';

const faNumber = (n: number) => n.toLocaleString('fa-IR');

/**
 * DR-43, above the results (patient test on a phone, 2026-10-26: the neighbourhood was named nowhere above the fold,
 * and the neighbourhood links sat under 20 cards).
 * - Area page: a removable «سعادت آباد ×» chip — the neighbourhood is named at once and the × goes back to the whole
 *   specialty page. A plain link, so it works without JS.
 * - Parent listing: one horizontally scrollable row of neighbourhood chips (plain `<a href>`, server-rendered, ≥44px tall).
 * Renders nothing unless the API sent `area` / `area_links`.
 */
export const AreaTopRow = () => {
  const { area, areaLinks, seoInfo } = useSearch();
  const { asPath } = useRouter();
  const isApp = useIsNewAppShell();

  // Same as the SEO footer: inside the installed app these are full-page links the app does not need.
  if (isApp) return null;

  if (area) {
    const names = listingNames((seoInfo as any)?.jsonld, true, area.name_fa);
    return (
      <div data-testid="area-chip" className="flex">
        <a
          href={parentListingHref(asPath)}
          aria-label={`حذف محلهٔ ${area.name_fa}${names ? ` و نمایش همهٔ پزشکان ${names.group}` : ''}`}
          className="inline-flex items-center gap-2 min-h-[44px] px-4 text-sm font-medium bg-white border rounded-full border-primary text-primary"
        >
          <span>{area.name_fa}</span>
          <span aria-hidden="true" className="text-lg leading-none">
            ×
          </span>
        </a>
      </div>
    );
  }

  // Only the clean listing carries the row: ?page=N / filtered / sorted variants canonical to it, so repeating the links there adds nothing.
  // Tracking parameters (utm_*, version_code, ref, fbclid…) do not make a variant — the chip above uses the same rule.
  if (hasUserQuery(asPath)) return null;

  const links = usableAreaLinks(areaLinks, cleanListingPath(asPath));
  if (links.length === 0) return null;
  const names = listingNames((seoInfo as any)?.jsonld, false);

  return (
    <nav data-testid="area-links" aria-label="محله‌ها" className="-mx-3 md:mx-0">
      {/* keeps the keyword context for crawlers without taking space from the phone screen */}
      <h2 className="sr-only">{names ? `${names.group} در محله‌های ${names.city}` : 'محله‌ها'}</h2>
      <ul className="flex items-center gap-2 px-3 overflow-x-auto md:px-0 no-scroll">
        <li className="text-xs shrink-0 text-slate-500">محله:</li>
        {links.map(link => (
          <li key={link.slug} className="shrink-0">
            <a
              href={link.href}
              className="inline-flex items-center min-h-[44px] px-4 text-sm whitespace-nowrap bg-white border rounded-full border-slate-200 text-slate-700 hover:border-primary"
            >
              {link.name_fa}
              <span className="text-slate-400"> ({faNumber(link.count)})</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
};

/**
 * DR-43, bottom of an area page: the link up to the whole specialty and the OpenStreetMap credit the boundaries'
 * licence (ODbL) asks for. Quiet, server-rendered.
 */
export const AreaLinks = () => {
  const { area, seoInfo } = useSearch();
  const { asPath } = useRouter();
  const isApp = useIsNewAppShell();

  if (isApp || !area) return null;

  const names = listingNames((seoInfo as any)?.jsonld, true, area.name_fa);
  return (
    <section data-testid="area-page-footer" className="flex flex-col pb-5 space-y-2">
      <a href={parentListingPath(asPath)} className="text-sm font-medium text-primary">
        {/* the CMS crumb is sometimes already «پوست و مو در تهران» — don't say the city twice */}
        {names ? `همهٔ پزشکان ${specialtyWithCity(names.group, names.city).withCity}` : 'همهٔ پزشکان این تخصص در شهر'}
      </a>
      <Text fontSize="xs" className="text-slate-500">
        مرز محله‌ها: © OpenStreetMap contributors
      </Text>
    </section>
  );
};

export default AreaLinks;
